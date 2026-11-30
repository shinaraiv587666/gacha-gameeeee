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

export interface DiceRollOutcome {
  roll: number;
  tier: RollTier;
  tierLabel: string;
  cardIntegrated: boolean;
  cardFeedback: string;
  gmContinuation: string;
  criticalTwist?: string;
  suggestEnding?: boolean;
  endingReason?: string;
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

export interface GenrePreset {
  id: string;
  name: string;
  subtitle: string;
  defaultTitle: string;
  openingPrologue: string;
  altOpenings: string[];
  coverImage: string;
  fallbackBg: string;
  toneGuide: string;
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
  phase: 'generating' | 'rolling' | 'locked' | 'revealing';
  displayRoll: number;
  gmOutcome?: DiceRollOutcome;
}
