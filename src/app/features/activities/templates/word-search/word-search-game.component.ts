import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, input, output, signal } from '@angular/core';
import { PlayAnswer } from '../../engine/game-models';
import { HiddenWord, lineBetween, snapToLine, WordSearchBoard } from '../../engine/word-search';
import { GameComponent, GameProgress } from '../template-registry';

/**
 * Tres formas de marcar: arrastrar, tocar la primera y la última letra, o mover
 * el foco con las flechas y confirmar los extremos con Enter.
 */
@Component({
  selector: 'app-word-search-game',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['./word-search-game.component.css'],
  host: { '(document:pointerup)': 'endDrag()', '(document:pointercancel)': 'cancelDrag()' },
  template: `
    @if (model().length > 1) { <p class="ws-info">Tablero {{ boardIndex() + 1 }} de {{ model().length }}</p> }
    <div class="ws-layout">
      <div class="ws-frame">
        <div
          class="ws-grid"
          role="group"
          aria-label="Sopa de letras"
          [style.--size]="board().size"
          (pointerdown)="startDrag($event)"
          (pointermove)="drag($event)"
          (keydown)="moveFocus($event)"
        >
          @for (letter of board().grid; track $index) {
            <button
              type="button"
              class="ws-cell"
              [class.is-found]="foundCells().has($index)"
              [class.is-missed]="missedCells().has($index)"
              [class.is-active]="activeCells().has($index)"
              [attr.data-cell]="$index"
              [attr.tabindex]="$index === focused() ? 0 : -1"
              [attr.aria-label]="letter + ', fila ' + (rowOf($index) + 1) + ', columna ' + ($index % board().size + 1)"
              (focus)="focused.set($index)"
              (click)="tap($index)"
            >{{ letter }}</button>
          }
        </div>
      </div>
      <ul class="ws-words" aria-label="Palabras para encontrar">
        @for (word of board().words; track word.ref) {
          <li class="ws-word" [class.is-found]="isFound(word)">
            {{ word.word }} @if (isFound(word)) { <span role="img" aria-label="Encontrada">✔</span> }
          </li>
        }
      </ul>
    </div>
    <p class="ws-message" aria-live="polite">{{ message() }}</p>
    @if (over()) {
      <button type="button" class="ws-btn is-primary" (click)="next()">{{ isLastBoard() ? 'Ver resultado' : 'Siguiente tablero' }}</button>
    } @else {
      <button type="button" class="ws-btn" (click)="revealed.set(true)">Mostrar las que faltan</button>
    }
  `,
})
export class WordSearchGameComponent implements GameComponent {
  readonly model = input.required<WordSearchBoard[]>();
  readonly progress = output<GameProgress>();
  readonly answered = output<PlayAnswer>();
  readonly finished = output<void>();

  private element = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly boardIndex = signal(0);
  readonly focused = signal(0);
  /** Primer extremo elegido con un toque o con el teclado. */
  readonly anchor = signal<number | null>(null);
  readonly dragging = signal<{ from: number; to: number } | null>(null);
  readonly found = signal<{ ref: string; cells: number[] }[]>([]);
  readonly revealed = signal(false);
  readonly message = signal('Arrastrá sobre la palabra, o tocá su primera y su última letra');

  readonly board = computed(() => this.model()[this.boardIndex()]);
  readonly isLastBoard = computed(() => this.boardIndex() === this.model().length - 1);
  readonly over = computed(() => this.revealed() || this.found().length === this.board().words.length);
  readonly foundCells = computed(() => new Set(this.found().flatMap((entry) => entry.cells)));
  readonly missedCells = computed(() => new Set(
    this.revealed() ? this.board().words.filter((word) => !this.isFound(word)).flatMap((word) => word.cells) : []));
  readonly activeCells = computed(() => {
    const drag = this.dragging();
    if (drag) return new Set(lineBetween(drag.from, drag.to, this.board().size));
    const anchor = this.anchor();
    return new Set(anchor === null ? [] : [anchor]);
  });
  private readonly total = computed(() => this.model().reduce((sum, board) => sum + board.words.length, 0));
  private score = 0;

