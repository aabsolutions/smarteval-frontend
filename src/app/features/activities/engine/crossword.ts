import { ActivityContent } from '../models/activity.model';
import { BuildOptions, BuildResult, evenChunks, keyboardFor, Rng, shuffled } from './game-models';
import { boardLetters, MAX_SIZE } from './word-search';

export interface CrosswordWord {
  ref: string;
  word: string;
  hint: string;
  letters: string[];
  cells: number[];
  down: boolean;
  number: number;
}

export interface CrosswordBoard {
  rows: number;
  cols: number;
  /** Letra de cada celda, fila por fila; null es un casillero bloqueado. */
  solution: (string | null)[];
  words: CrosswordWord[];
  /** Palabras que no se cruzan con ninguna otra: van juntas en un tablero aparte. */
  loose: boolean;
}

export interface CrosswordModel {
  keys: string[];
  boards: CrosswordBoard[];
}

type Entry = Pick<CrosswordWord, 'ref' | 'word' | 'hint' | 'letters'>;
interface Slot { entry: Entry; row: number; col: number; down: boolean }
interface Cell { row: number; col: number; letter: string; across: boolean; down: boolean }
interface Layout { slots: Slot[]; area: number }

const MIN_LETTERS = 2;
const MAX_WORDS = 10;
const ATTEMPTS = 8;
/** Con una fila libre entre cada una, para que no se toquen. */
const MAX_LOOSE = Math.floor(MAX_SIZE / 2);

const keyOf = (row: number, col: number) => `${row},${col}`;

function bounds(slots: Slot[]) {
  const ends = slots.map(({ entry, row, col, down }) => ({
    row: row + (down ? entry.letters.length - 1 : 0),
    col: col + (down ? 0 : entry.letters.length - 1),
  }));
  const top = Math.min(...slots.map((slot) => slot.row));
  const left = Math.min(...slots.map((slot) => slot.col));
  return {
    top,
    left,
    rows: Math.max(...ends.map((end) => end.row)) - top + 1,
    cols: Math.max(...ends.map((end) => end.col)) - left + 1,
  };
}

/** Cantidad de cruces, o 0 si ahí no puede ir. */
function crossings(cells: Map<string, Cell>, { entry, row, col, down }: Slot): number {
  const [stepRow, stepCol] = down ? [1, 0] : [0, 1];
  const { length } = entry.letters;
  // Pegada a otra letra en su misma dirección formaría una palabra más larga.
  if (cells.has(keyOf(row - stepRow, col - stepCol))) return 0;
  if (cells.has(keyOf(row + stepRow * length, col + stepCol * length))) return 0;

  let count = 0;
  for (let i = 0; i < length; i++) {
    const [r, c] = [row + stepRow * i, col + stepCol * i];
    const cell = cells.get(keyOf(r, c));
    if (cell) {
      if (cell.letter !== entry.letters[i] || (down ? cell.down : cell.across)) return 0;
      count++;
    } else if (cells.has(keyOf(r + stepCol, c + stepRow)) || cells.has(keyOf(r - stepCol, c - stepRow))) {
      return 0; // Al costado de otra palabra se leerían combinaciones que no son palabras.
    }
  }
  return count;
}

function write(cells: Map<string, Cell>, { entry, row, col, down }: Slot) {
  entry.letters.forEach((letter, i) => {
    const [r, c] = down ? [row + i, col] : [row, col + i];
    const cell = cells.get(keyOf(r, c)) ?? { row: r, col: c, letter, across: false, down: false };
    cells.set(keyOf(r, c), { ...cell, across: cell.across || !down, down: cell.down || down });
  });
}

function bestSlot(cells: Map<string, Cell>, slots: Slot[], entry: Entry, rng: Rng): Slot | null {
  let best: { slot: Slot; score: number } | null = null;
  for (const cell of cells.values()) {
    if (cell.across && cell.down) continue;
    const down = cell.across;
    entry.letters.forEach((letter, i) => {
      if (letter !== cell.letter) return;
      const slot = { entry, down, row: cell.row - (down ? i : 0), col: cell.col - (down ? 0 : i) };
      const count = crossings(cells, slot);
      if (count === 0) return;
      const { rows, cols } = bounds([...slots, slot]);
      if (rows > MAX_SIZE || cols > MAX_SIZE) return;
      // Más cruces primero; después, el tablero más compacto.
      const score = count * 1000 - rows * cols + rng();
      if (!best || score > best.score) best = { slot, score };
    });
  }
  return (best as { slot: Slot } | null)?.slot ?? null;
}

