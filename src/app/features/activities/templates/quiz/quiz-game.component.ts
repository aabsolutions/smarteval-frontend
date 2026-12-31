import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { PlayAnswer, QuizRound } from '../../engine/game-models';
import { GameComponent, GameProgress } from '../template-registry';

@Component({
  selector: 'app-quiz-game',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['./quiz-game.component.css'],
  template: `
    @if (model().length > 1) {
      <p class="qz-count">Pregunta {{ index() + 1 }} de {{ model().length }}</p>
    }
    <h2 class="qz-statement">{{ round().statement }}</h2>
    @if (round().imageUrl; as url) {
      <img class="qz-image" [src]="url" alt="Imagen de la pregunta" />
    }
    @if (multiple()) {
      <p class="qz-count">Elegí todas las correctas</p>
    }

    <div class="qz-options">
      @for (option of round().options; track option) {
        <button
          type="button"
          class="qz-option"
          [class.is-selected]="selected().includes(option)"
          [class.is-correct]="revealed() && round().correct.includes(option)"
          [class.is-wrong]="revealed() && selected().includes(option) && !round().correct.includes(option)"
          [attr.aria-pressed]="selected().includes(option)"
          [disabled]="revealed()"
          (click)="choose(option)"
        >
          <span>{{ option }}</span>
          @if (revealed() && round().correct.includes(option)) { <span aria-label="Correcta">✔</span> }
          @else if (revealed() && selected().includes(option)) { <span aria-label="Incorrecta">✘</span> }
        </button>
      }
    </div>

    <div class="qz-footer" aria-live="polite">
      @if (revealed()) {
        <strong>{{ isCorrect() ? '¡Correcto!' : 'Incorrecto' }}</strong>
        <button type="button" class="qz-next" (click)="next()">{{ isLast() ? finishLabel() : 'Siguiente' }}</button>
      } @else if (multiple()) {
        <button type="button" class="qz-next" [disabled]="selected().length === 0" (click)="confirm()">Confirmar</button>
      }
    </div>
  `,
})
export class QuizGameComponent implements GameComponent {
  readonly model = input.required<QuizRound[]>();
  /** Lo cambia el juego que usa el quiz por dentro (abrir la caja). */
  readonly finishLabel = input('Ver resultado');
  readonly progress = output<GameProgress>();
  readonly answered = output<PlayAnswer>();
  readonly finished = output<void>();

  readonly index = signal(0);
  readonly selected = signal<string[]>([]);
  readonly revealed = signal(false);
  private score = 0;

  readonly round = computed(() => this.model()[this.index()]);
  readonly multiple = computed(() => this.round().correct.length > 1);
  readonly isLast = computed(() => this.index() === this.model().length - 1);
  readonly isCorrect = computed(() => {
    const { correct } = this.round();
    return this.selected().length === correct.length && correct.every((c) => this.selected().includes(c));
  });

  choose(option: string) {
    if (this.revealed()) return;
    if (!this.multiple()) {
      this.selected.set([option]);
      this.confirm();
      return;
    }
    this.selected.update((list) => (list.includes(option) ? list.filter((o) => o !== option) : [...list, option]));
  }

  confirm() {
    if (this.revealed() || this.selected().length === 0) return;
    this.revealed.set(true);
    this.answered.emit({ ref: this.round().ref, values: this.selected() });
    if (this.isCorrect()) this.score++;
    this.progress.emit({ score: this.score, total: this.model().length });
  }

  next() {
    if (this.isLast()) {
      this.finished.emit();
      return;
    }
    this.selected.set([]);
    this.revealed.set(false);
    this.index.update((i) => i + 1);
  }
}
