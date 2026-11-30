/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { BossKeyOverlay } from './components/BossKeyOverlay';
import { EditorTabBar } from './components/EditorTabBar';
import { FinaleView } from './components/FinaleView';
import { IdeSidebar } from './components/IdeSidebar';
import { IdeStatusBar } from './components/IdeStatusBar';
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
  LlmTokenUsage,
  Participant,
  PendingResolution,
  SessionTokenUsage,
  StorySession,
  StoryTurn,
} from './types/story';

function accumulateSessionTokenUsage(
  prev: SessionTokenUsage | undefined,
  incoming: LlmTokenUsage | undefined
): SessionTokenUsage | undefined {
  if (!incoming || incoming.totalTokens <= 0) return prev;
  return {
    lastTotal: incoming.totalTokens,
    sessionTotal: (prev?.sessionTotal ?? 0) + incoming.totalTokens,
    lastPrompt: incoming.promptTokens,
    lastCompletion: incoming.completionTokens,
  };
}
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

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return target.isContentEditable;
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
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [isBossMode, setIsBossMode] = useState<boolean>(false);

  // Default strictly MUTED to avoid office accidents
  const [soundEnabled, setSoundEnabled] = useState<boolean>(false);

  const [onlineCount, setOnlineCount] = useState<number>(1);
  const [isJoiningRoom, setIsJoiningRoom] = useState<boolean>(false);
  const [joinRoomError, setJoinRoomError] = useState<string>('');
  const [isResolving, setIsResolving] = useState<boolean>(false);
  const [isPolishing, setIsPolishing] = useState<boolean>(false);
  const [isRedrawingCard, setIsRedrawingCard] = useState<boolean>(false);
  const [isGeneratingFinale, setIsGeneratingFinale] = useState<boolean>(false);
  const [pendingResolution, setPendingResolution] =
    useState<PendingResolution | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [finaleError, setFinaleError] = useState<string>('');

  const soundEnabledRef = useRef<boolean>(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  const isBossModeRef = useRef<boolean>(isBossMode);
  isBossModeRef.current = isBossMode;

  const lastEscTimeRef = useRef<number>(0);
  const roomVersionRef = useRef<number>(0);
  const registeredRoomsRef = useRef<Set<string>>(new Set());
  const syncQueueRef = useRef<Promise<unknown>>(Promise.resolve());
  const activeRoomCode = session?.roomCode ?? null;

  const enqueueSync = useCallback(<T,>(task: () => Promise<T>): Promise<T> => {
    const next = syncQueueRef.current.then(task, task);
    syncQueueRef.current = next.catch(() => {});
    return next;
  }, []);

  // Sync realistic document.title with active file / boss mode
  useEffect(() => {
    if (isBossMode) {
      document.title = 'app-core — NetworkSyncRepository.kt [Android Studio]';
      return;
    }
    if (activeView === 'finale') {
      document.title = 'app-core — AuditReport.md [Android Studio]';
    } else if (activeView === 'setup') {
      document.title = 'app-core — StorySession.kt [Android Studio]';
    } else {
      document.title = 'app-core — StorySession.kt [Android Studio]';
    }
  }, [activeView, isBossMode]);

  // Global Boss Key listener: Alt+B anywhere, OR rapid double-Esc when not editing text (and double-Esc while in Boss Mode)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && (e.key.toLowerCase() === 'b' || e.code === 'KeyB')) {
        e.preventDefault();
        setIsBossMode((prev) => !prev);
        return;
      }

      if (e.key === 'Escape') {
        if (!isBossModeRef.current && isEditableElement(e.target)) {
          lastEscTimeRef.current = 0;
          return;
        }
        const now = Date.now();
        if (now - lastEscTimeRef.current <= 420) {
          e.preventDefault();
          lastEscTimeRef.current = 0;
          setIsBossMode((prev) => !prev);
        } else {
          lastEscTimeRef.current = now;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    if (session) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
      } catch {
        // Ignore quota errors
      }
    }
  }, [session]);

  // Register room on server (once per room) & subscribe to real-time updates (Supabase Realtime or WS)
  useEffect(() => {
    if (!activeRoomCode || !session) return;

    if (!registeredRoomsRef.current.has(activeRoomCode)) {
      registeredRoomsRef.current.add(activeRoomCode);
      const initialSnapshot = session;
      void enqueueSync(() => createSyncedRoom(initialSnapshot))
        .then((res) => {
          roomVersionRef.current = Math.max(roomVersionRef.current, res.version);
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
        if (version <= roomVersionRef.current) return;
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
  }, [activeRoomCode, clientId, enqueueSync]);

  const commitAndSyncSession = useCallback(
    (nextSession: StorySession) => {
      setSession(nextSession);
      void enqueueSync(() =>
        pushSyncedRoomState(
          nextSession.roomCode,
          nextSession,
          roomVersionRef.current
        )
      )
        .then((res) => {
          roomVersionRef.current = Math.max(roomVersionRef.current, res.version);
        })
        .catch(() => {
          // Keep optimistic local update if transient network drop occurs
        });
    },
    [enqueueSync]
  );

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
    registeredRoomsRef.current.add(createdRoomCode);
    setSession(newSession);
    setRoomCode(generateRoomCode());
    setErrorMessage('');
    setFinaleError('');
    setActiveView('stage');

    void enqueueSync(() => createSyncedRoom(newSession))
      .then((res) => {
        roomVersionRef.current = Math.max(roomVersionRef.current, res.version);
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
    } catch (err: unknown) {
      setJoinRoomError(
        err instanceof Error ? err.message : '加入分支会话失败，请核对分支号。'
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
    const targetCode = session.roomCode;

    void enqueueSync(() => acquireSyncedTurnLock(targetCode, writer.id))
      .then((res) => {
        roomVersionRef.current = Math.max(roomVersionRef.current, res.version);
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
          err instanceof Error ? err.message : '当前回合已被其他成员锁定。'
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
    const targetCode = session.roomCode;

    void enqueueSync(() => releaseSyncedTurnLock(targetCode, actorId, isHost))
      .then((res) => {
        roomVersionRef.current = Math.max(roomVersionRef.current, res.version);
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
          err instanceof Error ? err.message : '无法释放当前锁。'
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
      preferType: 'keyword',
    })
      .then(({ card: aiCard, usage }) => {
        commitAndSyncSession({
          ...snapshot,
          activeCard: aiCard,
          usedCardIds: [...snapshot.usedCardIds, aiCard.id],
          tokenUsage: accumulateSessionTokenUsage(snapshot.tokenUsage, usage),
        });
      })
      .catch(() => {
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
      if (res.usage) {
        setSession((prev) =>
          prev
            ? {
                ...prev,
                tokenUsage: accumulateSessionTokenUsage(
                  prev.tokenUsage,
                  res.usage
                ),
              }
            : prev
        );
      }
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
      phase: 'evaluating',
      displayRoll: rollD20(),
    });

    let gmOutcome: DiceRollOutcome;
    try {
      gmOutcome = await requestGmResolve({
        session: activeSession,
        authorName: writer.name,
        playerText,
        conditionCard: activeSession.activeCard,
        roll,
        turnNumber: nextTurnNumber,
        strictCardMatched,
      });
    } catch (err: unknown) {
      setPendingResolution(null);
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'RuntimeEngine 结算失败，请稍后重试。'
      );
      return false;
    }

    // Layer 1: @RuntimeEngine comment
    setPendingResolution((prev) =>
      prev ? { ...prev, phase: 'comment', gmOutcome } : null
    );
    await sleep(220);

    // Layer 2: Baimiao scene expansion
    setPendingResolution((prev) =>
      prev ? { ...prev, phase: 'expansion' } : null
    );
    await sleep(260);

    // Layer 3: D20 roll below expansion
    setPendingResolution((prev) =>
      prev ? { ...prev, phase: 'rolling', displayRoll: rollD20() } : null
    );
    const decelerationSteps = [45, 55, 70, 90, 115, 145];
    for (let i = 0; i < decelerationSteps.length; i += 1) {
      const ratio = i / (decelerationSteps.length - 1);
      playDiceTick(soundEnabledRef.current, ratio);
      setPendingResolution((prev) =>
        prev ? { ...prev, displayRoll: rollD20() } : null
      );
      await sleep(decelerationSteps[i]);
    }

    setPendingResolution((prev) =>
      prev
        ? {
            ...prev,
            phase: 'dice_locked',
            displayRoll: gmOutcome.roll,
          }
        : null
    );
    playDiceRollSound(gmOutcome.tier, soundEnabledRef.current);
    await sleep(280);

    // Layer 4 (only on crit_fail 1~5): Sudden Event / Plot Twist
    const hasCritTwist =
      gmOutcome.tier === 'crit_fail' &&
      Boolean((gmOutcome.twist || gmOutcome.criticalTwist || '').trim());
    if (hasCritTwist) {
      setPendingResolution((prev) =>
        prev ? { ...prev, phase: 'twist' } : null
      );
      await sleep(300);
    }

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

    const recentPromptSet = new Set(
      [
        ...activeSession.turns.slice(-8).map((t) => t.conditionCard?.prompt ?? ''),
        activeSession.activeCard?.prompt ?? '',
      ]
        .map((p) => p.trim())
        .filter(Boolean)
    );

    let nextCard =
      gmOutcome.nextCard &&
      gmOutcome.nextCard.type === 'keyword' &&
      !recentPromptSet.has(gmOutcome.nextCard.prompt.trim())
        ? gmOutcome.nextCard
        : undefined;
    let nextUsedIds = activeSession.usedCardIds;
    if (nextCard) {
      nextUsedIds = [...activeSession.usedCardIds, nextCard.id];
    } else {
      const freshDeck = UNIVERSAL_CONDITION_CARD_DECK.filter(
        (c) => !recentPromptSet.has(c.prompt.trim())
      );
      const drawn = drawConditionCard(
        freshDeck.length > 0 ? freshDeck : UNIVERSAL_CONDITION_CARD_DECK,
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
      rollingSummary:
        gmOutcome.rollingSummary ?? activeSession.rollingSummary,
      rollingSummaryThroughTurn:
        typeof gmOutcome.rollingSummaryThroughTurn === 'number'
          ? gmOutcome.rollingSummaryThroughTurn
          : activeSession.rollingSummaryThroughTurn,
      tokenUsage: accumulateSessionTokenUsage(
        activeSession.tokenUsage,
        gmOutcome.usage
      ),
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
        ? `> Auto-Complete: 正在替「${writer.name}」自动补全本段…`
        : `> MockBot: 「${writer.name}」正在生成下一段提交…`;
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
      const { actionText, usage: teammateUsage } = await requestAiTeammateTurn({
        mode,
        session,
        participant: writer,
        conditionCard: session.activeCard,
      });
      if (!actionText.trim()) {
        throw new Error('Auto-Complete 未生成有效内容，请重试。');
      }
      const sessionWithTeammateUsage: StorySession = {
        ...session,
        tokenUsage: accumulateSessionTokenUsage(
          session.tokenUsage,
          teammateUsage
        ),
      };
      await resolveAndCommitTurn({
        activeSession: sessionWithTeammateUsage,
        writer,
        playerText: actionText.trim(),
        wasPolished: false,
        isAiStandIn: mode === 'stand_in',
      });
    } catch (err: unknown) {
      setPendingResolution(null);
      setErrorMessage(
        err instanceof Error ? err.message : 'Auto-Complete 执行失败，请重试。'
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
      setErrorMessage(result.reason || '无法移除该成员');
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

  const handleAddAiTeammateMidSession = (aiParticipant: Participant) => {
    if (!session) return;
    playSoftClick(soundEnabled);
    commitAndSyncSession({
      ...session,
      participants: [...session.participants, aiParticipant],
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
      const { usage: finaleUsage, ...pureReport } = report;
      const updated: StorySession = {
        ...targetSession,
        finale: pureReport,
        tokenUsage: accumulateSessionTokenUsage(
          targetSession.tokenUsage,
          finaleUsage
        ),
      };
      commitAndSyncSession(updated);
    } catch (err: unknown) {
      setFinaleError(
        err instanceof Error
          ? err.message
          : 'AuditReport.md 生成失败，请检查网络连接后重试。'
      );
    } finally {
      setIsGeneratingFinale(false);
    }
  };

  const handleFinishStory = () => {
    if (!session) return;
    playSoftClick(soundEnabled);
    setActiveView('finale');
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
  };

  const handleToolbarRunAutoComplete = () => {
    if (!session || activeView !== 'stage' || isResolving) return;
    const currentWriter = session.participants[session.currentTurnIndex];
    if (!currentWriter) return;
    if (currentWriter.kind === 'ai') {
      void handleTriggerAiTurn('teammate');
    } else {
      void handleTriggerAiTurn('stand_in');
    }
  };

  const activeCodeForBar = session?.roomCode ?? roomCode;
  const statusBranch = session ? `room/${session.roomCode}` : 'main';

  return (
    <div className="h-screen overflow-hidden flex flex-col bg-[#1E1F22] text-[#BCBEC4]">
      {/* Top 40px Android Studio Toolbar */}
      <TopBar
        activeView={activeView}
        roomCode={activeCodeForBar}
        hasActiveSession={Boolean(session)}
        sidebarCollapsed={sidebarCollapsed}
        soundEnabled={soundEnabled}
        isResolving={isResolving}
        canRunAutoComplete={activeView === 'stage' && Boolean(session)}
        onToggleSidebar={() => setSidebarCollapsed((c) => !c)}
        onNavigate={handleNavigate}
        onRunAutoComplete={handleToolbarRunAutoComplete}
        onExportQaReport={handleFinishStory}
        onToggleSound={() => setSoundEnabled((prev) => !prev)}
        onToggleBossKey={() => setIsBossMode((prev) => !prev)}
      />

      {/* Main Workspace: Collapsible Project Tree + Central Editor */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <IdeSidebar
          collapsed={sidebarCollapsed}
          session={session}
          onlineCount={onlineCount}
          isResolving={isResolving}
          onReleaseLock={handleReleaseLock}
          onSkipTurn={handleSkipTurn}
          onKickParticipant={handleKickParticipant}
          onSwitchViewer={handleSwitchViewer}
          onAddAiTeammate={handleAddAiTeammateMidSession}
        />

        <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
          <EditorTabBar
            activeView={activeView}
            hasActiveSession={Boolean(session)}
            hasFinale={Boolean(session?.finale)}
            onNavigate={handleNavigate}
          />

          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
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
                soundEnabled={soundEnabled}
                isResolving={isResolving}
                isPolishing={isPolishing}
                isRedrawingCard={isRedrawingCard}
                pendingResolution={pendingResolution}
                statusMessage={statusMessage}
                errorMessage={errorMessage}
                onClearError={() => setErrorMessage('')}
                onAcquireLock={handleAcquireLock}
                onReleaseLock={handleReleaseLock}
                onRedrawCard={handleRedrawCard}
                onPolishDraft={handlePolishDraft}
                onSubmitTurn={handleSubmitTurn}
                onTriggerAiTeammate={() => handleTriggerAiTurn('teammate')}
                onTriggerAiStandIn={() => handleTriggerAiTurn('stand_in')}
                onSkipTurn={handleSkipTurn}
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
      </div>

      {/* Bottom 22px IDE Status Bar */}
      <IdeStatusBar
        branchName={statusBranch}
        onlineCount={onlineCount}
        hasActiveSession={Boolean(session)}
        tokenUsage={session?.tokenUsage}
        onTriggerBossKey={() => setIsBossMode((prev) => !prev)}
      />

      {/* Instant Boss Key Camouflage Overlay (keeps underlying draft state mounted) */}
      <BossKeyOverlay
        visible={isBossMode}
        onExit={() => setIsBossMode(false)}
      />
    </div>
  );
}
