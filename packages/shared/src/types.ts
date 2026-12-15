export type HintPenaltyMode = 'points' | 'lock' | 'both';
export type AppLanguage = 'es' | 'en' | 'pt';
export type BotDifficulty = 'easy' | 'medium' | 'hard';

export function isAppLanguage(value: unknown): value is AppLanguage {
  return value === 'es' || value === 'en' || value === 'pt';
}

export function isBotDifficulty(value: unknown): value is BotDifficulty {
  return value === 'easy' || value === 'medium' || value === 'hard';
}

export interface GameConfig {
  categories: string[];
  allowedLetters: string[];
  timeLimitSeconds: number;
  totalRounds: number;
  validateLetter: boolean;
  disallowSameWordAcrossCategories?: boolean;
  aiValidation: boolean;
  debateEnabled?: boolean;
  letterRoulette?: boolean;
  language?: AppLanguage;
  soloBotEnabled?: boolean;
  soloBotDifficulty?: BotDifficulty;
  soloBotCount?: number;
  hintsEnabled: boolean;
  hintPenaltyMode: HintPenaltyMode;
  hintPenaltyPoints: number;
  hintLockSeconds: number;
}

export type RoomPhase = 'lobby' | 'playing' | 'scoring' | 'results' | 'finished';

export interface PlayerInfo {
  id: string;
  name: string;
  avatarId?: string;
  avatarBg?: string;
  isHost: boolean;
  totalScore: number;
  filledCount: number;
  connected: boolean;
}

export interface RoomSnapshot {
  roomCode: string;
  hostId: string;
  phase: RoomPhase;
  config: GameConfig;
  currentRound: number;
  currentLetter: string;
  roundEndsAt: number | null;
  serverNow: number;
  serverIps: string[];
  serverPort: number;
  players: PlayerInfo[];
}

export type ScoreReason =
  | 'unique'
  | 'duplicate'
  | 'empty'
  | 'wrong_letter'
  | 'invalid';

export interface CategoryScoreEntry {
  playerId: string;
  playerName: string;
  word: string;
  points: number;
  reason: ScoreReason;
  invalidDetail?: string;
  matchedWith: string[];
}

export interface CategoryResult {
  category: string;
  entries: CategoryScoreEntry[];
}

export interface LeaderboardEntry {
  playerId: string;
  playerName: string;
  avatarId?: string;
  avatarBg?: string;
  roundScore: number;
  totalScore: number;
  hintsUsed?: number;
  hintPenalty?: number;
  isHost: boolean;
  /** Standard Competition Ranking position (1, 1, 3, 4...) */
  rank?: number;
  /** True when this player pressed STOP to end the round */
  stoppedRound?: boolean;
  /** True when this player broke a points tie specifically by pressing STOP */
  wonTiebreak?: boolean;
}

export interface RoundResults {
  roundNumber: number;
  totalRounds: number;
  letter: string;
  stopReason: 'stop' | 'timeout';
  stoppedByName: string | null;
  stoppedByPlayerId?: string | null;
  categoryResults: CategoryResult[];
  roundScores: Record<string, number>;
  leaderboard: LeaderboardEntry[];
  isFinalRound: boolean;
  validatedBy?: 'gemini' | 'local';
  /** Map of `makeValidationKey(category, word)` -> debate resolution for this round */
  debatedOutcomes?: Record<string, 'approved' | 'rejected'>;
}

export type DebateVoteChoice = 'valid' | 'invalid';
export type DebateStatus = 'voting' | 'approved' | 'rejected';

export function isDebateVoteChoice(value: unknown): value is DebateVoteChoice {
  return value === 'valid' || value === 'invalid';
}

export interface WordDebateState {
  id: string;
  roundNumber: number;
  category: string;
  word: string;
  letter: string;
  targetPlayerId: string;
  targetPlayerName: string;
  /** All players in this category who wrote this same normalized word */
  affectedPlayerIds: string[];
  affectedPlayerNames: string[];
  initiatedByPlayerId: string;
  initiatedByName: string;
  eligibleVoterIds: string[];
  votes: Record<string, DebateVoteChoice>;
  status: DebateStatus;
  startedAt: number;
  endsAt: number;
  serverNow: number;
  /** True only when AI validation is active for this room/round */
  canUseAiDefinition: boolean;
  definitionLoading?: boolean;
  definition?: string | null;
  definitionError?: string | null;
}

export type ReactionId = 'happy' | 'sad' | 'peeking' | 'hourglass' | 'celebrate';

export const VALID_REACTION_IDS: readonly ReactionId[] = [
  'happy',
  'sad',
  'peeking',
  'hourglass',
  'celebrate',
] as const;

export function isReactionId(value: unknown): value is ReactionId {
  return (
    typeof value === 'string' &&
    (VALID_REACTION_IDS as readonly string[]).includes(value)
  );
}

export interface PlayerReactionEvent {
  id: string;
  playerId: string;
  playerName: string;
  avatarId?: string;
  avatarBg?: string;
  reactionId: ReactionId;
  timestamp: number;
}

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'local';

// Shared API contract between apps/mobile and apps/api (Zero PII)
export interface ApiValidateWordItem {
  id: number;
  category: string;
  word: string;
  letter?: string;
}

export interface ApiValidateRoundRequest {
  items: ApiValidateWordItem[];
  lang?: AppLanguage;
}

export interface ApiValidateVerdict {
  id: number;
  valid: boolean;
  reason: string;
  source: 'cache' | 'gemini' | 'local';
}

export interface ApiValidateRoundResponse {
  verdicts: ApiValidateVerdict[];
  usedAi: boolean;
}

export interface ApiHintRequest {
  category: string;
  letter: string;
  lang?: AppLanguage;
}

export interface ApiHintResponse {
  word: string | null;
}

export interface ApiDefineWordRequest {
  category: string;
  word: string;
  lang?: AppLanguage;
}

export interface ApiDefineWordResponse {
  definition: string | null;
  exists: boolean;
  source?: 'cache' | 'gemini';
}

export type KpiEventName =
  | 'room_created_online'
  | 'room_created_lan'
  | 'game_started_online'
  | 'game_started_lan'
  | 'game_started_solo'
  | 'debate_started'
  | 'debate_approved'
  | 'debate_rejected';

export interface ApiKpiEventRequest {
  event: KpiEventName;
}
