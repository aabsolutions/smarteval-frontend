import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { PlayAnswer, QuizRound } from '../../engine/game-models';
import { QuizGameComponent } from '../quiz/quiz-game.component';
import { GameComponent, GameProgress } from '../template-registry';

/** Cada caja es un quiz de una sola pregunta: se reutiliza ese juego tal cual. */
@Component({
  selector: 'app-box-game',
  standalone: true,
  imports: [QuizGameComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['./box-game.component.css'],
  template: `
    @if (opened(); as rounds) {
      <p class="bx-info">Caja {{ current()! + 1 }}</p>
      <app-quiz-game
        [model]="rounds"
        finishLabel="Volver a las cajas"
        (answered)="answered.emit($event)"
        (progress)="mark($event.score > 0)"
        (finished)="current.set(null)"
      />
    } @else {
      <p class="bx-info">{{ allDone() ? 'Abriste todas las cajas' : 'Elegí una caja' }}</p>
      <div class="bx-grid" role="group" aria-label="Cajas">
        @for (round of model(); track round.ref) {
          <button
            type="button"
            class="bx-box"
            [class.is-correct]="results()[$index] === true"
            [class.is-wrong]="results()[$index] === false"
            [disabled]="results()[$index] !== undefined"
            (click)="current.set($index)"
          >
            {{ $index + 1 }}
            @if (results()[$index] === true) { <span role="img" aria-label="Correcta">✔</span> }
            @else if (results()[$index] === false) { <span role="img" aria-label="Incorrecta">✘</span> }
          </button>
        }
      </div>
      @if (allDone()) { <button type="button" class="bx-next" (click)="finished.emit()">Ver resultado</button> }
    }
  `,
})
export class BoxGameComponent implements GameComponent {
  readonly model = input.required<QuizRound[]>();
  readonly progress = output<GameProgress>();
  readonly answered = output<PlayAnswer>();
  readonly finished = output<void>();

  readonly current = signal<number | null>(null);
  /** Índice de caja → si se acertó. Las que faltan no están. */
  readonly results = signal<Record<number, boolean>>({});
  readonly opened = computed(() => {
    const current = this.current();
    return current === null ? null : [this.model()[current]];
  });
  readonly allDone = computed(() => Object.keys(this.results()).length === this.model().length);

  mark(correct: boolean) {
    this.results.update((results) => ({ ...results, [this.current()!]: correct }));
    const score = Object.values(this.results()).filter(Boolean).length;
    this.progress.emit({ score, total: this.model().length });
  }
}
