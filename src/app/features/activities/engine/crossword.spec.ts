import { mulberry32 } from '../../word-clouds/engine/word-cloud-layout';
import { ActivityContent } from '../models/activity.model';
import { buildCrossword, CrosswordBoard } from './crossword';

const words = (...list: string[]): ActivityContent => ({
  contentType: 'words',
  content: list.map((word) => ({ word, hint: `pista de ${word}` })),
});

function boardsOf(activity: ActivityContent, seed: number): CrosswordBoard[] {
  const result = buildCrossword(activity, { shuffle: true, rng: mulberry32(seed) });
  if ('reason' in result) throw new Error(result.reason);
  return result.model.boards;
}

/** Todo lo que se lee de corrido en el tablero, en las dos direcciones. */
function runs({ rows, cols, solution }: CrosswordBoard): string[] {
  const at = (row: number, col: number) => solution[row * cols + col] ?? ' ';
  const lines = [
    ...Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => at(r, c)).join('')),
    ...Array.from({ length: cols }, (_, c) => Array.from({ length: rows }, (_, r) => at(r, c)).join('')),
  ];
  return lines.flatMap((line) => line.split(/ +/)).filter((run) => run.length > 1).sort();
}

function expectValid(boards: CrosswordBoard[], count: number) {
  const refs = boards.flatMap((board) => board.words.map((word) => word.ref));
  expect(refs.length).toBe(count);
  expect(new Set(refs).size).toBe(count);
  for (const board of boards) {
    expect(Math.max(board.rows, board.cols)).toBeLessThanOrEqual(14);
    // Exactamente las palabras: ninguna combinación accidental ni palabras pegadas.
    expect(runs(board)).toEqual(board.words.map((word) => word.letters.join('')).sort());
    for (const word of board.words) {
      expect(word.cells.map((cell) => board.solution[cell])).toEqual(word.letters);
      const crossed = board.words.some((other) => other !== word && other.cells.some((cell) => word.cells.includes(cell)));
      expect(crossed).toBe(!board.loose);
    }
  }
}

describe('crossword', () => {
  it('arma tableros válidos con cualquier semilla y sin perder palabras', () => {
    const activity = words(
      'ñandú', 'girasol', 'sol', 'solar', 'Buenos Aires', 'murciélago', 'pingüino', 'oso', 'casa',
      'árbol', 'río', 'mar', 'té', 'montaña', 'escuela', 'papa', 'papá',
    );
    for (let seed = 0; seed < 60; seed++) expectValid(boardsOf(activity, seed), 17);
  });

  it('junta en un tablero aparte las que no se cruzan', () => {
    const boards = boardsOf(words('gato', 'toro', 'xyz'), 1);
    expectValid(boards, 3);
    expect(boards.map((board) => board.loose)).toEqual([false, true]);
    expect(boards[1].words[0].word).toBe('xyz');
    expectValid(boardsOf(words(...'ABCDEFGHIJ'.split('').map((letter) => letter.repeat(14))), 1), 10);
  });

  it('numera en orden de lectura', () => {
    for (const board of boardsOf(words('gato', 'toro', 'sol', 'lago', 'rana'), 3)) {
      const sorted = [...board.words].sort((a, b) => a.cells[0] - b.cells[0]);
      sorted.forEach((word, i) => {
        if (i === 0) expect(word.number).toBe(1);
        else expect(word.number - sorted[i - 1].number).toBe(word.cells[0] === sorted[i - 1].cells[0] ? 0 : 1);
      });
    }
  });

  it('el contenido máximo se arma rápido: el editor lo recalcula en cada tecla', () => {
    const rng = mulberry32(5);
    const word = () => Array.from({ length: 4 + Math.floor(rng() * 9) }, () => 'aeioulrsntcdmp'[Math.floor(rng() * 14)]).join('');
    const activity = words(...Array.from({ length: 100 }, word));
    const startedAt = performance.now();
    expectValid(boardsOf(activity, 1), 100);
    expect(performance.now() - startedAt).toBeLessThan(1500);
  });

  it('explica por qué no se puede armar', () => {
    const reason = (activity: ActivityContent) => {
      const result = buildCrossword(activity, { shuffle: false, rng: mulberry32(1) });
      return 'reason' in result ? result.reason : '';
    };
    expect(reason({ contentType: 'words', content: [{ word: 'sol', hint: 'a' }, { word: 'mar' }] })).toContain('pista');
    expect(reason(words('sol'))).toContain('2 palabras');
    expect(reason(words('sol', 'a'.repeat(15)))).toContain('14');
    expect(reason({ contentType: 'items', content: [{ text: 'a' }] })).toContain('Palabras');
  });
});
