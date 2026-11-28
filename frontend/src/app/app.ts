import { Component, OnInit } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { IncidentApiService } from './incident-api.service';
import { AnalyticsSummary, Incident, IncidentCategory, IncidentDraft, IncidentEvent, IncidentPriority, IncidentStatus } from './incident.model';

type BoardFilter = 'ALL' | IncidentStatus;

@Component({
  selector: 'civic-root',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class AppComponent implements OnInit {
  incidents: Incident[] = [];
  summary: AnalyticsSummary = { total: 0, open: 0, inProgress: 0, resolved: 0, byPriority: {}, byCategory: {} };
  loading = true;
  submitting = false;
  connection: 'connecting' | 'live' | 'offline' = 'connecting';
  activeFilter: BoardFilter = 'ALL';
  toast = '';
  lastActivity = 'Waiting for the first report';
  readonly categories: { value: IncidentCategory; label: string }[] = [
    { value: 'ROADS', label: 'Roads & sidewalks' },
    { value: 'LIGHTING', label: 'Street lighting' },
    { value: 'WATER', label: 'Water & drainage' },
    { value: 'WASTE', label: 'Waste & sanitation' },
    { value: 'PARKS', label: 'Parks & public spaces' },
    { value: 'OTHER', label: 'Something else' },
  ];
  readonly filters: { value: BoardFilter; label: string }[] = [
    { value: 'ALL', label: 'All reports' },
    { value: 'REPORTED', label: 'New' },
    { value: 'ACKNOWLEDGED', label: 'Acknowledged' },
    { value: 'IN_PROGRESS', label: 'In progress' },
    { value: 'RESOLVED', label: 'Resolved' },
  ];
  readonly statuses: IncidentStatus[] = ['REPORTED', 'ACKNOWLEDGED', 'IN_PROGRESS', 'RESOLVED'];
  readonly form = this.formBuilder.nonNullable.group({
    title: ['', [Validators.required, Validators.maxLength(120)]],
    description: ['', [Validators.required, Validators.maxLength(2000)]],
    category: ['ROADS' as IncidentCategory, Validators.required],
    location: ['', [Validators.required, Validators.maxLength(180)]],
    reporterName: [''],
  });
  private readonly editors: Record<string, { assignedTo: string; staffNote: string }> = {};

  constructor(private readonly api: IncidentApiService, private readonly formBuilder: FormBuilder) {}

  ngOnInit(): void {
    this.refresh();
    this.api.connect((state) => (this.connection = state));
    this.api.liveEvents().subscribe((event) => this.onLiveEvent(event));
  }

  get visibleIncidents(): Incident[] {
    if (this.activeFilter === 'ALL') return this.incidents;
    return this.incidents.filter((incident) => incident.status === this.activeFilter);
  }

  get highPriorityCount(): number {
    return this.incidents.filter((incident) => incident.priority === 'HIGH' || incident.priority === 'URGENT').length;
  }

  selectFilter(filter: BoardFilter): void {
    this.activeFilter = filter;
  }

  countFor(filter: BoardFilter): number {
    return filter === 'ALL' ? this.incidents.length : this.incidents.filter((incident) => incident.status === filter).length;
  }

  editorFor(incident: Incident): { assignedTo: string; staffNote: string } {
    if (!this.editors[incident.id]) {
      this.editors[incident.id] = { assignedTo: incident.assignedTo ?? '', staffNote: incident.staffNote ?? '' };
    }
    return this.editors[incident.id];
  }

  createReport(): void {
    if (this.form.invalid || this.submitting) {
      this.form.markAllAsTouched();
      return;
    }
    this.submitting = true;
    const draft: IncidentDraft = { ...this.form.getRawValue(), latitude: null, longitude: null };
    this.api.create(draft).subscribe({
      next: (incident) => {
        this.mergeIncident(incident);
        this.form.reset({ title: '', description: '', category: 'ROADS', location: '', reporterName: '' });
        this.showToast('Report added to the response board.');
        this.refreshSummary();
        this.submitting = false;
      },
      error: () => {
        this.showToast('Could not submit the report. Check that the API is running.');
        this.submitting = false;
      },
    });
  }

  changeStatus(event: Event, incident: Incident): void {
    const status = (event.target as HTMLSelectElement).value as IncidentStatus;
    this.api.update(incident.id, { status }).subscribe({
      next: (updated) => {
        this.mergeIncident(updated);
        this.showToast(`Report moved to ${this.statusLabel(updated.status).toLowerCase()}.`);
        this.refreshSummary();
      },
      error: () => this.showToast('Status update failed. Please try again.'),
    });
  }

  saveStaffDetails(incident: Incident): void {
    const editor = this.editorFor(incident);
    this.api.update(incident.id, { assignedTo: editor.assignedTo, staffNote: editor.staffNote }).subscribe({
      next: (updated) => {
        this.mergeIncident(updated);
        this.showToast('Assignment details saved.');
      },
      error: () => this.showToast('Could not save assignment details.'),
    });
  }

  statusLabel(status: IncidentStatus): string {
    return { REPORTED: 'New', ACKNOWLEDGED: 'Acknowledged', IN_PROGRESS: 'In progress', RESOLVED: 'Resolved' }[status];
  }

  categoryLabel(category: IncidentCategory): string {
    return this.categories.find((item) => item.value === category)?.label ?? 'Community issue';
  }

  priorityLabel(priority: IncidentPriority): string {
    return priority.charAt(0) + priority.slice(1).toLowerCase();
  }

  formatTime(value: string): string {
    return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
  }

  refresh(): void {
    this.loading = true;
    this.api.list().subscribe({
      next: (incidents) => {
        this.incidents = incidents;
        this.loading = false;
        this.refreshSummary();
      },
      error: () => {
        this.loading = false;
        this.showToast('The API is offline. Start Spring Boot to load reports.');
      },
    });
  }

  private refreshSummary(): void {
    this.api.summary().subscribe({
      next: (summary) => (this.summary = summary),
      error: () => undefined,
    });
  }

  private onLiveEvent(event: IncidentEvent): void {
    this.mergeIncident(event.incident);
    this.lastActivity = event.type === 'incident.created' ? 'A new community report arrived' : 'A report was updated by staff';
    this.refreshSummary();
  }

  private mergeIncident(incident: Incident): void {
    const index = this.incidents.findIndex((item) => item.id === incident.id);
    if (index === -1) this.incidents = [incident, ...this.incidents];
    else this.incidents = this.incidents.map((item) => (item.id === incident.id ? incident : item));
  }

  private showToast(message: string): void {
    this.toast = message;
    window.setTimeout(() => {
      if (this.toast === message) this.toast = '';
    }, 3600);
  }
}
