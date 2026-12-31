import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { PlayAnswer, SortChip, SortModel } from '../../engine/game-models';
import { GameComponent, GameProgress } from '../template-registry';

/** Tocar un elemento y después su categoría: igual que unir parejas, sin arrastre. */
@Component({
  selector: 'app-sort-game',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['./sort-game.component.css'],
  template: `
    @if (model().rounds.length > 1) {
      <p class="so-info">Tanda {{ roundIndex() + 1 }} de {{ model().rounds.length }}</p>
    }
    <div class="so-pool" role="group" aria-label="Elementos por ordenar">
      @for (chip of pending(); track chip.ref) {
        <button
          type="button"
          class="so-chip"
          [class.is-selected]="selected() === chip"
          [attr.aria-pressed]="selected() === chip"
          (click)="pick(chip)"
        >{{ chip.text }}</button>
      }
    </div>
    <p class="so-message" aria-live="polite">{{ message() }}</p>
    @if (roundDone()) {
      <button type="button" class="so-next" (click)="next()">{{ isLastRound() ? 'Ver resultado' : 'Siguiente tanda' }}</button>
    }
    <div class="so-categories" role="group" aria-label="Categorías">
      @for (category of model().categories; track category) {
        <button type="button" class="so-category" [class.is-target]="selected()" (click)="place(category)">
          <strong>{{ category }}</strong>
          @for (entry of placed(); track entry.chip.ref) {
            @if (entry.category === category) { <span class="so-placed">{{ entry.chip.text }}</span> }
          }
        </button>
      }
    </div>
  `,
})
export class SortGameComponent implements GameComponent {
  readonly model = input.required<SortModel>();
  readonly progress = output<GameProgress>();
  readonly answered = output<PlayAnswer>();
  readonly finished = output<void>();

  readonly roundIndex = signal(0);
  readonly selected = signal<SortChip | null>(null);
  /** Fichas ya ubicadas en la tanda actual. */
  readonly placed = signal<{ chip: SortChip; category: string }[]>([]);
  readonly message = signal('Tocá un elemento y después su categoría');

  readonly pending = computed(() => {
    const placed = this.placed().map((entry) => entry.chip);
    return this.model().rounds[this.roundIndex()].filter((chip) => !placed.includes(chip));
  });
  readonly roundDone = computed(() => this.pending().length === 0);
  readonly isLastRound = computed(() => this.roundIndex() === this.model().rounds.length - 1);
  private readonly all = computed(() => this.model().rounds.flat());

  /**
   * Un elemento puede estar en dos categorías y entonces hay dos fichas iguales.
   * Son intercambiables: se resuelve la ref de la categoría elegida, no la de la
   * ficha tocada.
   */
  private solved = new Set<string>();
  private missed = new Set<string>();
  private score = 0;

  pick(chip: SortChip) {
    this.selected.set(this.selected() === chip ? null : chip);
  }

  place(category: string) {
    const chip = this.selected();
    if (!chip) {
      if (!this.roundDone()) this.message.set('Primero tocá un elemento');
      return;
    }
    const same = this.all().filter((entry) => entry.text === chip.text);
    const open = same.filter((entry) => !this.solved.has(entry.ref));
    const target = open.find((entry) => entry.category === category);
    const { ref } = target ?? open[0];
    if (!this.missed.has(ref)) this.answered.emit({ ref, values: [category] });

    if (target) {
      this.solved.add(ref);
      if (!this.missed.has(ref)) this.score++;
      this.placed.update((entries) => [...entries, { chip, category }]);
      this.message.set(`¡Bien! ${chip.text} va en ${category}`);
      this.progress.emit({ score: this.score, total: this.all().length });
    } else {
      this.missed.add(ref);
      this.message.set(
        same.some((entry) => entry.category === category)
          ? `${chip.text} ya está en ${category}. Buscá otra`
          : `${chip.text} no va en ${category}. Probá de nuevo`,
      );
    }
    this.selected.set(null);
  }

  next() {
    if (this.isLastRound()) {
      this.finished.emit();
      return;
    }
    this.placed.set([]);
    this.message.set('');
    this.roundIndex.update((i) => i + 1);
  }
}
