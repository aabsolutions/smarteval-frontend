import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { PlayAnswer } from '../../engine/game-models';
import { errorMessage, LeaderboardRow, PublicActivity } from '../../models/activity.model';
import { PublicActivitiesService } from '../../services/public-activities.service';
import { ActivityPlayerComponent } from '../../shell/activity-player.component';
import { findTemplate } from '../../templates/template-registry';

/** Página sin login: se entra con el link, se elige un apodo y se juega. */
@Component({
  selector: 'app-activity-public',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DecimalPipe, FormsModule, ActivityPlayerComponent],
  styleUrls: ['./activity-public.component.css'],
  template: `
    @if (activity(); as current) {
      <h1>{{ current.title }}</h1>
      @if (needsNickname()) {
        <form class="pb-panel" (ngSubmit)="enter()">
          <label for="nickname">¿Cómo querés aparecer?</label>
          <input id="nickname" name="nickname" type="text" maxlength="20" autocomplete="off" [(ngModel)]="nickname" />
          <small>Usá un apodo, no tu nombre completo. Tu resultado se borra a los 90 días.</small>
          <button type="submit" class="pb-btn" [disabled]="nickname().trim().length < 2">Entrar</button>
        </form>
      } @else {
        <app-activity-player
          [activity]="current"
          [settings]="current.settings"
          [templateKey]="current.templateKey"
          [beforeStart]="register"
          (completed)="submit($event)"
        />
        @if (notice()) {
          <p class="pb-notice" role="status">{{ notice() }}</p>
          @if (badNickname()) { <button type="button" class="pb-btn" (click)="changeNickname()">Cambiar apodo</button> }
        }
        @if (leaderboard().length > 0) {
          <section class="pb-panel" aria-label="Mejores puntajes">
            <h2>Mejores puntajes</h2>
            <ol>
              @for (row of leaderboard(); track row.nickname) {
                <li>
                  <span>{{ row.nickname }}</span>
                  <span>{{ row.score }}/{{ row.maxScore }} · {{ row.durationMs / 1000 | number: '1.0-0' }} s</span>
                </li>
              }
            </ol>
          </section>
        }
      }
    } @else if (error()) {
      <p class="pb-panel" role="alert">{{ error() }}</p>
    } @else {
      <p>Cargando…</p>
    }
  `,
})
export class ActivityPublicComponent implements OnInit {
  private api = inject(PublicActivitiesService);
  private slug = inject(ActivatedRoute).snapshot.paramMap.get('slug') ?? '';

  readonly activity = signal<PublicActivity | null>(null);
  readonly error = signal<string | null>(null);
  readonly nickname = signal('');
  readonly entered = signal(false);
  readonly notice = signal('');
  readonly badNickname = signal(false);
  readonly leaderboard = signal<LeaderboardRow[]>([]);
  readonly scored = computed(() => !!findTemplate(this.activity()?.templateKey ?? '')?.scored);
  readonly needsNickname = computed(() => this.scored() && !this.entered());
  private play: { playId: string; token: string } | null = null;

  async ngOnInit() {
    try {
      this.activity.set(await firstValueFrom(this.api.getActivity(this.slug)));
    } catch (err) {
      this.error.set(errorMessage(err, 'No se pudo cargar la actividad. Revisá tu conexión'));
    }
  }

  enter() {
    if (this.nickname().trim().length >= 2) this.entered.set(true);
  }

  changeNickname() {
    this.notice.set('');
    this.badNickname.set(false);
    this.entered.set(false);
  }

  /** Si falla se juega igual: es peor frenar al alumno que perder un puntaje. */
  readonly register = async () => {
    this.play = null;
    this.notice.set('');
    this.badNickname.set(false);
    this.leaderboard.set([]);
    if (!this.scored()) return;
    try {
      this.play = await firstValueFrom(this.api.startPlay(this.slug, this.nickname().trim()));
    } catch (err) {
      const message = errorMessage(err, 'No hay conexión con el servidor');
      this.badNickname.set(message.includes('apodo'));
      this.notice.set(`${message}. Podés jugar, pero tu puntaje no se va a guardar.`);
    }
  };

  async submit(answers: PlayAnswer[]) {
    const play = this.play;
    this.play = null;
    if (!play) return;
    try {
      await firstValueFrom(this.api.finishPlay(play.playId, play.token, answers));
      this.notice.set('Tu puntaje quedó guardado');
      if (this.activity()?.showLeaderboard) {
        this.leaderboard.set(await firstValueFrom(this.api.getLeaderboard(this.slug)));
      }
    } catch (err) {
      if (this.notice()) return; // Se guardó; solo falló mostrar el ranking.
      this.notice.set(`No se pudo guardar tu puntaje: ${errorMessage(err, 'no hay conexión con el servidor')}`);
    }
  }
}
