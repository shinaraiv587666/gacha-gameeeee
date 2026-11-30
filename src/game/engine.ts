import type {
  ConditionCard,
  Participant,
  StorySession,
  StoryTurn,
} from '../types/story';

export function countCharacters(text: string): number {
  return text.replace(/\s+/g, '').length;
}

export function drawConditionCard(
  deck: ConditionCard[],
  usedCardIds: string[],
  rng: () => number = Math.random
): { card: ConditionCard; nextUsedIds: string[] } {
  if (deck.length === 0) {
    throw new Error('Inspiration word deck cannot be empty');
  }
  const available = deck.filter((card) => !usedCardIds.includes(card.id));
  const pool = available.length > 0 ? available : deck;
  const idx = Math.min(pool.length - 1, Math.floor(rng() * pool.length));
  const card = pool[idx];
  const nextUsedIds =
    available.length > 0 ? [...usedCardIds, card.id] : [card.id];
  return { card, nextUsedIds };
}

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
  avgCharsPerTurn: number;
}

export function computeSessionStats(
  prologue: string,
  turns: StoryTurn[]
): SessionStats {
  let totalWords = countCharacters(prologue);
  let playerWords = 0;

  for (const turn of turns) {
    const expText = turn.gmOutcome.expansion || turn.gmOutcome.gmContinuation;
    const turnPlayerLen = countCharacters(turn.playerText);
    playerWords += turnPlayerLen;
    totalWords += turnPlayerLen + countCharacters(expText);
  }

  return {
    turnCount: turns.length,
    totalWords,
    avgCharsPerTurn:
      turns.length > 0 ? Math.round(playerWords / turns.length) : 0,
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
    const commentText = (
      turn.gmOutcome.comment ||
      turn.gmOutcome.cardFeedback ||
      ''
    ).trim();
    const expText = (
      turn.gmOutcome.expansion ||
      turn.gmOutcome.gmContinuation ||
      ''
    ).trim();
    if (includeGmLogs) {
      lines.push(
        `--- 第 ${turn.turnNumber} 回合 · ${turn.authorName}${turn.isAiStandIn ? '（Auto-Complete）' : ''} ---`
      );
    }
    lines.push(turn.playerText);
    if (includeGmLogs && commentText) {
      lines.push(`[@RuntimeEngine] ${commentText}`);
    }
    if (expText) {
      lines.push(expText);
    }
    lines.push('');
  }

  if (session.finale) {
    lines.push('==============================');
    lines.push('【结项复盘摘要】');
    lines.push(session.finale.plotSummary);
    lines.push('');
    lines.push('【成员评定】');
    for (const award of session.finale.awards) {
      lines.push(
        `· ${award.participantName} ——「${award.awardTitle}」：${award.roastCommentary}（名场面：“${award.highlightQuote}”）`
      );
    }
  }

  return lines.join('\n');
}
