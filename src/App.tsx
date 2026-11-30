/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import { FinaleView } from './components/FinaleView';
import { PlayStage } from './components/PlayStage';
import { SetupView } from './components/SetupView';
import { TopBar } from './components/TopBar';
import {
  DEFAULT_FREEFORM_GENRE_ID,
  DEFAULT_FREEFORM_GENRE_NAME,
  DEFAULT_UNTITLED_STORY,
  UNIVERSAL_CONDITION_CARD_DECK,
} from './data/presets';
import {
  drawConditionCard,
  generateRoomCode,
  getNextTurnIndex,
  removeParticipantFromQueue,
  rollD20,
  validateConditionCard,
} from './game/engine';
import type {
  AppView,
  DiceRollOutcome,
  Participant,
  PendingResolution,
  StorySession,
  StoryTurn,
} from './types/story';
import {
  requestAiConditionCard,
  requestAiFinale,
  requestAiPolish,
  requestAiTeammateTurn,
  requestGmResolve,
} from './utils/api';
import {
  acquireSyncedTurnLock,
  createSyncedRoom,
  joinSyncedRoom,
  pushSyncedRoomState,
  releaseSyncedTurnLock,
  subscribeToRoom,
} from './utils/roomSync';
import {
  playDiceRollSound,
  playDiceTick,
  playSoftClick,
} from './utils/sound';

const STORAGE_KEY = 'dice_quill_session_v3';

