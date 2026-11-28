export type PortalRoute =
  | 'dashboard'
  | 'projects'
  | 'documents'
  | 'schedule'
  | 'worklogs'
  | 'training'
  | 'gantt';

export interface SubiUser {
  id: number;
  employee_id: string;
  full_name: string;
  role: string;
  department?: string | null;
  phone?: string | null;
  job_title?: string | null;
  is_active: boolean;
  must_change_password?: boolean;
}

export interface SubiPermissions {
  role: string;
  job_title?: string | null;
  is_project_lead: boolean;
  lead_project_ids: number[];
  member_project_ids: number[];
  has_full_business_access: boolean;
  can_manage_users: boolean;
  can_upload: boolean;
  pending_notifications_count: number;
}

export interface PendingChange {
  id: number;
  audit_id: number;
  project_id?: number | null;
  project_name?: string | null;
  entity_type: string;
  action: string;
  summary: string;
  actor_employee_id: string;
  actor_name: string;
  created_at?: string | null;
}

export interface ProjectItem {
  id: number;
  project_code?: string | null;
  name: string;
  sponsor?: string | null;
  claim_type?: string | null;
  ethics_type?: string | null;
  tags?: string | null;
  status?: string | null;
  report_progress?: string | null;
  summary?: string | null;
  trial_samples?: string | null;
  owner_employee_id?: string | null;
  baseline_date?: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  document_count: number;
  dataset_count: number;
  has_attachments: boolean;
  visit_node_count: number;
  can_edit: boolean;
  can_delete: boolean;
  can_request_delete: boolean;
  delete_request?: { requested_by?: string; requested_at?: string } | null;
  member_employee_ids: string[];
}

export interface ProjectMeta {
  statuses: string[];
  ethics_types: string[];
  suggested_claim_types: string[];
  report_progress_options: string[];
}

export interface ProjectMember {
  id: number;
  project_id: number;
  employee_id: string;
  full_name?: string | null;
  added_by: string;
  created_at?: string | null;
}

export interface ProjectOwnerCandidate {
  employee_id: string;
  full_name: string;
  department?: string | null;
  job_title?: string | null;
}

export interface DocumentItem {
  id: number;
  document_group_id?: number | null;
  title: string;
  category: string;
  document_type?: string | null;
  tags?: string | null;
  summary?: string | null;
  version?: string | null;
  effective_date?: string | null;
  status?: string | null;
  project_id?: number | null;
  audience_scope?: string | null;
  file_name: string;
  uploader: string;
  created_at: string;
  updated_at: string;
}

export interface DocumentCatalog {
  categories: string[];
  document_types: string[];
  document_type_labels: Record<string, string>;
}

export interface DocumentPreview {
  preview_kind: 'pdf' | 'text' | 'unsupported' | string;
  file_name?: string;
  text_content?: string;
  content?: string;
  message?: string;
  truncated?: boolean;
}

export interface ScheduleMeta {
  availability_statuses: string[];
  event_types: string[];
  time_slots: string[];
  default_time_slots: string[];
}

export interface CalendarEventItem {
  id: number;
  project_id?: number | null;
  project_name?: string | null;
  project_visit_node_id?: number | null;
  event_date: string;
  time_slot: string;
  title: string;
  event_type: string;
  is_auto_generated: boolean;
  notes?: string | null;
  created_by: string;
  assignments?: Array<{
    id: number;
    employee_id: string;
    employee_full_name?: string | null;
    role_name?: string | null;
  }>;
}

export interface PersonalAvailability {
  id: number;
  employee_id: string;
  full_name?: string | null;
  avail_date: string;
  time_slot: string;
  status: string;
  project_id?: number | null;
  project_name?: string | null;
  calendar_event_id?: number | null;
  calendar_event_title?: string | null;
  notes?: string | null;
}

export interface DepartmentRoster {
  members: Array<{
    employee_id: string;
    full_name: string;
    department: string;
  }>;
  records: PersonalAvailability[];
}

export interface AssignmentConflict {
  employee_id: string;
  employee_full_name?: string | null;
  assignment_date: string;
  time_slot?: string | null;
  project_count: number;
  projects: Array<{ project_id: number; project_name?: string | null }>;
}

export interface DailyWorkLog {
  id: number;
  employee_id: string;
  work_date: string;
  time_slot: string;
  project_id?: number | null;
  project_code?: string | null;
  project_name?: string | null;
  source_availability_id?: number | null;
  work_content: string;
  source_work_content: string;
  quantity_text: string;
  notes: string;
  plan_changed: boolean;
}

export interface MonthlySummaryItem {
  seq: number;
  work_content: string;
  quantity_text: string;
  completed_on: string;
  notes: string;
}

export interface MonthlyPlanItem {
  seq: number;
  work_content: string;
}

export interface MonthlyIssueItem {
  seq: number;
  problem: string;
  solution: string;
}

export interface MonthlyOvertimeItem {
  employee_name: string;
  project_label: string;
  content: string;
  date_and_duration: string;
}

export interface MonthlyWorkReport {
  id?: number | null;
  employee_id: string;
  year_month: string;
  full_name: string;
  job_title: string;
  status: string;
  summary_items: MonthlySummaryItem[];
  plan_items: MonthlyPlanItem[];
  issues: MonthlyIssueItem[];
  overtime_items: MonthlyOvertimeItem[];
  generated_at?: string | null;
  updated_at?: string | null;
}

export interface TrainingUser {
  id: number;
  name: string;
  employee_id?: string | null;
  department?: string | null;
  personnel_type?: string;
  employment_status?: string;
  role: string;
  phone?: string | null;
  can_login?: boolean;
}

export interface TrainingInstrument {
  id: number;
  name: string;
  asset_code?: string | null;
  category?: string | null;
  manufacturer?: string | null;
  model?: string | null;
  location?: string | null;
  status?: string | null;
  responsible_person_name?: string | null;
}

export interface TrainingAuthorization {
  id: number;
  user_id: number;
  instrument_id: number;
  is_authorized: boolean;
  authorized_date?: string | null;
  expiry_date?: string | null;
  user_name?: string | null;
  instrument_name?: string | null;
  authorizer_name?: string | null;
  is_expired: boolean;
  days_until_expiry?: number | null;
  is_effective: boolean;
  lifecycle_status: 'active' | 'expired' | 'superseded' | 'revoked';
}

export interface ExpiringAuthorization extends TrainingAuthorization {
  reminder_level: 'expired' | 'urgent' | 'warning' | string;
}

export interface AssessmentRecordLite {
  id: number;
  result?: string | null;
}
