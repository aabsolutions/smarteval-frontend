import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LiveRoundComponent } from './live-round.component';
import { LiveSessionService } from './live-session.service';

/** Pantalla del alumno: PIN → espera → rondas → resultado. */
@Component({
  selector: 'app-activity-live',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, LiveRoundComponent],
  providers: [LiveSessionService],
  styleUrls: ['./live-page.css'],
  template: `
    <div class="lv-bar">
      <a class="lv-btn" routerLink="/student/dashboard">← Salir</a>
      @if (state()?.status === 'question') {
        <span class="lv-timer" role="timer" [class.is-low]="live.secondsLeft() <= 5">{{ live.secondsLeft() }} s</span>
      }
    </div>

    @if (state(); as s) {
      <h1>{{ s.title }}</h1>
      <main class="lv-stage">
        @switch (s.status) {
          @case ('lobby') { <p class="lv-result" role="status">¡Ya estás adentro! Esperá a que empiece</p> }
          @case ('finished') {
            <div class="lv-panel" role="status">
              <p class="lv-result">¡Terminó!</p>
              @if (live.me(); as me) {
                @if (me.rank) { <p class="lv-result">Puesto {{ me.rank }} · {{ me.score }} puntos</p> }
                <p>Acertaste {{ me.correctAnswers }} de {{ s.totalRounds }}</p>
              }
            </div>
            <button type="button" class="lv-btn" (click)="restart()">Entrar a otra partida</button>
          }
          @default {
            <p>Ronda {{ s.roundIndex + 1 }} de {{ s.totalRounds }}</p>
            <!-- El track por ronda recrea el componente: cada una empieza limpia -->
            @for (index of [s.roundIndex]; track index) {
              <app-live-round
                [round]="s.round!"
                [reveal]="s.reveal"
                [answer]="live.me()?.values ?? null"
                [interactive]="true"
                [expired]="live.secondsLeft() === 0"
                (answered)="live.answer($event)"
              />
            }
            <div role="status">
              @if (s.status === 'reveal') {
                <p class="lv-result">{{ result() }}</p>
                @if (live.me()?.rank; as rank) { <p class="lv-result">Puesto {{ rank }} · {{ live.me()?.score }} puntos</p> }
              } @else if (live.me()?.values) {
                <p class="lv-result">Respuesta enviada</p>
              } @else if (live.secondsLeft() === 0) {
                <p class="lv-result">Se acabó el tiempo</p>
              }
            </div>
          }
        }
      </main>
    } @else {
      <form class="lv-panel" (ngSubmit)="join()">
        <label for="pin">Ingresá el PIN que ves en la pantalla</label>
        <input
          id="pin" name="pin" type="text" inputmode="numeric" maxlength="6" autocomplete="off"
          [ngModel]="pin()" (ngModelChange)="pin.set($event)"
        />
        <button type="submit" class="lv-btn is-primary" [disabled]="!validPin() || live.connecting()">
          {{ live.connecting() ? 'Entrando…' : 'Entrar' }}
        </button>
      </form>
    }
    @if (live.error()) { <p class="lv-error" role="alert">{{ live.error() }}</p> }
  `,
})
export class ActivityLiveComponent {
  readonly live = inject(LiveSessionService);
  readonly state = this.live.state;
  readonly pin = signal('');
  readonly validPin = computed(() => /^\d{6}$/.test(this.pin().trim()));
  readonly result = computed(() => {
    const me = this.live.me();
    // El resultado propio llega un instante después del cierre.
    if (me?.correct === undefined) return '';
    if (!me.values) return 'No respondiste';
    return me.correct ? `¡Correcto! +${me.points}` : 'Incorrecto';
  });

  join() {
    if (this.validPin() && !this.live.connecting()) this.live.join(this.pin().trim());
  }

  restart() {
    this.pin.set('');
    this.live.reset();
  }
}
