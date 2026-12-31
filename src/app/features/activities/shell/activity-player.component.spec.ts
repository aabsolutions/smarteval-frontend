import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PlayAnswer } from '../engine/game-models';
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
