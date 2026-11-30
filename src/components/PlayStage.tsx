import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Dices,
  Lock,
  Radio,
  RefreshCw,
  RotateCcw,
  Send,
  SkipForward,
  Sparkles,
  Ticket,
  Trophy,
  Unlock,
  UserMinus,
  Users,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from 'lucide-react';
import {
  computeSessionStats,
  countCharacters,
  validateConditionCard,
} from '../game/engine';
import type {
  DiceRollOutcome,
  Participant,
  PendingResolution,
  StorySession,
} from '../types/story';
import { playCardFlip, playCardLightUp } from '../utils/sound';

interface PlayStageProps {
  session: StorySession;
  onlineCount: number;
  soundEnabled: boolean;
  isResolving: boolean;
  isPolishing: boolean;
  isRedrawingCard?: boolean;
  pendingResolution: PendingResolution | null;
  critFailPulseId: number;
  statusMessage: string;
  errorMessage: string;
  onToggleSound: () => void;
  onClearError: () => void;
  onAcquireLock: () => void;
  onReleaseLock: () => void;
  onRedrawCard: () => void;
  onPolishDraft: (
    draft: string
  ) => Promise<{ polishedText: string; editNote: string } | null>;
  onSubmitTurn: (text: string, wasPolished: boolean) => Promise<boolean>;
  onTriggerAiTeammate: () => Promise<void>;
  onTriggerAiStandIn: () => Promise<void>;
  onSkipTurn: () => void;
  onKickParticipant: (participantId: string) => void;
  onSwitchViewer: (viewerId: string) => void;
  onDismissEndingSuggestion: () => void;
  onFinishStory: () => void;
}

function getAvatarGlyph(name: string): string {
  const trimmed = name.trim();
  return trimmed ? trimmed.slice(0, 1) : '笔';
}

