export type IncidentCategory = 'ROADS' | 'LIGHTING' | 'WATER' | 'WASTE' | 'PARKS' | 'OTHER';
export type IncidentPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
export type IncidentStatus = 'REPORTED' | 'ACKNOWLEDGED' | 'IN_PROGRESS' | 'RESOLVED';
export type UserRole = 'RESIDENT' | 'STAFF' | 'ADMIN';

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
}

export interface StaffAccount {
  id: string;
  displayName: string;
  email: string;
  enabled: boolean;
  createdAt: string;
}

export interface Incident {
  id: string;
  title: string;
  description: string;
  category: IncidentCategory;
  priority: IncidentPriority;
  status: IncidentStatus;
  location: string;
  latitude: number | null;
  longitude: number | null;
  reporterName: string;
  assignedTo: string | null;
  triageTags: string;
  staffNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface IncidentDraft {
  title: string;
  description: string;
  category: IncidentCategory;
  location: string;
  reporterName: string;
  latitude: number | null;
  longitude: number | null;
}

export interface IncidentEvent {
  type: 'incident.created' | 'incident.updated';
  incident: Incident;
}

export interface AnalyticsSummary {
  total: number;
  open: number;
  inProgress: number;
  resolved: number;
  byPriority: Record<string, number>;
  byCategory: Record<string, number>;
}
