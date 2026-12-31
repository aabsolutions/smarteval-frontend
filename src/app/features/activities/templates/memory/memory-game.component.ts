import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { MemoryCard, PlayAnswer } from '../../engine/game-models';
import { GameComponent, GameProgress } from '../template-registry';

/**
 * Dos cartas distintas quedan a la vista hasta el próximo toque, sin temporizador:
 * cada uno lee a su ritmo y en el proyector alcanza a verlas toda la clase.
 */
@Component({
  selector: 'app-memory-game',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['./memory-game.component.css'],
  template: `
    <p class="mm-info">
      @if (model().length > 1) { Tablero {{ boardIndex() + 1 }} de {{ model().length }} · }
      Intentos: {{ attempts() }}
    </p>
    <div class="mm-board" role="group" aria-label="Cartas">
      @for (card of board(); track card.id) {
        <button
          type="button"
          class="mm-card"
          [class.is-open]="open().includes(card)"
          [class.is-done]="done().includes(card.id)"
          [class.is-b]="card.side === 'B'"
          [attr.aria-label]="isVisible(card) ? null : 'Carta ' + (card.id + 1) + ', boca abajo'"
          [attr.aria-disabled]="done().includes(card.id)"
          (click)="flip(card)"
        >
          @if (isVisible(card)) { <span class="mm-text">{{ card.text }}</span> }
          @else { <span class="mm-back">{{ card.id + 1 }}</span> }
        </button>
      }
    </div>
    <p class="mm-message" aria-live="polite">{{ message() }}</p>
    @if (boardDone()) {
      <button type="button" class="mm-next" (click)="next()">
        {{ isLastBoard() ? 'Ver resultado' : 'Siguiente tablero' }}
      </button>
    }
  `,
})
export class MemoryGameComponent implements GameComponent {
  readonly model = input.required<MemoryCard[][]>();
  readonly progress = output<GameProgress>();
  readonly answered = output<PlayAnswer>();
  readonly finished = output<void>();

  readonly boardIndex = signal(0);
  readonly open = signal<MemoryCard[]>([]);
  readonly done = signal<number[]>([]);
  readonly attempts = signal(0);
  readonly message = signal('Tocá dos cartas para encontrar una pareja');

  readonly board = computed(() => this.model()[this.boardIndex()]);
  readonly boardDone = computed(() => this.done().length === this.board().length);
  readonly isLastBoard = computed(() => this.boardIndex() === this.model().length - 1);
  private readonly total = computed(() => this.model().reduce((sum, board) => sum + board.length / 2, 0));

  /** Suma cada pareja encontrada: errar es parte del juego y ya cuesta tiempo. */
  private score = 0;

  isVisible(card: MemoryCard): boolean {
    return this.open().includes(card) || this.done().includes(card.id);
  }

  flip(card: MemoryCard) {
    if (this.done().includes(card.id)) return;
    const [first, second] = this.open();
    if (!first || second) {
      this.open.set([card]);
      this.message.set(card.text);
      return;
    }
    if (first === card) return;

    this.attempts.update((count) => count + 1);
    const [a, b] = first.side === 'A' ? [first, card] : [card, first];
    // Se compara por texto: dos lados B iguales son intercambiables.
    if (a.side === 'A' && b.side === 'B' && a.match === b.text) {
      this.open.set([]);
      this.done.update((ids) => [...ids, a.id, b.id]);
      this.score++;
      this.message.set(`¡Bien! ${a.text}: ${b.text}`);
      this.answered.emit({ ref: a.ref!, values: [b.text] });
      this.progress.emit({ score: this.score, total: this.total() });
    } else {
      this.open.set([first, card]);
      this.message.set(`${first.text} y ${card.text} no son pareja. Tocá otra carta para seguir`);
    }
  }

  next() {
    if (this.isLastBoard()) {
      this.finished.emit();
      return;
    }
    this.open.set([]);
    this.done.set([]);
    this.message.set('');
    this.boardIndex.update((i) => i + 1);
  }
}
