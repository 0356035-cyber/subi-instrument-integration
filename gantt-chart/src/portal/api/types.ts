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

export type ProjectCategoryKey = 'safety' | 'efficacy' | 'safety_simple_efficacy';

export interface SimpleEfficacyEndpoint {
  name: string;
  site: string;
  scale: string;
  calc_percent_change: boolean;
}

export interface StudyProfileConfig {
  duration_label: string;
  report_language: 'zh' | 'en' | string;
  sponsor_study_no: string;
  rds_test_no: string;
  target_enrolled?: number | null;
  target_completed?: number | null;
  panel_features: string[];
  dermatologist_name: string;
  ophthalmologist_name: string;
  sponsor_contact: string;
  enabled_modules: string[];
  module_configs: Record<string, Record<string, unknown>>;
  deliverables: string[];
  notes: string;
}

export interface StudyCategoryMeta {
  key: ProjectCategoryKey;
  label: string;
  short_label: string;
  description: string;
  default_modules: string[];
  default_report_language: string;
  default_duration_label: string;
  default_deliverables: string[];
}

export interface StudyModuleMeta {
  key: string;
  label: string;
  group: string;
  description: string;
  default_config: Record<string, unknown>;
}

export interface StudyProfileCatalog {
  categories: StudyCategoryMeta[];
  modules: StudyModuleMeta[];
  duration_presets: string[];
  report_languages: Array<{ key: string; label: string }>;
  deliverables: Array<{ key: string; label: string }>;
  panel_feature_presets: string[];
}

export interface ProjectStudyProfileResponse {
  project_id: number;
  project_category: ProjectCategoryKey | string;
  project_category_label: string;
  can_edit_profile: boolean;
  can_change_category: boolean;
  profile: StudyProfileConfig;
}

