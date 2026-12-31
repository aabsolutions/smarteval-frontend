import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, input, linkedSignal, output, signal } from '@angular/core';
import { CrosswordModel, CrosswordWord } from '../../engine/crossword';
import { letterKey, PlayAnswer } from '../../engine/game-models';
import { GameComponent, GameProgress } from '../template-registry';
import { typedKey } from '../typed-key';

/**
 * Teclado propio en pantalla: el del celular taparía el tablero y la pista. Se
 * corrige con un botón porque solo suma la primera respuesta de cada palabra.
 */
@Component({
  selector: 'app-crossword-game',
  standalone: true,
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['./crossword-game.component.css'],
  host: { '(document:keydown)': 'onKey($event)' },
  template: `
    @if (model().boards.length > 1) { <p class="cw-info">Tablero {{ boardIndex() + 1 }} de {{ model().boards.length }}</p> }
    @if (board().loose) { <p class="cw-info">Estas palabras no se cruzan con las demás</p> }
    <p class="cw-current" aria-live="polite">
      <strong>{{ active().number }} {{ active().down ? 'vertical' : 'horizontal' }}:</strong>
      {{ active().hint }} ({{ active().letters.length }} letras)
    </p>
    <div class="cw-frame" [style.--cols]="board().cols" [style.--rows]="board().rows">
      <div class="cw-grid" role="group" aria-label="Crucigrama" (keydown)="moveFocus($event)">
        @for (solution of board().solution; track $index) {
          @if (solution === null) {
            <span class="cw-block"></span>
          } @else {
            <button
              type="button"
              class="cw-cell"
              [class.is-word]="active().cells.includes($index)"
              [class.is-active]="cell() === $index && !over()"
              [class.is-solved]="solvedCells().has($index)"
              [class.is-wrong]="wrongCells().has($index)"
              [class.is-missed]="revealed() && !solvedCells().has($index)"
              [attr.data-cell]="$index"
              [attr.tabindex]="cell() === $index ? 0 : -1"
              [attr.aria-label]="describe($index)"
              (click)="tap($index)"
            >
              @if (numbers().get($index); as number) { <span class="cw-number">{{ number }}</span> }
              {{ revealed() ? solution : values()[$index] }}
            </button>
          }
        }
      </div>
    </div>
    <p class="cw-message" aria-live="polite">{{ message() }}</p>

    @if (over()) {
      <button type="button" class="cw-btn is-primary" (click)="next()">{{ isLastBoard() ? 'Ver resultado' : 'Siguiente tablero' }}</button>
    } @else {
      <div class="cw-keys" role="group" aria-label="Letras">
        @for (key of model().keys; track key) { <button type="button" class="cw-key" (click)="write(key)">{{ key }}</button> }
        <button type="button" class="cw-key" aria-label="Borrar" (click)="erase()">⌫</button>
      </div>
      <div class="cw-actions">
        <button type="button" class="cw-btn is-primary" [disabled]="complete().length === 0" (click)="check()">Comprobar</button>
        <button type="button" class="cw-btn" (click)="reveal()">Ver respuestas</button>
      </div>
    }

    <div class="cw-clues">
      <ng-container [ngTemplateOutlet]="clues" [ngTemplateOutletContext]="{ title: 'Horizontales', words: across() }" />
      <ng-container [ngTemplateOutlet]="clues" [ngTemplateOutletContext]="{ title: 'Verticales', words: down() }" />
    </div>
    <ng-template #clues let-title="title" let-words="words">
      @if (words.length > 0) {
        <div class="cw-list">
          <h3>{{ title }}</h3>
          @for (word of words; track word.ref) {
            <button
              type="button"
              class="cw-clue"
              [class.is-active]="active() === word"
              [class.is-solved]="solved().includes(word.ref)"
              (click)="choose(word)"
            >
              <strong>{{ word.number }}.</strong> {{ word.hint }} ({{ word.letters.length }})
              @if (solved().includes(word.ref)) { <span role="img" aria-label="Resuelta">✔</span> }
            </button>
          }
        </div>
      }
    </ng-template>
  `,
})
export class CrosswordGameComponent implements GameComponent {
  readonly model = input.required<CrosswordModel>();
  readonly progress = output<GameProgress>();
  readonly answered = output<PlayAnswer>();
  readonly finished = output<void>();

  private element = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly boardIndex = signal(0);
  readonly board = computed(() => this.model().boards[this.boardIndex()]);
  readonly active = linkedSignal<CrosswordWord>(() => this.board().words[0]);
  readonly cell = linkedSignal<number>(() => this.board().words[0].cells[0]);
  readonly values = signal<Record<number, string>>({});
  readonly solved = signal<string[]>([]);
  readonly wrong = signal<string[]>([]);
  readonly revealed = signal(false);
  readonly message = signal('Elegí una pista o un casillero y escribí');

  readonly isLastBoard = computed(() => this.boardIndex() === this.model().boards.length - 1);
  readonly across = computed(() => this.board().words.filter((word) => !word.down));
  readonly down = computed(() => this.board().words.filter((word) => word.down));
  readonly numbers = computed(() => new Map(this.board().words.map((word) => [word.cells[0], word.number])));
  readonly over = computed(() => this.revealed() || this.solved().length === this.board().words.length);
  readonly solvedCells = computed(() => this.cellsOf(this.solved()));
  readonly wrongCells = computed(() => {
    const cells = this.cellsOf(this.wrong());
    this.solvedCells().forEach((cell) => cells.delete(cell));
    return cells;
  });
  /** Palabras llenas y todavía sin resolver: las que corrige "Comprobar". */
  readonly complete = computed(() => this.board().words.filter((word) =>
    !this.solved().includes(word.ref) && word.cells.every((cell) => this.values()[cell])));
  private readonly total = computed(() => this.model().boards.reduce((sum, board) => sum + board.words.length, 0));

