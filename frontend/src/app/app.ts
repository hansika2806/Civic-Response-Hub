import { Component, OnInit } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { IncidentApiService } from './incident-api.service';
import { AnalyticsSummary, AuthUser, Incident, IncidentCategory, IncidentDraft, IncidentEvent, IncidentPriority, IncidentStatus, StaffAccount } from './incident.model';

type BoardFilter = 'ALL' | 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'MINE';

@Component({
  selector: 'cornerdesk-root',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class AppComponent implements OnInit {
  incidents: Incident[] = [];
  myIncidents: Incident[] = [];
  summary: AnalyticsSummary = { total: 0, open: 0, inProgress: 0, resolved: 0, byPriority: {}, byCategory: {} };
  loading = true;
  submitting = false;
  connection: 'connecting' | 'live' | 'offline' = 'connecting';
  activeFilter: BoardFilter = 'ALL';
  categoryFilter: IncidentCategory | 'ALL' = 'ALL';
  searchQuery = '';
  toast = '';
  currentUser: AuthUser | null = null;
  authOpen = false;
  authMode: 'login' | 'register' = 'login';
  authBusy = false;
  authError = '';
  adminOpen = false;
  staffAccounts: StaffAccount[] = [];
  staffMessage = '';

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

  get visibleFilters(): { value: BoardFilter; label: string }[] {
    return this.currentUser?.role === 'RESIDENT'
      ? [...this.filters, { value: 'MINE', label: 'My reports' }]
      : this.filters;
  }

  readonly statuses: IncidentStatus[] = ['REPORTED', 'ACKNOWLEDGED', 'IN_PROGRESS', 'RESOLVED'];

  readonly form = this.formBuilder.nonNullable.group({
    title: ['', [Validators.required, Validators.maxLength(120)]],
    description: ['', [Validators.required, Validators.maxLength(2000)]],
    category: ['ROADS' as IncidentCategory, Validators.required],
    location: ['', [Validators.required, Validators.maxLength(180)]],
    reporterName: [''],
  });

  readonly loginForm = this.formBuilder.nonNullable.group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(160)]],
    password: ['', [Validators.required, Validators.maxLength(72)]],
  });

  readonly registerForm = this.formBuilder.nonNullable.group({
    displayName: ['', [Validators.required, Validators.maxLength(100)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(160)]],
    password: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(72)]],
  });

  readonly staffForm = this.formBuilder.nonNullable.group({
    displayName: ['', [Validators.required, Validators.maxLength(100)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(160)]],
    password: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(72)]],
  });

  private readonly editors: Record<string, { assignedTo: string; staffNote: string }> = {};

  constructor(private readonly api: IncidentApiService, private readonly formBuilder: FormBuilder) {}

  ngOnInit(): void {
    this.api.currentUser().subscribe({
      next: (user) => {
        this.currentUser = user;
        this.refresh();
        if (this.isAdmin) this.loadStaffAccounts();
      },
      error: () => this.refresh(),
    });
    this.api.connect((state) => (this.connection = state));
    this.api.liveEvents().subscribe((event) => this.onLiveEvent(event));
  }

  get visibleIncidents(): Incident[] {
    const query = this.searchQuery.trim().toLocaleLowerCase();
    const source = this.activeFilter === 'MINE' ? this.myIncidents : this.incidents;
    return source.filter((incident) => {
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

  get isStaff(): boolean {
    return this.currentUser?.role === 'STAFF' || this.currentUser?.role === 'ADMIN';
  }

  get isAdmin(): boolean {
    return this.currentUser?.role === 'ADMIN';
  }

  get roleLabel(): string {
    return this.currentUser?.role === 'ADMIN' ? 'Administrator'
      : this.currentUser?.role === 'STAFF' ? 'Response staff' : 'Resident';
  }

  openAuth(mode: 'login' | 'register' = 'login'): void {
    this.authMode = mode;
    this.authOpen = true;
    this.authError = '';
  }

  closeAuth(): void {
    this.authOpen = false;
    this.authError = '';
  }

  login(): void {
    if (this.loginForm.invalid || this.authBusy) {
      this.loginForm.markAllAsTouched();
      return;
    }
    this.authBusy = true;
    this.authError = '';
    this.api.login(this.loginForm.getRawValue()).subscribe({
      next: (user) => this.finishSignIn(user),
      error: (error) => this.failAuth(error),
    });
  }

  registerResident(): void {
    if (this.registerForm.invalid || this.authBusy) {
      this.registerForm.markAllAsTouched();
      return;
    }
    this.authBusy = true;
    this.authError = '';
    this.api.registerResident(this.registerForm.getRawValue()).subscribe({
      next: (user) => this.finishSignIn(user),
      error: (error) => this.failAuth(error),
    });
  }

  logout(): void {
    this.api.logout().subscribe({
      next: () => {
        this.currentUser = null;
        this.adminOpen = false;
        this.activeFilter = 'ALL';
        this.staffAccounts = [];
        this.myIncidents = [];
        this.refresh();
        this.showToast('You are signed out.');
      },
      error: () => this.showToast('Could not sign out. Please try again.'),
    });
  }

  toggleAdmin(): void {
    this.adminOpen = !this.adminOpen;
    if (this.adminOpen) this.loadStaffAccounts();
  }

  createStaff(): void {
    if (this.staffForm.invalid || !this.isAdmin) {
      this.staffForm.markAllAsTouched();
      return;
    }
    this.staffMessage = '';
    this.api.createStaff(this.staffForm.getRawValue()).subscribe({
      next: () => {
        this.staffForm.reset({ displayName: '', email: '', password: '' });
        this.staffMessage = 'Staff account created.';
        this.loadStaffAccounts();
      },
      error: (error) => {
        this.staffMessage = error?.status === 409 ? 'That email already has an account.' : 'Could not create the staff account.';
      },
    });
  }

  selectFilter(filter: BoardFilter): void {
    this.activeFilter = filter;
  }

  selectCategory(event: Event): void {
    this.categoryFilter = (event.target as HTMLSelectElement).value as IncidentCategory | 'ALL';
  }

  countFor(filter: BoardFilter): number {
    if (filter === 'ALL') return this.incidents.length;
    if (filter === 'MINE') return this.myIncidents.length;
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
    const values = this.form.getRawValue();
    const draft: IncidentDraft = {
      ...values,
      reporterName: values.reporterName.trim() || (this.currentUser?.role === 'RESIDENT' ? this.currentUser.displayName : ''),
      latitude: null,
      longitude: null,
    };
    this.api.create(draft).subscribe({
      next: (incident) => {
        this.mergeIncident(incident);
        if (this.currentUser?.role === 'RESIDENT') this.mergeIntoMine(incident);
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
        this.refreshMyReports();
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
    if (this.activeFilter === 'MINE') return true;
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
    this.refreshMyReports();
    this.refreshSummary();
  }

  private refreshMyReports(): void {
    if (this.currentUser?.role !== 'RESIDENT') {
      this.myIncidents = [];
      if (this.activeFilter === 'MINE') this.activeFilter = 'ALL';
      return;
    }
    this.api.myReports().subscribe({
      next: (incidents) => (this.myIncidents = incidents),
      error: () => (this.myIncidents = []),
    });
  }

  private mergeIntoMine(incident: Incident): void {
    const index = this.myIncidents.findIndex((item) => item.id === incident.id);
    if (index === -1) this.myIncidents = [incident, ...this.myIncidents];
    else this.myIncidents = this.myIncidents.map((item) => (item.id === incident.id ? incident : item));
  }

  private finishSignIn(user: AuthUser): void {
    this.currentUser = user;
    this.authBusy = false;
    this.authOpen = false;
    this.authError = '';
    this.loginForm.reset({ email: '', password: '' });
    this.registerForm.reset({ displayName: '', email: '', password: '' });
    this.refresh();
    if (this.isAdmin) this.loadStaffAccounts();
    this.showToast(`Signed in as ${this.roleLabel.toLowerCase()}.`);
  }

  private failAuth(error: { status?: number }): void {
    this.authBusy = false;
    this.authError = error?.status === 401 ? 'Email or password did not match.'
      : error?.status === 409 ? 'An account with that email already exists.'
        : 'Could not complete sign in. Check that Spring Boot is running.';
  }

  private loadStaffAccounts(): void {
    if (!this.isAdmin) return;
    this.api.staffAccounts().subscribe({
      next: (accounts) => (this.staffAccounts = accounts),
      error: () => (this.staffMessage = 'Could not load staff accounts.'),
    });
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
