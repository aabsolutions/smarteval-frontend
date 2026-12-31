import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PlayAnswer } from '../engine/game-models';
import { lineBetween } from '../engine/word-search';
import { ActivityContent } from '../models/activity.model';
import { ActivityPlayerComponent } from './activity-player.component';

/** Recorre los juegos reales a través del shell: valida que el contrato alcanza. */
describe('ActivityPlayerComponent', () => {
  let fixture: ComponentFixture<ActivityPlayerComponent>;
  const activity: ActivityContent = {
    contentType: 'pairs',
    content: [{ left: 'Perú', right: 'Lima' }, { left: 'Chile', right: 'Santiago' }],
  };
  const answers: Record<string, string> = { Perú: 'Lima', Chile: 'Santiago' };

  const root = () => fixture.nativeElement as HTMLElement;
  const button = (text: string) => {
    const found = Array.from(root().querySelectorAll('button')).find((b) => b.textContent?.trim().startsWith(text));
    if (!found) throw new Error(`No hay botón "${text}" en: ${root().textContent}`);
    return found;
  };
  const click = async (text: string) => {
    button(text).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const start = async (selector: string) => {
    await fixture.componentInstance.start();
    fixture.detectChanges();
    expect(root().parentElement!.querySelector(selector)).not.toBeNull();
  };

  beforeEach(() => {
    fixture = TestBed.createComponent(ActivityPlayerComponent);
    fixture.componentRef.setInput('activity', activity);
    fixture.componentRef.setInput('settings', { timerSeconds: 0, shuffle: false });
    fixture.componentRef.setInput('templateKey', 'quiz');
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  it('juega un quiz completo y muestra el puntaje', async () => {
    await start('app-quiz-game');
    (button('Lima')).click();
    fixture.detectChanges();
    button('Siguiente').click();
    fixture.detectChanges();
    button('Lima').click(); // incorrecta para Chile
    fixture.detectChanges();
    button('Ver resultado').click();
    fixture.detectChanges();
    expect(root().textContent).toContain('1 / 2');
    expect(root().querySelector('app-quiz-game')).toBeNull();
  });

  it('en unir parejas un error previo no suma', async () => {
    fixture.componentRef.setInput('templateKey', 'match');
    fixture.detectChanges();
    await start('app-match-game');
    for (const [left, right] of [['Perú', 'Santiago'], ['Perú', answers['Perú']], ['Chile', answers['Chile']]]) {
      button(left).click();
      fixture.detectChanges();
      button(right).click();
      fixture.detectChanges();
    }
    button('Ver resultado').click();
    fixture.detectChanges();
    expect(root().textContent).toContain('1 / 2');
  });

  it('memoria: destapa, tapa lo que no coincide y registra cada par una vez', async () => {
    const completed: PlayAnswer[][] = [];
    fixture.componentInstance.completed.subscribe((value) => completed.push(value));
    const pairs = [['Perú', 'Lima'], ['Chile', 'Santiago'], ['Cuba', 'La Habana']];
    fixture.componentRef.setInput('activity', {
      contentType: 'pairs',
      content: pairs.map(([left, right]) => ({ left, right })),
    });
    fixture.componentRef.setInput('templateKey', 'memory');
    fixture.detectChanges();
    await start('app-memory-game');

    const cards = () => Array.from(root().querySelectorAll<HTMLButtonElement>('.mm-card'));
    const flip = (index: number) => {
      cards()[index].click();
      fixture.detectChanges();
      return cards()[index].querySelector('.mm-text')!.textContent!.trim();
    };
    expect(root().textContent).not.toContain('Lima');

    // Destapa todo para saber dónde está cada carta; los aciertos casuales también valen.
    const position: Record<string, number> = {};
    for (let i = 0; i < 6; i++) {
      position[flip(i)] = i;
      expect(root().querySelectorAll('.mm-card.is-open').length).toBeLessThanOrEqual(2);
    }
    expect(Object.keys(position).length).toBe(6);
    for (const [left, right] of pairs) {
      flip(position[left]);
      flip(position[right]);
    }
    button('Ver resultado').click();
    fixture.detectChanges();
    expect(root().textContent).toContain('3 / 3');
    expect(completed[0].map((a) => `${a.ref}=${a.values}`).sort()).toEqual(['0=Lima', '1=Santiago', '2=La Habana']);
  });

  it('ordenar: acepta cualquiera de las categorías válidas y el error previo no suma', async () => {
    const completed: PlayAnswer[][] = [];
    fixture.componentInstance.completed.subscribe((value) => completed.push(value));
    fixture.componentRef.setInput('activity', {
      contentType: 'groups',
      content: [
        { category: 'Frutas', items: ['tomate'] },
        { category: 'Rojos', items: ['tomate'] },
        { category: 'Animales', items: ['perro'] },
      ],
    });
    fixture.componentRef.setInput('templateKey', 'sort');
    fixture.detectChanges();
    await start('app-sort-game');
    for (const [chip, category] of [
      ['tomate', 'Rojos'], ['tomate', 'Frutas'], ['perro', 'Rojos'], ['perro', 'Animales'],
    ]) {
      button(chip).click();
      fixture.detectChanges();
      button(category).click();
      fixture.detectChanges();
    }
    button('Ver resultado').click();
    fixture.detectChanges();
    expect(root().textContent).toContain('2 / 3');
    expect(completed[0]).toEqual([
      { ref: '1:0', values: ['Rojos'] },
      { ref: '0:0', values: ['Frutas'] },
      { ref: '2:0', values: ['Rojos'] },
    ]);
  });

  const type = (text: string, target: EventTarget = document.body) => {
    for (const key of text) {
      target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      fixture.detectChanges();
    }
  };

  it('ahorcado: gana con teclado o clics, pierde a los seis errores', async () => {
    const completed: PlayAnswer[][] = [];
    fixture.componentInstance.completed.subscribe((value) => completed.push(value));
    fixture.componentRef.setInput('activity', { contentType: 'words', content: [{ word: 'ñandú', hint: 'ave' }, { word: 'sol' }] });
    fixture.componentRef.setInput('templateKey', 'hangman');
    fixture.detectChanges();
    await start('app-hangman-game');

    const field = root().appendChild(document.createElement('input'));
    type('xyzwqk', field); // escribir en un campo no juega
    field.remove();
    type('ñan');
    button('D').click();
    fixture.detectChanges();
    expect(root().textContent).not.toContain('Siguiente palabra');
    type('uxyzwqk'); // después de ganar las teclas no cuentan
    button('Siguiente palabra').click();
    fixture.detectChanges();
    type('xxyzwq');
    expect(root().textContent).not.toContain('Ver resultado');
    type('k');
    button('Ver resultado').click();
    fixture.detectChanges();
    expect(root().textContent).toContain('1 / 2');
    expect(completed[0]).toEqual([{ ref: '0', values: ['ñandú'] }, { ref: '1', values: [] }]);
  });

  it('anagrama: solo suma acertar de primera y se puede ver la respuesta', async () => {
    const completed: PlayAnswer[][] = [];
    fixture.componentInstance.completed.subscribe((value) => completed.push(value));
    fixture.componentRef.setInput('activity', { contentType: 'words', content: [{ word: 'té a' }, { word: 'sol' }, { word: 'luz' }] });
    fixture.componentRef.setInput('templateKey', 'anagram');
    fixture.detectChanges();
    await start('app-anagram-game');

    type('tea');
    button('Comprobar').click();
    fixture.detectChanges();
    button('Siguiente palabra').click();
    fixture.detectChanges();
    type('slo');
    button('Comprobar').click();
    fixture.detectChanges();
    for (const key of ['Backspace', 'Backspace']) {
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    }
    type('ol');
    button('Comprobar').click();
    fixture.detectChanges();
    button('Siguiente palabra').click();
    fixture.detectChanges();
    button('Ver respuesta').click();
    fixture.detectChanges();
    expect(Array.from(root().querySelectorAll('.an-tile')).map((tile) => tile.textContent!.trim()).join('')).toBe('LUZ');
    button('Ver resultado').click();
    fixture.detectChanges();
    expect(root().textContent).toContain('1 / 3');
    expect(completed[0]).toEqual([
      { ref: '0', values: ['té a'] },
      { ref: '1', values: ['SLO'] },
      { ref: '2', values: [] },
    ]);
  });

  it('verdadero/falso: rechazar una respuesta equivocada suma', async () => {
    const completed: PlayAnswer[][] = [];
    fixture.componentInstance.completed.subscribe((value) => completed.push(value));
    fixture.componentRef.setInput('templateKey', 'truefalse');
    fixture.detectChanges();
    await start('app-truefalse-game');
    // Con dos rondas hay una verdadera y una falsa: se aciertan las dos.
    const expected: PlayAnswer[] = [];
    for (const [ref, country] of [['0', 'Perú'], ['1', 'Chile']]) {
      expect(root().textContent).toContain(country);
      const candidate = root().querySelector('.tf-candidate strong')!.textContent!.trim();
      const isTrue = candidate === answers[country];
      expected.push({ ref, values: [candidate, isTrue ? 'V' : 'F'] });
      button(isTrue ? '✔ Verdadero' : '✘ Falso').click();
      fixture.detectChanges();
      button(ref === '0' ? 'Siguiente' : 'Ver resultado').click();
      fixture.detectChanges();
    }
    expect(expected.map((answer) => answer.values[1]).sort()).toEqual(['F', 'V']);
    expect(root().textContent).toContain('2 / 2');
    expect(completed[0]).toEqual(expected);
  });

  it('abrir la caja: se eligen en cualquier orden y cada una se responde una vez', async () => {
    const completed: PlayAnswer[][] = [];
    fixture.componentInstance.completed.subscribe((value) => completed.push(value));
    fixture.componentRef.setInput('templateKey', 'box');
    fixture.detectChanges();
    await start('app-box-game');
    for (const box of ['2', '1']) {
      button(box).click();
      fixture.detectChanges();
      button('Lima').click(); // correcta solo para Perú, la caja 1
      fixture.detectChanges();
      button('Volver a las cajas').click();
      fixture.detectChanges();
      expect(button(box).disabled).toBeTrue();
    }
    button('Ver resultado').click();
    fixture.detectChanges();
    expect(root().textContent).toContain('1 / 2');
    expect(completed[0]).toEqual([{ ref: '1', values: ['Lima'] }, { ref: '0', values: ['Lima'] }]);
  });

  it('cartas: saca todo el mazo sin repetir y se puede volver a mezclar', async () => {
    fixture.componentRef.setInput('activity', { contentType: 'items', content: [{ text: 'a' }, { text: 'b' }, { text: 'c' }] });
    fixture.componentRef.setInput('templateKey', 'cards');
    fixture.detectChanges();
    await start('app-cards-game');
    const drawn: string[] = [];
    for (let i = 0; i < 3; i++) {
      button('Sacar carta').click();
      fixture.detectChanges();
      drawn.push(root().querySelector('.cd-card')!.textContent!.trim());
    }
    expect(drawn.sort()).toEqual(['a', 'b', 'c']);
    expect(button('Sacar carta').disabled).toBeTrue();
    button('Mezclar de nuevo').click();
    fixture.detectChanges();
    expect(root().textContent).toContain('Quedan 3');
  });

  it('sopa de letras: se encuentra arrastrando o tocando los extremos, y se puede revelar el resto', async () => {
    const completed: PlayAnswer[][] = [];
    fixture.componentInstance.completed.subscribe((value) => completed.push(value));
    fixture.componentRef.setInput('activity', { contentType: 'words', content: [{ word: 'ñandú' }, { word: 'gato' }, { word: 'perro' }] });
    fixture.componentRef.setInput('templateKey', 'wordsearch');
    fixture.detectChanges();
    await start('app-word-search-game');

    const cells = Array.from(root().querySelectorAll<HTMLButtonElement>('.ws-cell'));
    const size = Math.sqrt(cells.length);
    const ends = (letters: string) => {
      for (let a = 0; a < cells.length; a++) {
        for (let b = 0; b < cells.length; b++) {
          const line = lineBetween(a, b, size);
          if (line?.length === letters.length && line.map((i) => cells[i].textContent!.trim()).join('') === letters) {
            return [cells[a], cells[b]];
          }
        }
      }
      throw new Error(`${letters} no está en el tablero`);
    };

    const [first, last] = ends('ÑANDU');
    first.click();
    last.click();
    fixture.detectChanges();
    expect(root().querySelectorAll('.ws-word.is-found').length).toBe(1);

    const [from, to] = ends('GATO');
    root().querySelector('.ws-grid')!.scrollIntoView({ block: 'center' });
    const pointer = (type: string, target: Element, at: Element) => {
      const box = at.getBoundingClientRect();
      target.dispatchEvent(new PointerEvent(type, {
        bubbles: true, buttons: 1, clientX: box.left + box.width / 2, clientY: box.top + box.height / 2,
      }));
    };
    // En táctil el navegador manda todos los eventos a la celda donde empezó el gesto.
    pointer('pointerdown', from, from);
    pointer('pointermove', from, to);
    pointer('pointerup', from, to);
    fixture.detectChanges();
    expect(root().querySelectorAll('.ws-word.is-found').length).toBe(2);

    button('Mostrar las que faltan').click();
    fixture.detectChanges();
    expect(root().querySelectorAll('.ws-cell.is-missed').length).toBeGreaterThan(0);
    button('Ver resultado').click();
    fixture.detectChanges();
    expect(root().textContent).toContain('2 / 3');
    expect(completed[0]).toEqual([{ ref: '0', values: ['ñandú'] }, { ref: '1', values: ['gato'] }]);
  });

  it('crucigrama: bloquea lo correcto, el error previo no suma y se puede revelar el resto', async () => {
    const completed: PlayAnswer[][] = [];
    fixture.componentInstance.completed.subscribe((value) => completed.push(value));
    fixture.componentRef.setInput('activity', {
      contentType: 'words',
      content: [{ word: 'gato', hint: 'maúlla' }, { word: 'toro', hint: 'embiste' }, { word: 'sol', hint: 'brilla' }],
    });
    fixture.componentRef.setInput('templateKey', 'crossword');
    fixture.detectChanges();
    await start('app-crossword-game');
    const fill = (hint: string, text: string) => {
      const clue = Array.from(root().querySelectorAll<HTMLButtonElement>('.cw-clue')).find((b) => b.textContent!.includes(hint))!;
      clue.click();
      fixture.detectChanges();
      type(text);
      button('Comprobar').click();
      fixture.detectChanges();
    };

    fill('maúlla', 'gato');
    expect(root().querySelectorAll('.cw-cell.is-solved').length).toBe(4);
    fill('embiste', 'xxxx');
    expect(root().querySelectorAll('.cw-cell.is-wrong').length).toBeGreaterThan(0);
    expect(root().querySelectorAll('.cw-cell.is-solved').length).toBe(4);
    fill('embiste', 'toro');
    expect(root().querySelectorAll('.cw-clue.is-solved').length).toBe(2);
    button('Ver respuestas').click();
    fixture.detectChanges();
    button('Ver resultado').click();
    fixture.detectChanges();
    expect(root().textContent).toContain('1 / 3');
    expect(completed[0].map((answer) => answer.ref)).toEqual(['0', '1']);
    expect(completed[0][0].values).toEqual(['gato']);
    expect(completed[0][1].values).not.toEqual(['toro']);
  });

  it('al cambiar de plantilla descarta la partida en curso', async () => {
    await start('app-quiz-game');
    fixture.componentRef.setInput('templateKey', 'wheel');
    fixture.detectChanges();
    expect(root().querySelector('app-quiz-game')).toBeNull();
    await start('app-wheel-game');
  });

  it('termina la partida cuando se acaba el tiempo', async () => {
    fixture.componentRef.setInput('settings', { timerSeconds: 1, shuffle: false });
    fixture.detectChanges();
    await start('app-quiz-game');
    await new Promise((resolve) => setTimeout(resolve, 1400));
    fixture.detectChanges();
    expect(root().textContent).toContain('Se acabó el tiempo');
  });

  it('explica por qué no se puede jugar', async () => {
    fixture.componentRef.setInput('activity', { contentType: 'items', content: [{ text: 'a' }, { text: 'b' }] });
    fixture.detectChanges();
    await click('Comenzar');
    expect(root().textContent).toContain('lista simple');
  });
});
