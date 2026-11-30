import type {
  ConditionCard,
  DiceRollOutcome,
  FinaleReport,
  LlmTokenUsage,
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
    prologue: params.session.prologue,
    recentTurns: params.session.turns,
    rollingSummary: params.session.rollingSummary ?? '',
    rollingSummaryThroughTurn: params.session.rollingSummaryThroughTurn ?? 0,
    authorName: params.authorName,
    playerText: params.playerText,
    conditionCard: params.conditionCard,
    roll: params.roll,
    turnNumber: params.turnNumber,
    strictCardMatched: params.strictCardMatched,
  });
}

export async function requestAiConditionCard(params: {
  session: Pick<
    StorySession,
    | 'title'
    | 'prologue'
    | 'turns'
    | 'activeCard'
    | 'rollingSummary'
    | 'rollingSummaryThroughTurn'
  >;
  excludePrompts?: string[];
  preferType?: 'keyword' | 'event';
}): Promise<{ card: ConditionCard; usage?: LlmTokenUsage }> {
  return postJson<{ card: ConditionCard; usage?: LlmTokenUsage }>(
    '/api/ai/condition-card',
    {
      title: params.session.title,
      prologue: params.session.prologue,
      recentTurns: params.session.turns,
      rollingSummary: params.session.rollingSummary ?? '',
      rollingSummaryThroughTurn: params.session.rollingSummaryThroughTurn ?? 0,
      excludePrompts: params.excludePrompts ?? [params.session.activeCard.prompt],
      preferType: params.preferType,
    }
  );
}

export async function requestAiPolish(params: {
  draft: string;
  prologue: string;
  conditionCard: ConditionCard;
}): Promise<{ polishedText: string; editNote: string; usage?: LlmTokenUsage }> {
  return postJson<{
    polishedText: string;
    editNote: string;
    usage?: LlmTokenUsage;
  }>('/api/ai/polish', params);
}

export async function requestAiTeammateTurn(params: {
  mode: 'teammate' | 'stand_in';
  session: StorySession;
  participant: Participant;
  conditionCard: ConditionCard;
}): Promise<{ actionText: string; usage?: LlmTokenUsage }> {
  return postJson<{ actionText: string; usage?: LlmTokenUsage }>(
    '/api/ai/teammate-turn',
    {
      mode: params.mode,
      title: params.session.title,
      prologue: params.session.prologue,
      recentTurns: params.session.turns,
      rollingSummary: params.session.rollingSummary ?? '',
      rollingSummaryThroughTurn: params.session.rollingSummaryThroughTurn ?? 0,
      participant: params.participant,
      conditionCard: params.conditionCard,
    }
  );
}

export async function requestAiFinale(params: {
  session: StorySession;
}): Promise<FinaleReport & { usage?: LlmTokenUsage }> {
  return postJson<FinaleReport & { usage?: LlmTokenUsage }>('/api/ai/finale', {
    title: params.session.title,
    prologue: params.session.prologue,
    rollingSummary: params.session.rollingSummary ?? '',
    rollingSummaryThroughTurn: params.session.rollingSummaryThroughTurn ?? 0,
    participants: params.session.participants,
    turns: params.session.turns as StoryTurn[],
  });
}

export async function requestAiRandomTeammate(params: {
  prologue?: string;
  existingNames?: string[];
}): Promise<{ name: string; personality: string; usage?: LlmTokenUsage }> {
  return postJson<{ name: string; personality: string; usage?: LlmTokenUsage }>(
    '/api/ai/random-teammate',
    {
      prologue: params.prologue ?? '',
      existingNames: params.existingNames ?? [],
    }
  );
}
