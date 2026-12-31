import { mulberry32 } from '../../word-clouds/engine/word-cloud-layout';
import { ActivityContent } from '../models/activity.model';
import {
  buildAnagram,
  buildHangman,
  buildMatch,
  buildMemory,
  buildQuiz,
  BuildResult,
  buildSort,
  buildTrueFalse,
  buildWheel,
  letterKey,
} from './game-models';

function modelOf<T>(result: BuildResult<T>): T {
  if ('reason' in result) throw new Error(result.reason);
  return result.model;
}

const options = (shuffle = true) => ({ shuffle, rng: mulberry32(42) });
const pairs = (count: number): ActivityContent => ({
  contentType: 'pairs',
  content: Array.from({ length: count }, (_, i) => ({ left: `L${i}`, right: `R${i}` })),
});

describe('game-models', () => {
  it('con la misma semilla arma la misma partida', () => {
    expect(buildQuiz(pairs(10), options())).toEqual(buildQuiz(pairs(10), options()));
  });

  it('quiz desde pares: opciones únicas que siempre incluyen la correcta', () => {
    const rounds = modelOf(buildQuiz({
      contentType: 'pairs',
      content: [
        { left: 'París', right: 'Francia' },
        { left: 'Lyon', right: 'Francia' },
        { left: 'Roma', right: 'Italia' },
      ],
    }, options()));
    rounds.forEach((round) => {
      expect(round.options).toContain(round.correct[0]);
      expect([...round.options].sort()).toEqual(['Francia', 'Italia']);
    });
  });

  it('quiz desde categorías no ofrece como error otra categoría válida', () => {
    const rounds = modelOf(buildQuiz({
      contentType: 'groups',
      content: [
        { category: 'Frutas', items: ['tomate'] },
        { category: 'Rojos', items: ['tomate'] },
        { category: 'Animales', items: ['perro'] },
      ],
    }, options(false)));
    const tomato = rounds.filter((round) => round.statement.includes('tomate'));
    expect(tomato.length).toBe(2);
    tomato.forEach((round) => expect(round.options.length).toBe(2));
  });

  it('cada ref apunta a su elemento aunque se mezcle todo', () => {
    const activity = pairs(20);
    modelOf(buildQuiz(activity, options())).forEach((round) => expect(round.statement).toBe(`L${round.ref}`));
    modelOf(buildMatch(activity, options())).forEach((board) =>
      board.lefts.forEach((card) => expect(card.text).toBe(`L${card.ref}`)));
    const groups = modelOf(buildQuiz({
      contentType: 'groups',
      content: [{ category: 'A', items: ['x', 'comun'] }, { category: 'B', items: ['comun', 'y'] }],
    }, options()));
    expect(groups.map((round) => round.ref).sort()).toEqual(['0:0', '1:1']);
  });

  it('sin mezclar respeta el orden del docente', () => {
    expect(modelOf(buildQuiz(pairs(5), options(false))).map((r) => r.statement)).toEqual(['L0', 'L1', 'L2', 'L3', 'L4']);
  });

  it('unir parejas reparte todos los pares en tableros parejos', () => {
    for (const count of [2, 6, 7, 13, 100]) {
      const boards = modelOf(buildMatch(pairs(count), options()));
      const sizes = boards.map((board) => board.lefts.length);
      expect(sizes.reduce((a, b) => a + b, 0)).toBe(count);
      expect(Math.max(...sizes)).toBeLessThanOrEqual(6);
      expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
      boards.forEach((board) =>
        board.lefts.forEach((card) =>
          expect(board.rights.some((right) => right.text === board.answers[card.id])).toBeTrue()));
    }
  });

  it('unir parejas nunca muestra la solución alineada', () => {
    for (let seed = 0; seed < 50; seed++) {
      const [board] = modelOf(buildMatch(pairs(2), { shuffle: true, rng: mulberry32(seed) }));
      expect(board.rights.every((card, row) => card.text === board.answers[board.lefts[row].id])).toBeFalse();
    }
  });

  it('memoria reparte cada par completo dentro de un mismo tablero', () => {
    for (const count of [3, 8, 9, 100]) {
      const boards = modelOf(buildMemory(pairs(count), options(false)));
      expect(boards.flat().length).toBe(count * 2);
      boards.forEach((board) => {
        expect(board.length).toBeLessThanOrEqual(16);
        const rights = board.filter((card) => card.side === 'B').map((card) => card.text).sort();
        const lefts = board.filter((card) => card.side === 'A');
        expect(lefts.map((card) => card.match!).sort()).toEqual(rights);
        lefts.forEach((card) => expect(card.text).toBe(`L${card.ref}`));
      });
    }
    expect('reason' in buildMemory(pairs(2), options())).toBeTrue();
    expect('reason' in buildMemory({
      contentType: 'pairs',
      content: [{ left: 'x'.repeat(81), right: '1' }, { left: 'b', right: '2' }, { left: 'c', right: '3' }],
    }, options())).toBeTrue();
  });

  it('ordenar usa las refs del backend y omite lo que está en todas las categorías', () => {
    const { categories, rounds } = modelOf(buildSort({
      contentType: 'groups',
      content: [{ category: 'A', items: ['x', 'comun'] }, { category: 'B', items: ['comun', 'y'] }],
    }, options(false)));
    expect(categories).toEqual(['A', 'B']);
    expect(rounds.flat().sort((a, b) => a.ref.localeCompare(b.ref))).toEqual([
      { ref: '0:0', text: 'x', category: 'A' },
      { ref: '1:1', text: 'y', category: 'B' },
    ]);
    expect('reason' in buildSort({ contentType: 'groups', content: [{ category: 'A', items: ['x'] }] }, options())).toBeTrue();
    expect('reason' in buildSort(pairs(5), options())).toBeTrue();
  });

  it('verdadero/falso propone respuestas coherentes, mitad y mitad', () => {
    const rounds = modelOf(buildTrueFalse(pairs(10), options()));
    expect(rounds.filter((round) => round.isTrue).length).toBe(5);
    rounds.forEach((round) => {
      expect(round.candidate === `R${round.ref}`).toBe(round.isTrue);
      expect(round.isPlain).toBeFalse();
    });
  });

  it('verdadero/falso muestra sola la pregunta que ya era de ese tipo', () => {
    const [round] = modelOf(buildTrueFalse({
      contentType: 'questions',
      content: [{ statement: 'El sol es frío', options: ['Verdadero', 'Falso'], correctAnswers: ['Falso'] }],
    }, options()));
    expect(round).toEqual(jasmine.objectContaining({ candidate: 'Verdadero', isPlain: true, isTrue: false }));
  });

  it('ahorcado ignora tildes, distingue la ñ y muestra lo que no es letra', () => {
    expect(['á', 'Ü', 'ñ', 'n\u0303', 'n'].map(letterKey)).toEqual(['A', 'U', 'Ñ', 'Ñ', 'N']);
    const { keys, rounds } = modelOf(buildHangman({
      contentType: 'words',
      content: [{ word: 'Ñandú 2-a' }, { word: 'Ωmega' }],
    }, options(false)));
    expect(rounds[0].cells.map((cell) => cell.key)).toEqual(['Ñ', 'A', 'N', 'D', 'U', null, null, null, 'A']);
    rounds.forEach((round) => round.cells.forEach((cell) => {
      if (cell.key) expect(keys).toContain(cell.key);
    }));
  });

  it('anagrama conserva las letras, deja fijos los espacios y nunca sale resuelto', () => {
    for (let seed = 0; seed < 50; seed++) {
      const [round] = modelOf(buildAnagram(
        { contentType: 'words', content: [{ word: 'té a' }] },
        { shuffle: false, rng: mulberry32(seed) },
      ));
      expect(round.cells).toEqual([null, null, ' ', null]);
      expect([...round.tiles].sort()).toEqual([...round.solution].sort());
      expect(round.tiles).not.toEqual(round.solution);
    }
    expect('reason' in buildAnagram({ contentType: 'words', content: [{ word: 'aa' }] }, options())).toBeTrue();
  });

  it('explica por qué una plantilla no se puede usar', () => {
    expect('reason' in buildMatch({
      contentType: 'questions',
      content: [{ statement: 'a', options: ['1', '2'], correctAnswers: ['1', '2'] }],
    }, options())).toBeTrue();
    expect('reason' in buildQuiz({ contentType: 'words', content: [{ word: 'sol' }, { word: 'luna' }] }, options())).toBeTrue();
    expect('reason' in buildWheel({ contentType: 'items', content: [{ text: 'a' }] }, options())).toBeTrue();
    expect('reason' in buildQuiz({ contentType: 'questions', content: [] }, options())).toBeTrue();
  });
});
