import { ActivityContent } from '../../models/activity.model';
import { addToDraft, draftToContent, emptyDraft, firstProblem, newRow } from './editor-draft';

describe('editor-draft', () => {
  const samples: ActivityContent[] = [
    { contentType: 'questions', content: [{ statement: 'a', options: ['1', '2'], correctAnswers: ['2'], imageUrl: 'https://x/y.png' }] },
    { contentType: 'pairs', content: [{ left: 'a', right: 'b' }] },
    { contentType: 'groups', content: [{ category: 'a', items: ['b', 'c'] }] },
    { contentType: 'words', content: [{ word: 'ñandú', hint: 'ave' }] },
    { contentType: 'items', content: [{ text: 'a' }] },
  ];

  samples.forEach((sample) => {
    it(`abrir y guardar ${sample.contentType} sin cambios no altera el contenido`, () => {
      const draft = emptyDraft();
      addToDraft(draft, sample.contentType, sample.content);
      expect(draftToContent(draft, sample.contentType)).toEqual(sample);
      expect(firstProblem(sample)).toBeNull();
    });
  });

  it('ignora filas vacías pero reclama las incompletas', () => {
    const draft = emptyDraft();
    draft.pairs.push(newRow.pairs(), { left: 'Perú', right: ' ' });
    const content = draftToContent(draft, 'pairs');
    expect(content.content.length).toBe(1);
    expect(firstProblem(content)).toContain('Elemento 1');
  });
});
