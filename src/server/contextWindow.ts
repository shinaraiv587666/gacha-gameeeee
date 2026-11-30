/**
 * Pure, denoised sliding-window & rolling-summary context builder for long-running
 * story sessions (50-100+ turns). Strips host comments, dice rolls, card-match logs,
 * timestamps, and system boilerplate so only pure narrative prose enters the LLM.
 */

export const CONTEXT_WINDOW_TURNS = 8;
export const SUMMARY_TRIGGER_TURN_THRESHOLD = 10;
export const SUMMARY_REFRESH_STRIDE = 6;
export const MAX_SUMMARY_CHARS = 220;
export const MAX_PROLOGUE_CHARS = 600;

export interface ContextTurnLike {
  turnNumber: number;
  authorName: string;
  playerText: string;
  gmOutcome?: {
    roll?: number;
    tier?: string;
    expansion?: string;
    gmContinuation?: string;
    twist?: string;
    criticalTwist?: string;
  };
}

/**
 * Extracts only the clean narrative prose of a single turn:
 * player action + baimiao expansion + crit-fail twist (if any).
 * Drops comments, dice numbers, card logs, and timestamps completely.
 */
export function formatDenoisedTurn(turn: ContextTurnLike): string {
  const parts: string[] = [`${turn.authorName}：${turn.playerText.trim()}`];
  const expansion = (
    turn.gmOutcome?.expansion ||
    turn.gmOutcome?.gmContinuation ||
    ''
  ).trim();
  if (expansion) {
    parts.push(expansion);
  }
  const isCritFail =
    turn.gmOutcome?.tier === 'crit_fail' ||
    (typeof turn.gmOutcome?.roll === 'number' && turn.gmOutcome.roll <= 5);
  const twist = isCritFail
    ? (turn.gmOutcome?.twist || turn.gmOutcome?.criticalTwist || '').trim()
    : '';
  if (twist) {
    parts.push(`突发：${twist}`);
  }
  return parts.join('\n');
}

/**
 * Determines whether earlier turns outside the 8-turn sliding window should be
 * compressed into an updated rolling summary.
 * Triggers only when total turns > 10, and refreshes every 6 turns thereafter.
 */
export function shouldRefreshRollingSummary(
  totalTurns: number,
  existingSummaryThroughTurn: number = 0
): { shouldRefresh: boolean; targetThroughTurn: number } {
  if (totalTurns <= SUMMARY_TRIGGER_TURN_THRESHOLD) {
    return { shouldRefresh: false, targetThroughTurn: existingSummaryThroughTurn };
  }
  const targetThroughTurn = Math.max(0, totalTurns - CONTEXT_WINDOW_TURNS);
  if (targetThroughTurn <= existingSummaryThroughTurn) {
    return { shouldRefresh: false, targetThroughTurn: existingSummaryThroughTurn };
  }
  if (existingSummaryThroughTurn === 0) {
    return { shouldRefresh: true, targetThroughTurn };
  }
  if (targetThroughTurn - existingSummaryThroughTurn >= SUMMARY_REFRESH_STRIDE) {
    return { shouldRefresh: true, targetThroughTurn };
  }
  return { shouldRefresh: false, targetThroughTurn: existingSummaryThroughTurn };
}

/**
 * Formats the delta slice of turns that need to be merged into the rolling summary.
 */
export function buildSummaryDeltaTurns(
  turns: ContextTurnLike[],
  existingSummaryThroughTurn: number,
  targetThroughTurn: number
): string {
  const start = Math.max(0, existingSummaryThroughTurn);
  const end = Math.min(turns.length, targetThroughTurn);
  return turns
    .slice(start, end)
    .map((t) => formatDenoisedTurn(t))
    .join('\n\n');
}

/**
 * Builds the denoised, token-capped story context:
 * - Story title + prologue (capped)
 * - Rolling summary covering turns 1..summaryThrough (when present)
 * - Last 8 turns in pure denoised prose (sliding window)
 */
export function buildDenoisedStoryContext(params: {
  title: string;
  prologue: string;
  recentTurns: ContextTurnLike[];
  rollingSummary?: string;
  rollingSummaryThroughTurn?: number;
  windowSize?: number;
}): string {
  const windowSize = params.windowSize ?? CONTEXT_WINDOW_TURNS;
  const sections: string[] = [];

  const cleanTitle = (params.title || '未命名故事').trim();
  const cleanPrologue = params.prologue.trim().slice(0, MAX_PROLOGUE_CHARS);
  sections.push(`《${cleanTitle}》开篇：${cleanPrologue}`);

  const summary = (params.rollingSummary || '').trim().slice(0, MAX_SUMMARY_CHARS);
  if (summary) {
    const through = params.rollingSummaryThroughTurn || 0;
    const label = through > 0 ? `前情摘要（1~${through}回合）` : '前情摘要';
    sections.push(`【${label}】\n${summary}`);
  }

  const tail = params.recentTurns.slice(-windowSize);
  if (tail.length > 0) {
    sections.push(
      `【近期剧情】\n${tail.map((t) => formatDenoisedTurn(t)).join('\n\n')}`
    );
  }

  return sections.join('\n\n');
}
