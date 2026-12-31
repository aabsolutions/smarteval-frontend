import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, OnDestroy, output, signal } from '@angular/core';
import { PlayAnswer } from '../../engine/game-models';
import { GameComponent, GameProgress } from '../template-registry';

const SPIN_MS = 4000;
const RADIUS = 100;
/** Todos con contraste suficiente para texto blanco. */
const COLORS = ['#1d4ed8', '#b91c1c', '#15803d', '#7e22ce', '#b45309', '#0f766e', '#be185d'];

@Component({
  selector: 'app-wheel-game',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['./wheel-game.component.css'],
  template: `
    <div class="wh-stage">
      <div class="wh-pointer" aria-hidden="true"></div>
      <svg
        class="wh-wheel"
        viewBox="-102 -102 204 204"
        aria-hidden="true"
        [style.transform]="'rotate(' + rotation() + 'deg)'"
        [style.transition-duration]="spinMs + 'ms'"
      >
        @for (slice of slices(); track $index) {
          @if (slices().length === 1) {
            <circle [attr.r]="radius" [attr.fill]="slice.color" />
          } @else {
            <path [attr.d]="slice.path" [attr.fill]="slice.color" stroke="#ffffff" stroke-width="0.6" />
          }
          <text
            [attr.transform]="'rotate(' + slice.angle + ')'"
            x="94" text-anchor="end" dominant-baseline="middle" fill="#ffffff"
            [attr.font-size]="slice.fontSize"
          >{{ slice.label }}</text>
        }
      </svg>
    </div>

    <p class="wh-result" aria-live="assertive">{{ winner() === null ? '' : entries()[winner()!] }}</p>

    <div class="wh-actions">
      <button type="button" class="wh-btn wh-btn--primary" [disabled]="spinning() || entries().length === 0" (click)="spin()">
        {{ spinning() ? 'Girando…' : 'Girar' }}
      </button>
      @if (winner() !== null) {
        <button type="button" class="wh-btn" (click)="removeWinner()">Quitar de la ruleta</button>
      }
      @if (entries().length < model().length && !spinning()) {
        <button type="button" class="wh-btn" (click)="restore()">Restaurar todos</button>
      }
    </div>
    @if (entries().length === 0) { <p>Ya salieron todos.</p> }
  `,
})
export class WheelGameComponent implements GameComponent, OnDestroy {
  readonly model = input.required<string[]>();
  readonly progress = output<GameProgress>();
  readonly answered = output<PlayAnswer>();
  readonly finished = output<void>();

  readonly radius = RADIUS;
  readonly spinMs = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : SPIN_MS;

  readonly entries = linkedSignal(() => this.model());
  readonly rotation = signal(0);
  readonly spinning = signal(false);
  readonly winner = signal<number | null>(null);
  private timer?: ReturnType<typeof setTimeout>;

  readonly slices = computed(() => {
    const entries = this.entries();
    const step = 360 / entries.length;
    const point = (deg: number) => {
      const rad = (deg * Math.PI) / 180;
      return `${(RADIUS * Math.cos(rad)).toFixed(3)} ${(RADIUS * Math.sin(rad)).toFixed(3)}`;
    };
    return entries.map((text, i) => ({
      label: text.length > 20 ? `${text.slice(0, 19)}…` : text,
      angle: (i + 0.5) * step,
      path: `M0 0 L${point(i * step)} A${RADIUS} ${RADIUS} 0 0 1 ${point((i + 1) * step)} Z`,
      // El último no repite el color del primero, que es su vecino.
      color: COLORS[i > 0 && i === entries.length - 1 && i % COLORS.length === 0 ? 1 : i % COLORS.length],
      fontSize: Math.max(1.6, Math.min(8, step * 0.9)),
    }));
  });

  spin() {
    const count = this.entries().length;
    if (this.spinning() || count === 0) return;

    const winner = Math.floor(Math.random() * count);
    const step = 360 / count;
    // Ángulo 0 del SVG es la derecha y el puntero está arriba (-90°). El margen
    // interno evita que quede apoyado justo en la línea entre dos sectores.
    const target = -90 - (winner + 0.1 + Math.random() * 0.8) * step;
    const current = this.rotation();
    const delta = (((target - current) % 360) + 360) % 360;

    this.winner.set(null);
    this.spinning.set(true);
    this.rotation.set(current + 360 * 5 + delta);
    // Con timer y no con transitionend: ese evento no llega si no hay animación.
    this.timer = setTimeout(() => {
      this.spinning.set(false);
      this.winner.set(winner);
    }, this.spinMs);
  }

  removeWinner() {
    const winner = this.winner();
    this.winner.set(null);
    this.entries.update((entries) => entries.filter((_, i) => i !== winner));
  }

  restore() {
    this.winner.set(null);
    this.entries.set(this.model());
  }

  ngOnDestroy() {
    clearTimeout(this.timer);
  }
}
