import { mulberry32 } from '../../word-clouds/engine/word-cloud-layout';
import { ActivityContent } from '../models/activity.model';
import { buildWordSearch, lineBetween, snapToLine, WordSearchBoard } from './word-search';

const words = (...list: string[]): ActivityContent => ({ contentType: 'words', content: list.map((word) => ({ word })) });

function boardsOf(activity: ActivityContent, seed: number): WordSearchBoard[] {
  const result = buildWordSearch(activity, { shuffle: true, rng: mulberry32(seed) });
  if ('reason' in result) throw new Error(result.reason);
  return result.model;
}

/** Toda palabra está, en línea recta, y sus letras se leen en el tablero final. */
function expectSolvable(boards: WordSearchBoard[], count: number) {
  expect(boards.flatMap((board) => board.words.map((word) => word.ref)).length).toBe(count);
  for (const { size, grid, words: hidden } of boards) {
    expect(size).toBeLessThanOrEqual(14);
    expect(grid.length).toBe(size * size);
    expect(grid.every((letter) => [...letter].length === 1)).toBeTrue();
    for (const { letters, cells } of hidden) {
      expect(cells.map((cell) => grid[cell]).join('')).toBe(letters);
      expect(lineBetween(cells[0], cells[cells.length - 1], size)).toEqual(cells);
    }
  }
}

describe('word-search', () => {
  it('ubica todas las palabras con cualquier semilla', () => {
    const activity = words('ñandú', 'girasol', 'sol', 'Buenos Aires', 'té-verde', 'murciélago', 'pingüino', 'oso', 'casa', 'árbol', 'río', 'mar');
    for (let seed = 0; seed < 100; seed++) expectSolvable(boardsOf(activity, seed), 12);
  });

  it('no pierde palabras ni en el peor caso: diez de catorce letras sin nada en común', () => {
    const worst = words(...'ABCDEFGHIJ'.split('').map((letter) => letter.repeat(14)));
    for (let seed = 0; seed < 20; seed++) expectSolvable(boardsOf(worst, seed), 10);
  });

  it('quita tildes y espacios pero conserva la ñ', () => {
    const [board] = boardsOf(words('Año Nuevo', 'pingüino'), 1);
    expect(board.words.map((word) => word.letters).sort()).toEqual(['AÑONUEVO', 'PINGUINO']);
  });

  it('explica por qué no se puede armar', () => {
    const reason = (activity: ActivityContent) => {
      const result = buildWordSearch(activity, { shuffle: false, rng: mulberry32(1) });
      return 'reason' in result ? result.reason : '';
    };
    expect(reason(words('yo'))).toContain('«yo»');
    expect(reason(words('a'.repeat(15)))).toContain('14');
    expect(reason(words('papa', 'papá'))).toContain('iguales');
    expect(reason(words('ano', 'año'))).toBe('');
    expect(reason({ contentType: 'items', content: [{ text: 'a' }] })).toContain('Palabras');
  });

  it('une solo celdas en línea y ajusta el arrastre a la dirección más cercana', () => {
    expect(lineBetween(0, 3, 8)).toEqual([0, 1, 2, 3]);
    expect(lineBetween(18, 0, 8)).toEqual([18, 9, 0]);
    expect(lineBetween(0, 10, 8)).toBeNull();
    expect(snapToLine(0, 12, 8)).toBe(4); // fila 1, columna 4: casi horizontal
    expect(snapToLine(0, 29, 8)).toBe(45); // fila 3, columna 5: diagonal
    for (let from = 0; from < 64; from++) {
      for (let to = 0; to < 64; to++) {
        const end = snapToLine(from, to, 8);
        expect(end >= 0 && end < 64 && lineBetween(from, end, 8) !== null).toBeTrue();
      }
    }
  });
});
