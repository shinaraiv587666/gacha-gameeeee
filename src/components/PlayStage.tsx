import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Lock,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  SkipForward,
  Sparkles,
  Terminal,
  Unlock,
  Wand2,
  X,
} from 'lucide-react';
import {
  checkEnvEventBonus,
  countCharacters,
  validateConditionCard,
} from '../game/engine';
import type {
  DiceRollOutcome,
  Participant,
  PendingResolution,
  StorySession,
} from '../types/story';
import {
  formatLogcatRollBadge,
  formatParticipantFilename,
} from '../utils/ideFormat';
import { playCardFlip, playCardLightUp } from '../utils/sound';

interface PlayStageProps {
  session: StorySession;
  soundEnabled: boolean;
  isResolving: boolean;
  isPolishing: boolean;
  isRedrawingCard?: boolean;
  pendingResolution: PendingResolution | null;
  statusMessage: string;
  errorMessage: string;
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
  onDismissEndingSuggestion: () => void;
  onFinishStory: () => void;
}

function formatTimeShort(iso?: string): string {
  if (!iso) return '00:00:00';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '00:00:00';
  return d.toTimeString().slice(0, 8);
}

function estimateLineCount(text: string): number {
  const paragraphs = text.split('\n');
  let total = 0;
  for (const p of paragraphs) {
    total += Math.max(1, Math.ceil(p.length / 46));
  }
  return Math.max(2, Math.min(total + 1, 14));
}

function GutterColumn({
  startLine,
  lineCount,
}: {
  startLine: number;
  lineCount: number;
}) {
  const nums = Array.from({ length: lineCount }, (_, i) => startLine + i);
  return (
    <div
      aria-hidden="true"
      className="w-11 sm:w-12 shrink-0 select-none text-right pr-3 pt-1 font-mono text-[11px] leading-[1.85] text-[#4E5157] border-r border-[#393B40]/60 tabular-nums"
    >
      {nums.map((n) => (
        <div key={n}>{n}</div>
      ))}
    </div>
  );
}

function LogcatDiceStrip({
  roll,
  tier,
  cardType,
  cardIntegrated,
  isRolling,
}: {
  roll: number;
  tier?: DiceRollOutcome['tier'];
  cardType?: 'keyword' | 'event';
  cardIntegrated?: boolean;
  isRolling?: boolean;
}) {
  const formatted = !isRolling && tier ? formatLogcatRollBadge(roll, tier) : null;
  const isCritSuccess = !isRolling && tier === 'crit_success';
  const isSuccess = !isRolling && tier === 'success';
  const isPartial = !isRolling && tier === 'partial';
  const isCritFail = !isRolling && tier === 'crit_fail';
  const isEvent = cardType === 'event';

  const stripClasses = isRolling
    ? 'bg-[#26282E] border-[#393B40] text-[#9DA0A8]'
    : isCritSuccess
    ? 'bg-[#213125] border-[#6AAB73]/45 text-[#6AAB73]'
    : isSuccess
    ? 'bg-[#26282E] border-[#393B40] text-[#6AAB73]'
    : isPartial
    ? 'bg-[#362E1F] border-[#E0AF68]/45 text-[#E0AF68]'
    : 'bg-[#3B2125] border-[#F75464]/60 text-[#F75464]';

  return (
    <div
      data-testid="fate-strip"
      className={`inline-flex flex-wrap items-center gap-2 px-2.5 py-1 rounded border font-mono text-[11.5px] tabular-nums ${stripClasses}`}
    >
      <span className="font-semibold">
        {isRolling
          ? `I/DiceEngine [${String(roll).padStart(2, '0')}/20 RUNNING...]`
          : formatted?.line}
      </span>

      {!isRolling && typeof cardIntegrated === 'boolean' && (
        <>
          <span className="opacity-35">|</span>
          {isEvent ? (
            cardIntegrated ? (
              <span
                data-testid="card-status-matched"
                className="inline-flex items-center gap-1 text-[#868A91]"
              >
                <Check className="w-3 h-3 text-[#6AAB73]" />
                ENV_CTX
              </span>
            ) : (
              <span
                data-testid="card-status-missed"
                className="inline-flex items-center gap-1 text-[#F75464] font-semibold"
              >
                <X className="w-3 h-3" />
                INVALID_INPUT (-4)
              </span>
            )
          ) : cardIntegrated ? (
            <span
              data-testid="card-status-matched"
              className="inline-flex items-center gap-1 text-[#6AAB73]"
            >
              <Check className="w-3 h-3" />
              ASSERT_PASS
            </span>
          ) : (
            <span
              data-testid="card-status-missed"
              className="inline-flex items-center gap-1 text-[#F75464] font-semibold"
            >
              <X className="w-3 h-3" />
              ASSERT_FAIL (-4)
            </span>
          )}
        </>
      )}

      {isCritFail && (
        <span
          data-testid="crit-fail-badge"
          className="px-1.5 py-0.5 rounded bg-[#F75464]/15 border border-[#F75464]/50 text-[10px] font-bold tracking-wide text-[#F75464]"
        >
          P0 CRASH
        </span>
      )}
    </div>
  );
}

