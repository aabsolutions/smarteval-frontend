import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  inputBinding,
  OnDestroy,
  output,
  outputBinding,
  signal,
  untracked,
  viewChild,
  ViewContainerRef,
} from '@angular/core';
import { mulberry32 } from '../../word-clouds/engine/word-cloud-layout';
import { PlayAnswer } from '../engine/game-models';
import { ActivityContent, ActivitySettings } from '../models/activity.model';
import { findTemplate, GameProgress } from '../templates/template-registry';

type Phase = 'ready' | 'playing' | 'finished' | 'error';

/** Marco común a todos los juegos: inicio, timer, puntaje, final y repetición. */
@Component({
  selector: 'app-activity-player',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['./activity-player.component.css'],
  template: `
    @if (phase() === 'playing' && template()?.scored) {
      <div class="pl-bar">
        <span>Puntaje: <strong>{{ progress().score }}</strong></span>
        @if (settings().timerSeconds > 0) {
          <span [class.pl-urgent]="remaining() <= 10">Tiempo: <strong>{{ clock(remaining()) }}</strong></span>
        }
      </div>
    }

    @switch (phase()) {
      @case ('ready') {
        <div class="pl-panel">
          <h2>{{ template()?.label }}</h2>
          <p>{{ template()?.description }}</p>
          <button type="button" class="pl-btn" (click)="start()">Comenzar</button>
        </div>
      }
      @case ('finished') {
        <div class="pl-panel" aria-live="polite">
          <h2>{{ timedOut() ? '¡Se acabó el tiempo!' : '¡Terminaste!' }}</h2>
          <p class="pl-score">{{ progress().score }}{{ progress().total ? ' / ' + progress().total : '' }}</p>
          <p>Tiempo: {{ clock(elapsed()) }}</p>
          <button type="button" class="pl-btn" (click)="start()">Jugar de nuevo</button>
        </div>
      }
      @case ('error') {
        <p class="pl-panel" role="alert">{{ error() }}</p>
      }
    }
    <ng-container #host />
  `,
})
export class ActivityPlayerComponent implements OnDestroy {
  readonly activity = input.required<ActivityContent>();
  readonly settings = input.required<ActivitySettings>();
  readonly templateKey = input.required<string>();
  /** Se espera antes de cada partida; la usa el link público para registrarla. */
  readonly beforeStart = input<() => Promise<void>>();
  readonly completed = output<PlayAnswer[]>();

  readonly phase = signal<Phase>('ready');
  readonly progress = signal<GameProgress>({ score: 0, total: 0 });
  readonly elapsed = signal(0);
  readonly timedOut = signal(false);
  readonly error = signal('');

  readonly template = computed(() => findTemplate(this.templateKey()));
  readonly remaining = computed(() => Math.max(0, this.settings().timerSeconds - this.elapsed()));

  private host = viewChild.required('host', { read: ViewContainerRef });
  private answers: PlayAnswer[] = [];
  private interval?: ReturnType<typeof setInterval>;
  /** Descarta la carga diferida de un juego si mientras tanto se eligió otro. */
  private run = 0;

  constructor() {
    effect(() => {
      this.activity();
      this.settings();
      this.templateKey();
      untracked(() => this.reset());
    });
  }

  async start() {
    this.reset();
    const run = this.run;
    const template = this.template();
    if (!template) return this.fail('No se encontró el juego');

    const seed = Math.floor(Math.random() * 2 ** 32);
    const result = template.build(this.activity(), { shuffle: this.settings().shuffle, rng: mulberry32(seed) });
    if ('reason' in result) return this.fail(result.reason);

    try {
      // El juego se descarga antes de registrar: el reloj del servidor no cuenta esa espera.
      const component = await template.load();
      if (run !== this.run) return;
      await this.beforeStart()?.();
      if (run !== this.run) return;
      this.phase.set('playing');
      this.host().createComponent(component, {
        bindings: [
          inputBinding('model', () => result.model),
          outputBinding<GameProgress>('progress', (value) => this.progress.set(value)),
          outputBinding<PlayAnswer>('answered', (value) => this.answers.push(value)),
          outputBinding<void>('finished', () => this.finish(false)),
        ],
      });
      if (template.scored) this.startClock();
    } catch {
      if (run === this.run) this.fail('No se pudo cargar el juego. Revisá la conexión y probá de nuevo');
    }
  }

  private startClock() {
    // Contra el reloj y no sumando ticks: el navegador frena los intervalos en segundo plano.
    const startedAt = Date.now();
    this.interval = setInterval(() => {
      this.elapsed.set(Math.floor((Date.now() - startedAt) / 1000));
      if (this.settings().timerSeconds > 0 && this.remaining() === 0) this.finish(true);
    }, 250);
  }

  private finish(timedOut: boolean) {
    this.stop();
    this.timedOut.set(timedOut);
    this.phase.set('finished');
    this.completed.emit(this.answers);
  }

  private fail(message: string) {
    this.stop();
    this.error.set(message);
    this.phase.set('error');
  }

  private stop() {
    this.run++;
    clearInterval(this.interval);
    this.host().clear();
  }

  private reset() {
    this.stop();
    this.answers = [];
    this.progress.set({ score: 0, total: 0 });
    this.elapsed.set(0);
    this.timedOut.set(false);
    this.phase.set('ready');
  }

  clock(seconds: number): string {
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }

  ngOnDestroy() {
    this.run++;
    clearInterval(this.interval);
  }
}
