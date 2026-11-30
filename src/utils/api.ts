import type {
  ConditionCard,
  DiceRollOutcome,
  FinaleReport,
  Participant,
  StorySession,
  StoryTurn,
} from '../types/story';

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      typeof data?.error === 'string'
        ? data.error
        : `请求失败（HTTP ${res.status}）`
    );
  }
  return data as T;
}

export async function requestGmResolve(params: {
  session: StorySession;
  authorName: string;
  playerText: string;
  conditionCard: ConditionCard;
  roll: number;
  turnNumber: number;
  strictCardMatched: boolean;
}): Promise<DiceRollOutcome> {
  return postJson<DiceRollOutcome>('/api/gm/resolve', {
    title: params.session.title,
    genreName: params.session.genreName,
    toneGuide: params.session.toneGuide,
    prologue: params.session.prologue,
    recentTurns: params.session.turns,
    authorName: params.authorName,
    playerText: params.playerText,
    conditionCard: params.conditionCard,
    roll: params.roll,
    turnNumber: params.turnNumber,
    strictCardMatched: params.strictCardMatched,
  });
}

export async function requestAiPolish(params: {
  draft: string;
  genreName: string;
  toneGuide: string;
  conditionCard: ConditionCard;
}): Promise<{ polishedText: string; editNote: string }> {
  return postJson<{ polishedText: string; editNote: string }>(
    '/api/ai/polish',
    params
  );
}

export async function requestAiTeammateTurn(params: {
  mode: 'teammate' | 'stand_in';
  session: StorySession;
  participant: Participant;
  conditionCard: ConditionCard;
}): Promise<{ actionText: string }> {
  return postJson<{ actionText: string }>('/api/ai/teammate-turn', {
    mode: params.mode,
    title: params.session.title,
    genreName: params.session.genreName,
    toneGuide: params.session.toneGuide,
    prologue: params.session.prologue,
    recentTurns: params.session.turns,
    participant: params.participant,
    conditionCard: params.conditionCard,
  });
}

export async function requestAiFinale(params: {
  session: StorySession;
}): Promise<FinaleReport> {
  return postJson<FinaleReport>('/api/ai/finale', {
    title: params.session.title,
    genreName: params.session.genreName,
    toneGuide: params.session.toneGuide,
    prologue: params.session.prologue,
    participants: params.session.participants,
    turns: params.session.turns as StoryTurn[],
  });
}
