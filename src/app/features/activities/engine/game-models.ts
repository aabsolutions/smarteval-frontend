import { ActivityContent, PairItem } from '../models/activity.model';

/** Generador inyectable en [0, 1): con semilla fija, las partidas son reproducibles. */
export type Rng = () => number;

export interface BuildOptions {
  shuffle: boolean;
  rng: Rng;
}

/** O hay modelo para jugar, o hay una razón que se le muestra al docente. */
export type BuildResult<T> = { model: T } | { reason: string };

/**
 * Primera respuesta del jugador a un elemento. `ref` es su índice en el contenido
 * ("3"), o "categoría:elemento" en grupos ("1:4"). El backend corrige con las
 * mismas refs en domain/answer-key.ts: si cambia una, cambia la otra.
 */
export interface PlayAnswer {
  ref: string;
  values: string[];
}

export interface QuizRound {
  ref: string;
  statement: string;
  options: string[];
  correct: string[];
  imageUrl?: string;
}

export interface MatchCard {
  id: number;
  text: string;
}

export interface MatchBoard {
  lefts: (MatchCard & { ref: string })[];
  rights: MatchCard[];
  /** Se compara por texto: dos lados B iguales son intercambiables. */
  answers: Record<number, string>;
}

const MAX_DISTRACTORS = 3;
const MAX_BOARD_PAIRS = 6;

export function shuffled<T>(items: readonly T[], rng: Rng): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function unique(items: string[]): string[] {
  return [...new Set(items)];
}

function withDistractors(correct: string, pool: string[], rng: Rng): string[] {
  const others = shuffled(unique(pool).filter((option) => option !== correct), rng);
  return shuffled([correct, ...others.slice(0, MAX_DISTRACTORS)], rng);
}

export function buildQuiz(activity: ActivityContent, { shuffle, rng }: BuildOptions): BuildResult<QuizRound[]> {
  let rounds: QuizRound[];

  switch (activity.contentType) {
    case 'questions':
      rounds = activity.content.map((q, i) => ({
        ref: `${i}`,
        statement: q.statement,
        // Verdadero/Falso se lee mejor en su orden natural.
        options: shuffle && q.options.length > 2 ? shuffled(q.options, rng) : q.options,
        correct: q.correctAnswers,
        imageUrl: q.imageUrl,
      }));
      break;
    case 'pairs': {
      const pool = activity.content.map((pair) => pair.right);
      if (unique(pool).length < 2) return { reason: 'Necesita al menos 2 respuestas distintas' };
      rounds = activity.content.map(({ left, right }, i) => ({
        ref: `${i}`,
        statement: left,
        options: withDistractors(right, pool, rng),
        correct: [right],
      }));
      break;
    }
    case 'words': {
      if (activity.content.some((entry) => !entry.hint)) return { reason: 'Todas las palabras necesitan pista' };
      const pool = activity.content.map((entry) => entry.word);
      if (pool.length < 2) return { reason: 'Necesita al menos 2 palabras' };
      rounds = activity.content.map(({ word, hint }, i) => ({
        ref: `${i}`,
        statement: hint ?? '',
        options: withDistractors(word, pool, rng),
        correct: [word],
      }));
      break;
    }
    case 'groups': {
      const groups = activity.content;
      rounds = groups.flatMap((group, g) =>
        group.items.flatMap((item, i) => {
          // Un elemento puede estar en dos categorías: la otra no sirve de distractor.
          const pool = groups.filter((other) => !other.items.includes(item)).map((other) => other.category);
          if (pool.length === 0) return [];
          return [{
            ref: `${g}:${i}`,
            statement: `¿A qué categoría pertenece «${item}»?`,
            options: withDistractors(group.category, pool, rng),
            correct: [group.category],
          }];
        }),
      );
      if (groups.length < 2 || rounds.length === 0) return { reason: 'Necesita al menos 2 categorías distintas' };
      break;
    }
    default:
      return { reason: 'No funciona con una lista simple' };
  }

  if (rounds.length === 0) return { reason: 'Agregá al menos una pregunta' };
  return { model: shuffle ? shuffled(rounds, rng) : rounds };
}

/** Al azar puede salir cada par en su fila, con la solución a la vista: se corre un lugar. */
function misaligned(cards: MatchCard[]): MatchCard[] {
  return cards.every((card, row) => card.id === row) ? [...cards.slice(1), cards[0]] : cards;
}

function toPairs(activity: ActivityContent): BuildResult<PairItem[]> {
  switch (activity.contentType) {
    case 'pairs':
      return { model: activity.content };
    case 'words':
      if (activity.content.some((entry) => !entry.hint)) return { reason: 'Todas las palabras necesitan pista' };
      return { model: activity.content.map(({ word, hint }) => ({ left: hint ?? '', right: word })) };
    case 'questions':
      if (activity.content.some((q) => q.correctAnswers.length !== 1)) {
        return { reason: 'Cada pregunta debe tener una sola respuesta correcta' };
      }
      return { model: activity.content.map((q) => ({ left: q.statement, right: q.correctAnswers[0] })) };
    default:
      return { reason: 'No funciona con este tipo de contenido' };
  }
}

export function buildMatch(activity: ActivityContent, { shuffle, rng }: BuildOptions): BuildResult<MatchBoard[]> {
  const result = toPairs(activity);
  if ('reason' in result) return result;
  if (unique(result.model.map((pair) => pair.right)).length < 2) {
    return { reason: 'Necesita al menos 2 parejas con respuestas distintas' };
  }
  // Dos lados A iguales con distinto B pueden dejar el tablero sin solución.
  if (unique(result.model.map((pair) => pair.left)).length !== result.model.length) {
    return { reason: 'Hay enunciados o pistas repetidos' };
  }

  const withRefs = result.model.map((pair, i) => ({ ...pair, ref: `${i}` }));
  const pairs = shuffle ? shuffled(withRefs, rng) : withRefs;
  // Tableros parejos: 7 pares son 4 + 3, no 6 + 1.
  const boardCount = Math.ceil(pairs.length / MAX_BOARD_PAIRS);
  const boards = Array.from({ length: boardCount }, (_, index) => {
    const start = Math.floor((index * pairs.length) / boardCount);
    const end = Math.floor(((index + 1) * pairs.length) / boardCount);
    const slice = pairs.slice(start, end);
    return {
      lefts: slice.map((pair, id) => ({ id, text: pair.left, ref: pair.ref })),
      rights: misaligned(shuffled(slice.map((pair, id) => ({ id, text: pair.right })), rng)),
      answers: Object.fromEntries(slice.map((pair, id) => [id, pair.right])),
    };
  });
  return { model: boards };
}

export function buildWheel(activity: ActivityContent, { shuffle, rng }: BuildOptions): BuildResult<string[]> {
  let labels: string[];
  switch (activity.contentType) {
    case 'questions': labels = activity.content.map((q) => q.statement); break;
    case 'pairs': labels = activity.content.map((pair) => pair.left); break;
    case 'groups': labels = activity.content.map((group) => group.category); break;
    case 'words': labels = activity.content.map((entry) => entry.word); break;
    case 'items': labels = activity.content.map((entry) => entry.text); break;
  }
  if (labels.length < 2) return { reason: 'Necesita al menos 2 elementos' };
  return { model: shuffle ? shuffled(labels, rng) : labels };
}
