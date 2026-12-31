import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { AnagramRound, letterKey, PlayAnswer } from '../../engine/game-models';
import { GameComponent, GameProgress } from '../template-registry';
import { typedKey } from '../typed-key';

/** Se confirma con un botón: como solo suma la primera respuesta, completar no puede enviarla sola. */
@Component({
  selector: 'app-anagram-game',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['./anagram-game.component.css'],
  host: { '(document:keydown)': 'onKey($event)' },
  template: `
    <p class="an-info">Palabra {{ index() + 1 }} de {{ model().length }}</p>
    @if (round().hint) { <h2 class="an-hint">{{ round().hint }}</h2> }
    <div class="an-row" role="group" aria-label="Tu palabra">
      @for (slot of slots(); track $index) {
        @if (slot.fixed !== null) {
          <span class="an-fixed">{{ slot.fixed }}</span>
        } @else if (slot.tile === null) {
          <span class="an-slot" aria-hidden="true"></span>
        } @else {
          <button
            type="button"
            class="an-tile"
            [class.is-done]="over()"
            [disabled]="over()"
            [attr.aria-label]="'Quitar ' + round().tiles[slot.tile]"
            (click)="remove(slot.tile)"
          >{{ round().tiles[slot.tile] }}</button>
        }
      }
    </div>
    <p class="an-message" aria-live="polite">{{ message() }}</p>
    @if (over()) {
      <button type="button" class="an-btn is-primary" (click)="next()">{{ isLast() ? 'Ver resultado' : 'Siguiente palabra' }}</button>
    } @else {
      <div class="an-row" role="group" aria-label="Letras disponibles">
        @for (tile of round().tiles; track $index) {
          <button type="button" class="an-tile" [disabled]="picked().includes($index)" (click)="add($index)">{{ tile }}</button>
        }
      </div>
      <div class="an-row">
        <button type="button" class="an-btn is-primary" [disabled]="!full()" (click)="check()">Comprobar</button>
        <button type="button" class="an-btn" (click)="giveUp()">Ver respuesta</button>
      </div>
    }
  `,
})
export class AnagramGameComponent implements GameComponent {
  readonly model = input.required<AnagramRound[]>();
  readonly progress = output<GameProgress>();
  readonly answered = output<PlayAnswer>();
  readonly finished = output<void>();

  readonly index = signal(0);
  /** Índices de las fichas elegidas, en el orden en que forman la palabra. */
  readonly picked = signal<number[]>([]);
  readonly over = signal(false);
  readonly message = signal('Tocá las letras en orden');

  readonly round = computed(() => this.model()[this.index()]);
  readonly full = computed(() => this.picked().length === this.round().tiles.length);
  readonly isLast = computed(() => this.index() === this.model().length - 1);
  readonly slots = computed(() => {
    const picked = this.picked();
    let next = 0;
    return this.round().cells.map((fixed) => ({ fixed, tile: fixed === null ? picked[next++] ?? null : null }));
  });

  private hasAnswered = false;
  private score = 0;

  onKey(event: KeyboardEvent) {
    const typed = typedKey(event);
    if (!typed || this.over()) return;
    if (typed === 'Backspace') {
      this.picked.update((tiles) => tiles.slice(0, -1));
      return;
    }
    // Primero la letra exacta; si no hay, la misma con tilde.
    const free = (matches: (tile: string) => boolean) =>
      this.round().tiles.findIndex((tile, i) => matches(tile) && !this.picked().includes(i));
    const exact = free((tile) => tile === typed.toUpperCase());
    const index = exact >= 0 ? exact : free((tile) => letterKey(tile) === letterKey(typed));
    if (index >= 0) this.add(index);
  }

  add(index: number) {
    if (this.over() || this.picked().includes(index)) return;
    this.picked.update((tiles) => [...tiles, index]);
  }

  remove(index: number) {
    if (!this.over()) this.picked.update((tiles) => tiles.filter((tile) => tile !== index));
  }

  check() {
    if (this.over() || !this.full()) return;
    const { tiles, solution, word } = this.round();
    const attempt = this.picked().map((index) => tiles[index]).join('');
    if (attempt === solution.join('')) {
      if (!this.hasAnswered) this.score++;
      this.answer([word]);
      this.close(`¡Bien! ${word}`);
    } else {
      this.answer([attempt]);
      this.message.set('No es esa palabra. Tocá una letra para sacarla y probá de nuevo');
    }
  }

  giveUp() {
    if (this.over()) return;
    const { tiles, solution, word } = this.round();
    this.answer([]);
    this.picked.set(solution.reduce<number[]>(
      (used, letter) => [...used, tiles.findIndex((tile, i) => tile === letter && !used.includes(i))], []));
    this.close(`Era «${word}»`);
  }

  private answer(values: string[]) {
    if (this.hasAnswered) return;
    this.hasAnswered = true;
    this.answered.emit({ ref: this.round().ref, values });
  }

  private close(message: string) {
    this.over.set(true);
    this.message.set(message);
    this.progress.emit({ score: this.score, total: this.model().length });
  }

  next() {
    if (this.isLast()) {
      this.finished.emit();
      return;
    }
    this.hasAnswered = false;
    this.picked.set([]);
    this.over.set(false);
    this.message.set('Tocá las letras en orden');
    this.index.update((i) => i + 1);
  }
}
