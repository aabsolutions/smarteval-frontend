import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Activity, errorMessage } from '../models/activity.model';
import { ActivitiesApiService } from '../services/activities-api.service';
import { findTemplate, unavailableReason } from '../templates/template-registry';
import { LiveRoundComponent } from './live-round.component';
import { LiveSessionService } from './live-session.service';
import { LiveMode, ROUND_SECONDS } from './live.model';

const MODES: LiveMode[] = ['quiz', 'truefalse', 'anagram'];

/** Proyector del docente. Recibe lo mismo que los alumnos: la solución llega al cerrar la ronda. */
@Component({
  selector: 'app-activity-host',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, LiveRoundComponent],
  providers: [LiveSessionService],
  styleUrls: ['./live-page.css'],
  template: `
    <div class="lv-bar">
      <a class="lv-btn" routerLink="/teacher/activities">← Salir</a>
      @if (state(); as s) {
        @if (s.status === 'question' || s.status === 'reveal') { <span>PIN <strong>{{ live.roster()?.pin }}</strong></span> }
        @if (s.status === 'question') {
          <span class="lv-timer" role="timer" [class.is-low]="live.secondsLeft() <= 5">{{ live.secondsLeft() }} s</span>
        }
        @if (s.status !== 'finished') {
          @if (confirmingFinish()) {
            <span class="lv-row">
              ¿Terminar la partida?
              <button type="button" class="lv-btn" (click)="finish()">Sí, terminar</button>
              <button type="button" class="lv-btn" (click)="confirmingFinish.set(false)">Cancelar</button>
            </span>
          } @else {
            <button type="button" class="lv-btn" (click)="confirmingFinish.set(true)">Terminar</button>
          }
        }
      }
    </div>

    <h1>{{ state()?.title ?? activity()?.title }}</h1>
    <main class="lv-stage">
      @if (state(); as s) {
        @switch (s.status) {
          @case ('lobby') {
            <p>Entrá a «Actividad en vivo» en el menú, o a <strong>{{ joinUrl }}</strong>, con este PIN</p>
            <div class="lv-pin">{{ live.roster()?.pin }}</div>
            <p role="status">{{ online() }} en la sala</p>
            <div class="lv-row">
              @for (student of live.roster()?.participants; track student.userId) {
                <span class="lv-chip" [class.is-offline]="!student.online">
                  {{ student.name }}{{ student.online ? '' : ' (desconectado)' }}
                </span>
              }
            </div>
            <button type="button" class="lv-btn is-primary" [disabled]="online() === 0" (click)="live.advance()">Comenzar</button>
          }
          @case ('finished') {
            <p class="lv-result">Resultado final</p>
            <ol class="lv-ranking is-final">
              @for (row of s.ranking; track row.rank) {
                <li><span>{{ row.rank }}. {{ row.name }}</span><span>{{ row.score }}</span></li>
              }
            </ol>
            <button type="button" class="lv-btn" (click)="playAgain()">Jugar otra vez</button>
          }
          @default {
            <p>Ronda {{ s.roundIndex + 1 }} de {{ s.totalRounds }}</p>
            @for (index of [s.roundIndex]; track index) { <app-live-round [round]="s.round!" [reveal]="s.reveal" /> }
            @if (s.reveal; as reveal) {
              <p role="status">Acertaron {{ reveal.correctCount }} de {{ reveal.answeredCount }}</p>
              <ol class="lv-ranking">
                @for (row of s.ranking; track row.rank) {
                  <li><span>{{ row.rank }}. {{ row.name }}</span><span>{{ row.score }}</span></li>
                }
              </ol>
              <button type="button" class="lv-btn is-primary" (click)="live.advance()">
                {{ s.roundIndex + 1 === s.totalRounds ? 'Ver resultado final' : 'Siguiente ronda' }}
              </button>
            } @else {
              <p role="status">Respondieron {{ answered() }} de {{ online() }}</p>
              <button type="button" class="lv-btn" (click)="live.closeRound()">Cerrar ronda</button>
            }
          }
        }
      } @else if (activity() && !live.connecting()) {
        <div class="lv-panel">
          <h2>¿Cómo se juega?</h2>
          <div class="lv-row" role="group" aria-label="Modo de juego">
            @for (option of modes(); track option.mode) {
              <button
                type="button" class="lv-btn" [class.is-active]="option.mode === mode()"
                [attr.aria-pressed]="option.mode === mode()" [disabled]="!!option.reason" (click)="mode.set(option.mode)"
              >{{ option.label }}</button>
            }
          </div>
          @for (option of modes(); track option.mode) {
            @if (option.reason) { <small>{{ option.label }}: {{ option.reason }}</small> }
          }
          <h2>Tiempo por ronda</h2>
          <div class="lv-row" role="group" aria-label="Segundos por ronda">
            @for (option of secondsOptions; track option) {
              <button
                type="button" class="lv-btn" [class.is-active]="option === seconds()"
                [attr.aria-pressed]="option === seconds()" (click)="seconds.set(option)"
              >{{ option }} s</button>
            }
          </div>
          <button type="button" class="lv-btn is-primary" [disabled]="!mode() || busy()" (click)="create()">Abrir sala</button>
        </div>
      } @else if (!error()) {
        <p>Cargando…</p>
      }
      @if (error() ?? live.error(); as message) { <p class="lv-error" role="alert">{{ message }}</p> }
    </main>
  `,
})
export class ActivityHostComponent implements OnInit {
  private api = inject(ActivitiesApiService);
  private activityId = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';
  readonly live = inject(LiveSessionService);
  readonly state = this.live.state;

  readonly secondsOptions = ROUND_SECONDS;
  readonly joinUrl = new URL(
    inject(Location).prepareExternalUrl('/activity/live'),
    document.baseURI,
  ).href.replace(/^https?:\/\//, '');
  readonly activity = signal<Activity | null>(null);
  readonly mode = signal<LiveMode | null>(null);
  readonly seconds = signal(20);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly confirmingFinish = signal(false);

  readonly modes = computed(() => {
    const activity = this.activity();
    return MODES.map((mode) => {
      const template = findTemplate(mode)!;
      return { mode, label: template.label, reason: activity && unavailableReason(template, activity) };
    });
  });
  private readonly present = computed(() => this.live.roster()?.participants.filter((student) => student.online) ?? []);
  readonly online = computed(() => this.present().length);
  readonly answered = computed(() => this.present().filter((student) => student.answered).length);

  async ngOnInit() {
    try {
      const activity = await firstValueFrom(this.api.getOne(this.activityId));
      // Si recargó la página con la partida en curso, vuelve directo a ella.
      const { sessionId } = await firstValueFrom(this.api.getActiveSession(this.activityId));
      this.activity.set(activity);
      const available = this.modes().filter((option) => !option.reason).map((option) => option.mode);
      this.mode.set(available.find((mode) => mode === activity.templateKey) ?? available[0] ?? null);
      if (sessionId) this.live.host(sessionId);
    } catch (err) {
      this.error.set(errorMessage(err, 'No se pudo cargar la actividad'));
    }
  }

  async create() {
    const mode = this.mode();
    if (!mode || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      const { sessionId } = await firstValueFrom(
        this.api.createSession(this.activityId, { mode, roundSeconds: this.seconds() }),
      );
      this.live.host(sessionId);
    } catch (err) {
      this.error.set(errorMessage(err, 'No se pudo abrir la sala'));
    } finally {
      this.busy.set(false);
    }
  }

  finish() {
    this.confirmingFinish.set(false);
    this.live.finish();
  }

  playAgain() {
    this.live.reset();
  }
}
