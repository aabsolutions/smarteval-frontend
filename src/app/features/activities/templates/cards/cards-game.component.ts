import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, output, signal } from '@angular/core';
import { PlayAnswer, shuffled } from '../../engine/game-models';
import { GameComponent, GameProgress } from '../template-registry';

@Component({
  selector: 'app-cards-game',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['./cards-game.component.css'],
  template: `
    <div class="cd-card" [class.is-empty]="drawn() === 0" aria-live="assertive">{{ card() }}</div>
    <p class="cd-info">Quedan {{ left() }} de {{ deck().length }}</p>
    <div class="cd-actions">
      <button type="button" class="cd-btn is-primary" [disabled]="left() === 0" (click)="draw()">Sacar carta</button>
      @if (drawn() > 0) { <button type="button" class="cd-btn" (click)="reshuffle()">Mezclar de nuevo</button> }
    </div>
  `,
})
export class CardsGameComponent implements GameComponent {
  readonly model = input.required<string[]>();
  readonly progress = output<GameProgress>();
  readonly answered = output<PlayAnswer>();
  readonly finished = output<void>();

  readonly deck = linkedSignal(() => this.model());
  readonly drawn = signal(0);
  readonly left = computed(() => this.deck().length - this.drawn());
  readonly card = computed(() => (this.drawn() === 0 ? '?' : this.deck()[this.drawn() - 1]));

  draw() {
    if (this.left() > 0) this.drawn.update((count) => count + 1);
  }

  reshuffle() {
    this.deck.update((deck) => shuffled(deck, Math.random));
    this.drawn.set(0);
  }
}
