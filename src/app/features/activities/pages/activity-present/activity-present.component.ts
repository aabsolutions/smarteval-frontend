import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Activity, errorMessage } from '../../models/activity.model';
import { ActivitiesApiService } from '../../services/activities-api.service';
import { ActivityPlayerComponent } from '../../shell/activity-player.component';
import { TEMPLATES, unavailableReason } from '../../templates/template-registry';

/** Proyector: mismo contenido, cambiando de plantilla al vuelo sin guardar nada. */
@Component({
  selector: 'app-activity-present',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ActivityPlayerComponent],
  styleUrls: ['./activity-present.component.css'],
  template: `
    <!-- div y no header/nav: el tema global estiliza esas etiquetas y rompe la barra -->
    <div class="pr-bar">
      <a class="pr-btn" routerLink="/teacher/activities">← Salir</a>
      <h1>{{ activity()?.title }}</h1>
      <div class="pr-games" role="group" aria-label="Cambiar de juego">
        @for (template of templates(); track template.key) {
          <button
            type="button"
            class="pr-btn"
            [class.is-active]="template.key === templateKey()"
            [attr.aria-pressed]="template.key === templateKey()"
            [disabled]="!!template.reason"
            [title]="template.reason ?? ''"
            (click)="templateKey.set(template.key)"
          >{{ template.label }}</button>
        }
      </div>
      <button type="button" class="pr-btn" (click)="toggleFullscreen()">Pantalla completa</button>
    </div>
    <main class="pr-stage">
      @if (activity(); as current) {
        <app-activity-player [activity]="current" [settings]="current.settings" [templateKey]="templateKey()" />
      } @else if (error()) {
        <p role="alert">{{ error() }}</p>
      } @else {
        <p>Cargando…</p>
      }
    </main>
  `,
})
export class ActivityPresentComponent implements OnInit {
  private api = inject(ActivitiesApiService);
  private route = inject(ActivatedRoute);
  private element = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly activity = signal<Activity | null>(null);
  readonly templateKey = signal('');
  readonly error = signal<string | null>(null);
  readonly templates = computed(() => {
    const activity = this.activity();
    return activity
      ? TEMPLATES.map((t) => ({ key: t.key, label: t.label, reason: unavailableReason(t, activity) }))
      : [];
  });

  ngOnInit() {
    this.api.getOne(this.route.snapshot.paramMap.get('id') ?? '').subscribe({
      next: (activity) => {
        this.templateKey.set(activity.templateKey);
        this.activity.set(activity);
      },
      error: (err) => this.error.set(errorMessage(err, 'No se pudo cargar la actividad')),
    });
  }

  async toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await this.element.nativeElement.requestFullscreen();
    } catch {
      // El navegador puede negarla (por ejemplo iPhone): se juega igual sin ella.
    }
  }
}
