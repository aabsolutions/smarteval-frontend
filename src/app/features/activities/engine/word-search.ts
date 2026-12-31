import { ActivityContent } from '../models/activity.model';
import { ALPHABET, BuildOptions, BuildResult, evenChunks, letterKey, Rng, shuffled } from './game-models';

export interface HiddenWord {
  ref: string;
  /** Como la escribió el docente. */
  word: string;
  /** Como aparece en el tablero: mayúsculas, sin tildes ni espacios. */
  letters: string;
  /** Dónde se escondió, para mostrarla si no la encuentran. */
  cells: number[];
}

export interface WordSearchBoard {
  size: number;
  /** Fila por fila: la celda (fila, columna) es fila * size + columna. */
  grid: string[];
  words: HiddenWord[];
}

const MIN_SIZE = 8;
/** Con más columnas, en un celular las letras quedan imposibles de tocar. */
export const MAX_SIZE = 14;
const MIN_LETTERS = 3;
const MAX_WORDS = 10;
const TRIES_PER_SIZE = 10;
const TRIES_PER_WORD = 60;
/** [fila, columna]: horizontal, vertical y las dos diagonales, siempre de izquierda a derecha. */
const DIRECTIONS = [[0, 1], [1, 0], [1, 1], [-1, 1]];

type Entry = Omit<HiddenWord, 'cells'>;

/** Letras que ocupa una palabra en un tablero: mayúsculas, sin tildes, espacios ni guiones. */
export function boardLetters(word: string): string {
  return [...word.normalize('NFC')].filter((char) => /[\p{L}\p{N}]/u.test(char)).map(letterKey).join('');
}

/** Celdas entre dos extremos, o null si no están en línea recta o diagonal. */
export function lineBetween(from: number, to: number, size: number): number[] | null {
  const rows = Math.floor(to / size) - Math.floor(from / size);
  const cols = (to % size) - (from % size);
  if (rows !== 0 && cols !== 0 && Math.abs(rows) !== Math.abs(cols)) return null;
  const step = Math.sign(rows) * size + Math.sign(cols);
  return Array.from({ length: Math.max(Math.abs(rows), Math.abs(cols)) + 1 }, (_, i) => from + i * step);
}

/** Lleva el dedo a la dirección más cercana: nadie arrastra una diagonal perfecta. */
export function snapToLine(from: number, to: number, size: number): number {
  const [row, col] = [Math.floor(from / size), from % size];
  const rows = Math.floor(to / size) - row;
  const cols = (to % size) - col;
  const angle = Math.round(Math.atan2(rows, cols) / (Math.PI / 4)) * (Math.PI / 4);
  const [stepRow, stepCol] = [Math.round(Math.sin(angle)), Math.round(Math.cos(angle))];
  let length = Math.max(Math.abs(rows), Math.abs(cols));
  const inside = (value: number) => value >= 0 && value < size;
  while (!inside(row + stepRow * length) || !inside(col + stepCol * length)) length--;
  return (row + stepRow * length) * size + col + stepCol * length;
}

function placeWord(grid: (string | null)[], letters: string[], size: number, rng: Rng): number[] | null {
  const random = (count: number) => Math.floor(rng() * count);
  for (let attempt = 0; attempt < TRIES_PER_WORD; attempt++) {
    const [rows, cols] = DIRECTIONS[random(DIRECTIONS.length)];
    const free = size - letters.length + 1;
    const row = rows === 0 ? random(size) : random(free) + (rows < 0 ? letters.length - 1 : 0);
    const col = cols === 0 ? random(size) : random(free);
    const cells = letters.map((_, i) => (row + rows * i) * size + col + cols * i);
    if (cells.every((cell, i) => grid[cell] === null || grid[cell] === letters[i])) return cells;
  }
  return null;
}

function tryBoard(entries: Entry[], size: number, rng: Rng): { grid: (string | null)[]; words: HiddenWord[] } | null {
  const grid: (string | null)[] = Array(size * size).fill(null);
  const words: HiddenWord[] = [];
  // Las largas primero: son las que menos lugares tienen.
  for (const entry of [...entries].sort((a, b) => b.letters.length - a.letters.length)) {
    const letters = [...entry.letters];
    const cells = placeWord(grid, letters, size, rng);
    if (!cells) return null;
    cells.forEach((cell, i) => (grid[cell] = letters[i]));
    words.push({ ...entry, cells });
  }
  return { grid, words };
}

/** Último recurso: una palabra por fila. Siempre entra porque MAX_WORDS < MAX_SIZE. */
function oneWordPerRow(entries: Entry[]) {
  const grid: (string | null)[] = Array(MAX_SIZE * MAX_SIZE).fill(null);
  const words = entries.map((entry, row) => {
    const letters = [...entry.letters];
    const cells = letters.map((_, i) => row * MAX_SIZE + i);
    cells.forEach((cell, i) => (grid[cell] = letters[i]));
    return { ...entry, cells };
  });
  return { grid, words };
}

export function hideWords(entries: Entry[], rng: Rng): WordSearchBoard {
  const lengths = entries.map((entry) => [...entry.letters].length);
  const area = lengths.reduce((sum, length) => sum + length, 0) * 1.8;
  let size = Math.min(MAX_SIZE, Math.max(MIN_SIZE, ...lengths, Math.ceil(Math.sqrt(area))));
  let placed: ReturnType<typeof tryBoard> = null;
  for (; !placed && size <= MAX_SIZE; size += placed ? 0 : 1) {
    for (let attempt = 0; !placed && attempt < TRIES_PER_SIZE; attempt++) placed = tryBoard(entries, size, rng);
  }
  if (!placed) {
    placed = oneWordPerRow(entries);
    size = MAX_SIZE;
  }

  // Se rellena también con letras de las palabras: si no, una letra poco común delata dónde están.
  const filler = [...ALPHABET, ...entries.flatMap((entry) => [...entry.letters])];
  const { grid, words } = placed;
  return {
    size,
    grid: grid.map((letter) => letter ?? filler[Math.floor(rng() * filler.length)]),
    // En el orden recibido, no en el que se ubicaron.
    words: entries.map((entry) => words.find((word) => word.ref === entry.ref)!),
  };
}

export function buildWordSearch(activity: ActivityContent, { shuffle, rng }: BuildOptions): BuildResult<WordSearchBoard[]> {
  if (activity.contentType !== 'words') return { reason: 'Necesita contenido de tipo Palabras' };
  if (activity.content.length === 0) return { reason: 'Agregá al menos una palabra' };

  const entries: Entry[] = activity.content.map(({ word }, i) => ({
    ref: `${i}`,
    word,
    letters: boardLetters(word),
  }));
  const seen = new Map<string, string>();
  for (const { word, letters } of entries) {
    const { length } = [...letters];
    if (length < MIN_LETTERS || length > MAX_SIZE) {
      return { reason: `«${word}»: se necesitan entre ${MIN_LETTERS} y ${MAX_SIZE} letras` };
    }
    const same = seen.get(letters);
    if (same) return { reason: `«${same}» y «${word}» quedan iguales sin tildes ni espacios` };
    seen.set(letters, word);
  }
  const ordered = shuffle ? shuffled(entries, rng) : entries;
  return { model: evenChunks(ordered, MAX_WORDS).map((chunk) => hideWords(chunk, rng)) };
}
