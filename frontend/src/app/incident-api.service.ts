import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, Subject } from 'rxjs';
import { AnalyticsSummary, Incident, IncidentDraft, IncidentEvent, IncidentStatus } from './incident.model';

@Injectable({ providedIn: 'root' })
export class IncidentApiService {
  private readonly events = new Subject<IncidentEvent>();
  private socket?: WebSocket;
  private reconnectTimer?: number;
  private reconnectDelay = 1000;
  private stopped = false;

  constructor(private readonly http: HttpClient) {}

  list(): Observable<Incident[]> {
    return this.http.get<Incident[]>('/api/incidents');
  }

  summary(): Observable<AnalyticsSummary> {
    return this.http.get<AnalyticsSummary>('/api/analytics/summary');
  }

  create(draft: IncidentDraft): Observable<Incident> {
    return this.http.post<Incident>('/api/incidents', draft);
  }

  update(id: string, update: { status?: IncidentStatus; assignedTo?: string; staffNote?: string }): Observable<Incident> {
    return this.http.patch<Incident>(`/api/incidents/${id}`, update);
  }

  liveEvents(): Observable<IncidentEvent> {
    return this.events.asObservable();
  }

  connect(onState: (state: 'connecting' | 'live' | 'offline') => void): void {
    this.stopped = false;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws/incidents`;

    const open = (): void => {
      if (this.stopped) return;
      onState('connecting');
      this.socket = new WebSocket(url);
      this.socket.onopen = () => {
        this.reconnectDelay = 1000;
        onState('live');
      };
      this.socket.onmessage = (message: MessageEvent<string>) => {
        try {
          const event = JSON.parse(message.data) as IncidentEvent;
          if (event.incident?.id) this.events.next(event);
        } catch {
          // Ignore malformed frames and keep the connection alive.
        }
      };
      this.socket.onclose = () => {
        if (this.stopped) return;
        onState('offline');
        this.reconnectTimer = window.setTimeout(open, this.reconnectDelay);
        this.reconnectDelay = Math.min(this.reconnectDelay * 2, 15000);
      };
      this.socket.onerror = () => this.socket?.close();
    };

    open();
  }
}