export interface ProjectItem {
  id: number;
  project_code?: string | null;
  name: string;
  project_category?: ProjectCategoryKey | string;
  project_category_label?: string;
  enabled_modules?: string[];
  study_profile?: StudyProfileConfig;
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

export interface VisitTemplateNode {
  id?: number | null;
  node_code: string;
  name: string;
  day_offset: number;
  sort_order: number;
  notes?: string | null;
}

export interface VisitTemplate {
  id: number;
  name: string;
  description?: string | null;
  is_active: boolean;
  created_by: string;
  created_at?: string | null;
  nodes: VisitTemplateNode[];
}

export interface ProjectVisitNode {
  id: number;
  node_code: string;
  name: string;
  day_offset: number;
  sort_order?: number | null;
  notes?: string | null;
}

export interface ProjectVisitNodeInput {
  node_code: string;
  name: string;
  day_offset: number;
  sort_order?: number;
  notes?: string;
}

export interface CalendarSyncRequest {
  baseline_date: string;
  replace_auto: boolean;
  time_slots: string[];
}

export interface CalendarSyncResult {
  project_id: number;
  baseline_date: string;
  time_slots: string[];
  created_count: number;
  test_stage_assignment_sync?: {
    created: number;
    updated: number;
    deleted: number;
  };
  conflicts?: AssignmentConflict[];
  events?: CalendarEventItem[];
}

export const TEST_STAGE_TYPES = [
  '临床评估',
  '皮肤科安全评估',
  '眼科安全评估',
  '仪器检测',
  '乳酸试验',
  '自评问卷',
  '产品使用',
  '远程回访',
  '称量与依从性核查',
  '筛选问卷',
  '知情同意',
  '其他',
] as const;

export type TestStageType = (typeof TEST_STAGE_TYPES)[number];

export interface ProjectTestStage {
  id: number;
  project_id: number;
  stage_type: string;
  name: string;
  description?: string | null;
  responsible_employee_id: string;
  responsible_full_name?: string | null;
  visit_node_codes: string[];
  created_by: string;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface ProjectTestStagePayload {
  stage_type: string;
  name: string;
  description?: string;
  responsible_employee_id: string;
  visit_node_codes: string[];
}

/* ── Dataset & Analysis Population ── */
export interface AnalysisPopulation {
  registered_subject_ids: string[];
  excluded_subject_ids: string[];
  candidate_count: number;
  final_count: number;
}

export interface DatasetMeta {
  dataset_types: string[];
  statuses: string[];
  allowed_extensions: string[];
}

export interface DatasetMappingSuggestion {
  sample_id_column?: string | null;
  visit_column?: string | null;
  variable_columns: string[];
}

export interface DatasetProcessingSummary {
  template: string;
  generated_dataset_ids: number[];
  updated_dataset_ids: number[];
  referenced_analysis_task_count: number;
  replaced_existing: boolean;
  match_reason: string;
  exception_count: number;
  message: string;
}

export interface DatasetItem {
  id: number;
  project_id: number;
  name: string;
  dataset_type: string;
  original_filename: string;
  file_path: string;
  sheet_name: string;
  sheet_names: string[];
  row_count: number;
  column_count: number;
  detected_columns_json: string[];
  visit_mapping_json: {
    sample_id_column?: string | null;
    visit_column?: string | null;
    [key: string]: unknown;
  };
  variable_mapping_json: {
    variable_columns?: string[];
    [key: string]: unknown;
  };
  source_dataset_id?: number | null;
  processing_log_json: Record<string, unknown>;
  status: string;
  notes: string;
  uploaded_by: string;
  created_at?: string | null;
  updated_at?: string | null;
  can_edit: boolean;
  processing_summary?: DatasetProcessingSummary | null;
}

export interface DatasetPreview {
  sheet_name: string;
  columns: string[];
  rows: Array<Record<string, unknown>>;
  row_count: number;
  suggested_mapping: DatasetMappingSuggestion;
}

/* ── Analysis ── */
export interface AnalysisMeta {
  analysis_types: Array<{ id: string; label: string }>;
  statuses: string[];
  confirmed_datasets: Array<{
    id: number;
    name: string;
    sheet_name: string;
    variable_columns: string[];
  }>;
}

export interface DatasetAnalysisOptions {
  dataset_id: number;
  mapping: Record<string, unknown>;
  visit_values: string[];
  variable_columns: string[];
}

export interface AnalysisTaskItem {
  id: number;
  project_id: number;
  dataset_id: number;
  name: string;
  analysis_type: string;
  analysis_type_label: string;
  population: string;
  endpoint: string;
  baseline_visit: string;
  comparison_visit: string;
  variable_column: string;
  method: string;
  normality_test: string;
  alpha: number;
  parameters_json: Record<string, unknown>;
  status: string;
  result_json: Record<string, unknown>;
  log_json: Record<string, unknown>;
  execution_history_json: Array<Record<string, unknown>>;
  created_by: string;
  executed_by: string;
  executed_at?: string | null;
  analysis_version: number;
  review_status: string;
  reviewed_by: string;
  reviewed_at?: string | null;
  review_comment: string;
  created_at?: string | null;
  updated_at?: string | null;
  can_edit: boolean;
  can_submit_review: boolean;
  can_review: boolean;
}

export interface AnalysisAutoRunResult {
  tasks: AnalysisTaskItem[];
  failures: Array<{ task_id?: number; name?: string; message?: string }>;
  skipped: Array<{ dataset_id?: number; name?: string; message?: string }>;
  removed_legacy_count?: number;
}

export interface AnalysisSubmitAllResult {
  submitted: Array<{ task_id: number; name: string }>;
  skipped: Array<{ task_id?: number; name?: string; message?: string }>;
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
    notes?: string | null;
    source_type?: 'manual' | 'test_stage' | string;
    source_test_stage_id?: number | null;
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

/* ── M2: Study Data Collection Blueprint & Office-Like Spreadsheet ── */
export type CollectionColumnType =
  | 'text'
  | 'number'
  | 'score'
  | 'select'
  | 'date'
  | 'computed';

export interface CollectionColumn {
  key: string;
  label: string;
  en_label: string;
  group: string;
  data_type: CollectionColumnType;
  width: number;
  required: boolean;
  is_pii: boolean;
  frozen: boolean;
  visit_code: string;
  metric_key: string;
  min_val: number | null;
  max_val: number | null;
  alert_gt: number | null;
  options: string[];
  formula: string;
}

export interface CollectionSheet {
  key: string;
  title: string;
  en_title: string;
  module_key: string;
  description: string;
  enabled: boolean;
  columns: CollectionColumn[];
}

export interface CollectionBlueprint {
  schema_version: string;
  project_code: string;
  project_name: string;
  project_category: string;
  duration_label: string;
  visit_codes: string[];
  sheets: CollectionSheet[];
}

export type CollectionRow = Record<string, string | number | null | undefined>;

export interface CollectionCellIssue {
  row_index: number;
  subject_no: string;
  col_key: string;
  col_label: string;
  severity: 'error' | 'warning';
  message: string;
}

export interface CollectionSheetValidation {
  row_count: number;
  column_count: number;
  pii_columns: string[];
  anomaly_count: number;
  alert_count: number;
  anomalies: CollectionCellIssue[];
  alerts: CollectionCellIssue[];
}

export interface CollectionValidationSummary {
  total_sheets: number;
  total_anomalies: number;
  total_alerts: number;
  total_pii_columns: number;
  sheets: Record<string, CollectionSheetValidation>;
}

export interface CollectionProtocolDocLite {
  id: number;
  title: string;
  document_type: string;
  file_name: string;
  version: string;
  status: string;
}

export interface CollectionProtocolHints {
  scanned_documents: Array<{
    id: number;
    title: string;
    file_name: string;
    char_count: number;
  }>;
  has_text: boolean;
  duration_label: string;
  visit_codes: string[];
  suggested_modules: string[];
  include_contact_lens: boolean;
  dermal_scale: string;
  target_enrolled: number | null;
  evidence: Array<{
    type: string;
    key: string;
    label: string;
    snippet: string;
  }>;
}

export interface ProjectCollectionResponse {
  project_id: number;
  initialized: boolean;
  version: number;
  updated_by: string;
  updated_at?: string | null;
  can_edit: boolean;
  source_doc_ids: number[];
  blueprint: CollectionBlueprint;
  data: Record<string, CollectionRow[]>;
  validation: CollectionValidationSummary;
  available_documents: CollectionProtocolDocLite[];
  import_summary?: {
    matched_sheets: string[];
    unmatched_sheets: string[];
    row_counts: Record<string, number>;
    warnings: string[];
  };
}

export interface CollectionSyncDatasetResponse {
  dataset_id: number;
  name: string;
  sheet_name: string;
  row_count: number;
  columns: string[];
  status: string;
}
