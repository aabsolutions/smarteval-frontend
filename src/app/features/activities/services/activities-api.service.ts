import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  Activity,
  ActivitySummary,
  ImportableType,
  ImportResult,
  SaveActivityPayload,
} from '../models/activity.model';

@Injectable({ providedIn: 'root' })
export class ActivitiesApiService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/api/activities`;

  getAll(): Observable<ActivitySummary[]> {
    return this.http.get<ActivitySummary[]>(this.apiUrl);
  }

  getOne(id: string): Observable<Activity> {
    return this.http.get<Activity>(`${this.apiUrl}/${id}`);
  }

  create(payload: SaveActivityPayload): Observable<Activity> {
    return this.http.post<Activity>(this.apiUrl, payload);
  }

  update(id: string, payload: SaveActivityPayload): Observable<Activity> {
    return this.http.put<Activity>(`${this.apiUrl}/${id}`, payload);
  }

  duplicate(id: string): Observable<Activity> {
    return this.http.post<Activity>(`${this.apiUrl}/${id}/duplicate`, {});
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }

  importQuestions(questionIds: string[], contentType: ImportableType): Observable<ImportResult> {
    return this.http.post<ImportResult>(`${this.apiUrl}/import-questions`, { questionIds, contentType });
  }
}