function loadSavedSession(): StorySession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StorySession;
    if (
      parsed &&
      parsed.prologue &&
      Array.isArray(parsed.participants) &&
      parsed.participants.length > 0
    ) {
      return parsed;
    }
  } catch {
    // Ignore invalid storage
  }
  return null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export default function App() {
  const [clientId] = useState<string>(
    () => `cli-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
  );
  const [roomCode, setRoomCode] = useState<string>(() => generateRoomCode());
  const [initialJoinCode] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') ?? '').trim().toUpperCase();
  });

  const [session, setSession] = useState<StorySession | null>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('room')) {
      return null;
    }
    return loadSavedSession();
  });

  const [activeView, setActiveView] = useState<AppView>('setup');

  const [onlineCount, setOnlineCount] = useState<number>(1);
  const [isJoiningRoom, setIsJoiningRoom] = useState<boolean>(false);
  const [joinRoomError, setJoinRoomError] = useState<string>('');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [isResolving, setIsResolving] = useState<boolean>(false);
  const [isPolishing, setIsPolishing] = useState<boolean>(false);
  const [isRedrawingCard, setIsRedrawingCard] = useState<boolean>(false);
  const [isGeneratingFinale, setIsGeneratingFinale] = useState<boolean>(false);
  const [pendingResolution, setPendingResolution] =
    useState<PendingResolution | null>(null);
  const [critFailPulseId, setCritFailPulseId] = useState<number>(0);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [finaleError, setFinaleError] = useState<string>('');

  const soundEnabledRef = useRef<boolean>(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  const roomVersionRef = useRef<number>(0);
  const activeRoomCode = session?.roomCode ?? null;

  useEffect(() => {
    if (session) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
      } catch {
        // Ignore quota errors
      }
    }
  }, [session]);

  // Register room on server & subscribe to real-time updates (Supabase Realtime or WS)
  useEffect(() => {
    if (!activeRoomCode || !session) return;

    if (roomVersionRef.current === 0) {
      void createSyncedRoom(session)
        .then((res) => {
          roomVersionRef.current = res.version;
          if (typeof res.onlineCount === 'number') {
            setOnlineCount(res.onlineCount);
          }
        })
        .catch(() => {
          // Non-fatal in offline/local preview
        });
    }

    const unsubscribe = subscribeToRoom(activeRoomCode, clientId, {
      onRemoteSession: (remoteSession, version) => {
        if (version < roomVersionRef.current) return;
        roomVersionRef.current = version;
        setSession((prev) => {
          if (!prev) return remoteSession;
          const viewerStillExists =
            prev.activeViewerId === 'spectator' ||
            remoteSession.participants.some(
              (p) => p.id === prev.activeViewerId
            );
          return {
            ...remoteSession,
            activeViewerId: viewerStillExists
              ? prev.activeViewerId
              : remoteSession.participants[0]?.id ?? 'spectator',
          };
        });
      },
      onPresence: (count) => {
        setOnlineCount(Math.max(1, count));
      },
    });

    return () => {
      unsubscribe();
    };
  }, [activeRoomCode, clientId]);

  const commitAndSyncSession = (nextSession: StorySession) => {
    setSession(nextSession);
    void pushSyncedRoomState(
      nextSession.roomCode,
      nextSession,
      roomVersionRef.current
    )
      .then((res) => {
        roomVersionRef.current = res.version;
      })
      .catch(() => {
        // Keep local optimistic update if transient network drop occurs
      });
  };

  const handleStartStory = (config: {
    title: string;
    prologue: string;
    participants: Participant[];
  }) => {
    playSoftClick(soundEnabled);
    const { card, nextUsedIds } = drawConditionCard(
      UNIVERSAL_CONDITION_CARD_DECK,
      []
    );
    const host =
      config.participants.find((p) => p.isHost) ?? config.participants[0];

    const createdRoomCode = roomCode;
    const newSession: StorySession = {
      roomCode: createdRoomCode,
      title: config.title.trim() || DEFAULT_UNTITLED_STORY,
      genreId: DEFAULT_FREEFORM_GENRE_ID,
      genreName: DEFAULT_FREEFORM_GENRE_NAME,
      toneGuide: '',
      prologue: config.prologue,
      participants: config.participants,
      currentTurnIndex: 0,
      activeViewerId: host.id,
      isTurnLocked: false,
      lockedById: null,
      activeCard: card,
      usedCardIds: nextUsedIds,
      turns: [],
      endingSuggested: { active: false, reason: '', dismissed: false },
      finale: null,
    };

    roomVersionRef.current = 0;
    setSession(newSession);
    setRoomCode(generateRoomCode());
    setErrorMessage('');
    setFinaleError('');
    setActiveView('stage');
    window.scrollTo({ top: 0, behavior: 'smooth' });

    void createSyncedRoom(newSession)
      .then((res) => {
        roomVersionRef.current = res.version;
      })
      .catch(() => {});

    // Proactively request an AI-crafted first card tailored to the host's opening
    void requestAiConditionCard({
      session: newSession,
      excludePrompts: [card.prompt],
      preferType: 'keyword',
    })
      .then(({ card: aiCard }) => {
        setSession((prev) => {
          if (
            !prev ||
            prev.roomCode !== createdRoomCode ||
            prev.turns.length > 0 ||
            prev.isTurnLocked
          ) {
            return prev;
          }
          const upgraded: StorySession = {
            ...prev,
            activeCard: aiCard,
            usedCardIds: [...prev.usedCardIds, aiCard.id],
          };
          void pushSyncedRoomState(
            upgraded.roomCode,
            upgraded,
            roomVersionRef.current
          )
            .then((r) => {
              roomVersionRef.current = r.version;
            })
            .catch(() => {});
          return upgraded;
        });
      })
      .catch(() => {
        // Fallback universal card is already active
      });
  };

  const handleJoinRoom = async (code: string, nickname: string) => {
    setIsJoiningRoom(true);
    setJoinRoomError('');
    try {
      const joined = await joinSyncedRoom(code, nickname);
      roomVersionRef.current = joined.version;
      if (typeof joined.onlineCount === 'number') {
        setOnlineCount(joined.onlineCount);
      }
      playSoftClick(soundEnabled);
      setSession({
        ...joined.session,
        activeViewerId: joined.participant.id,
      });
      setErrorMessage('');
      setFinaleError('');
      setActiveView('stage');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: unknown) {
      setJoinRoomError(
        err instanceof Error ? err.message : '加入房间失败，请核对房间号。'
      );
    } finally {
      setIsJoiningRoom(false);
    }
  };

  const handleAcquireLock = () => {
    if (!session) return;
    playSoftClick(soundEnabled);
    const writer = session.participants[session.currentTurnIndex];
    if (!writer) return;

    void acquireSyncedTurnLock(session.roomCode, writer.id)
      .then((res) => {
        roomVersionRef.current = res.version;
        setSession((prev) =>
          prev
            ? {
                ...res.session,
                activeViewerId: prev.activeViewerId,
              }
            : res.session
        );
      })
      .catch((err: unknown) => {
        setErrorMessage(
          err instanceof Error ? err.message : '当前回合已被其他玩家锁定。'
        );
      });
  };

  const handleReleaseLock = () => {
    if (!session) return;
    playSoftClick(soundEnabled);
    const activeViewer = session.participants.find(
      (p) => p.id === session.activeViewerId
    );
    const actorId = activeViewer?.id ?? session.lockedById ?? '';
    const isHost = activeViewer?.isHost === true;

    void releaseSyncedTurnLock(session.roomCode, actorId, isHost)
      .then((res) => {
        roomVersionRef.current = res.version;
        setSession((prev) =>
          prev
            ? {
                ...res.session,
                activeViewerId: prev.activeViewerId,
              }
            : res.session
        );
      })
      .catch((err: unknown) => {
        setErrorMessage(
          err instanceof Error ? err.message : '无法收回接力棒。'
        );
      });
  };

  const handleRedrawCard = () => {
    if (!session || isRedrawingCard) return;
    const snapshot = session;
    setIsRedrawingCard(true);
    const excludePrompts = [
      snapshot.activeCard.prompt,
      ...snapshot.turns.slice(-8).map((t) => t.conditionCard.prompt),
    ];

    void requestAiConditionCard({
      session: snapshot,
      excludePrompts,
    })
      .then(({ card: aiCard }) => {
        commitAndSyncSession({
          ...snapshot,
          activeCard: aiCard,
          usedCardIds: [...snapshot.usedCardIds, aiCard.id],
        });
      })
      .catch(() => {
        // Fallback to universal genre-agnostic card pool if AI is transiently unavailable
        const { card, nextUsedIds } = drawConditionCard(
          UNIVERSAL_CONDITION_CARD_DECK,
          snapshot.usedCardIds
        );
        commitAndSyncSession({
          ...snapshot,
          activeCard: card,
          usedCardIds: nextUsedIds,
        });
      })
      .finally(() => {
        setIsRedrawingCard(false);
      });
  };

  const handlePolishDraft = async (
    draft: string
  ): Promise<{ polishedText: string; editNote: string } | null> => {
    if (!session) return null;
    setIsPolishing(true);
    setErrorMessage('');
    try {
      const res = await requestAiPolish({
        draft,
        prologue: session.prologue,
        conditionCard: session.activeCard,
      });
      playSoftClick(soundEnabled);
      return res;
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'AI 润色失败');
      return null;
    } finally {
      setIsPolishing(false);
    }
  };

  const resolveAndCommitTurn = async (params: {
    activeSession: StorySession;
    writer: Participant;
    playerText: string;
    wasPolished: boolean;
    isAiStandIn: boolean;
  }): Promise<boolean> => {
    const { activeSession, writer, playerText, wasPolished, isAiStandIn } =
      params;
    const roll = rollD20();
    const nextTurnNumber = activeSession.turns.length + 1;
    const strictCardMatched = validateConditionCard(
      playerText,
      activeSession.activeCard
    );

    const pendingId = `pending-${Date.now()}`;
    setPendingResolution({
      id: pendingId,
      turnNumber: nextTurnNumber,
      authorId: writer.id,
      authorName: writer.name,
      authorKind: writer.kind,
      authorPersona: writer.personaTitle,
      isAiStandIn,
      wasPolished,
      conditionCard: activeSession.activeCard,
      playerText,
      phase: 'rolling',
      displayRoll: rollD20(),
    });

    let apiDone = false;
    let apiResult: DiceRollOutcome | null = null;
    let apiError: unknown = null;

    const apiPromise = requestGmResolve({
      session: activeSession,
      authorName: writer.name,
      playerText,
      conditionCard: activeSession.activeCard,
      roll,
      turnNumber: nextTurnNumber,
      strictCardMatched,
    })
      .then((res) => {
        apiResult = res;
        apiDone = true;
      })
      .catch((err) => {
        apiError = err;
        apiDone = true;
      });

    const decelerationSteps = [55, 60, 68, 78, 92, 110, 135, 165, 200, 227];
    for (let i = 0; i < decelerationSteps.length; i += 1) {
      if (apiError) break;
      const ratio = i / (decelerationSteps.length - 1);
      playDiceTick(soundEnabledRef.current, ratio);
      setPendingResolution((prev) =>
        prev ? { ...prev, displayRoll: rollD20() } : null
      );
      await sleep(decelerationSteps[i]);
    }

    while (!apiDone) {
      playDiceTick(soundEnabledRef.current, 0.92);
      setPendingResolution((prev) =>
        prev ? { ...prev, displayRoll: rollD20() } : null
      );
      await Promise.race([apiPromise, sleep(220)]);
    }

    if (apiError || !apiResult) {
      setPendingResolution(null);
      setErrorMessage(
        apiError instanceof Error
          ? apiError.message
          : 'AI 跑团主持判定失败，请稍后重试。'
      );
      return false;
    }

    const gmOutcome: DiceRollOutcome = apiResult;

    setPendingResolution((prev) =>
      prev
        ? {
            ...prev,
            phase: 'locked',
            displayRoll: gmOutcome.roll,
            gmOutcome,
          }
        : null
    );
    playDiceRollSound(gmOutcome.tier, soundEnabledRef.current);
    if (gmOutcome.tier === 'crit_fail') {
      setCritFailPulseId((n) => n + 1);
    }

    await sleep(400);

    setPendingResolution((prev) =>
      prev ? { ...prev, phase: 'revealing' } : null
    );
    await sleep(260);

    const newTurn: StoryTurn = {
      id: `turn-${Date.now()}`,
      turnNumber: nextTurnNumber,
      authorId: writer.id,
      authorName: writer.name,
      authorKind: writer.kind,
      authorPersona: writer.personaTitle,
      isAiStandIn,
      conditionCard: activeSession.activeCard,
      playerText,
      wasPolished,
      gmOutcome,
      createdAt: new Date().toISOString(),
    };

    const nextIndex = getNextTurnIndex(
      activeSession.participants,
      activeSession.currentTurnIndex
    );

    // Prefer the AI-generated story-tailored nextCard; fallback to universal deck
    let nextCard = gmOutcome.nextCard;
    let nextUsedIds = activeSession.usedCardIds;
    if (nextCard) {
      nextUsedIds = [...activeSession.usedCardIds, nextCard.id];
    } else {
      const drawn = drawConditionCard(
        UNIVERSAL_CONDITION_CARD_DECK,
        activeSession.usedCardIds
      );
      nextCard = drawn.card;
      nextUsedIds = drawn.nextUsedIds;
    }

    const nextSession: StorySession = {
      ...activeSession,
      turns: [...activeSession.turns, newTurn],
      currentTurnIndex: nextIndex,
      isTurnLocked: false,
      lockedById: null,
      activeCard: nextCard,
      usedCardIds: nextUsedIds,
      endingSuggested: gmOutcome.suggestEnding
        ? {
            active: true,
            reason: gmOutcome.endingReason || '',
            dismissed: false,
          }
        : activeSession.endingSuggested,
      finale: null,
    };
    commitAndSyncSession(nextSession);
    setPendingResolution(null);
    return true;
  };

  const handleSubmitTurn = async (
    text: string,
    wasPolished: boolean
  ): Promise<boolean> => {
    if (!session) return false;
    const writer = session.participants[session.currentTurnIndex];
    if (!writer) return false;
    setIsResolving(true);
    setErrorMessage('');
    try {
      return await resolveAndCommitTurn({
        activeSession: session,
        writer,
        playerText: text,
        wasPolished,
        isAiStandIn: false,
      });
    } finally {
      setIsResolving(false);
      setStatusMessage('');
    }
  };

  const handleTriggerAiTurn = async (mode: 'teammate' | 'stand_in') => {
    if (!session) return;
    const writer = session.participants[session.currentTurnIndex];
    if (!writer) return;
    setIsResolving(true);
    setErrorMessage('');
    const msg =
      mode === 'stand_in'
        ? `正在呼叫 AI 替「${writer.name}」续写补位…`
        : `AI 队友「${writer.name}」正在构思行动…`;
    setStatusMessage(msg);
    setPendingResolution({
      id: `gen-${Date.now()}`,
      turnNumber: session.turns.length + 1,
      authorId: writer.id,
      authorName: writer.name,
      authorKind: writer.kind,
      authorPersona: writer.personaTitle,
      isAiStandIn: mode === 'stand_in',
      wasPolished: false,
      conditionCard: session.activeCard,
      playerText: '',
      phase: 'generating',
      displayRoll: rollD20(),
    });
    try {
      const { actionText } = await requestAiTeammateTurn({
        mode,
        session,
        participant: writer,
        conditionCard: session.activeCard,
      });
      if (!actionText.trim()) {
        throw new Error('AI 未能生成有效行动文本，请重试。');
      }
      await resolveAndCommitTurn({
        activeSession: session,
        writer,
        playerText: actionText.trim(),
        wasPolished: false,
        isAiStandIn: mode === 'stand_in',
      });
    } catch (err: unknown) {
      setPendingResolution(null);
      setErrorMessage(
        err instanceof Error ? err.message : 'AI 续写补位失败，请重试。'
      );
    } finally {
      setIsResolving(false);
      setStatusMessage('');
    }
  };

  const handleSkipTurn = () => {
    if (!session) return;
    playSoftClick(soundEnabled);
    const nextIndex = getNextTurnIndex(
      session.participants,
      session.currentTurnIndex
    );
    const { card, nextUsedIds } = drawConditionCard(
      UNIVERSAL_CONDITION_CARD_DECK,
      session.usedCardIds
    );
    commitAndSyncSession({
      ...session,
      currentTurnIndex: nextIndex,
      isTurnLocked: false,
      lockedById: null,
      activeCard: card,
      usedCardIds: nextUsedIds,
    });
  };

  const handleKickParticipant = (participantId: string) => {
    if (!session) return;
    const result = removeParticipantFromQueue(
      session.participants,
      session.currentTurnIndex,
      participantId
    );
    if (!result.removed) {
      setErrorMessage(result.reason || '无法移出该成员');
      return;
    }
    playSoftClick(soundEnabled);
    const nextViewerId =
      session.activeViewerId === participantId
        ? result.participants[0]?.id ?? 'spectator'
        : session.activeViewerId;
    commitAndSyncSession({
      ...session,
      participants: result.participants,
      currentTurnIndex: result.currentTurnIndex,
      activeViewerId: nextViewerId,
      isTurnLocked:
        session.lockedById === participantId ? false : session.isTurnLocked,
      lockedById:
        session.lockedById === participantId ? null : session.lockedById,
    });
  };

  const handleSwitchViewer = (viewerId: string) => {
    if (!session) return;
    setSession({ ...session, activeViewerId: viewerId });
  };

  const handleDismissEndingSuggestion = () => {
    if (!session) return;
    commitAndSyncSession({
      ...session,
      endingSuggested: { ...session.endingSuggested, dismissed: true },
    });
  };

  const generateFinaleReport = async (targetSession: StorySession) => {
    setIsGeneratingFinale(true);
    setFinaleError('');
    try {
      const report = await requestAiFinale({ session: targetSession });
      const updated: StorySession = { ...targetSession, finale: report };
      commitAndSyncSession(updated);
    } catch (err: unknown) {
      setFinaleError(
        err instanceof Error
          ? err.message
          : 'AI 结案战报生成失败，请检查网络连接后重试。'
      );
    } finally {
      setIsGeneratingFinale(false);
    }
  };

  const handleFinishStory = () => {
    if (!session) return;
    playSoftClick(soundEnabled);
    setActiveView('finale');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (!session.finale) {
      void generateFinaleReport(session);
    }
  };

  const handleNavigate = (view: AppView) => {
    if (view === 'stage' && !session) return;
    if (view === 'finale' && !session) return;
    setActiveView(view);
    if (view === 'finale' && session && !session.finale && !isGeneratingFinale) {
      void generateFinaleReport(session);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleTopPrimaryAction = () => {
    if (activeView === 'setup') {
      if (session) {
        setActiveView('stage');
      }
    } else if (activeView === 'stage') {
      handleFinishStory();
    } else {
      setActiveView('setup');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const primaryLabel =
    activeView === 'setup'
      ? session
        ? '回到房间'
        : undefined
      : activeView === 'stage'
      ? '完结颁奖'
      : '新开一局';

  const isStageView = activeView === 'stage' && Boolean(session);

  return (
    <div
      className={`${
        isStageView ? 'h-screen overflow-hidden' : 'min-h-screen'
      } flex flex-col bg-[#0F1115] text-[#E6E8EE]`}
    >
      <TopBar
        activeView={activeView}
        hasActiveSession={Boolean(session)}
        hasFinale={Boolean(session?.finale)}
        onNavigate={handleNavigate}
        onPrimaryAction={handleTopPrimaryAction}
        primaryLabel={primaryLabel}
      />

      <div
        className={
          isStageView
            ? 'flex-1 min-h-0 flex flex-col overflow-hidden'
            : 'flex-1 flex flex-col justify-center'
        }
      >
        {activeView === 'setup' && (
          <SetupView
            roomCode={roomCode}
            initialJoinCode={initialJoinCode}
            isJoiningRoom={isJoiningRoom}
            joinRoomError={joinRoomError}
            onStartStory={handleStartStory}
            onJoinRoom={handleJoinRoom}
          />
        )}

        {activeView === 'stage' && session && (
          <PlayStage
            session={session}
            onlineCount={onlineCount}
            soundEnabled={soundEnabled}
            isResolving={isResolving}
            isPolishing={isPolishing}
            isRedrawingCard={isRedrawingCard}
            pendingResolution={pendingResolution}
            critFailPulseId={critFailPulseId}
            statusMessage={statusMessage}
            errorMessage={errorMessage}
            onToggleSound={() => setSoundEnabled((prev) => !prev)}
            onClearError={() => setErrorMessage('')}
            onAcquireLock={handleAcquireLock}
            onReleaseLock={handleReleaseLock}
            onRedrawCard={handleRedrawCard}
            onPolishDraft={handlePolishDraft}
            onSubmitTurn={handleSubmitTurn}
            onTriggerAiTeammate={() => handleTriggerAiTurn('teammate')}
            onTriggerAiStandIn={() => handleTriggerAiTurn('stand_in')}
            onSkipTurn={handleSkipTurn}
            onKickParticipant={handleKickParticipant}
            onSwitchViewer={handleSwitchViewer}
            onDismissEndingSuggestion={handleDismissEndingSuggestion}
            onFinishStory={handleFinishStory}
          />
        )}

        {activeView === 'finale' && session && (
          <FinaleView
            session={session}
            isGenerating={isGeneratingFinale}
            errorMessage={finaleError}
            onRegenerateFinale={() => void generateFinaleReport(session)}
            onReturnToStage={() => setActiveView('stage')}
            onStartNewGame={() => setActiveView('setup')}
          />
        )}
      </div>
    </div>
  );
}
