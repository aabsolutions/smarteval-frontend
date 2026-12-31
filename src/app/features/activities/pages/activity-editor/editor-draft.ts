import {
  ActivityContent,
  ContentType,
  GroupItem,
  PairItem,
  QuestionItem,
  TextItem,
  WordItem,
} from '../../models/activity.model';

export interface QuestionRow {
  statement: string;
  options: { text: string; correct: boolean }[];
  imageUrl?: string;
  sourceQuestionId?: string;
}

export interface GroupRow {
  category: string;
  /** Un elemento por línea. */
  itemsText: string;
}

/**
 * Una lista por tipo: cambiar de tipo de contenido en el editor no borra lo
 * que ya se había escrito en el anterior.
 */
export interface EditorDraft {
  questions: QuestionRow[];
  pairs: PairItem[];
  groups: GroupRow[];
  words: WordItem[];
  items: TextItem[];
}

export const newRow = {
  questions: (): QuestionRow => ({
    statement: '',
    options: [{ text: '', correct: true }, { text: '', correct: false }],
  }),
  pairs: (): PairItem => ({ left: '', right: '' }),
  groups: (): GroupRow => ({ category: '', itemsText: '' }),
  words: (): WordItem => ({ word: '', hint: '' }),
  items: (): TextItem => ({ text: '' }),
};

export function emptyDraft(): EditorDraft {
  return { questions: [], pairs: [], groups: [], words: [], items: [] };
}

/** Pasa contenido guardado o importado a filas editables, agregándolas al borrador. */
export function addToDraft(draft: EditorDraft, type: ContentType, content: unknown[]): void {
  switch (type) {
    case 'questions':
      draft.questions.push(...(content as QuestionItem[]).map(({ options, correctAnswers, ...rest }) => ({
        ...rest,
        options: options.map((text) => ({ text, correct: correctAnswers.includes(text) })),
      })));
      break;
    case 'groups':
      draft.groups.push(...(content as GroupItem[]).map(({ category, items }) => ({ category, itemsText: items.join('\n') })));
      break;
    case 'pairs':
      draft.pairs.push(...(content as PairItem[]).map((row) => ({ ...row })));
      break;
    case 'words':
      draft.words.push(...(content as WordItem[]).map((row) => ({ ...row })));
      break;
    case 'items':
      draft.items.push(...(content as TextItem[]).map((row) => ({ ...row })));
      break;
  }
}

/** Convierte las filas en contenido. Se omiten solo las filas completamente vacías. */
export function draftToContent(draft: EditorDraft, type: ContentType): ActivityContent {
  switch (type) {
    case 'questions':
      return {
        contentType: type,
        content: draft.questions
          .map(({ options, statement, ...rest }) => {
            const filled = options.map((o) => ({ ...o, text: o.text.trim() })).filter((o) => o.text);
            return {
              ...rest,
              statement: statement.trim(),
              options: filled.map((o) => o.text),
              correctAnswers: filled.filter((o) => o.correct).map((o) => o.text),
            };
          })
          .filter((q) => q.statement || q.options.length > 0),
      };
    case 'pairs':
      return {
        contentType: type,
        content: draft.pairs
          .map((row) => ({ ...row, left: row.left.trim(), right: row.right.trim() }))
          .filter((row) => row.left || row.right),
      };
    case 'groups':
      return {
        contentType: type,
        content: draft.groups
          .map((row) => ({
            category: row.category.trim(),
            items: row.itemsText.split('\n').map((line) => line.trim()).filter(Boolean),
          }))
          .filter((row) => row.category || row.items.length > 0),
      };
    case 'words':
      return {
        contentType: type,
        content: draft.words
          .map((row) => ({ ...row, word: row.word.trim(), hint: row.hint?.trim() || undefined }))
          .filter((row) => row.word || row.hint),
      };
    case 'items':
      return {
        contentType: type,
        content: draft.items.map((row) => ({ text: row.text.trim() })).filter((row) => row.text),
      };
  }
}

/** Primer problema que impide jugar o guardar. El backend vuelve a validar todo. */
export function firstProblem(activity: ActivityContent): string | null {
  if (activity.content.length === 0) return 'Agregá al menos un elemento';
  if (activity.content.length > 100) return 'Máximo 100 elementos por actividad';

  const at = (index: number, problem: string) => (index >= 0 ? `Elemento ${index + 1}: ${problem}` : null);
  switch (activity.contentType) {
    case 'questions':
      return (
        at(activity.content.findIndex((q) => !q.statement), 'falta el enunciado') ??
        at(activity.content.findIndex((q) => q.options.length < 2), 'necesita al menos 2 opciones') ??
        at(activity.content.findIndex((q) => q.correctAnswers.length === 0), 'marcá la respuesta correcta') ??
        at(activity.content.findIndex((q) => new Set(q.options).size !== q.options.length), 'hay opciones repetidas')
      );
    case 'pairs':
      return at(activity.content.findIndex((pair) => !pair.left || !pair.right), 'completá los dos lados');
    case 'groups':
      return at(activity.content.findIndex((g) => !g.category || g.items.length === 0), 'falta la categoría o sus elementos');
    case 'words':
      return at(activity.content.findIndex((entry) => !entry.word), 'falta la palabra');
    case 'items':
      return null;
  }
}
