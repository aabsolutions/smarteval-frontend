import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { MatchBoard, MatchCard, PlayAnswer } from '../../engine/game-models';
import { GameComponent, GameProgress } from '../template-registry';

/**
 * Tocar un elemento y después su par. Se eligió tocar en vez de arrastrar porque
 * funciona igual con teclado, celular y pizarra digital.
 */
@Component({
  selector: 'app-match-game',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['./match-game.component.css'],
  template: `
    @if (model().length > 1) {
      <p class="mt-info">Tablero {{ boardIndex() + 1 }} de {{ model().length }}</p>
    }
    <div class="mt-board">
      <div class="mt-column" role="group" aria-label="Elementos">
        @for (card of board().lefts; track card.id) {
          <button
            type="button"
            class="mt-card"
            [class.is-selected]="left()?.id === card.id"
            [class.is-done]="doneLefts().includes(card.id)"
            [attr.aria-pressed]="left()?.id === card.id"
            [disabled]="doneLefts().includes(card.id)"
            (click)="pickLeft(card)"
          >{{ card.text }}</button>
        }
      </div>
      <div class="mt-column" role="group" aria-label="Pares">
        @for (card of board().rights; track card.id) {
          <button
            type="button"
            class="mt-card"
            [class.is-selected]="right()?.id === card.id"
            [class.is-done]="doneRights().includes(card.id)"
            [attr.aria-pressed]="right()?.id === card.id"
            [disabled]="doneRights().includes(card.id)"
            (click)="pickRight(card)"
          >{{ card.text }}</button>
        }
      </div>
    </div>
    <p class="mt-message" aria-live="polite">{{ message() }}</p>
    @if (boardDone()) {
      <button type="button" class="mt-next" (click)="next()">
        {{ isLastBoard() ? 'Ver resultado' : 'Siguiente tablero' }}
      </button>
    }
  `,
})
export class MatchGameComponent implements GameComponent {
  readonly model = input.required<MatchBoard[]>();
  readonly progress = output<GameProgress>();
  readonly answered = output<PlayAnswer>();
  readonly finished = output<void>();

  readonly boardIndex = signal(0);
  readonly left = signal<MatchBoard['lefts'][number] | null>(null);
  readonly right = signal<MatchCard | null>(null);
  readonly doneLefts = signal<number[]>([]);
  readonly doneRights = signal<number[]>([]);
  readonly message = signal('Tocá un elemento y después su par');

  readonly board = computed(() => this.model()[this.boardIndex()]);
  readonly boardDone = computed(() => this.doneLefts().length === this.board().lefts.length);
  readonly isLastBoard = computed(() => this.boardIndex() === this.model().length - 1);
  private readonly total = computed(() => this.model().reduce((sum, board) => sum + board.lefts.length, 0));

  /** Solo suman los pares resueltos sin haberse equivocado antes en ese elemento. */
  private missed = new Set<number>();
  private score = 0;

  pickLeft(card: MatchBoard['lefts'][number]) {
    this.left.set(this.left()?.id === card.id ? null : card);
    this.check();
  }

  pickRight(card: MatchCard) {
    this.right.set(this.right()?.id === card.id ? null : card);
    this.check();
  }

  private check() {
    const left = this.left();
    const right = this.right();
    if (!left || !right) return;

    if (!this.missed.has(left.id)) this.answered.emit({ ref: left.ref, values: [right.text] });
    if (this.board().answers[left.id] === right.text) {
      this.doneLefts.update((ids) => [...ids, left.id]);
      this.doneRights.update((ids) => [...ids, right.id]);
      if (!this.missed.has(left.id)) this.score++;
      this.message.set(`¡Bien! ${left.text}: ${right.text}`);
      this.progress.emit({ score: this.score, total: this.total() });
    } else {
      this.missed.add(left.id);
      this.message.set(`${left.text} no va con ${right.text}. Probá de nuevo`);
    }
    this.left.set(null);
    this.right.set(null);
  }

  next() {
    if (this.isLastBoard()) {
      this.finished.emit();
      return;
    }
    this.missed.clear();
    this.doneLefts.set([]);
    this.doneRights.set([]);
    this.message.set('');
    this.boardIndex.update((i) => i + 1);
  }
}
