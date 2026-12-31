import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { HangmanModel, letterKey, PlayAnswer } from '../../engine/game-models';
import { GameComponent, GameProgress } from '../template-registry';
import { typedKey } from '../typed-key';

const MAX_MISSES = 6;

/** Las vidas se muestran con puntos y texto, sin dibujar una horca: lo usan escuelas. */
@Component({
  selector: 'app-hangman-game',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['./hangman-game.component.css'],
  host: { '(document:keydown)': 'onKey($event)' },
  template: `
    <p class="hg-info">Palabra {{ index() + 1 }} de {{ model().rounds.length }}</p>
    @if (round().hint) { <h2 class="hg-hint">{{ round().hint }}</h2> }
    <div class="hg-word" role="img" [attr.aria-label]="spoken()">
      @for (cell of round().cells; track $index) {
        <span
          class="hg-cell"
          [class.is-fixed]="cell.key === null"
          [class.is-missed]="lost() && cell.key !== null && !guessed().includes(cell.key)"
        >{{ isShown(cell.key) ? cell.char : '' }}</span>
      }
    </div>
    <p class="hg-info">
      <span aria-hidden="true">{{ '●'.repeat(lives()) }}{{ '○'.repeat(maxMisses - lives()) }}</span>
      Vidas: {{ lives() }}
    </p>
    <p class="hg-message" aria-live="polite">{{ message() }}</p>
    @if (over()) {
      <button type="button" class="hg-next" (click)="next()">{{ isLast() ? 'Ver resultado' : 'Siguiente palabra' }}</button>
    } @else {
      <div class="hg-keys" role="group" aria-label="Letras">
        @for (key of model().keys; track key) {
          <button
            type="button"
            class="hg-key"
            [class.is-hit]="guessed().includes(key) && letters().includes(key)"
            [class.is-miss]="misses().includes(key)"
            [disabled]="guessed().includes(key)"
            (click)="guess(key)"
          >{{ key }}</button>
        }
      </div>
    }
  `,
})
export class HangmanGameComponent implements GameComponent {
  readonly model = input.required<HangmanModel>();
  readonly progress = output<GameProgress>();
  readonly answered = output<PlayAnswer>();
  readonly finished = output<void>();

  readonly maxMisses = MAX_MISSES;
  readonly index = signal(0);
  readonly guessed = signal<string[]>([]);
  readonly message = signal('Elegí una letra');

  readonly round = computed(() => this.model().rounds[this.index()]);
  readonly letters = computed(() => this.round().cells.flatMap((cell) => cell.key ?? []));
  readonly misses = computed(() => this.guessed().filter((key) => !this.letters().includes(key)));
  readonly lives = computed(() => MAX_MISSES - this.misses().length);
  readonly lost = computed(() => this.lives() === 0);
  readonly won = computed(() => this.letters().every((key) => this.guessed().includes(key)));
  readonly over = computed(() => this.won() || this.lost());
  readonly isLast = computed(() => this.index() === this.model().rounds.length - 1);
  readonly spoken = computed(() =>
    this.round().cells.map(({ char, key }) => (!this.isShown(key) ? 'falta' : char === ' ' ? 'espacio' : char)).join(', '));

  private score = 0;

  isShown(key: string | null): boolean {
    return key === null || this.lost() || this.guessed().includes(key);
  }

  onKey(event: KeyboardEvent) {
    const typed = typedKey(event);
    if (typed) this.guess(letterKey(typed));
  }

  guess(key: string) {
    if (this.over() || this.guessed().includes(key) || !this.model().keys.includes(key)) return;
    this.guessed.update((keys) => [...keys, key]);
    this.message.set(this.letters().includes(key) ? `¡Bien! Está la ${key}` : `No está la ${key}`);
    if (!this.over()) return;

    const { ref, word } = this.round();
    if (this.won()) this.score++;
    this.message.set(this.won() ? `¡Adivinaste! ${word}` : `Era «${word}»`);
    this.answered.emit({ ref, values: this.won() ? [word] : [] });
    this.progress.emit({ score: this.score, total: this.model().rounds.length });
  }

  next() {
    if (this.isLast()) {
      this.finished.emit();
      return;
    }
    this.guessed.set([]);
    this.message.set('Elegí una letra');
    this.index.update((i) => i + 1);
  }
}
