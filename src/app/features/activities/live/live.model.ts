/** Espejo de backend/src/activities/live: si cambia una forma, cambia la otra. */
export type LiveMode = 'quiz' | 'truefalse' | 'anagram';
export type LiveStatus = 'lobby' | 'question' | 'reveal' | 'finished';

export const ROUND_SECONDS = [10, 20, 30, 60, 90];

export interface LiveRound {
  kind: 'choice' | 'anagram';
  statement: string;
  imageUrl?: string;
  candidate?: string;
  options: string[];
  multiple: boolean;
  cells?: (string | null)[];
  tiles?: string[];
}

export interface LiveReveal {
  correct: string[];
  answerText: string;
  /** Cuántos eligieron cada opción, en el orden de `options`. */
  counts: number[];
  correctCount: number;
  answeredCount: number;
}

export interface LiveRankingRow {
  rank: number;
  name: string;
  score: number;
}

export interface LiveState {
  sessionId: string;
  title: string;
  status: LiveStatus;
  roundIndex: number;
  totalRounds: number;
  roundSeconds: number;
  remainingMs: number;
  round: LiveRound | null;
  reveal: LiveReveal | null;
  ranking: LiveRankingRow[] | null;
}

/** Lo propio de cada alumno. El resultado llega recién cuando cierra la ronda. */
export interface LiveMe {
  roundIndex: number;
  values: string[] | null;
  correct?: boolean;
  points?: number;
  score?: number;
  rank?: number | null;
  correctAnswers?: number;
}

export interface LiveRoster {
  pin: string;
  participants: { userId: string; name: string; online: boolean; answered: boolean }[];
}

export interface LiveError {
  code: 'AUTH_REQUIRED' | 'PIN_INVALID' | 'NOT_ALLOWED' | 'ROUND_CLOSED' | 'VALIDATION' | 'INTERNAL';
  message: string;
}