function FateJudgmentStrip({
  roll,
  tier,
  tierLabel,
  cardIntegrated,
  isRolling,
  animateStamp,
}: {
  roll: number;
  tier?: DiceRollOutcome['tier'];
  tierLabel?: string;
  cardIntegrated?: boolean;
  isRolling?: boolean;
  animateStamp?: boolean;
}) {
  const isCritSuccess = !isRolling && tier === 'crit_success';
  const isSuccess = !isRolling && tier === 'success';
  const isPartial = !isRolling && tier === 'partial';
  const isCritFail = !isRolling && tier === 'crit_fail';

  const containerStyle = isRolling
    ? 'border-white/[0.14] bg-[#161A24] text-[#E6E8EE]'
    : isCritSuccess
    ? 'border-amber-400/55 bg-amber-500/[0.11] text-amber-200 shadow-[0_0_24px_rgba(245,158,11,0.16)]'
    : isSuccess
    ? 'border-emerald-400/35 bg-emerald-500/[0.08] text-emerald-200'
    : isPartial
    ? 'border-yellow-400/40 bg-yellow-500/[0.09] text-yellow-200 -rotate-[0.8deg]'
    : 'border-rose-500/60 bg-rose-500/[0.13] text-rose-200 shadow-[0_0_24px_rgba(225,29,72,0.18)]';

  const dieBadgeStyle = isRolling
    ? 'bg-white/[0.08] text-amber-300 border-white/[0.16]'
    : isCritSuccess
    ? 'bg-amber-400 text-[#0F1115] border-amber-300'
    : isSuccess
    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/45'
    : isPartial
    ? 'bg-yellow-500/20 text-yellow-300 border-yellow-400/45'
    : 'bg-rose-600 text-white border-rose-400';

  return (
    <div className="flex justify-center py-0.5">
      <div
        data-testid="fate-strip"
        className={`relative inline-flex flex-wrap items-center justify-center gap-2.5 px-3.5 py-2 rounded-xl border transition-all ${containerStyle}`}
      >
        {/* Amber Gold Sparkle Particles for 18-20 Crit Success */}
        {isCritSuccess && (
          <>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -top-1.5 -left-1.5 text-amber-300 text-xs animate-gold-sparkle"
            >
              ✦
            </span>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-1.5 -right-1.5 text-amber-300 text-xs animate-gold-sparkle"
              style={{ animationDelay: '0.45s' }}
            >
              ✦
            </span>
          </>
        )}

        {/* D20 Icon + Number */}
        <div
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-mono tabular-nums ${dieBadgeStyle}`}
        >
          <Dices
            className={`w-3.5 h-3.5 shrink-0 ${
              isRolling ? 'animate-dice-wobble' : ''
            }`}
          />
          <span className="text-[11px] opacity-80">D20</span>
          <span className="text-sm font-bold min-w-[1.4ch] text-center">
            {roll}
          </span>
        </div>

        {/* Tier Label */}
        <span className="text-xs font-semibold tracking-wide">
          {isRolling ? '命运骰子减速定格中…' : tierLabel}
        </span>

        {/* Condition Card Verdict (Strict Green vs Red) */}
        {!isRolling && typeof cardIntegrated === 'boolean' && (
          <>
            <span aria-hidden="true" className="text-white/20">
              |
            </span>
            {cardIntegrated ? (
              <span
                data-testid="card-status-matched"
                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400"
              >
                <Check className="w-3.5 h-3.5" />
                已自然融入
              </span>
            ) : (
              <span
                data-testid="card-status-missed"
                className="inline-flex items-center gap-1 text-xs font-semibold text-rose-400"
              >
                <X className="w-3.5 h-3.5" />
                未触发词卡
              </span>
            )}
          </>
        )}

        {/* Heavy Tilted Red Bold-Bordered Stamp for 1-5 Critical Fail */}
        {isCritFail && (
          <span
            data-testid="crit-fail-stamp"
            className={`ml-1 inline-block px-2 py-0.5 border-2 border-rose-500 text-rose-400 bg-rose-950/85 font-editorial font-black text-xs tracking-widest uppercase rounded-xs select-none -rotate-[8deg] ${
              animateStamp ? 'animate-stamp-slam' : ''
            }`}
          >
            大失败
          </span>
        )}
      </div>
    </div>
  );
}

export function PlayStage({
  session,
  onlineCount,
  soundEnabled,
  isResolving,
  isPolishing,
  isRedrawingCard = false,
  pendingResolution,
  critFailPulseId,
  statusMessage,
  errorMessage,
  onToggleSound,
  onClearError,
  onAcquireLock,
  onReleaseLock,
  onRedrawCard,
  onPolishDraft,
  onSubmitTurn,
  onTriggerAiTeammate,
  onTriggerAiStandIn,
  onSkipTurn,
  onKickParticipant,
  onSwitchViewer,
  onDismissEndingSuggestion,
  onFinishStory,
}: PlayStageProps) {
  const [draft, setDraft] = useState<string>('');
  const [previousDraft, setPreviousDraft] = useState<string | null>(null);
  const [polishNote, setPolishNote] = useState<string>('');
  const [wasPolished, setWasPolished] = useState<boolean>(false);
  const [localError, setLocalError] = useState<string>('');
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(false);
  const [isFlippingCard, setIsFlippingCard] = useState<boolean>(false);
  const [isShaking, setIsShaking] = useState<boolean>(false);
  const [showVignette, setShowVignette] = useState<boolean>(false);

  const streamRef = useRef<HTMLDivElement | null>(null);
  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const prevCardMatchedRef = useRef<boolean>(false);
  const prevCritPulseRef = useRef<number>(critFailPulseId);

  const currentWriter: Participant =
    session.participants[session.currentTurnIndex] ?? session.participants[0];
  const host =
    session.participants.find((p) => p.isHost) ?? session.participants[0];
  const activeViewer =
    session.participants.find((p) => p.id === session.activeViewerId) ?? null;
  const isSpectatorMode = session.activeViewerId === 'spectator';
  const isViewerHost = activeViewer?.isHost === true;
  const isCurrentWritersView =
    !isSpectatorMode &&
    currentWriter.kind === 'human' &&
    activeViewer?.id === currentWriter.id;

  const participantMap = new Map<string, Participant>();
  for (const p of session.participants) {
    participantMap.set(p.id, p);
  }

  const stats = computeSessionStats(session.prologue, session.turns);
  const draftCharCount = countCharacters(draft);
  const cardMatchedLocally = validateConditionCard(draft, session.activeCard);

  // Live typing light-up chime when condition card transitions false -> true
  useEffect(() => {
    if (cardMatchedLocally && !prevCardMatchedRef.current && draft.trim().length > 0) {
      playCardLightUp(soundEnabled);
    }
    prevCardMatchedRef.current = cardMatchedLocally;
  }, [cardMatchedLocally, draft, soundEnabled]);

  // Reset match tracker when active card changes
  useEffect(() => {
    prevCardMatchedRef.current = validateConditionCard(draft, session.activeCard);
  }, [session.activeCard.id]);

  // Trigger 300ms horizontal shake + dark-red vignette flash on 1-5 Critical Fail lock-in
  useEffect(() => {
    if (critFailPulseId > prevCritPulseRef.current) {
      prevCritPulseRef.current = critFailPulseId;
      setIsShaking(true);
      setShowVignette(true);
      const shakeTimer = window.setTimeout(() => setIsShaking(false), 350);
      const vignetteTimer = window.setTimeout(() => setShowVignette(false), 680);
      return () => {
        window.clearTimeout(shakeTimer);
        window.clearTimeout(vignetteTimer);
      };
    }
  }, [critFailPulseId]);

  // Auto-scroll smoothly to bottom whenever turns, pending phase, or active event updates
  useEffect(() => {
    const el = streamRef.current;
    if (!el) return;
    requestAnimationFrame(() => {
      feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    });
  }, [
    session.turns.length,
    pendingResolution?.phase,
    pendingResolution?.id,
    session.activeCard.id,
    isResolving,
  ]);

  // Close drawer on Escape
  useEffect(() => {
    if (!isDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isDrawerOpen]);

  const handleCopyCode = () => {
    const shareUrl = `${window.location.origin}/?room=${session.roomCode}`;
    navigator.clipboard
      ?.writeText(`来《骰笔奇谭》联机写小说！房间号：${session.roomCode}，链接：${shareUrl}`)
      .catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1600);
  };

  const handleRedrawWithFlip = () => {
    if (isResolving || isFlippingCard) return;
    playCardFlip(soundEnabled);
    setIsFlippingCard(true);
    window.setTimeout(() => {
      onRedrawCard();
    }, 180);
    window.setTimeout(() => {
      setIsFlippingCard(false);
    }, 450);
  };

  const handlePolishClick = async () => {
    if (!draft.trim()) {
      setLocalError('请先输入想润色的对话或行动内容。');
      return;
    }
    setLocalError('');
    onClearError();
    const original = draft;
    const res = await onPolishDraft(draft);
    if (res) {
      setPreviousDraft(original);
      setDraft(res.polishedText);
      setPolishNote(res.editNote);
      setWasPolished(true);
    }
  };

  const handleUndoPolish = () => {
    if (previousDraft !== null) {
      setDraft(previousDraft);
      setPreviousDraft(null);
      setPolishNote('');
      setWasPolished(false);
    }
  };

  const handleSubmit = async () => {
    if (!draft.trim()) {
      setLocalError('请先写下你的角色行动或台词，哪怕只有一句话也可以。');
      return;
    }
    setLocalError('');
    onClearError();
    const textToSubmit = draft.trim();
    const polishedFlag = wasPolished;
    setDraft('');
    setPreviousDraft(null);
    setPolishNote('');
    setWasPolished(false);
    const ok = await onSubmitTurn(textToSubmit, polishedFlag);
    if (!ok) {
      // Restore draft if API call failed so user doesn't lose text
      setDraft(textToSubmit);
      setWasPolished(polishedFlag);
    }
  };

  const handleInsertKeywordHint = () => {
    if (session.activeCard.type === 'keyword') {
      setDraft((prev) =>
        prev ? `${prev}${session.activeCard.prompt}` : session.activeCard.prompt
      );
    }
  };

  const combinedError = localError || errorMessage;

  return (
    <main
      className={`flex-1 min-h-0 flex flex-col overflow-hidden bg-[#0F1115] relative ${
        isShaking ? 'animate-screen-shake' : ''
      }`}
    >
      {/* Transient Dark-Red Edge Vignette Flash on 1-5 Critical Fail */}
      {showVignette && (
        <div
          aria-hidden="true"
          data-testid="crit-fail-vignette"
          className="pointer-events-none fixed inset-0 z-40 animate-vignette-flash"
          style={{
            boxShadow: 'inset 0 0 130px 42px rgba(225, 29, 72, 0.55)',
          }}
        />
      )}

      {/* Compact Noir Stage Sub-Header (Centered max-w-[780px]) */}
      <div className="shrink-0 border-b border-white/[0.07] bg-[#0F1115]/95">
        <div className="max-w-[780px] mx-auto w-full px-3.5 sm:px-5 py-2.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-editorial text-base sm:text-lg font-bold text-[#F3F4F6] truncate">
              《{session.title}》
            </h1>
            <div className="flex items-center gap-2 text-[11px] text-[#8E96A6] mt-0.5">
              <span className="truncate">{session.genreName}</span>
              <span aria-hidden="true" className="text-white/20">
                ·
              </span>
              <span className="font-mono tabular-nums shrink-0">
                房号 {session.roomCode}
              </span>
              {onlineCount > 1 && (
                <>
                  <span aria-hidden="true" className="text-white/20">
                    ·
                  </span>
                  <span
                    data-testid="online-count"
                    className="text-emerald-400 tabular-nums shrink-0"
                  >
                    在线 {onlineCount} 人
                  </span>
                </>
              )}
              <span aria-hidden="true" className="hidden sm:inline text-white/20">
                ·
              </span>
              <span className="hidden sm:inline tabular-nums shrink-0">
                {stats.turnCount} 回合 · {stats.totalWords} 字
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleSound}
              aria-label={soundEnabled ? '关闭音效' : '开启音效'}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#C5CBD6] bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.1] rounded-lg whitespace-nowrap cursor-pointer transition-colors"
            >
              {soundEnabled ? (
                <>
                  <Volume2 className="w-3.5 h-3.5 text-amber-400" />
                  <span className="hidden sm:inline">音效开</span>
                </>
              ) : (
                <>
                  <VolumeX className="w-3.5 h-3.5 text-[#6F7788]" />
                  <span className="hidden sm:inline">已静音</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="drawer-toggle"
              aria-expanded={isDrawerOpen}
              onClick={() => setIsDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#F3F4F6] bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] rounded-lg whitespace-nowrap cursor-pointer transition-colors"
            >
              <Users className="w-3.5 h-3.5 text-amber-400" />
              <span>成员与手账</span>
              <span className="font-mono text-[11px] text-[#98A0B0]">
                ({session.participants.length})
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* ONLY Scrollable Area: Centered Single-Column Story Dialogue Stream */}
      <div
        ref={streamRef}
        aria-label="接龙故事流"
        data-testid="story-stream"
        className="flex-1 min-h-0 overflow-y-auto noir-scroll"
      >
        <div className="max-w-[780px] mx-auto w-full px-3.5 sm:px-5 py-5 sm:py-6 space-y-7">
          {/* Prologue Card */}
          <div className="bg-[#151821] border border-white/[0.08] rounded-xl px-5 py-4 space-y-2">
            <div className="flex items-center justify-between text-[11px] text-[#8E96A6]">
              <span className="font-semibold tracking-wider text-amber-400/95">
                序章 · 故事开篇
              </span>
              <span>{session.genreName}</span>
            </div>
            <p className="font-editorial text-[15px] leading-[1.9] text-[#E6E8EE] whitespace-pre-wrap">
              {session.prologue}
            </p>
          </div>

          {/* Committed Story Turns */}
          {session.turns.map((turn) => {
            const isOwnBubble =
              !isSpectatorMode && activeViewer?.id === turn.authorId;
            const authorParticipant = participantMap.get(turn.authorId);
            const avatarBg =
              authorParticipant?.accentHex ??
              (turn.authorKind === 'ai' ? '#10B981' : '#E53E3E');
            const isCritFail = turn.gmOutcome.tier === 'crit_fail';
            const isCritSuccess = turn.gmOutcome.tier === 'crit_success';
            const isEventCard = turn.conditionCard.type === 'event';

            return (
              <div
                key={turn.id}
                data-testid="story-turn"
                className="space-y-4"
              >
                {/* Turn Condition Notice: Full-Width Alert Bar for Event Cards, Compact Divider for Keyword Cards */}
                {isEventCard ? (
                  <div
                    data-testid="event-broadcast-bar"
                    className="w-full rounded-xl border border-amber-500/35 bg-gradient-to-r from-amber-500/[0.12] via-[#1B1917] to-amber-500/[0.06] px-4 py-2.5 flex items-center gap-3"
                  >
                    <Radio className="w-4 h-4 text-amber-400 shrink-0" />
                    <div className="min-w-0 flex-1 text-xs">
                      <span className="font-mono text-[11px] text-amber-400/90 mr-2">
                        第 {turn.turnNumber} 回合 · 突发环境事件
                      </span>
                      <span className="text-[#F3F4F6] font-medium">
                        {turn.conditionCard.prompt}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-3 text-[11px] text-[#7D8596]">
                    <div className="h-px flex-1 bg-white/[0.07]" />
                    <span className="font-mono tabular-nums">
                      第 {turn.turnNumber} 回合 · 词卡「{turn.conditionCard.prompt}」
                    </span>
                    <div className="h-px flex-1 bg-white/[0.07]" />
                  </div>
                )}

                {/* Adaptive-Width Player / AI Teammate Bubble (w-fit) */}
                <div
                  data-testid={isOwnBubble ? 'bubble-self' : 'bubble-other'}
                  className={`flex items-start gap-3 ${
                    isOwnBubble ? 'flex-row-reverse' : 'flex-row'
                  }`}
                >
                  <div
                    aria-hidden="true"
                    style={{ backgroundColor: avatarBg }}
                    className="w-8 h-8 rounded-lg flex items-center justify-center font-editorial font-bold text-xs text-white shrink-0 mt-0.5 select-none shadow-sm"
                  >
                    {getAvatarGlyph(turn.authorName)}
                  </div>

                  <div
                    className={`min-w-0 max-w-[82%] space-y-1.5 flex flex-col ${
                      isOwnBubble ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div
                      className={`flex flex-wrap items-center gap-1.5 text-[11px] text-[#8E96A6] ${
                        isOwnBubble ? 'justify-end' : 'justify-start'
                      }`}
                    >
                      <span
                        className={`font-semibold ${
                          isOwnBubble ? 'text-amber-300' : 'text-[#E6E8EE]'
                        }`}
                      >
                        {turn.authorName}
                      </span>
                      <span aria-hidden="true" className="text-white/20">
                        ·
                      </span>
                      <span>
                        {turn.isAiStandIn
                          ? 'AI 续写补位'
                          : turn.authorKind === 'ai'
                          ? `${turn.authorPersona}`
                          : isOwnBubble
                          ? '我'
                          : '真人玩家'}
                      </span>
                      {turn.wasPolished && (
                        <>
                          <span aria-hidden="true" className="text-white/20">
                            ·
                          </span>
                          <span className="text-emerald-400/90">已润色</span>
                        </>
                      )}
                      <span aria-hidden="true" className="text-white/20">
                        ·
                      </span>
                      <span className="font-mono tabular-nums">
                        {countCharacters(turn.playerText)} 字
                      </span>
                    </div>

                    <div
                      data-testid="player-bubble-body"
                      className={`w-fit max-w-full px-4 py-2.5 text-[15px] font-editorial leading-[1.8] text-[#F3F4F6] whitespace-pre-wrap break-words border ${
                        isOwnBubble
                          ? 'bg-[#212735] border-white/[0.13] rounded-2xl rounded-tr-xs'
                          : 'bg-[#171B24] border-white/[0.08] rounded-2xl rounded-tl-xs'
                      }`}
                    >
                      {turn.playerText}
                    </div>
                  </div>
                </div>

                {/* Centered Compact Fate Judgment Strip (D20 + 4-Tier Visual + Strict Card Verdict) */}
                <FateJudgmentStrip
                  roll={turn.gmOutcome.roll}
                  tier={turn.gmOutcome.tier}
                  tierLabel={turn.gmOutcome.tierLabel}
                  cardIntegrated={turn.gmOutcome.cardIntegrated}
                />

                {/* Cinematic Screenplay / Narrator Block for AI GM */}
                <div
                  data-testid="gm-narration-block"
                  className={`rounded-xl border px-4 sm:px-5 py-3.5 space-y-2 ${
                    isCritFail
                      ? 'bg-[#171419] border-white/[0.08] border-l-2 border-l-rose-500/80'
                      : isCritSuccess
                      ? 'bg-[#17191E] border-amber-400/20 border-l-2 border-l-amber-400'
                      : 'bg-[#14171F] border-white/[0.07] border-l-2 border-l-white/25'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="font-semibold tracking-wider text-[#98A0B0]">
                      AI 主持旁白
                    </span>
                    <span aria-hidden="true" className="text-white/20">
                      ·
                    </span>
                    <span
                      className={
                        turn.gmOutcome.cardIntegrated
                          ? 'text-[#98A0B0]'
                          : 'text-rose-400 font-medium'
                      }
                    >
                      {turn.gmOutcome.cardFeedback}
                    </span>
                  </div>
                  <p className="font-editorial text-[15px] leading-[1.88] text-[#E6E8EE] whitespace-pre-wrap">
                    {turn.gmOutcome.gmContinuation}
                  </p>
                </div>

                {/* Critical Fail (1-5) Exclusive Full-Width Crimson Gradient Warning Card */}
                {turn.gmOutcome.criticalTwist && (
                  <div
                    data-testid="crit-fail-twist-card"
                    className="w-full rounded-xl overflow-hidden border border-rose-500/45 bg-gradient-to-b from-rose-950/75 via-[#1C1216] to-[#141115] shadow-[0_8px_30px_rgba(225,29,72,0.12)]"
                  >
                    <div
                      aria-hidden="true"
                      className="h-1 w-full bg-gradient-to-r from-rose-600 via-red-500 to-rose-600"
                    />
                    <div className="px-4 sm:px-5 py-3.5 space-y-2">
                      <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-rose-400">
                        <span>⚠️ 命运急转直下 · 大失败离谱反转</span>
                        <div className="h-px flex-1 bg-rose-500/25" />
                      </div>
                      <p className="font-editorial text-[15px] leading-[1.88] text-rose-50/95 whitespace-pre-wrap">
                        {turn.gmOutcome.criticalTwist}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {/* Live Pending Resolution (Immediate Bubble + 1.2s Decelerating D20 + 0.4s Pause + Reveal) */}
          {pendingResolution && (
            <div
              data-testid="pending-resolution"
              aria-live="polite"
              className="space-y-4 animate-fade-rise"
            >
              {pendingResolution.phase === 'generating' ? (
                <div className="flex justify-center">
                  <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-xl bg-[#161A24] border border-white/[0.1] text-xs text-[#C5CBD6]">
                    <Dices className="w-4 h-4 text-amber-400 animate-dice-wobble" />
                    <span>{statusMessage || 'AI 队友正在构思本回合行动…'}</span>
                  </div>
                </div>
              ) : (
                <>
                  {/* Submitted Player Bubble Shown Immediately */}
                  <div
                    className={`flex items-start gap-3 ${
                      !isSpectatorMode &&
                      activeViewer?.id === pendingResolution.authorId
                        ? 'flex-row-reverse'
                        : 'flex-row'
                    }`}
                  >
                    <div
                      aria-hidden="true"
                      style={{
                        backgroundColor:
                          participantMap.get(pendingResolution.authorId)
                            ?.accentHex ?? '#E53E3E',
                      }}
                      className="w-8 h-8 rounded-lg flex items-center justify-center font-editorial font-bold text-xs text-white shrink-0 mt-0.5"
                    >
                      {getAvatarGlyph(pendingResolution.authorName)}
                    </div>
                    <div
                      className={`min-w-0 max-w-[82%] space-y-1.5 flex flex-col ${
                        !isSpectatorMode &&
                        activeViewer?.id === pendingResolution.authorId
                          ? 'items-end'
                          : 'items-start'
                      }`}
                    >
                      <div className="text-[11px] text-[#8E96A6]">
                        <span className="font-semibold text-amber-300">
                          {pendingResolution.authorName}
                        </span>
                        <span className="mx-1.5 text-white/20">·</span>
                        <span>第 {pendingResolution.turnNumber} 回合</span>
                      </div>
                      <div className="w-fit max-w-full px-4 py-2.5 text-[15px] font-editorial leading-[1.8] text-[#F3F4F6] whitespace-pre-wrap break-words bg-[#212735] border border-white/[0.13] rounded-2xl rounded-tr-xs">
                        {pendingResolution.playerText}
                      </div>
                    </div>
                  </div>

                  {/* Live Centered Fate Judgment Strip */}
                  <FateJudgmentStrip
                    roll={pendingResolution.displayRoll}
                    tier={pendingResolution.gmOutcome?.tier}
                    tierLabel={pendingResolution.gmOutcome?.tierLabel}
                    cardIntegrated={pendingResolution.gmOutcome?.cardIntegrated}
                    isRolling={pendingResolution.phase === 'rolling'}
                    animateStamp={
                      pendingResolution.phase === 'locked' ||
                      pendingResolution.phase === 'revealing'
                    }
                  />

                  {/* Progressive Reveal of GM Narration after 0.4s lock pause */}
                  {pendingResolution.phase === 'revealing' &&
                    pendingResolution.gmOutcome && (
                      <div className="space-y-4 animate-fade-rise">
                        <div className="rounded-xl border border-white/[0.08] border-l-2 border-l-amber-400/70 bg-[#14171F] px-4 sm:px-5 py-3.5 space-y-2">
                          <div className="text-[11px] text-[#98A0B0]">
                            <span className="font-semibold">AI 主持旁白</span>
                            <span className="mx-1.5 text-white/20">·</span>
                            <span
                              className={
                                pendingResolution.gmOutcome.cardIntegrated
                                  ? 'text-[#98A0B0]'
                                  : 'text-rose-400 font-medium'
                              }
                            >
                              {pendingResolution.gmOutcome.cardFeedback}
                            </span>
                          </div>
                          <p className="font-editorial text-[15px] leading-[1.88] text-[#E6E8EE] whitespace-pre-wrap">
                            {pendingResolution.gmOutcome.gmContinuation}
                          </p>
                        </div>

                        {pendingResolution.gmOutcome.criticalTwist && (
                          <div className="w-full rounded-xl overflow-hidden border border-rose-500/45 bg-gradient-to-b from-rose-950/75 via-[#1C1216] to-[#141115]">
                            <div className="h-1 w-full bg-gradient-to-r from-rose-600 via-red-500 to-rose-600" />
                            <div className="px-4 sm:px-5 py-3.5 space-y-2">
                              <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-rose-400">
                                <span>⚠️ 命运急转直下 · 大失败离谱反转</span>
                                <div className="h-px flex-1 bg-rose-500/25" />
                              </div>
                              <p className="font-editorial text-[15px] leading-[1.88] text-rose-50/95 whitespace-pre-wrap">
                                {pendingResolution.gmOutcome.criticalTwist}
                              </p>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                </>
              )}
            </div>
          )}

          {/* Live Sudden Environment Event Slide-In Banner for Current Active Turn */}
          {!pendingResolution && session.activeCard.type === 'event' && (
            <div
              key={session.activeCard.id}
              data-testid="active-event-banner"
              className="w-full rounded-xl border border-amber-500/45 bg-gradient-to-r from-amber-500/[0.15] via-[#1C1915] to-rose-500/[0.08] px-4 py-3 flex items-start gap-3 animate-slide-in-banner"
            >
              <Radio className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="text-[11px] font-semibold tracking-wider text-amber-400">
                  突发环境事件空投 · 第 {session.turns.length + 1} 回合
                </p>
                <p className="font-editorial text-sm text-[#F3F4F6] leading-relaxed">
                  {session.activeCard.prompt}
                </p>
              </div>
            </div>
          )}

          {/* AI GM Ending Suggestion Banner */}
          {session.endingSuggested.active &&
            !session.endingSuggested.dismissed && (
              <div className="bg-[#18151D] border border-amber-400/40 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-amber-400">
                    AI 主持人提议收官
                  </p>
                  <p className="text-xs sm:text-sm text-[#E6E8EE]">
                    {session.endingSuggested.reason ||
                      '剧情已经抵达绝佳高潮，现在收官即可开启离谱颁奖礼。'}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={onDismissEndingSuggestion}
                    className="px-3 py-1.5 text-xs font-medium text-[#C5CBD6] bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.12] rounded-md whitespace-nowrap cursor-pointer"
                  >
                    继续接龙
                  </button>
                  <button
                    type="button"
                    onClick={onFinishStory}
                    className="px-3.5 py-1.5 text-xs font-semibold text-[#0F1115] bg-amber-400 hover:bg-amber-300 rounded-md whitespace-nowrap cursor-pointer"
                  >
                    接受提议并颁奖
                  </button>
                </div>
              </div>
            )}

          <div ref={feedEndRef} className="h-2" />
        </div>
      </div>

      {/* Compact Docked Bottom Composer (Centered max-w-[780px], Floating Physical Ticket Card Above Input) */}
      <div
        aria-label="执笔控制台"
        className="shrink-0 border-t border-white/[0.08] bg-[#12151C]/98 backdrop-blur-md"
      >
        <div className="max-w-[780px] mx-auto w-full px-3.5 sm:px-5 pt-2.5 pb-3 space-y-2.5">
          {/* Floating Physical Ticket-Stub Condition Card Capsule */}
          <div className="flex items-center justify-between gap-2">
            <div
              data-testid="condition-ticket-card"
              data-matched={cardMatchedLocally ? 'true' : 'false'}
              className={`relative flex-1 min-w-0 flex items-center justify-between gap-2.5 px-3.5 py-2 rounded-lg border transition-all duration-300 ${
                isFlippingCard ? 'animate-card-flip' : ''
              } ${
                cardMatchedLocally
                  ? 'border-emerald-400/65 bg-emerald-500/[0.12] shadow-[0_0_20px_rgba(16,185,129,0.18)]'
                  : session.activeCard.type === 'event'
                  ? 'border-amber-500/40 bg-amber-500/[0.08]'
                  : 'border-white/[0.12] bg-[#181C26]'
              }`}
            >
              {/* Ticket Stub Side Notches */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -left-1.5 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-[#12151C] border-r border-white/[0.12]"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -right-1.5 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-[#12151C] border-l border-white/[0.12]"
              />

              <div className="min-w-0 flex items-center gap-2.5">
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-semibold shrink-0 pr-2.5 border-r border-dashed ${
                    cardMatchedLocally
                      ? 'text-emerald-300 border-emerald-400/40'
                      : 'text-amber-400 border-white/[0.15]'
                  }`}
                >
                  <Ticket className="w-3.5 h-3.5" />
                  {session.activeCard.label}
                </span>

                <span className="font-editorial text-xs sm:text-sm font-bold text-[#F3F4F6] truncate">
                  「{session.activeCard.prompt}」
                </span>

                {currentWriter.kind === 'human' &&
                  session.isTurnLocked &&
                  draft.trim().length > 0 && (
                    <span
                      data-testid="live-card-status"
                      className={`hidden sm:inline-flex items-center gap-1 text-[11px] font-medium shrink-0 ${
                        cardMatchedLocally
                          ? 'text-emerald-400'
                          : 'text-rose-400/90'
                      }`}
                    >
                      {cardMatchedLocally ? (
                        <>
                          <Check className="w-3 h-3" />
                          已自然融入
                        </>
                      ) : (
                        '未触发词卡'
                      )}
                    </span>
                  )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {session.activeCard.type === 'keyword' &&
                  session.isTurnLocked &&
                  isCurrentWritersView && (
                    <button
                      type="button"
                      onClick={handleInsertKeywordHint}
                      disabled={isResolving}
                      className="px-2 py-0.5 text-[11px] font-medium text-[#E6E8EE] bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] rounded whitespace-nowrap cursor-pointer disabled:opacity-40"
                    >
                      插入
                    </button>
                  )}
                {(isCurrentWritersView || isViewerHost) && (
                  <button
                    type="button"
                    data-testid="redraw-card-btn"
                    onClick={handleRedrawWithFlip}
                    disabled={isResolving || isFlippingCard || isRedrawingCard}
                    className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-[#C5CBD6] bg-white/[0.05] hover:bg-white/[0.11] border border-white/[0.12] rounded whitespace-nowrap cursor-pointer disabled:opacity-40"
                  >
                    <RefreshCw
                      className={`w-3 h-3 ${
                        isFlippingCard || isRedrawingCard ? 'animate-spin' : ''
                      }`}
                    />
                    {isRedrawingCard ? '生成中…' : 'AI 换卡'}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Inline Error Alert */}
          {combinedError && (
            <div
              role="alert"
              className="rounded-lg bg-rose-950/70 border border-rose-500/40 px-3 py-1.5 text-xs text-rose-200 flex items-center justify-between gap-3"
            >
              <span>{combinedError}</span>
              <button
                type="button"
                onClick={() => {
                  setLocalError('');
                  onClearError();
                }}
                className="font-medium underline whitespace-nowrap cursor-pointer text-rose-300"
              >
                关闭
              </button>
            </div>
          )}

          {/* Turn Controls Based on Active Writer & Lock State */}
          {currentWriter.kind === 'ai' ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 py-0.5">
              <div className="flex items-center gap-2 text-xs sm:text-sm text-[#98A0B0] min-w-0">
                <span className="font-mono text-[11px] text-[#6F7788] shrink-0">
                  第 {session.turns.length + 1} 回合
                </span>
                <span className="truncate">
                  轮到 AI 队友{' '}
                  <strong className="text-[#F3F4F6]">
                    {currentWriter.name}（{currentWriter.personaTitle}）
                  </strong>
                  接棒
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isResolving}
                  onClick={onSkipTurn}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#C5CBD6] bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.1] rounded-md whitespace-nowrap cursor-pointer disabled:opacity-40"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  跳过
                </button>
                <button
                  type="button"
                  disabled={isResolving}
                  onClick={onTriggerAiTeammate}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs sm:text-sm font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40"
                >
                  <Dices className="w-4 h-4" />
                  {isResolving
                    ? '正在发言与掷骰…'
                    : `让 ${currentWriter.name} 接棒发言`}
                </button>
              </div>
            </div>
          ) : !isCurrentWritersView ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 py-0.5">
              <div className="flex items-center gap-2 text-xs sm:text-sm text-[#98A0B0] min-w-0">
                {session.isTurnLocked && (
                  <Lock className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                )}
                <p data-testid="observer-lock-banner" className="truncate">
                  {session.isTurnLocked
                    ? `「${currentWriter.name}」已锁定本回合正在执笔，全员围观防冲突中…`
                    : isSpectatorMode
                    ? `当前处于围观席，等待「${currentWriter.name}」接棒。`
                    : `轮到「${currentWriter.name}」执笔，你（${activeViewer?.name}）正在围观防冲突。`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {!session.isTurnLocked && (
                  <button
                    type="button"
                    onClick={() => onSwitchViewer(currentWriter.id)}
                    className="px-3.5 py-1.5 text-xs font-semibold text-[#0F1115] bg-[#E6E8EE] hover:bg-white rounded-md whitespace-nowrap cursor-pointer"
                  >
                    切换为 {currentWriter.name} 视角
                  </button>
                )}
                {session.isTurnLocked && isViewerHost && (
                  <button
                    type="button"
                    disabled={isResolving}
                    onClick={onReleaseLock}
                    className="px-3 py-1.5 text-xs font-medium text-rose-300 bg-rose-950/60 hover:bg-rose-900/60 border border-rose-500/35 rounded-md whitespace-nowrap cursor-pointer disabled:opacity-40"
                  >
                    房主强行收回接力棒
                  </button>
                )}
                {(isViewerHost || isSpectatorMode) && (
                  <>
                    <button
                      type="button"
                      disabled={isResolving}
                      onClick={onTriggerAiStandIn}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#E6E8EE] bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] rounded-md whitespace-nowrap cursor-pointer disabled:opacity-40"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      AI 补位
                    </button>
                    <button
                      type="button"
                      disabled={isResolving}
                      onClick={onSkipTurn}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#98A0B0] bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] rounded-md whitespace-nowrap cursor-pointer disabled:opacity-40"
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                      跳过
                    </button>
                  </>
                )}
              </div>
            </div>
          ) : !session.isTurnLocked ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 py-0.5">
              <div className="flex items-center gap-2 text-xs sm:text-sm text-[#98A0B0] min-w-0">
                <Unlock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="truncate">
                  轮到你（<strong className="text-[#F3F4F6]">{currentWriter.name}</strong>）发言，不限时、不限字数
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isResolving}
                  onClick={onTriggerAiStandIn}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#E6E8EE] bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] rounded-md whitespace-nowrap cursor-pointer disabled:opacity-40"
                >
                  <Wand2 className="w-3.5 h-3.5 text-amber-400" />
                  AI 补位
                </button>
                <button
                  type="button"
                  disabled={isResolving}
                  onClick={onSkipTurn}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#98A0B0] bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] rounded-md whitespace-nowrap cursor-pointer disabled:opacity-40"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  跳过
                </button>
                <button
                  type="button"
                  disabled={isResolving}
                  onClick={onAcquireLock}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs sm:text-sm font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40"
                >
                  <Lock className="w-3.5 h-3.5" />
                  接棒写作
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {polishNote && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-emerald-500/[0.1] border border-emerald-400/30 px-3 py-1 text-xs text-emerald-300">
                  <span>AI 润色完成：{polishNote}</span>
                  {previousDraft !== null && (
                    <button
                      type="button"
                      onClick={handleUndoPolish}
                      className="inline-flex items-center gap-1 font-semibold underline cursor-pointer whitespace-nowrap"
                    >
                      <RotateCcw className="w-3 h-3" />
                      还原原文
                    </button>
                  )}
                </div>
              )}

              <label htmlFor="turn-draft-input" className="sr-only">
                写下你的角色行动
              </label>
              <textarea
                id="turn-draft-input"
                rows={2}
                value={draft}
                disabled={isResolving || isPolishing}
                onChange={(e) => {
                  setDraft(e.target.value);
                  if (localError) setLocalError('');
                }}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                    e.preventDefault();
                    void handleSubmit();
                  }
                }}
                placeholder={`以「${currentWriter.name}」的身份发言或行动（融入「${session.activeCard.prompt}」，Ctrl+Enter 提交掷骰）……`}
                className="w-full px-3.5 py-2 text-sm sm:text-[15px] font-editorial leading-relaxed bg-[#0C0E13] border border-white/[0.12] rounded-lg text-[#F3F4F6] placeholder-[#5F6778] focus:outline-none focus:border-amber-400/70 disabled:opacity-50 resize-none"
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isResolving || isPolishing}
                    onClick={handlePolishClick}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#E6E8EE] bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] rounded-md whitespace-nowrap cursor-pointer disabled:opacity-40"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                    {isPolishing ? '润色中…' : 'AI 润色'}
                  </button>
                  <button
                    type="button"
                    disabled={isResolving || isPolishing}
                    onClick={onTriggerAiStandIn}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#C5CBD6] bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] rounded-md whitespace-nowrap cursor-pointer disabled:opacity-40"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    AI 补位
                  </button>
                  <button
                    type="button"
                    disabled={isResolving || isPolishing}
                    onClick={onReleaseLock}
                    className="px-2 py-1 text-xs font-medium text-[#8E96A6] hover:text-white whitespace-nowrap cursor-pointer disabled:opacity-40"
                  >
                    收回
                  </button>
                  <button
                    type="button"
                    disabled={isResolving || isPolishing}
                    onClick={onSkipTurn}
                    className="px-2 py-1 text-xs font-medium text-[#8E96A6] hover:text-rose-400 whitespace-nowrap cursor-pointer disabled:opacity-40"
                  >
                    跳过
                  </button>
                </div>

                <div className="flex items-center gap-3">
                  <span className="font-mono text-[11px] text-[#7D8596] tabular-nums whitespace-nowrap">
                    {draftCharCount} 字
                  </span>
                  <button
                    type="button"
                    disabled={isResolving || isPolishing}
                    onClick={handleSubmit}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs sm:text-sm font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {isResolving ? '掷骰裁决中…' : '提交并掷骰'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right Slide-Over Drawer: Room Roster, Perspective Switcher & Compact Ledger */}
      {isDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="房间成员、视角与战报手账"
        >
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-xs"
            onClick={() => setIsDrawerOpen(false)}
          />
          <aside
            data-testid="room-drawer"
            className="relative z-10 w-full max-w-sm h-full bg-[#14171F] border-l border-white/[0.1] flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-2 shrink-0">
              <div>
                <h2 className="font-editorial text-base font-bold text-[#F3F4F6]">
                  房间成员与手账
                </h2>
                <p className="text-[11px] text-[#8E96A6] mt-0.5">
                  房主：{host.name} · 随时防烂尾与收官
                </p>
              </div>
              <button
                type="button"
                aria-label="关闭侧边抽屉"
                onClick={() => setIsDrawerOpen(false)}
                className="p-2 text-[#8E96A6] hover:text-white rounded-md hover:bg-white/[0.06] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto noir-scroll p-5 space-y-6">
              {/* Room Code & Roster */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#98A0B0]">
                    接力顺位队列
                  </h3>
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="inline-flex items-center gap-1 text-xs font-mono text-amber-400 hover:text-amber-300 cursor-pointer"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        已复制
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        {session.roomCode}
                      </>
                    )}
                  </button>
                </div>

                <ol
                  className="divide-y divide-white/[0.06] rounded-lg border border-white/[0.08] bg-[#0F1115]/70 overflow-hidden"
                  data-testid="stage-queue"
                >
                  {session.participants.map((member, index) => {
                    const isTurn = index === session.currentTurnIndex;
                    const writtenCount = session.turns.filter(
                      (t) => t.authorId === member.id
                    ).length;
                    return (
                      <li
                        key={member.id}
                        className={`px-3.5 py-3 flex items-center justify-between gap-2.5 ${
                          isTurn ? 'bg-white/[0.05]' : ''
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            aria-hidden="true"
                            style={{ backgroundColor: member.accentHex }}
                            className="w-8 h-8 rounded-md flex items-center justify-center font-editorial font-bold text-xs text-white shrink-0"
                          >
                            {getAvatarGlyph(member.name)}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-sm">
                              <span
                                className={`font-semibold truncate ${
                                  isTurn ? 'text-amber-300' : 'text-[#F3F4F6]'
                                }`}
                              >
                                {member.name}
                              </span>
                              <span className="text-[11px] text-[#8E96A6] shrink-0">
                                {member.kind === 'ai'
                                  ? member.personaTitle
                                  : member.isHost
                                  ? '房主'
                                  : '好友'}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#7D8596] tabular-nums mt-0.5">
                              {isTurn
                                ? session.isTurnLocked
                                  ? '正在执笔（已锁坑）'
                                  : '当前执笔顺位'
                                : '围观候场'}{' '}
                              · {writtenCount} 条
                            </p>
                          </div>
                        </div>

                        {!member.isHost && (
                          <button
                            type="button"
                            disabled={isResolving}
                            onClick={() => onKickParticipant(member.id)}
                            aria-label={`移出成员 ${member.name}`}
                            title="移出房间（防掉线）"
                            className="p-1.5 text-[#6F7788] hover:text-rose-400 cursor-pointer disabled:opacity-40 shrink-0"
                          >
                            <UserMinus className="w-4 h-4" />
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </div>

              {/* Perspective Switcher */}
              <div className="space-y-2">
                <label
                  htmlFor="viewer-perspective-select"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#98A0B0]"
                >
                  对话视角切换
                </label>
                <select
                  id="viewer-perspective-select"
                  value={session.activeViewerId}
                  onChange={(e) => onSwitchViewer(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#0F1115] border border-white/[0.12] rounded-lg text-[#F3F4F6] focus:outline-none focus:border-amber-400/70"
                >
                  {session.participants
                    .filter((p) => p.kind === 'human')
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}（{p.isHost ? '房主视角' : '好友视角'}）
                      </option>
                    ))}
                  <option value="spectator">纯围观席（全员居左旁观）</option>
                </select>
              </div>

              {/* Compact Stats Grid */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#98A0B0]">
                  本局战报统计
                </h3>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-lg bg-[#0F1115]/80 border border-white/[0.07] px-3.5 py-2.5">
                    <p className="text-[11px] text-[#7D8596]">已完成回合</p>
                    <p className="font-mono text-lg font-semibold text-[#F3F4F6] tabular-nums mt-0.5">
                      {stats.turnCount}
                    </p>
                  </div>
                  <div className="rounded-lg bg-[#0F1115]/80 border border-white/[0.07] px-3.5 py-2.5">
                    <p className="text-[11px] text-[#7D8596]">累计字数</p>
                    <p className="font-mono text-lg font-semibold text-[#F3F4F6] tabular-nums mt-0.5">
                      {stats.totalWords}
                    </p>
                  </div>
                  <div className="rounded-lg bg-[#0F1115]/80 border border-white/[0.07] px-3.5 py-2.5">
                    <p className="text-[11px] text-[#7D8596]">平均掷骰</p>
                    <p className="font-mono text-lg font-semibold text-amber-300 tabular-nums mt-0.5">
                      {stats.averageRoll ?? '—'}
                    </p>
                  </div>
                  <div className="rounded-lg bg-[#0F1115]/80 border border-white/[0.07] px-3.5 py-2.5">
                    <p className="text-[11px] text-[#7D8596]">大失败反转</p>
                    <p className="font-mono text-lg font-semibold text-rose-400 tabular-nums mt-0.5">
                      {stats.critFailCount}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="p-5 border-t border-white/[0.08] shrink-0">
              <button
                type="button"
                onClick={() => {
                  setIsDrawerOpen(false);
                  onFinishStory();
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#0F1115] bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors cursor-pointer"
              >
                <Trophy className="w-4 h-4" />
                完结收官与 AI 颁奖礼
              </button>
            </div>
          </aside>
        </div>
      )}
    </main>
  );
}