  private checked = new Set<string>();
  private score = 0;

  private cellsOf(refs: string[]): Set<number> {
    return new Set(this.board().words.filter((word) => refs.includes(word.ref)).flatMap((word) => word.cells));
  }

  describe(cell: number): string {
    const { cols, solution } = this.board();
    const letter = this.revealed() ? solution[cell] : this.values()[cell];
    return `Fila ${Math.floor(cell / cols) + 1}, columna ${(cell % cols) + 1}, ${letter ?? 'vacío'}`;
  }

  // ═══ MOVERSE ═══

  choose(word: CrosswordWord) {
    this.active.set(word);
    this.goTo(word.cells[0]);
  }

  /** Tocar de nuevo el mismo casillero cambia entre la horizontal y la vertical. */
  tap(cell: number) {
    const options = this.board().words.filter((word) => word.cells.includes(cell));
    const other = options.find((word) => word !== this.active());
    if (other && (cell === this.cell() || !options.includes(this.active()))) {
      const sameDirection = options.find((word) => word.down === this.active().down);
      this.active.set(cell === this.cell() ? other : sameDirection ?? other);
    }
    this.cell.set(cell);
  }

  private goTo(cell: number) {
    this.cell.set(cell);
    // El foco acompaña solo si ya estaba en el tablero: no se le roba a otro control.
    if (document.activeElement?.closest('.cw-grid')) {
      this.element.nativeElement.querySelector<HTMLElement>(`[data-cell="${cell}"]`)?.focus();
    }
  }

  moveFocus(event: KeyboardEvent) {
    const { cols, rows, solution } = this.board();
    const steps: Record<string, [number, number]> = {
      ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1],
    };
    const step = steps[event.key];
    if (!step) return;
    event.preventDefault();
    const row = Math.floor(this.cell() / cols) + step[0];
    const col = (this.cell() % cols) + step[1];
    const cell = row * cols + col;
    if (row < 0 || row >= rows || col < 0 || col >= cols || solution[cell] === null) return;
    const options = this.board().words.filter((word) => word.cells.includes(cell));
    this.active.set(options.find((word) => word.down === (step[0] !== 0)) ?? options[0]);
    this.goTo(cell);
  }

  // ═══ ESCRIBIR ═══

  onKey(event: KeyboardEvent) {
    const typed = typedKey(event);
    if (!typed) return;
    if (typed === 'Backspace') this.erase();
    else this.write(letterKey(typed));
  }

  write(key: string) {
    if (this.over() || !this.model().keys.includes(key)) return;
    const { cells } = this.active();
    let at = cells.indexOf(this.cell());
    // Sobre letras ya resueltas se puede escribir la palabra entera o solo lo que falta.
    while (this.solvedCells().has(cells[at]) && this.values()[cells[at]] !== key) at++;
    if (at >= cells.length) return;
    const cell = cells[at];
    if (!this.solvedCells().has(cell)) this.setValue(cell, key);
    this.goTo(cells[Math.min(at + 1, cells.length - 1)]);
  }

  erase() {
    if (this.over()) return;
    const { cells } = this.active();
    const canErase = (cell: number) => !!this.values()[cell] && !this.solvedCells().has(cell);
    if (!canErase(this.cell())) this.goTo(cells[Math.max(0, cells.indexOf(this.cell()) - 1)]);
    if (canErase(this.cell())) this.setValue(this.cell(), '');
  }

  private setValue(cell: number, letter: string) {
    this.values.update((values) => ({ ...values, [cell]: letter }));
    const touched = this.board().words.filter((word) => word.cells.includes(cell)).map((word) => word.ref);
    this.wrong.update((refs) => refs.filter((ref) => !touched.includes(ref)));
  }

  // ═══ CORREGIR ═══

  check() {
    if (this.over()) return;
    const right: string[] = [];
    const wrong: string[] = [];
    for (const { ref, word, cells, letters } of this.complete()) {
      const attempt = cells.map((cell) => this.values()[cell]);
      const isRight = attempt.every((letter, i) => letter === letters[i]);
      (isRight ? right : wrong).push(ref);
      if (this.checked.has(ref)) continue;
      this.checked.add(ref);
      if (isRight) this.score++;
      this.answered.emit({ ref, values: [isRight ? word : attempt.join('')] });
    }
    this.solved.update((refs) => [...refs, ...right]);
    this.wrong.set(wrong);
    this.message.set(
      wrong.length > 0
        ? `Correctas: ${right.length}. Con errores: ${wrong.length}, corregilas y probá de nuevo`
        : this.over() ? '¡Completaste el tablero!' : '¡Bien! Seguí con las que faltan',
    );
    this.emitProgress();
  }

  reveal() {
    this.revealed.set(true);
    this.wrong.set([]);
    this.message.set('Estas eran las respuestas');
    this.emitProgress();
  }

  private emitProgress() {
    this.progress.emit({ score: this.score, total: this.total() });
  }

  next() {
    if (this.isLastBoard()) {
      this.finished.emit();
      return;
    }
    this.values.set({});
    this.solved.set([]);
    this.wrong.set([]);
    this.revealed.set(false);
    this.message.set('');
    this.boardIndex.update((i) => i + 1);
  }
}
