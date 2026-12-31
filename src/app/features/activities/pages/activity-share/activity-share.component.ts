import { DatePipe, DecimalPipe, Location } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { BreadcrumbComponent } from '@shared/components/breadcrumb/breadcrumb.component';
import { finalize } from 'rxjs';
import { ActivityShare, errorMessage, PlayResult } from '../../models/activity.model';
import { ActivitiesApiService } from '../../services/activities-api.service';

@Component({
  selector: 'app-activity-share',
  standalone: true,
  imports: [DatePipe, DecimalPipe, FormsModule, RouterLink, BreadcrumbComponent],
  templateUrl: './activity-share.component.html',
  styleUrls: ['./activity-share.component.css'],
})
export class ActivityShareComponent implements OnInit {
  private api = inject(ActivitiesApiService);
  private location = inject(Location);
  private id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';

  title = '';
  loaded = false;
  busy = false;
  error: string | null = null;
  message = '';

  share: ActivityShare | null = null;
  showLeaderboard = true;
  /** AAAA-MM-DD, hora local. El link vale hasta el final de ese día. */
  expiryDate = '';
  confirmingRevoke = false;

  results: PlayResult[] = [];
  confirmingId: string | null = null;

  ngOnInit() {
    this.api.getOne(this.id).subscribe({
      next: (activity) => {
        this.title = activity.title;
        this.applyShare(activity.share ?? null);
        this.loaded = true;
      },
      error: (err) => (this.error = errorMessage(err, 'No se pudo cargar la actividad')),
    });
    this.loadResults();
  }

  get link(): string {
    return this.share
      ? new URL(this.location.prepareExternalUrl(`/play/${this.share.slug}`), document.baseURI).href
      : '';
  }

  get expired(): boolean {
    return !!this.share?.expiresAt && new Date(this.share.expiresAt) <= new Date();
  }

  save(enabled: boolean) {
    this.busy = true;
    this.error = null;
    this.message = '';
    this.api
      .share(this.id, {
        enabled,
        showLeaderboard: this.showLeaderboard,
        expiresAt: enabled && this.expiryDate ? new Date(`${this.expiryDate}T23:59:59`).toISOString() : null,
      })
      .pipe(finalize(() => {
        this.busy = false;
        this.confirmingRevoke = false;
      }))
      .subscribe({
        next: ({ share }) => {
          this.applyShare(share);
          this.message = enabled ? 'Cambios guardados' : 'Link revocado: ya no funciona';
        },
        error: (err) => (this.error = errorMessage(err, 'No se pudo guardar')),
      });
  }

  async copy(input: HTMLInputElement) {
    try {
      await navigator.clipboard.writeText(this.link);
      this.message = 'Link copiado';
    } catch {
      input.select();
      this.message = 'Copialo con Ctrl+C';
    }
  }

  loadResults() {
    this.api.getResults(this.id).subscribe({
      next: (results) => (this.results = results),
      error: (err) => (this.error = errorMessage(err, 'No se pudieron cargar los resultados')),
    });
  }

  removePlayer(playId: string) {
    this.busy = true;
    this.api
      .removePlayer(this.id, playId)
      .pipe(finalize(() => {
        this.busy = false;
        this.confirmingId = null;
      }))
      .subscribe({
        next: () => this.loadResults(),
        error: (err) => (this.error = errorMessage(err, 'No se pudo borrar')),
      });
  }

  private applyShare(share: ActivityShare | null) {
    this.share = share;
    if (!share) return;
    this.showLeaderboard = share.showLeaderboard;
    this.expiryDate = '';
    if (share.expiresAt) {
      const date = new Date(share.expiresAt);
      const pad = (value: number) => String(value).padStart(2, '0');
      this.expiryDate = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    }
  }
}
