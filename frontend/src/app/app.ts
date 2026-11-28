import { Component, OnInit } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { IncidentApiService } from './incident-api.service';
import { AnalyticsSummary, Incident, IncidentCategory, IncidentDraft, IncidentEvent, IncidentPriority, IncidentStatus } from './incident.model';

type BoardFilter = 'ALL' | 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';

@Component({
  selector: 'cornerdesk-root',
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
  categoryFilter: IncidentCategory | 'ALL' = 'ALL';
  searchQuery = '';
  toast = '';

  readonly categories: { value: IncidentCategory; label: string }[] = [
    { value: 'ROADS', label: 'Roads & pavements' },
    { value: 'LIGHTING', label: 'Street lighting' },
    { value: 'WATER', label: 'Water & drainage' },
    { value: 'WASTE', label: 'Waste & sanitation' },
    { value: 'PARKS', label: 'Parks & trees' },
    { value: 'OTHER', label: 'Something else' },
  ];

  readonly filters: { value: BoardFilter; label: string }[] = [
    { value: 'ALL', label: 'Everything' },
    { value: 'OPEN', label: 'Open' },
    { value: 'IN_PROGRESS', label: 'Being handled' },
    { value: 'RESOLVED', label: 'Sorted' },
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
    const query = this.searchQuery.trim().toLocaleLowerCase();
    return this.incidents.filter((incident) => {
      const matchesStatus = this.matchesStatus(incident);
      const matchesCategory = this.categoryFilter === 'ALL' || incident.category === this.categoryFilter;
      const searchable = [incident.title, incident.description, incident.location,
        incident.assignedTo ?? '', this.categoryLabel(incident.category)].join(' ').toLocaleLowerCase();
      return matchesStatus && matchesCategory && (!query || searchable.includes(query));
    });
  }

  get urgentCount(): number {
    return this.incidents.filter((incident) => incident.priority === 'URGENT').length;
  }

  selectFilter(filter: BoardFilter): void {
    this.activeFilter = filter;
  }

  selectCategory(event: Event): void {
    this.categoryFilter = (event.target as HTMLSelectElement).value as IncidentCategory | 'ALL';
  }

  countFor(filter: BoardFilter): number {
    if (filter === 'ALL') return this.incidents.length;
    if (filter === 'OPEN') return this.incidents.filter((incident) => incident.status === 'REPORTED' || incident.status === 'ACKNOWLEDGED').length;
    return this.incidents.filter((incident) => incident.status === filter).length;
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
        this.activeFilter = 'ALL';
        this.categoryFilter = 'ALL';
        this.searchQuery = '';
        this.showToast('Added to the neighborhood list.');
        this.refreshSummary();
        this.submitting = false;
      },
      error: () => {
        this.showToast('Could not send the report. Check that the services are running.');
        this.submitting = false;
      },
    });
  }

  changeStatus(event: Event, incident: Incident): void {
    const status = (event.target as HTMLSelectElement).value as IncidentStatus;
    this.api.update(incident.id, { status }).subscribe({
      next: (updated) => {
        this.mergeIncident(updated);
        this.showToast(`Status changed to “${this.statusLabel(updated.status)}”.`);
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
        this.showToast('Staff note saved.');
      },
      error: () => this.showToast('Could not save the staff note.'),
    });
  }

  statusLabel(status: IncidentStatus): string {
    return { REPORTED: 'New', ACKNOWLEDGED: 'Acknowledged', IN_PROGRESS: 'Being handled', RESOLVED: 'Sorted' }[status];
  }

  categoryLabel(category: IncidentCategory): string {
    return this.categories.find((item) => item.value === category)?.label ?? 'Other';
  }

  categoryCode(category: IncidentCategory): string {
    return { ROADS: 'RD', LIGHTING: 'LT', WATER: 'WT', WASTE: 'WS', PARKS: 'PK', OTHER: 'OT' }[category];
  }

  priorityLabel(priority: IncidentPriority): string {
    return { LOW: 'Low', MEDIUM: 'Standard', HIGH: 'High', URGENT: 'Urgent' }[priority];
  }

  formatTime(value: string): string {
    return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
  }

  shortReference(id: string): string {
    return id.slice(0, 6).toUpperCase();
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
        this.showToast('The report list is unavailable. Check that Spring Boot is running.');
      },
    });
  }

  private matchesStatus(incident: Incident): boolean {
    if (this.activeFilter === 'ALL') return true;
    if (this.activeFilter === 'OPEN') return incident.status === 'REPORTED' || incident.status === 'ACKNOWLEDGED';
    return incident.status === this.activeFilter;
  }

  private refreshSummary(): void {
    this.api.summary().subscribe({
      next: (summary) => (this.summary = summary),
      error: () => undefined,
    });
  }

  private onLiveEvent(event: IncidentEvent): void {
    this.mergeIncident(event.incident);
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
