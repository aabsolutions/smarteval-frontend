export type ContentType = 'questions' | 'pairs' | 'groups' | 'words' | 'items';

export interface QuestionItem {
  statement: string;
  options: string[];
  correctAnswers: string[];
  imageUrl?: string;
  sourceQuestionId?: string;
}

export interface PairItem {
  left: string;
  right: string;
  sourceQuestionId?: string;
}

export interface GroupItem {
  category: string;
  items: string[];
}

export interface WordItem {
  word: string;
  hint?: string;
  sourceQuestionId?: string;
}

export interface TextItem {
  text: string;
}

export interface ContentMap {
  questions: QuestionItem[];
  pairs: PairItem[];
  groups: GroupItem[];
  words: WordItem[];
  items: TextItem[];
}

/** Unión discriminada: al chequear contentType, TypeScript conoce la forma de content. */
export type ActivityContent = {
  [T in ContentType]: { contentType: T; content: ContentMap[T] };
}[ContentType];

export interface ActivitySettings {
  /** Límite total de la partida. 0 = sin límite. */
  timerSeconds: number;
  shuffle: boolean;
}

export type SaveActivityPayload = ActivityContent & {
  title: string;
  templateKey: string;
  settings: ActivitySettings;
};

/** Presente solo mientras el link está activo. */
export interface ActivityShare {
  slug: string;
  showLeaderboard: boolean;
  expiresAt?: string;
}

export interface SharePayload {
  enabled: boolean;
  showLeaderboard: boolean;
  expiresAt: string | null;
}

export type Activity = SaveActivityPayload & { _id: string; share?: ActivityShare };

export type PublicActivity = SaveActivityPayload & { showLeaderboard: boolean };

export interface PlayScore {
  score: number;
  maxScore: number;
  durationMs: number;
}

export type LeaderboardRow = PlayScore & { nickname: string };

export type PlayResult = LeaderboardRow & { _id: string; finishedAt: string };

export interface ActivitySummary {
  _id: string;
  title: string;
  contentType: ContentType;
  templateKey: string;
  itemCount: number;
  updatedAt: string;
  share?: ActivityShare;
}

export type ImportableType = 'questions' | 'pairs' | 'words';

export interface ImportResult {
  content: unknown[];
  skipped: { questionId: string; statement: string; reason: string }[];
}

export const CONTENT_LABELS: Record<ContentType, string> = {
  questions: 'Preguntas',
  pairs: 'Pares',
  groups: 'Categorías',
  words: 'Palabras',
  items: 'Lista simple',
};

/** El ErrorInterceptor del proyecto entrega el mensaje suelto: string o string[]. */
export function errorMessage(err: unknown, fallback: string): string {
  const message = Array.isArray(err) ? err[0] : err;
  return typeof message === 'string' && message ? message : fallback;
}
