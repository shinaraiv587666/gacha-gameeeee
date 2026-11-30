import type {
  ConditionCard,
  Participant,
  RollTier,
  StorySession,
  StoryTurn,
} from '../types/story';

export interface RollTierMeta {
  tier: RollTier;
  tierLabel: string;
  summary: string;
}

export function classifyRoll(roll: number): RollTierMeta {
  const clamped = Math.max(1, Math.min(20, Math.round(roll)));
  if (clamped <= 5) {
    return {
      tier: 'crit_fail',
      tierLabel: '大失败',
      summary: '命运急转直下，触发意料之外的离谱反转',
    };
  }
  if (clamped <= 10) {
    return {
      tier: 'partial',
      tierLabel: '勉强过关',
      summary: '险些翻车，达成部分目标但附带麻烦代价',
    };
  }
  if (clamped <= 17) {
    return {
      tier: 'success',
      tierLabel: '成功',
      summary: '行动稳妥落地，剧情顺利推进',
    };
  }
  return {
    tier: 'crit_success',
    tierLabel: '大成功',
    summary: '命运眷顾，超常发挥并收获全场高光',
  };
}

export function rollD20(rng: () => number = Math.random): number {
  const value = Math.floor(rng() * 20) + 1;
  return Math.max(1, Math.min(20, value));
}

export function countCharacters(text: string): number {
  return text.replace(/\s+/g, '').length;
}

export function drawConditionCard(
  deck: ConditionCard[],
  usedCardIds: string[],
  rng: () => number = Math.random
): { card: ConditionCard; nextUsedIds: string[] } {
  if (deck.length === 0) {
    throw new Error('Condition card deck cannot be empty');
  }
  const available = deck.filter((card) => !usedCardIds.includes(card.id));
  const pool = available.length > 0 ? available : deck;
  const idx = Math.min(pool.length - 1, Math.floor(rng() * pool.length));
  const card = pool[idx];
  const nextUsedIds =
    available.length > 0 ? [...usedCardIds, card.id] : [card.id];
  return { card, nextUsedIds };
}

/**
 * Checks whether player text is empty, pure digits, or repeated gibberish (e.g. "111", "aaa").
 */
export function isGibberishInput(text: string): boolean {
  const normalized = text.trim();
  const contentOnly = normalized.replace(/[\s\p{P}\p{S}]+/gu, '');
  if (contentOnly.length < 2) return true;
  if (/^\d+$/.test(contentOnly)) return true;
  if (/^(.)\1+$/.test(contentOnly)) return true;
  return false;
}

/**
 * Checks if player text organically echoes an optional 2-4 char bonus token
 * from a background EnvEvent card (never required, never penalized).
 */
export function checkEnvEventBonus(text: string, card: ConditionCard): boolean {
  if (card.type !== 'event' || isGibberishInput(text)) return false;
  const normalized = text.trim();
  if (card.matchTokens && card.matchTokens.length > 0) {
    return card.matchTokens.some(
      (tok) => tok.length >= 2 && tok.length <= 5 && normalized.includes(tok)
    );
  }
  return false;
}

/**
 * Validates condition card rules:
 * - keyword (Assert): strictly requires the 2-5 char keyword (or core token) to appear.
 * - event (W/EnvEvent): background scene prompt only; NEVER runs exact-sentence string
 *   matching — any non-gibberish narrative response passes without penalty.
 */
export function validateConditionCard(
  text: string,
  card: ConditionCard
): boolean {
  if (isGibberishInput(text)) return false;
  const normalized = text.trim();

  if (card.type === 'event') {
    return true;
  }

  if (normalized.includes(card.prompt)) return true;

  // Strip optional leading quantity/measure word like 一盘 / 一枚 / 半张
  const core = card.prompt.replace(/^[一两半][盘张本个把件块串条只枚份阵句]/, '');
  if (core.length >= 2 && normalized.includes(core)) return true;

  if (card.matchTokens && card.matchTokens.length > 0) {
    return card.matchTokens.some(
      (tok) => tok.length >= 2 && normalized.includes(tok)
    );
  }

  const afterDe = core.split('的').pop() ?? '';
  if (afterDe.length >= 2 && normalized.includes(afterDe)) return true;

  return false;
}

// Backwards-compatible alias
export const checkKeywordHeuristic = validateConditionCard;

export function getNextTurnIndex(
  participants: Participant[],
  currentIndex: number
): number {
  if (participants.length === 0) return 0;
  return (currentIndex + 1) % participants.length;
}