  rowOf(cell: number): number {
    return Math.floor(cell / this.board().size);
  }

  isFound(word: HiddenWord): boolean {
    return this.found().some((entry) => entry.ref === word.ref);
  }

  // ═══ ARRASTRAR ═══

  startDrag(event: PointerEvent) {
    const cell = this.cellAt(event);
    if (this.over() || cell === null || event.button !== 0) return;
    this.dragging.set({ from: cell, to: cell });
  }

  drag(event: PointerEvent) {
    const drag = this.dragging();
    const cell = this.cellAt(event);
    if (!drag || cell === null) return;
    const to = snapToLine(drag.from, cell, this.board().size);
    if (to !== drag.to) this.dragging.set({ from: drag.from, to });
  }

  /** Sin movimiento es un toque: de eso se ocupa el click. */
  endDrag() {
    const drag = this.dragging();
    this.dragging.set(null);
    if (!drag || drag.from === drag.to) return;
    this.anchor.set(null);
    this.select(drag.from, drag.to);
  }

  cancelDrag() {
    this.dragging.set(null);
  }

  /** Por coordenadas: en táctil event.target es siempre la celda donde empezó el gesto. */
  private cellAt(event: PointerEvent): number | null {
    const cell = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-cell]');
    return cell && this.element.nativeElement.contains(cell) ? Number(cell.dataset['cell']) : null;
  }

  // ═══ TOCAR LOS EXTREMOS ═══

  tap(cell: number) {
    if (this.over()) return;
    const anchor = this.anchor();
    if (anchor === null) {
      this.anchor.set(cell);
      this.message.set('Ahora tocá la última letra');
      return;
    }
    this.anchor.set(null);
    if (anchor === cell) this.message.set('Selección cancelada');
    else this.select(anchor, cell);
  }

  moveFocus(event: KeyboardEvent) {
    const { size } = this.board();
    const current = this.focused();
    const [row, col] = [this.rowOf(current), current % size];
    const targets: Record<string, [number, number]> = {
      ArrowUp: [row - 1, col],
      ArrowDown: [row + 1, col],
      ArrowLeft: [row, col - 1],
      ArrowRight: [row, col + 1],
    };
    const target = targets[event.key];
    if (!target) return;
    event.preventDefault();
    if (target.some((value) => value < 0 || value >= size)) return;
    this.element.nativeElement.querySelector<HTMLElement>(`[data-cell="${target[0] * size + target[1]}"]`)?.focus();
  }

  /** Se compara lo que se lee, no dónde se escondió: "sol" dentro de "girasol" también vale. */
  private select(from: number, to: number) {
    const { size, grid, words } = this.board();
    const cells = lineBetween(from, to, size);
    if (!cells) {
      this.message.set('Las dos letras tienen que estar en línea recta o diagonal');
      return;
    }
    const read = cells.map((cell) => grid[cell]);
    const options = [read.join(''), [...read].reverse().join('')];
    const word = words.find((entry) => options.includes(entry.letters));
    if (!word) {
      this.message.set(`${options[0]} no está en la lista`);
      return;
    }
    if (this.isFound(word)) {
      this.message.set(`Ya encontraste ${word.word}`);
      return;
    }
    this.found.update((entries) => [...entries, { ref: word.ref, cells }]);
    this.score++;
    this.message.set(`¡Bien! ${word.word}`);
    this.answered.emit({ ref: word.ref, values: [word.word] });
    this.progress.emit({ score: this.score, total: this.total() });
  }

  next() {
    if (this.isLastBoard()) {
      // Si no encontró ninguna, el marco común todavía no conoce el total.
      this.progress.emit({ score: this.score, total: this.total() });
      this.finished.emit();
      return;
    }
    this.found.set([]);
    this.revealed.set(false);
    this.anchor.set(null);
    this.focused.set(0);
    this.message.set('');
    this.boardIndex.update((i) => i + 1);
  }
}
