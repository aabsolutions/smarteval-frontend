import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { PlayAnswer, TrueFalseRound } from '../../engine/game-models';
import { GameComponent, GameProgress } from '../template-registry';

@Component({
  selector: 'app-truefalse-game',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['./truefalse-game.component.css'],
  template: `
    <p class="tf-count">Afirmación {{ index() + 1 }} de {{ model().length }}</p>
    <h2 class="tf-statement">{{ round().statement }}</h2>
    @if (round().imageUrl; as url) { <img class="tf-image" [src]="url" alt="Imagen de la pregunta" /> }
    @if (!round().isPlain) {
      <p class="tf-candidate">Respuesta propuesta: <strong>{{ round().candidate }}</strong></p>
    }
    <div class="tf-options">
      @for (option of options; track option.label) {
        <button
          type="button"
          class="tf-option"
          [class.is-correct]="verdict() !== null && round().isTrue === option.value"
          [class.is-wrong]="verdict() === option.value && !isCorrect()"
          [attr.aria-pressed]="verdict() === option.value"
          [disabled]="verdict() !== null"
          (click)="choose(option.value)"
        ><span aria-hidden="true">{{ option.icon }}</span> {{ option.label }}</button>
      }
    </div>
    <div class="tf-footer" aria-live="polite">
      @if (verdict() !== null) {
        <strong>{{ feedback() }}</strong>
        <button type="button" class="tf-next" (click)="next()">{{ isLast() ? 'Ver resultado' : 'Siguiente' }}</button>
      }
    </div>
  `,
})
export class TrueFalseGameComponent implements GameComponent {
  readonly model = input.required<TrueFalseRound[]>();
  readonly progress = output<GameProgress>();
  readonly answered = output<PlayAnswer>();
  readonly finished = output<void>();

  readonly options = [
    { value: true, label: 'Verdadero', icon: '✔' },
    { value: false, label: 'Falso', icon: '✘' },
  ];
  readonly index = signal(0);
  readonly verdict = signal<boolean | null>(null);
  readonly round = computed(() => this.model()[this.index()]);
  readonly isLast = computed(() => this.index() === this.model().length - 1);
  readonly isCorrect = computed(() => this.verdict() === this.round().isTrue);
  readonly feedback = computed(() => {
    const { isTrue, isPlain, correct } = this.round();
    const result = this.isCorrect() ? '¡Correcto!' : 'Incorrecto.';
    return isTrue || isPlain ? result : `${result} La respuesta es: ${correct.join(', ')}`;
  });
  private score = 0;

  choose(verdict: boolean) {
    if (this.verdict() !== null) return;
    this.verdict.set(verdict);
    const { ref, candidate } = this.round();
    // Va la respuesta propuesta porque el servidor no sabe cuál tocó en esta partida.
    this.answered.emit({ ref, values: [candidate, verdict ? 'V' : 'F'] });
    if (this.isCorrect()) this.score++;
    this.progress.emit({ score: this.score, total: this.model().length });
  }

  next() {
    if (this.isLast()) {
      this.finished.emit();
      return;
    }
    this.verdict.set(null);
    this.index.update((i) => i + 1);
  }
}