function layOut(entries: Entry[], rng: Rng): Layout {
  const cells = new Map<string, Cell>();
  const slots: Slot[] = [];
  // Las largas primero, con algo de azar para que cada intento sea distinto.
  let pending = entries
    .map((entry) => ({ entry, weight: entry.letters.length + rng() * 4 }))
    .sort((a, b) => b.weight - a.weight)
    .map(({ entry }) => entry);

  // Una palabra sin cruce ahora puede tenerlo cuando entren las demás.
  for (let progress = true; progress && pending.length > 0; ) {
    const rest: Entry[] = [];
    for (const entry of pending) {
      const slot = slots.length === 0 ? { entry, row: 0, col: 0, down: false } : bestSlot(cells, slots, entry, rng);
      if (!slot) {
        rest.push(entry);
        continue;
      }
      slots.push(slot);
      write(cells, slot);
    }
    progress = rest.length < pending.length;
    pending = rest;
  }
  const { rows, cols } = bounds(slots);
  return { slots, area: rows * cols };
}

function bestLayout(entries: Entry[], rng: Rng): Layout {
  return Array.from({ length: ATTEMPTS }, () => layOut(entries, rng)).reduce((best, layout) =>
    layout.slots.length > best.slots.length || (layout.slots.length === best.slots.length && layout.area < best.area)
      ? layout
      : best);
}

function toBoard(slots: Slot[], loose: boolean): CrosswordBoard {
  const { top, left, rows, cols } = bounds(slots);
  const solution: (string | null)[] = Array(rows * cols).fill(null);
  const placed = slots.map(({ entry, row, col, down }) => {
    const start = (row - top) * cols + col - left;
    const cells = entry.letters.map((_, i) => start + i * (down ? cols : 1));
    cells.forEach((cell, i) => (solution[cell] = entry.letters[i]));
    return { ...entry, cells, down };
  });
  // Numeración de siempre: en orden de lectura, compartida si dos empiezan en la misma celda.
  const starts = [...new Set(placed.map((word) => word.cells[0]))].sort((a, b) => a - b);
  const words = placed
    .map((word) => ({ ...word, number: starts.indexOf(word.cells[0]) + 1 }))
    .sort((a, b) => Number(a.down) - Number(b.down) || a.number - b.number);
  return { rows, cols, solution, words, loose };
}

/** Ninguna palabra se pierde: el backend las cuenta todas para el puntaje máximo. */
export function crossWords(entries: Entry[], rng: Rng): CrosswordBoard[] {
  const boards: CrosswordBoard[] = [];
  let pending = entries;
  while (pending.length > 0) {
    const rest: Entry[] = [];
    for (const chunk of evenChunks(pending, MAX_WORDS)) {
      const { slots } = bestLayout(chunk, rng);
      if (slots.length < 2) {
        rest.push(...chunk);
        continue;
      }
      boards.push(toBoard(slots, false));
      rest.push(...chunk.filter((entry) => !slots.some((slot) => slot.entry === entry)));
    }
    if (rest.length === pending.length) break;
    pending = rest;
    if (rest.length === 0) return boards;
  }
  const loose = evenChunks(pending, MAX_LOOSE).map((chunk) =>
    toBoard(chunk.map((entry, i) => ({ entry, row: i * 2, col: 0, down: false })), true));
  return [...boards, ...loose];
}

export function buildCrossword(activity: ActivityContent, { shuffle, rng }: BuildOptions): BuildResult<CrosswordModel> {
  if (activity.contentType !== 'words') return { reason: 'Necesita contenido de tipo Palabras' };
  if (activity.content.length < 2) return { reason: 'Necesita al menos 2 palabras' };
  if (activity.content.some((entry) => !entry.hint)) return { reason: 'Todas las palabras necesitan pista' };

  const entries: Entry[] = activity.content.map(({ word, hint }, i) => ({
    ref: `${i}`,
    word,
    hint: hint ?? '',
    letters: [...boardLetters(word)],
  }));
  const bad = entries.find(({ letters }) => letters.length < MIN_LETTERS || letters.length > MAX_SIZE);
  if (bad) return { reason: `«${bad.word}»: se necesitan entre ${MIN_LETTERS} y ${MAX_SIZE} letras` };
  return {
    model: {
      keys: keyboardFor(entries.flatMap((entry) => entry.letters)),
      boards: crossWords(shuffle ? shuffled(entries, rng) : entries, rng),
    },
  };
}
