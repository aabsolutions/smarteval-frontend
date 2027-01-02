import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { letterKey } from '../engine/game-models';
import { typedKey } from '../templates/typed-key';
import { LiveReveal, LiveRound } from './live.model';

/**
 * Una ronda, para el proyector (`interactive` en false) y para el alumno.
 * Se crea de nuevo en cada ronda: no hay que limpiar lo elegido.
 */
@Component({
  selector: 'app-live-round',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown)': 'onKey($event)' },
  styleUrls: ['./live-round.component.css'],
  template: `
    @if (round().statement) { <h2 class="lr-statement">{{ round().statement }}</h2> }
    @if (round().imageUrl; as url) { <img class="lr-image" [src]="url" alt="Imagen de la pregunta" /> }
    @if (round().candidate; as candidate) { <p>Respuesta propuesta: <strong>{{ candidate }}</strong></p> }

    @if (round().kind === 'choice') {
      @if (round().multiple) { <p>Hay más de una correcta</p> }
      <div class="lr-options">
        @for (option of round().options; track option) {
          <button
            type="button"
            class="lr-option"
            [class.is-selected]="chosen().includes(option)"
            [class.is-correct]="isCorrect(option)"
            [class.is-wrong]="!!reveal() && chosen().includes(option) && !isCorrect(option)"
            [attr.aria-pressed]="interactive() ? chosen().includes(option) : null"
            [disabled]="locked()"
            (click)="choose(option)"
          >
            <span>{{ option }}</span>
            @if (reveal(); as result) {
              <span>
                @if (isCorrect(option)) { <span aria-label="Correcta">✔</span> }
                @else if (chosen().includes(option)) { <span aria-label="Incorrecta">✘</span> }
                @if (!interactive()) { <strong aria-label="Respuestas">{{ result.counts[$index] }}</strong> }
              </span>
            }
          </button>
        }
      </div>
      @if (round().multiple && !locked()) {
        <button type="button" class="lr-send" [disabled]="picked().length === 0" (click)="submit(picked())">Enviar</button>
      }
    } @else {
      <div class="lr-row" role="group" aria-label="Tu palabra">
        @for (slot of slots(); track $index) {
          @if (slot.fixed !== null) { <span class="lr-fixed">{{ slot.fixed }}</span> }
          @else if (slot.letter) { <span class="lr-tile">{{ slot.letter }}</span> }
          @else { <span class="lr-slot" aria-hidden="true"></span> }
        }
      </div>
      @if (!answer() && !reveal()) {
        <div class="lr-row" role="group" aria-label="Letras disponibles">
          @for (tile of tiles(); track $index) {
            <button
              type="button"
              class="lr-tile"
              [class.is-used]="usedTiles().includes($index)"
              [disabled]="locked() || usedTiles().includes($index)"
              (click)="addTile($index)"
            >{{ tile }}</button>
          }
        </div>
      }
      @if (!locked()) {
        <div class="lr-row">
          <button type="button" class="lr-send" [disabled]="usedTiles().length === 0" (click)="undo()">Borrar</button>
          <button type="button" class="lr-send" [disabled]="usedTiles().length < tiles().length" (click)="submit([word()])">Enviar</button>
        </div>
      }
    }
    @if (reveal(); as result) { <p>Respuesta: <strong>{{ result.answerText }}</strong></p> }
  `,
})
export class LiveRoundComponent {
  readonly round = input.required<LiveRound>();
  readonly reveal = input<LiveReveal | null>(null);
  /** Lo que el servidor registró de este alumno. */
  readonly answer = input<string[] | null>(null);
  readonly interactive = input(false);
  readonly expired = input(false);
  readonly answered = output<string[]>();

  readonly picked = signal<string[]>([]);
  readonly usedTiles = signal<number[]>([]);

  readonly locked = computed(() => !this.interactive() || this.expired() || !!this.answer() || !!this.reveal());
  readonly chosen = computed(() => this.answer() ?? this.picked());
  readonly tiles = computed(() => this.round().tiles ?? []);
  readonly word = computed(() => this.usedTiles().map((index) => this.tiles()[index]).join(''));
  readonly slots = computed(() => {
    const letters = [...(this.answer()?.[0] ?? this.word())];
    return (this.round().cells ?? []).map((fixed) => ({ fixed, letter: fixed === null ? letters.shift() : undefined }));
  });

  isCorrect(option: string): boolean {
    return !!this.reveal()?.correct.includes(option);
  }

  choose(option: string) {
    if (this.locked()) return;
    if (!this.round().multiple) {
      this.picked.set([option]);
      this.submit([option]);
      return;
    }
    this.picked.update((list) => (list.includes(option) ? list.filter((o) => o !== option) : [...list, option]));
  }

  addTile(index: number) {
    if (!this.locked() && !this.usedTiles().includes(index)) this.usedTiles.update((used) => [...used, index]);
  }

  undo() {
    if (!this.locked()) this.usedTiles.update((used) => used.slice(0, -1));
  }

  submit(values: string[]) {
    if (!this.locked()) this.answered.emit(values);
  }

  onKey(event: KeyboardEvent) {
    const typed = this.round().kind === 'anagram' && !this.locked() ? typedKey(event) : null;
    if (!typed) return;
    if (typed === 'Backspace') {
      this.undo();
      return;
    }
    // Primero la letra exacta; si no hay, la misma con tilde.
    const free = (matches: (tile: string) => boolean) =>
      this.tiles().findIndex((tile, i) => matches(tile) && !this.usedTiles().includes(i));
    const exact = free((tile) => tile === typed.toUpperCase());
    const index = exact >= 0 ? exact : free((tile) => letterKey(tile) === letterKey(typed));
    if (index >= 0) this.addTile(index);
  }
}
