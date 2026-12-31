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

export interface TrueFalseRound {
  ref: string;
  statement: string;
  /** Respuesta propuesta: el jugador dice si es correcta. */
  candidate: string;
  /** La pregunta ya era de verdadero/falso: se muestra el enunciado solo. */
  isPlain: boolean;
  isTrue: boolean;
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

export interface MemoryCard {
  id: number;
  text: string;
  side: 'A' | 'B';
  /** Solo en el lado A: elemento al que corresponde y texto de su pareja. */
  ref?: string;
  match?: string;
}

export interface SortChip {
  ref: string;
  text: string;
  category: string;
}

export interface SortModel {
  categories: string[];
  /** Tandas: con muchos elementos no entran todos en pantalla. */
  rounds: SortChip[][];
}

export interface HangmanRound {
  ref: string;
  word: string;
  hint?: string;
  /** `key` es la tecla que destapa la letra; null si se muestra desde el inicio. */
  cells: { char: string; key: string | null }[];
}

export interface HangmanModel {
  keys: string[];
  rounds: HangmanRound[];
}

export interface AnagramRound {
  ref: string;
  word: string;
  hint?: string;
  /** Un espacio o guion queda fijo en su lugar; null es un hueco para una letra. */
  cells: (string | null)[];
  solution: string[];
  tiles: string[];
}

export const ALPHABET: readonly string[] = [...'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ'];
const MAX_BOXES = 50;
const MAX_DISTRACTORS = 3;
const MAX_BOARD_PAIRS = 6;
const MAX_MEMORY_PAIRS = 8;
const MIN_MEMORY_PAIRS = 3;
const MAX_CARD_TEXT = 80;
const MAX_SORT_CATEGORIES = 8;
const MAX_SORT_CHIPS = 12;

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

/** Partes parejas: 7 elementos de a 6 son 3 + 4, no 6 + 1. */
export function evenChunks<T>(items: T[], max: number): T[][] {
  const count = Math.ceil(items.length / max);
  return Array.from({ length: count }, (_, index) =>
    items.slice(Math.floor((index * items.length) / count), Math.floor(((index + 1) * items.length) / count)));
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

/** Sale de las rondas del quiz: mismo contenido, mismas refs, una sola opción a la vista. */
export function buildTrueFalse(activity: ActivityContent, options: BuildOptions): BuildResult<TrueFalseRound[]> {
  const quiz = buildQuiz(activity, options);
  if ('reason' in quiz) return quiz;
  // Mitad y mitad: con una moneda por ronda puede salir casi todo verdadero.
  const wantTrue = shuffled(quiz.model.map((_, i) => i % 2 === 0), options.rng);
  return {
    model: quiz.model.map(({ ref, statement, options: all, correct, imageUrl }, i) => {
      const base = { ref, statement, correct, imageUrl };
      const plain = all.find((option) => option.toLowerCase() === 'verdadero');
      if (plain && all.length === 2 && all.some((option) => option.toLowerCase() === 'falso')) {
        return { ...base, candidate: plain, isPlain: true, isTrue: correct.includes(plain) };
      }
      const wrong = all.filter((option) => !correct.includes(option));
      const isTrue = wantTrue[i] || wrong.length === 0;
      return { ...base, candidate: shuffled(isTrue ? correct : wrong, options.rng)[0], isPlain: false, isTrue };
    }),
  };
}

export function buildBox(activity: ActivityContent, options: BuildOptions): BuildResult<QuizRound[]> {
  const quiz = buildQuiz(activity, options);
  if ('model' in quiz && quiz.model.length > MAX_BOXES) return { reason: `Admite hasta ${MAX_BOXES} preguntas` };
  return quiz;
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

/** Pares con su ref, sin ambigüedades que dejen un tablero sin solución. */
function playablePairs(
  activity: ActivityContent,
  { shuffle, rng }: BuildOptions,
): BuildResult<(PairItem & { ref: string })[]> {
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
  return { model: shuffle ? shuffled(withRefs, rng) : withRefs };
}

export function buildMatch(activity: ActivityContent, options: BuildOptions): BuildResult<MatchBoard[]> {
  const result = playablePairs(activity, options);
  if ('reason' in result) return result;
  const boards = evenChunks(result.model, MAX_BOARD_PAIRS).map((slice) => ({
    lefts: slice.map((pair, id) => ({ id, text: pair.left, ref: pair.ref })),
    rights: misaligned(shuffled(slice.map((pair, id) => ({ id, text: pair.right })), options.rng)),
    answers: Object.fromEntries(slice.map((pair, id) => [id, pair.right])),
  }));
  return { model: boards };
}

/** Las cartas se mezclan siempre: en orden, cada pareja quedaría una al lado de la otra. */
export function buildMemory(activity: ActivityContent, options: BuildOptions): BuildResult<MemoryCard[][]> {
  const result = playablePairs(activity, options);
  if ('reason' in result) return result;
  const pairs = result.model;
  if (pairs.length < MIN_MEMORY_PAIRS) return { reason: `Necesita al menos ${MIN_MEMORY_PAIRS} parejas` };
  if (pairs.some((pair) => pair.left.length > MAX_CARD_TEXT || pair.right.length > MAX_CARD_TEXT)) {
    return { reason: `Los textos pueden tener hasta ${MAX_CARD_TEXT} caracteres para entrar en una carta` };
  }
  const boards = evenChunks(pairs, MAX_MEMORY_PAIRS).map((slice) =>
    shuffled(
      slice.flatMap(({ left, right, ref }): Omit<MemoryCard, 'id'>[] => [
        { text: left, side: 'A', ref, match: right },
        { text: right, side: 'B' },
      ]),
      options.rng,
    ).map((card, id) => ({ ...card, id })));
  return { model: boards };
}

/** Los elementos se mezclan siempre: en orden, vendrían ya agrupados por categoría. */
export function buildSort(activity: ActivityContent, { rng }: BuildOptions): BuildResult<SortModel> {
  if (activity.contentType !== 'groups') return { reason: 'Necesita contenido de tipo Categorías' };
  const groups = activity.content;
  if (groups.length > MAX_SORT_CATEGORIES) return { reason: `Admite hasta ${MAX_SORT_CATEGORIES} categorías` };
  const chips = groups.flatMap(({ category, items }, g) =>
    items.flatMap((text, i) =>
      // Si está en todas las categorías no hay nada que ordenar; el backend omite los mismos.
      groups.every((other) => other.items.includes(text)) ? [] : [{ ref: `${g}:${i}`, text, category }]));
  if (groups.length < 2 || chips.length === 0) return { reason: 'Necesita al menos 2 categorías distintas' };
  return {
    model: {
      categories: groups.map((group) => group.category),
      rounds: evenChunks(shuffled(chips, rng), MAX_SORT_CHIPS),
    },
  };
}

/** Tecla de una letra: mayúscula y sin tilde. La Ñ se conserva porque es otra letra. */
export function letterKey(char: string): string {
  const upper = char.normalize('NFC').toUpperCase();
  return upper === 'Ñ' ? upper : upper.normalize('NFD').replace(/\p{M}/gu, '');
}

/** Abecedario más las letras de otros alfabetos o números que use la actividad. */
export function keyboardFor(used: string[]): string[] {
  return [...ALPHABET, ...unique(used).filter((key) => !ALPHABET.includes(key)).sort()];
}

export function buildHangman(activity: ActivityContent, { shuffle, rng }: BuildOptions): BuildResult<HangmanModel> {
  if (activity.contentType !== 'words') return { reason: 'Necesita contenido de tipo Palabras' };
  if (activity.content.length === 0) return { reason: 'Agregá al menos una palabra' };
  const rounds = activity.content.map(({ word, hint }, i) => ({
    ref: `${i}`,
    word,
    hint,
    cells: [...word.normalize('NFC')].map((char) => ({ char, key: /\p{L}/u.test(char) ? letterKey(char) : null })),
  }));
  // Un solo teclado para toda la actividad: uno por palabra delataría sus letras.
  const keys = keyboardFor(rounds.flatMap((round) => round.cells.flatMap((cell) => cell.key ?? [])));
  return { model: { keys, rounds: shuffle ? shuffled(rounds, rng) : rounds } };
}

/** Las letras se mezclan siempre; `shuffle` solo decide el orden de las palabras. */
export function buildAnagram(activity: ActivityContent, { shuffle, rng }: BuildOptions): BuildResult<AnagramRound[]> {
  if (activity.contentType !== 'words') return { reason: 'Necesita contenido de tipo Palabras' };
  if (activity.content.length === 0) return { reason: 'Agregá al menos una palabra' };
  const rounds = activity.content.map(({ word, hint }, i) => {
    const chars = [...word.normalize('NFC').toUpperCase()];
    const isFixed = (char: string) => /[' -]/.test(char);
    const solution = chars.filter((char) => !isFixed(char));
    const mixed = shuffled(solution, rng);
    return {
      ref: `${i}`,
      word,
      hint,
      cells: chars.map((char) => (isFixed(char) ? char : null)),
      solution,
      // Al azar puede salir ya resuelta: con dos letras distintas, correr un lugar la desarma.
      tiles: mixed.join('') === solution.join('') ? [...mixed.slice(1), mixed[0]] : mixed,
    };
  });
  const flat = rounds.find((round) => unique(round.solution).length < 2);
  if (flat) return { reason: `«${flat.word}» no se puede desordenar: necesita 2 letras distintas` };
  return { model: shuffle ? shuffled(rounds, rng) : rounds };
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
