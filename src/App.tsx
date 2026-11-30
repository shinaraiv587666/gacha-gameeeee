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
  CONDITION_CARD_DECK,
  createSeedDemoSession,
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
  GenrePreset,
  Participant,
  PendingResolution,
  StorySession,
  StoryTurn,
} from './types/story';
import {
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

const STORAGE_KEY = 'dice_quill_session_v2';

function loadSavedSession(): StorySession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StorySession;
    if (
      parsed &&
      parsed.title &&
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
  const [roomCode] = useState<string>(() => generateRoomCode());
  const [initialJoinCode] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') ?? '').trim().toUpperCase();
  });

  const [session, setSession] = useState<StorySession | null>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      return createSeedDemoSession();
    }
    if (params.get('room')) {
      return null;
    }
    return loadSavedSession();
  });

  const [activeView, setActiveView] = useState<AppView>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') return 'stage';
    return 'setup';
  });

  const [onlineCount, setOnlineCount] = useState<number>(1);
  const [isJoiningRoom, setIsJoiningRoom] = useState<boolean>(false);
  const [joinRoomError, setJoinRoomError] = useState<string>('');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [isResolving, setIsResolving] = useState<boolean>(false);
  const [isPolishing, setIsPolishing] = useState<boolean>(false);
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

  // Register demo/restored room on server & subscribe to real-time updates (Supabase Realtime or WS)
  useEffect(() => {
    if (!activeRoomCode || !session) return;

    // Ensure room exists in the sync backend when loaded via autostart/local restore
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
          // Preserve each browser tab's own local viewer perspective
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
    genre: GenrePreset;
    title: string;
    prologue: string;
    participants: Participant[];
  }) => {
    playSoftClick(soundEnabled);
    const { card, nextUsedIds } = drawConditionCard(CONDITION_CARD_DECK, []);
    const host =
      config.participants.find((p) => p.isHost) ?? config.participants[0];

    const newSession: StorySession = {
      roomCode,
      title: config.title,
      genreId: config.genre.id,
      genreName: config.genre.name,
      toneGuide: config.genre.toneGuide,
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
    setErrorMessage('');
    setFinaleError('');
    setActiveView('stage');
    window.scrollTo({ top: 0, behavior: 'smooth' });

    void createSyncedRoom(newSession)
      .then((res) => {
        roomVersionRef.current = res.version;
      })
      .catch(() => {});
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

  const handleLoadDemo = () => {
    playSoftClick(soundEnabled);
    const demo = createSeedDemoSession();
    roomVersionRef.current = 0;
    setSession(demo);
    setErrorMessage('');
    setFinaleError('');
    setActiveView('stage');
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
    if (!session) return;
    const { card, nextUsedIds } = drawConditionCard(
      CONDITION_CARD_DECK,
      session.usedCardIds
    );
    commitAndSyncSession({
      ...session,
      activeCard: card,
      usedCardIds: nextUsedIds,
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
        genreName: session.genreName,
        toneGuide: session.toneGuide,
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
    const { card: nextCard, nextUsedIds } = drawConditionCard(
      CONDITION_CARD_DECK,
      activeSession.usedCardIds
    );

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
      CONDITION_CARD_DECK,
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
      handleLoadDemo();
    } else if (activeView === 'stage') {
      handleFinishStory();
    } else {
      setActiveView('setup');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const primaryLabel =
    activeView === 'setup'
      ? '试玩范例局'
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
            : 'flex-1'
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
            onLoadDemo={handleLoadDemo}
          />
        )}

        {activeView === 'stage' && session && (
          <PlayStage
            session={session}
            onlineCount={onlineCount}
            soundEnabled={soundEnabled}
            isResolving={isResolving}
            isPolishing={isPolishing}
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

      {!isStageView && (
        <footer className="border-t border-white/[0.08] mt-16 py-6">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#6F7788]">
            <span>骰笔奇谭 · 高自由度 AI 轻跑团小说接龙</span>
            <span>OpenAI 兼容服务端主持 · 多人实时房间锁坑 · D20 反转冲击</span>
          </div>
        </footer>
      )}
    </div>
  );
}
