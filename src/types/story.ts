export type AppView = 'setup' | 'stage' | 'finale';

export type ParticipantKind = 'human' | 'ai';

export interface Participant {
  id: string;
  name: string;
  kind: ParticipantKind;
  isHost?: boolean;
  personaTitle: string;
  personaPrompt?: string;
  styleTag: string;
  accentHex: string;
}

export type ConditionCardType = 'keyword' | 'event';

export interface ConditionCard {
  id: string;
  type: ConditionCardType;
  label: string;
  prompt: string;
  hint: string;
  matchTokens?: string[];
}

export type RollTier = 'crit_fail' | 'partial' | 'success' | 'crit_success';

export interface LlmTokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface SessionTokenUsage {
  lastTotal: number;
  sessionTotal: number;
  lastPrompt?: number;
  lastCompletion?: number;
}

export interface DiceRollOutcome {
  roll: number;
  tier: RollTier;
  tierLabel: string;
  cardIntegrated: boolean;
  /** Decoupled structured fields from @RuntimeEngine */
  comment?: string;
  expansion?: string;
  twist?: string;
  /** Backward-compatible aliases kept in sync with comment / expansion / twist */
  cardFeedback: string;
  gmContinuation: string;
  criticalTwist?: string;
  suggestEnding?: boolean;
  endingReason?: string;
  nextCard?: ConditionCard;
  /** Optional rolling summary update persisted inside StorySession JSON (zero DB migration) */
  rollingSummary?: string;
  rollingSummaryThroughTurn?: number;
  /** Token usage reported by the upstream OpenAI-compatible provider */
  usage?: LlmTokenUsage;
}

export interface StoryTurn {
  id: string;
  turnNumber: number;
  authorId: string;
  authorName: string;
  authorKind: ParticipantKind;
  authorPersona: string;
  isAiStandIn?: boolean;
  conditionCard: ConditionCard;
  playerText: string;
  wasPolished?: boolean;
  gmOutcome: DiceRollOutcome;
  createdAt: string;
}

export interface ParticipantAward {
  participantId: string;
  participantName: string;
  participantKind: ParticipantKind;
  awardTitle: string;
  roastCommentary: string;
  highlightQuote: string;
  turnsCount: number;
  avgRoll: number | null;
}

export interface FinaleReport {
  absurdTitle: string;
  subtitle: string;
  plotSummary: string;
  climaxNote: string;
  iconicQuotes: Array<{
    speaker: string;
    quote: string;
    context: string;
  }>;
  awards: ParticipantAward[];
  generatedAt: string;
}

export interface StorySession {
  roomCode: string;
  title: string;
  genreId: string;
  genreName: string;
  toneGuide: string;
  prologue: string;
  participants: Participant[];
  currentTurnIndex: number;
  activeViewerId: string;
  isTurnLocked: boolean;
  lockedById: string | null;
  activeCard: ConditionCard;
  usedCardIds: string[];
  turns: StoryTurn[];
  endingSuggested: {
    active: boolean;
    reason: string;
    dismissed: boolean;
  };
  finale: FinaleReport | null;
  /** Persisted inside existing JSONB room state — no SQL schema migration required */
  rollingSummary?: string;
  rollingSummaryThroughTurn?: number;
  tokenUsage?: SessionTokenUsage;
}

export interface PendingResolution {
  id: string;
  turnNumber: number;
  authorId: string;
  authorName: string;
  authorKind: ParticipantKind;
  authorPersona: string;
  isAiStandIn: boolean;
  wasPolished: boolean;
  conditionCard: ConditionCard;
  playerText: string;
  phase:
    | 'generating'
    | 'evaluating'
    | 'comment'
    | 'expansion'
    | 'rolling'
    | 'dice_locked'
    | 'twist';
  displayRoll: number;
  gmOutcome?: DiceRollOutcome;
}
