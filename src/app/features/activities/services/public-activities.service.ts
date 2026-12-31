import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { PlayAnswer } from '../engine/game-models';
import { LeaderboardRow, PlayScore, PublicActivity } from '../models/activity.model';

@Injectable({ providedIn: 'root' })
export class PublicActivitiesService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/api/public`;

  getActivity(slug: string): Observable<PublicActivity> {
    return this.http.get<PublicActivity>(`${this.apiUrl}/activities/${encodeURIComponent(slug)}`);
  }

  startPlay(slug: string, nickname: string): Observable<{ playId: string; token: string }> {
    return this.http.post<{ playId: string; token: string }>(
      `${this.apiUrl}/activities/${encodeURIComponent(slug)}/plays`,
      { nickname },
    );
  }

  finishPlay(playId: string, token: string, answers: PlayAnswer[]): Observable<PlayScore> {
    return this.http.post<PlayScore>(`${this.apiUrl}/plays/${playId}/finish`, { token, answers });
  }

  getLeaderboard(slug: string): Observable<LeaderboardRow[]> {
    return this.http.get<LeaderboardRow[]>(`${this.apiUrl}/activities/${encodeURIComponent(slug)}/leaderboard`);
  }
}
