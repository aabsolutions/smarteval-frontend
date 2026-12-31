import { DatePipe } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BreadcrumbComponent } from '@shared/components/breadcrumb/breadcrumb.component';
import { finalize } from 'rxjs';
import { ActivitySummary, CONTENT_LABELS, errorMessage } from '../../models/activity.model';
import { ActivitiesApiService } from '../../services/activities-api.service';
import { findTemplate } from '../../templates/template-registry';

@Component({
  selector: 'app-teacher-activities',
  standalone: true,
  imports: [DatePipe, RouterLink, BreadcrumbComponent],
  templateUrl: './teacher-activities.component.html',
  styleUrls: ['./teacher-activities.component.css'],
})
export class TeacherActivitiesComponent implements OnInit {
  private api = inject(ActivitiesApiService);

  readonly contentLabels = CONTENT_LABELS;
  activities: ActivitySummary[] = [];
  loading = false;
  busy = false;
  error: string | null = null;
  confirmingId: string | null = null;

  ngOnInit() {
    this.load();
  }

  load() {
    this.loading = true;
    this.api
      .getAll()
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (activities) => (this.activities = activities),
        error: (err) => (this.error = errorMessage(err, 'No se pudieron cargar tus actividades')),
      });
  }

  templateLabel(key: string): string {
    return findTemplate(key)?.label ?? key;
  }

  duplicate(id: string) {
    this.busy = true;
    this.error = null;
    this.api
      .duplicate(id)
      .pipe(finalize(() => (this.busy = false)))
      .subscribe({
        next: () => this.load(),
        error: (err) => (this.error = errorMessage(err, 'No se pudo duplicar la actividad')),
      });
  }

  remove(id: string) {
    this.busy = true;
    this.error = null;
    this.api
      .delete(id)
      .pipe(finalize(() => {
        this.busy = false;
        this.confirmingId = null;
      }))
      .subscribe({
        next: () => (this.activities = this.activities.filter((activity) => activity._id !== id)),
        error: (err) => (this.error = errorMessage(err, 'No se pudo eliminar la actividad')),
      });
  }
}