export function removeParticipantFromQueue(
  participants: Participant[],
  currentTurnIndex: number,
  targetId: string
): {
  participants: Participant[];
  currentTurnIndex: number;
  removed: boolean;
  reason?: string;
} {
  const targetIdx = participants.findIndex((p) => p.id === targetId);
  if (targetIdx === -1) {
    return { participants, currentTurnIndex, removed: false, reason: '未找到该成员' };
  }
  const target = participants[targetIdx];
  if (target.isHost) {
    return { participants, currentTurnIndex, removed: false, reason: '房主无法被移出房间' };
  }
  if (participants.length <= 1) {
    return { participants, currentTurnIndex, removed: false, reason: '房间至少需要保留 1 位参与者' };
  }
  const nextList = participants.filter((p) => p.id !== targetId);
  let nextTurnIndex = currentTurnIndex;
  if (targetIdx < currentTurnIndex) {
    nextTurnIndex = currentTurnIndex - 1;
  } else if (targetIdx === currentTurnIndex) {
    nextTurnIndex = currentTurnIndex % nextList.length;
  }
  return {
    participants: nextList,
    currentTurnIndex: nextTurnIndex,
    removed: true,
  };
}

export interface SessionStats {
  turnCount: number;
  totalWords: number;
  averageRoll: number | null;
  critFailCount: number;
  critSuccessCount: number;
}

export function computeSessionStats(
  prologue: string,
  turns: StoryTurn[]
): SessionStats {
  let totalWords = countCharacters(prologue);
  let rollSum = 0;
  let critFailCount = 0;
  let critSuccessCount = 0;

  for (const turn of turns) {
    const expText = turn.gmOutcome.expansion || turn.gmOutcome.gmContinuation;
    const twistText =
      turn.gmOutcome.tier === 'crit_fail'
        ? turn.gmOutcome.twist || turn.gmOutcome.criticalTwist || ''
        : '';
    totalWords +=
      countCharacters(turn.playerText) +
      countCharacters(expText) +
      countCharacters(twistText);
    rollSum += turn.gmOutcome.roll;
    if (turn.gmOutcome.tier === 'crit_fail') critFailCount += 1;
    if (turn.gmOutcome.tier === 'crit_success') critSuccessCount += 1;
  }

  return {
    turnCount: turns.length,
    totalWords,
    averageRoll:
      turns.length > 0 ? Math.round((rollSum / turns.length) * 10) / 10 : null,
    critFailCount,
    critSuccessCount,
  };
}

export function generateRoomCode(rng: () => number = Math.random): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += chars[Math.floor(rng() * chars.length)];
  }
  return code;
}

export function exportNovelText(
  session: StorySession,
  includeGmLogs: boolean
): string {
  const displayTitle = session.finale?.absurdTitle || session.title;
  const lines: string[] = [
    `《${displayTitle}》`,
    session.finale?.subtitle ? `—— ${session.finale.subtitle}` : `题材：${session.genreName}`,
    `参与接龙：${session.participants.map((p) => p.name).join('、')}`,
    '',
    '【序章】',
    session.prologue,
    '',
  ];

  for (const turn of session.turns) {
    const expText = turn.gmOutcome.expansion || turn.gmOutcome.gmContinuation;
    const twistText =
      turn.gmOutcome.tier === 'crit_fail'
        ? turn.gmOutcome.twist || turn.gmOutcome.criticalTwist || ''
        : '';
    if (includeGmLogs) {
      lines.push(
        `--- 第 ${turn.turnNumber} 回合 · ${turn.authorName}${turn.isAiStandIn ? '（AI补位）' : ''} · 条件卡[${turn.conditionCard.prompt}] ---`
      );
    }
    lines.push(turn.playerText);
    lines.push(expText);
    if (includeGmLogs) {
      lines.push(
        `[AI 主持判定：D20 = ${turn.gmOutcome.roll} · ${turn.gmOutcome.tierLabel}${turn.gmOutcome.cardIntegrated ? ' · 已自然融入' : ' · 未触发词卡'}]`
      );
    }
    if (twistText) {
      if (includeGmLogs) {
        lines.push(`【大失败突发反转】${twistText}`);
      } else {
        lines.push(twistText);
      }
    }
    lines.push('');
  }

  if (session.finale) {
    lines.push('==============================');
    lines.push('【结案神总结】');
    lines.push(session.finale.plotSummary);
    lines.push('');
    lines.push('【离谱颁奖礼】');
    for (const award of session.finale.awards) {
      lines.push(
        `· ${award.participantName} ——「${award.awardTitle}」：${award.roastCommentary}（名场面：“${award.highlightQuote}”）`
      );
    }
  }

  return lines.join('\n');
}