export function PlayStage({
  session,
  soundEnabled,
  isResolving,
  isPolishing,
  isRedrawingCard = false,
  pendingResolution,
  statusMessage,
  errorMessage,
  onClearError,
  onAcquireLock,
  onReleaseLock,
  onRedrawCard,
  onPolishDraft,
  onSubmitTurn,
  onTriggerAiTeammate,
  onTriggerAiStandIn,
  onSkipTurn,
  onDismissEndingSuggestion,
  onFinishStory,
}: PlayStageProps) {
  const [draft, setDraft] = useState<string>('');
  const [wasPolished, setWasPolished] = useState<boolean>(false);
  const [polishNote, setPolishNote] = useState<string>('');
  const [prePolishDraft, setPrePolishDraft] = useState<string | null>(null);
  const [terminalExpanded, setTerminalExpanded] = useState<boolean>(false);

  const storyEndRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const prevCardMatchedRef = useRef<boolean>(false);
  const prevCardIdRef = useRef<string>(session.activeCard.id);

  const currentWriter: Participant | undefined =
    session.participants[session.currentTurnIndex];
  const activeViewer: Participant | null =
    session.participants.find((p) => p.id === session.activeViewerId) ?? null;
  const isViewerHost = activeViewer?.isHost === true;
  const isViewerCurrentWriter =
    Boolean(currentWriter) && currentWriter?.id === session.activeViewerId;
  const lockedByParticipant = session.participants.find(
    (p) => p.id === session.lockedById
  );

  const isActiveEventCard = session.activeCard.type === 'event';
  const liveCardMatched = !isActiveEventCard
    ? validateConditionCard(draft, session.activeCard)
    : checkEnvEventBonus(draft, session.activeCard);
  const draftChars = countCharacters(draft);

  // Subtle audio cues ONLY if user explicitly unmuted
  useEffect(() => {
    if (liveCardMatched && !prevCardMatchedRef.current && draft.trim().length > 0) {
      playCardLightUp(soundEnabled);
    }
    prevCardMatchedRef.current = liveCardMatched;
  }, [liveCardMatched, draft, soundEnabled]);

  useEffect(() => {
    if (prevCardIdRef.current !== session.activeCard.id) {
      playCardFlip(soundEnabled);
      prevCardIdRef.current = session.activeCard.id;
    }
  }, [session.activeCard.id, soundEnabled]);

  // Smoothly keep latest entry visible in the single editor stream
  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      storyEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [
    session.turns.length,
    pendingResolution?.id,
    pendingResolution?.phase,
  ]);

  const handleSubmit = async () => {
    const clean = draft.trim();
    if (!clean || isResolving) return;
    const ok = await onSubmitTurn(clean, wasPolished);
    if (ok) {
      setDraft('');
      setWasPolished(false);
      setPolishNote('');
      setPrePolishDraft(null);
    }
  };

  const handlePolishClick = async () => {
    if (!draft.trim() || isPolishing || isResolving) return;
    setPrePolishDraft(draft);
    const res = await onPolishDraft(draft);
    if (res) {
      setDraft(res.polishedText);
      setWasPolished(true);
      setPolishNote(res.editNote);
    }
  };

  const handleUndoPolish = () => {
    if (prePolishDraft !== null) {
      setDraft(prePolishDraft);
      setWasPolished(false);
      setPolishNote('');
      setPrePolishDraft(null);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      void handleSubmit();
    }
  };

  const currentWriterFilename = currentWriter
    ? formatParticipantFilename(currentWriter, session.currentTurnIndex)
    : 'session.kt';

  // Compute incrementing line numbers cleanly across prologue + turns + pending
  let runningLine = 1;
  const prologueStart = runningLine;
  const prologueLines = estimateLineCount(session.prologue) + 1;
  runningLine += prologueLines;

  const turnLineRanges = session.turns.map((turn) => {
    const start = runningLine;
    const count =
      estimateLineCount(turn.playerText) +
      estimateLineCount(turn.gmOutcome.gmContinuation) +
      (turn.gmOutcome.criticalTwist
        ? estimateLineCount(turn.gmOutcome.criticalTwist) + 1
        : 0) +
      3;
    runningLine += count;
    return { start, count };
  });

  const pendingStartLine = runningLine;

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#1E1F22]">
      {/* Compact File Breadcrumb Bar */}
      <div className="h-[28px] px-3 bg-[#1E1F22] border-b border-[#393B40]/80 flex items-center justify-between gap-3 text-[11px] font-mono text-[#868A91] shrink-0">
        <div className="flex items-center gap-1.5 min-w-0 truncate">
          <span>app-core</span>
          <span className="text-[#4E5157]">&gt;</span>
          <span>src/main/session</span>
          <span className="text-[#4E5157]">&gt;</span>
          <span className="text-[#DFE1E5] truncate">{session.title}</span>
        </div>
        <div className="flex items-center gap-2.5 shrink-0 tabular-nums">
          <span>{session.turns.length} commits</span>
          <span className="text-[#4E5157]">|</span>
          <span className="text-[#6AAB73]">
            Next: {currentWriterFilename}
          </span>
        </div>
      </div>

      {/* ONLY Scrollable Area: Main Editor Story Stream with Line-Number Gutter */}
      <div
        ref={scrollContainerRef}
        data-testid="story-stream"
        className="flex-1 min-h-0 overflow-y-auto ide-scroll bg-[#1E1F22]"
      >
        <div className="max-w-[900px] w-full pb-6">
          {/* Prologue Block (Opening Context) */}
          <div className="flex border-b border-[#393B40]/50 hover:bg-[#23252A]/40 transition-colors">
            <GutterColumn startLine={prologueStart} lineCount={prologueLines} />
            <div className="flex-1 min-w-0 px-4 sm:px-6 py-3.5 space-y-1.5">
              <div className="font-mono text-[11px] text-[#7A7E85] flex flex-wrap items-center gap-2">
                <span className="text-[#6AAB73]">// Initial Commit</span>
                <span>·</span>
                <span>{session.title}</span>
                <span>·</span>
                <span>{countCharacters(session.prologue)} chars</span>
              </div>
              <div className="pl-3 border-l-2 border-[#3574F0]/70">
                <p className="text-[15px] leading-[1.88] text-[#DFE1E5] whitespace-pre-wrap">
                  {session.prologue}
                </p>
              </div>
            </div>
          </div>

          {/* Empty state subtle hint */}
          {session.turns.length === 0 && !pendingResolution && (
            <div className="flex border-b border-[#393B40]/30">
              <GutterColumn startLine={runningLine} lineCount={2} />
              <div className="flex-1 px-4 sm:px-6 py-3 font-mono text-xs text-[#7A7E85]">
                // 等待首位成员在下方 Terminal 认领（接棒）并提交第一段接龙…
              </div>
            </div>
          )}

          {/* Story Turn Blocks */}
          {session.turns.map((turn, idx) => {
            const authorIdx = session.participants.findIndex(
              (p) => p.id === turn.authorId
            );
            const authorParticipant = session.participants[authorIdx];
            const authorFile = formatParticipantFilename(
              {
                name: turn.authorName,
                kind: turn.authorKind,
                isHost: authorParticipant?.isHost,
              },
              authorIdx >= 0 ? authorIdx : idx
            );
            const isAi = turn.authorKind === 'ai' || turn.isAiStandIn;
            const isEventCard = turn.conditionCard.type === 'event';
            const range = turnLineRanges[idx];
            const timeStr = formatTimeShort(turn.createdAt);
            const gmComment =
              turn.gmOutcome.comment || turn.gmOutcome.cardFeedback;
            const gmExpansion =
              turn.gmOutcome.expansion || turn.gmOutcome.gmContinuation;
            const gmTwist =
              turn.gmOutcome.tier === 'crit_fail'
                ? (turn.gmOutcome.twist || turn.gmOutcome.criticalTwist || '').trim()
                : '';

            return (
              <article
                key={turn.id}
                data-testid={`turn-item-${turn.turnNumber}`}
                className="flex border-b border-[#393B40]/50 hover:bg-[#23252A]/35 transition-colors animate-ide-fade"
              >
                <GutterColumn startLine={range.start} lineCount={range.count} />

                <div className="flex-1 min-w-0 px-4 sm:px-6 py-3.5 space-y-3">
                  {/* Player / AI Teammate Paragraph */}
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#7A7E85]">
                      <span className="text-[#868A91]">
                        // [{timeStr}] #{String(turn.turnNumber).padStart(2, '0')}
                      </span>
                      <span
                        className={
                          isAi ? 'text-[#6AAB73] font-semibold' : 'text-[#56A8F5] font-semibold'
                        }
                      >
                        {authorFile}
                      </span>
                      <span className="text-[#9DA0A8] font-sans">
                        {turn.authorName}
                        {turn.isAiStandIn
                          ? ' (Auto-Complete)'
                          : turn.authorKind === 'ai'
                          ? ` · ${turn.authorPersona}`
                          : ''}
                      </span>
                      {turn.wasPolished && (
                        <span className="text-[#C77DBB]">@Polished</span>
                      )}
                      {!isEventCard && (
                        <span className="ml-auto text-[#6F737A]">
                          Assert: 「{turn.conditionCard.prompt}」
                        </span>
                      )}
                    </div>

                    <div
                      className={`pl-3.5 border-l-2 ${
                        isAi ? 'border-[#6AAB73]/75' : 'border-[#56A8F5]/75'
                      }`}
                    >
                      <p className="text-[15px] leading-[1.88] text-[#DFE1E5] whitespace-pre-wrap">
                        {turn.playerText}
                      </p>
                    </div>
                  </div>

                  {/* Layer 1 & Layer 2: @RuntimeEngine Comment -> Baimiao Expansion */}
                  <div
                    data-testid="turn-gm-block"
                    className="pl-3.5 border-l-2 border-[#7A7E85]/60 space-y-1.5"
                  >
                    <div
                      data-testid="turn-gm-comment"
                      className="font-mono text-[11px] text-[#868A91] flex flex-wrap items-center gap-2"
                    >
                      <span className="text-[#B3AE60]">@RuntimeEngine</span>
                      <span className="font-sans text-[#9DA0A8]">
                        {gmComment}
                      </span>
                    </div>
                    <p
                      data-testid="turn-gm-expansion"
                      className="text-[14.5px] leading-[1.85] text-[#BCBEC4] whitespace-pre-wrap"
                    >
                      {gmExpansion}
                    </p>
                  </div>

                  {/* Layer 3: Compact Logcat D20 Resolution Strip */}
                  <div className="pt-0.5">
                    <LogcatDiceStrip
                      roll={turn.gmOutcome.roll}
                      tier={turn.gmOutcome.tier}
                      cardType={turn.conditionCard.type}
                      cardIntegrated={turn.gmOutcome.cardIntegrated}
                    />
                  </div>

                  {/* Layer 4 (Conditional): Only on Crit-Fail (1~5), Sudden Event / Plot Twist */}
                  {gmTwist && (
                    <div
                      data-testid="crit-fail-twist-card"
                      className="rounded bg-[#2C1E21] border border-[#F75464]/55 border-l-4 border-l-[#F75464] px-3.5 py-2.5 space-y-1.5"
                    >
                      <div className="font-mono text-[11px] font-semibold text-[#F75464]">
                        E/FATAL EXCEPTION: Plot Twist (Roll {turn.gmOutcome.roll}/20)
                      </div>
                      <p className="text-[14.5px] leading-[1.85] text-[#F2D5D8] whitespace-pre-wrap">
                        {gmTwist}
                      </p>
                    </div>
                  )}
                </div>
              </article>
            );
          })}

          {/* Pending Resolution Stream Block (Staged: Comment -> Expansion -> Dice -> Twist) */}
          {pendingResolution && (
            <div
              data-testid="pending-resolution-card"
              className="flex border-b border-[#393B40]/50 bg-[#23252A]/50 animate-ide-fade"
            >
              <GutterColumn startLine={pendingStartLine} lineCount={5} />
              <div className="flex-1 min-w-0 px-4 sm:px-6 py-3.5 space-y-3">
                {pendingResolution.phase === 'generating' ? (
                  <div className="font-mono text-xs text-[#6AAB73] flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[#6AAB73] animate-pulse" />
                    <span>
                      {statusMessage ||
                        `> Auto-Complete: ${pendingResolution.authorName} 正在生成代码段落…`}
                    </span>
                  </div>
                ) : (
                  (() => {
                    const phaseOrder = [
                      'evaluating',
                      'comment',
                      'expansion',
                      'rolling',
                      'dice_locked',
                      'twist',
                    ];
                    const stageIdx = phaseOrder.indexOf(pendingResolution.phase);
                    const outcome = pendingResolution.gmOutcome;
                    const pendingComment =
                      outcome?.comment || outcome?.cardFeedback || '';
                    const pendingExpansion =
                      outcome?.expansion || outcome?.gmContinuation || '';
                    const pendingTwist =
                      outcome?.tier === 'crit_fail'
                        ? (outcome.twist || outcome.criticalTwist || '').trim()
                        : '';

                    return (
                      <>
                        <div className="space-y-1">
                          <div className="font-mono text-[11px] text-[#7A7E85]">
                            // #{String(pendingResolution.turnNumber).padStart(2, '0')} ·{' '}
                            <span className="text-[#56A8F5]">
                              {pendingResolution.authorName}
                            </span>
                          </div>
                          <div className="pl-3.5 border-l-2 border-[#56A8F5]/75">
                            <p className="text-[15px] leading-[1.85] text-[#DFE1E5] whitespace-pre-wrap">
                              {pendingResolution.playerText}
                            </p>
                          </div>
                        </div>

                        {pendingResolution.phase === 'evaluating' && (
                          <div className="font-mono text-[11.5px] text-[#868A91] flex items-center gap-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#B3AE60] animate-pulse" />
                            <span>@RuntimeEngine 正在评判并扩写画面…</span>
                          </div>
                        )}

                        {stageIdx >= 1 && outcome && (
                          <div className="pl-3.5 border-l-2 border-[#7A7E85]/60 space-y-1.5 animate-ide-fade">
                            <div className="font-mono text-[11px] text-[#868A91] flex flex-wrap items-center gap-2">
                              <span className="text-[#B3AE60]">@RuntimeEngine</span>
                              <span className="font-sans text-[#9DA0A8]">
                                {pendingComment}
                              </span>
                            </div>

                            {stageIdx >= 2 && (
                              <p className="text-[14.5px] leading-[1.85] text-[#BCBEC4] whitespace-pre-wrap animate-ide-fade">
                                {pendingExpansion}
                              </p>
                            )}
                          </div>
                        )}

                        {stageIdx >= 3 && (
                          <div className="pt-0.5 animate-ide-fade">
                            <LogcatDiceStrip
                              roll={pendingResolution.displayRoll}
                              tier={outcome?.tier}
                              cardType={pendingResolution.conditionCard.type}
                              cardIntegrated={outcome?.cardIntegrated}
                              isRolling={pendingResolution.phase === 'rolling'}
                            />
                          </div>
                        )}

                        {stageIdx >= 5 && pendingTwist && (
                          <div
                            data-testid="crit-fail-twist-card"
                            className="rounded bg-[#2C1E21] border border-[#F75464]/55 border-l-4 border-l-[#F75464] px-3.5 py-2.5 space-y-1.5 animate-ide-fade"
                          >
                            <div className="font-mono text-[11px] font-semibold text-[#F75464]">
                              E/FATAL EXCEPTION: Plot Twist (Roll {outcome?.roll}/20)
                            </div>
                            <p className="text-[14.5px] leading-[1.85] text-[#F2D5D8] whitespace-pre-wrap">
                              {pendingTwist}
                            </p>
                          </div>
                        )}
                      </>
                    );
                  })()
                )}
              </div>
            </div>
          )}

          {/* Soft QA Report Suggestion Banner (Non-intrusive) */}
          {session.endingSuggested.active && !session.endingSuggested.dismissed && (
            <div className="mx-4 sm:mx-6 mt-4 rounded bg-[#2B2D30] border border-[#6AAB73]/45 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="font-mono text-[#BCBEC4]">
                <span className="text-[#6AAB73] font-semibold">I/Checkpoint:</span>{' '}
                {session.endingSuggested.reason ||
                  '当前剧情已到达理想收尾节点，可随时导出 QA 复盘报告或继续迭代。'}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onFinishStory}
                  className="px-2.5 py-1 rounded bg-[#6AAB73] hover:bg-[#5E9B67] text-[#1E1F22] font-mono font-semibold cursor-pointer"
                >
                  Export QA Report
                </button>
                <button
                  type="button"
                  onClick={onDismissEndingSuggestion}
                  className="px-2 py-1 rounded bg-[#1E1F22] border border-[#393B40] text-[#868A91] hover:text-[#DFE1E5] font-mono cursor-pointer"
                >
                  Continue
                </button>
              </div>
            </div>
          )}

          <div ref={storyEndRef} className="h-3" />
        </div>
      </div>

      {/* Bottom Panel: Disguised as Android Studio Logcat / Terminal */}
      <section
        aria-label="Logcat / Terminal 操作区"
        data-testid="ide-terminal-dock"
        className="bg-[#2B2D30] border-t border-[#393B40] shrink-0 flex flex-col"
      >
        {/* Terminal Header Bar + Condition Assert Strip */}
        <div className="min-h-[34px] px-3 py-1.5 border-b border-[#393B40] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-[#DFE1E5] shrink-0">
              <Terminal className="w-3.5 h-3.5 text-[#56A8F5]" />
              <span>Terminal</span>
            </span>

            <span className="text-[#4E5157] font-mono">|</span>

            {/* Current Turn & Condition Assert / EnvEvent */}
            <div
              data-testid="active-condition-card"
              className="flex flex-wrap items-center gap-2 min-w-0 font-mono text-[11.5px]"
            >
              {session.activeCard.type === 'keyword' ? (
                <>
                  <span className="text-[#E0AF68]">
                    TODO [Assert]: 必须包含「{session.activeCard.prompt}」
                  </span>
                  {liveCardMatched ? (
                    <span
                      data-testid="live-assert-passed"
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#213125] border border-[#6AAB73]/45 text-[#6AAB73] font-semibold text-[10.5px]"
                    >
                      <Check className="w-3 h-3" />
                      PASSED
                    </span>
                  ) : (
                    <span className="text-[10.5px] text-[#7A7E85]">
                      (待命中)
                    </span>
                  )}
                </>
              ) : (
                <>
                  <span className="text-[#E0AF68]">
                    W/EnvEvent: {session.activeCard.prompt}
                  </span>
                  {liveCardMatched ? (
                    <span
                      data-testid="live-env-bonus"
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#213125] border border-[#6AAB73]/45 text-[#6AAB73] font-semibold text-[10.5px]"
                    >
                      <Check className="w-3 h-3" />
                      BONUS
                    </span>
                  ) : (
                    <span
                      data-testid="env-event-bg-hint"
                      className="text-[10.5px] text-[#7A7E85]"
                    >
                      (背景提示 · 无需精确匹配)
                    </span>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="redraw-card-btn"
              disabled={isResolving || isRedrawingCard}
              onClick={onRedrawCard}
              title="让 AI 结合最新上下文重抽一条 Assert 词卡"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#1E1F22] hover:bg-[#35373B] border border-[#393B40] text-[11px] font-mono text-[#BCBEC4] cursor-pointer disabled:opacity-45"
            >
              <RefreshCw
                className={`w-3 h-3 ${isRedrawingCard ? 'animate-spin' : ''}`}
              />
              <span>{isRedrawingCard ? '刷新中' : '重抽'}</span>
            </button>

            <button
              type="button"
              onClick={() => setTerminalExpanded((v) => !v)}
              aria-label={terminalExpanded ? '收起终端高度' : '展开终端高度'}
              title={terminalExpanded ? '紧凑高度' : '展开输入区'}
              className="p-1 rounded text-[#868A91] hover:text-[#DFE1E5] hover:bg-[#393B40] cursor-pointer"
            >
              {terminalExpanded ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronUp className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Inline Error Message if any */}
        {errorMessage && (
          <div
            role="alert"
            className="px-3 py-1.5 bg-[#3B2125] border-b border-[#F75464]/40 flex items-center justify-between gap-2 text-xs font-mono text-[#F75464]"
          >
            <span>E/Runtime: {errorMessage}</span>
            <button
              type="button"
              onClick={onClearError}
              aria-label="关闭错误提示"
              className="text-[#F75464] hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Composer Body */}
        <div className="px-3 py-2.5 space-y-2 bg-[#1E1F22]">
          {/* Case 1: Current turn is an AI Mock Bot */}
          {currentWriter?.kind === 'ai' ? (
            <div className="flex flex-wrap items-center justify-between gap-3 py-1.5">
              <div className="text-xs font-mono text-[#BCBEC4] space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="text-[#6AAB73]">$</span>
                  <span>
                    Pending Mock Bot:{' '}
                    <strong className="text-[#DFE1E5]">
                      {currentWriterFilename}
                    </strong>{' '}
                    ({currentWriter.name} · {currentWriter.personaTitle})
                  </span>
                </div>
                <p className="text-[11px] text-[#7A7E85] pl-4 font-sans">
                  点击右侧 Run 让该 AI 队友接力，或 Skip Task 跳过本回合。
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  data-testid="skip-turn-btn"
                  disabled={isResolving}
                  onClick={onSkipTurn}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#2B2D30] hover:bg-[#35373B] border border-[#393B40] text-xs font-mono text-[#BCBEC4] cursor-pointer disabled:opacity-45"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  <span>Skip Task</span>
                </button>
                <button
                  type="button"
                  data-testid="trigger-ai-teammate-btn"
                  disabled={isResolving}
                  onClick={() => void onTriggerAiTeammate()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-[#6AAB73] hover:bg-[#5E9B67] text-[#1E1F22] text-xs font-mono font-semibold cursor-pointer disabled:opacity-45"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>{isResolving ? 'Running…' : 'Run Mock Bot'}</span>
                </button>
              </div>
            </div>
          ) : !session.isTurnLocked ? (
            /* Case 2: Human turn, unlocked -> Acquire Lock (接棒) or Auto-Complete / Skip */
            <div className="flex flex-wrap items-center justify-between gap-3 py-1.5">
              <div className="text-xs font-mono text-[#BCBEC4] space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="text-[#56A8F5]">$</span>
                  <span>
                    Ready for{' '}
                    <strong className="text-[#DFE1E5]">
                      {currentWriterFilename}
                    </strong>{' '}
                    ({currentWriter?.name ?? '成员'})
                  </span>
                  {!isViewerCurrentWriter && (
                    <span className="text-[#7A7E85] font-sans">
                      — 当前顺位非你，处于围观状态
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  data-testid="ai-standin-btn"
                  disabled={isResolving}
                  onClick={() => void onTriggerAiStandIn()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#2B2D30] hover:bg-[#35373B] border border-[#393B40] text-xs font-mono text-[#6AAB73] cursor-pointer disabled:opacity-45"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Auto-Complete</span>
                </button>

                {isViewerHost && (
                  <button
                    type="button"
                    data-testid="skip-turn-btn"
                    disabled={isResolving}
                    onClick={onSkipTurn}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#2B2D30] hover:bg-[#35373B] border border-[#393B40] text-xs font-mono text-[#BCBEC4] cursor-pointer disabled:opacity-45"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                    <span>Skip Task</span>
                  </button>
                )}

                {isViewerCurrentWriter && (
                  <button
                    type="button"
                    data-testid="acquire-lock-btn"
                    disabled={isResolving}
                    onClick={onAcquireLock}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-[#2E436E] hover:bg-[#365184] border border-[#45639E] text-xs font-mono font-semibold text-[#DFE1E5] cursor-pointer disabled:opacity-45"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>接棒 (Lock Turn)</span>
                  </button>
                )}
              </div>
            </div>
          ) : session.lockedById !== session.activeViewerId ? (
            /* Case 3: Locked by another human -> Observer Mode */
            <div className="flex flex-wrap items-center justify-between gap-3 py-1.5">
              <div className="flex items-center gap-2 text-xs font-mono text-[#E0AF68]">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>
                  LOCKED by {lockedByParticipant?.name ?? '协作成员'} — 正在编辑提交中，等待同步…
                </span>
              </div>
              {isViewerHost && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    data-testid="force-unlock-btn"
                    disabled={isResolving}
                    onClick={onReleaseLock}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#2B2D30] hover:bg-[#35373B] border border-[#E0AF68]/45 text-xs font-mono text-[#E0AF68] cursor-pointer"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    <span>Force Unlock</span>
                  </button>
                  <button
                    type="button"
                    disabled={isResolving}
                    onClick={() => void onTriggerAiStandIn()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#2B2D30] hover:bg-[#35373B] border border-[#393B40] text-xs font-mono text-[#6AAB73] cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Auto-Complete</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            /* Case 4: Current viewer holds the lock -> Active Terminal Editor */
            <div className="space-y-2">
              {polishNote && (
                <div className="flex items-center justify-between gap-2 px-2.5 py-1 rounded bg-[#2B2D30] border border-[#393B40] text-[11px] text-[#BCBEC4]">
                  <span>
                    <span className="font-mono text-[#C77DBB]">@Polished:</span>{' '}
                    {polishNote}
                  </span>
                  {prePolishDraft !== null && (
                    <button
                      type="button"
                      onClick={handleUndoPolish}
                      className="inline-flex items-center gap-1 font-mono text-[#868A91] hover:text-[#DFE1E5] cursor-pointer shrink-0"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Undo</span>
                    </button>
                  )}
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2 items-stretch">
                <div className="flex-1 min-w-0 relative">
                  <textarea
                    data-testid="turn-draft-input"
                    rows={terminalExpanded ? 6 : 3}
                    value={draft}
                    disabled={isResolving}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder={`> 输入 ${currentWriter?.name ?? '你'} 的行动描写（无字数/时间限制，Ctrl+Enter 快速提交）…`}
                    className="w-full px-3 py-2 text-[13.5px] leading-[1.7] bg-[#2B2D30] border border-[#393B40] rounded text-[#DFE1E5] placeholder-[#7A7E85] focus:outline-none focus:border-[#3574F0] resize-none"
                  />
                  <span className="absolute right-2.5 bottom-2 font-mono text-[10px] text-[#7A7E85] tabular-nums pointer-events-none">
                    {draftChars} chars · Ctrl+Enter
                  </span>
                </div>

                {/* Right-side compact IDE buttons */}
                <div className="flex sm:flex-col justify-end gap-1.5 shrink-0 sm:w-[136px]">
                  <button
                    type="button"
                    data-testid="submit-turn-btn"
                    disabled={isResolving || !draft.trim()}
                    onClick={() => void handleSubmit()}
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded bg-[#6AAB73] hover:bg-[#5E9B67] text-[#1E1F22] text-xs font-mono font-semibold transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{isResolving ? 'Evaluating…' : '提交 (Commit)'}</span>
                  </button>

                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      data-testid="polish-draft-btn"
                      disabled={isResolving || isPolishing || !draft.trim()}
                      onClick={() => void handlePolishClick()}
                      title="AI 润色当前草稿"
                      className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded bg-[#2B2D30] hover:bg-[#35373B] border border-[#393B40] text-[11px] font-mono text-[#BCBEC4] cursor-pointer disabled:opacity-40 whitespace-nowrap"
                    >
                      <Wand2 className="w-3 h-3 text-[#C77DBB]" />
                      <span>{isPolishing ? '润色中' : 'AI 润色'}</span>
                    </button>

                    <button
                      type="button"
                      data-testid="release-lock-btn"
                      disabled={isResolving}
                      onClick={onReleaseLock}
                      title="释放锁（暂不提交）"
                      className="inline-flex items-center justify-center px-2 py-1.5 rounded bg-[#2B2D30] hover:bg-[#35373B] border border-[#393B40] text-[11px] font-mono text-[#868A91] hover:text-[#DFE1E5] cursor-pointer disabled:opacity-40"
                    >
                      <Unlock className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
