export type PortalRoute =
  | 'dashboard'
  | 'projects'
  | 'documents'
  | 'schedule'
  | 'worklogs'
  | 'training'
  | 'gantt'
  | 'org_admin';

export interface PortalDepartmentItem {
  code: string;
  name: string;
  parent_code?: string | null;
  sort_order: number;
  description: string;
}

export interface PortalPositionItem {
  code: string;
  name: string;
  group_name: string;
  sort_order: number;
  permissions: string[];
  description: string;
}

export interface PortalModuleItem {
  code: string;
  label: string;
  group_name: string;
  sort_order: number;
  is_public: boolean;
  is_implemented: boolean;
  department_codes: string[];
  description: string;
}

export interface PortalTrainingCapabilities {
  scope: 'all' | 'dept' | 'self' | string;
  is_admin: boolean;
  can_manage_users: boolean;
  can_manage_instruments: boolean;
  can_manage_subjects: boolean;
  can_manage_training_records: boolean;
  can_manage_assessments: boolean;
  can_manage_authorizations: boolean;
  can_approve_authorizations: boolean;
  can_view_maintenance: boolean;
  can_view_statistics: boolean;
  can_view_expiring: boolean;
  can_import_and_logs: boolean;
  can_view_audit_logs: boolean;
}

export interface PortalProfile {
  employee_id: string;
  full_name: string;
  is_in_department: boolean;
  employment_status: string;
  is_active: boolean;
  must_change_password: boolean;
  phone?: string | null;
  notes: string;
  departments: PortalDepartmentItem[];
  department_codes: string[];
  expanded_department_codes: string[];
  positions: PortalPositionItem[];
  position_codes: string[];
  permissions: string[];
  visible_modules: string[];
  training_capabilities: PortalTrainingCapabilities;
  last_login_at?: string | null;
}

export interface PortalLoginResponse {
  access_token: string;
  token_type: string;
  profile: PortalProfile;
}

export interface PortalCatalog {
  departments: PortalDepartmentItem[];
  positions: PortalPositionItem[];
  modules: PortalModuleItem[];
}

export interface PortalAccountAdminItem {
  id: number;
  employee_id: string;
  full_name: string;
  is_in_department: boolean;
  employment_status: string;
  is_active: boolean;
  login_eligible: boolean;
  ineligible_reason: string;
  must_change_password: boolean;
  phone?: string | null;
  notes: string;
  department_codes: string[];
  department_names: string[];
  position_codes: string[];
  position_names: string[];
  visible_modules: string[];
  last_login_at?: string | null;
  password_changed_at?: string | null;
}

export interface PortalAuditLogItem {
  id: number;
  actor_employee_id: string;
  actor_name: string;
  category: string;
  action: string;
  target_type: string;
  target_id: string;
  detail: string;
  approval_status: string;
  created_at?: string | null;
}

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

export type TrainingUserRole =
  | '管理员'
  | '培训负责人'
  | '培训考核编辑员'
  | '培训考核查询员'
  | '普通人员';

export type TrainingPersonnelType = '本科室人员' | '外部人员';
export type TrainingEmploymentStatus = '在岗' | '退休' | '离职';
export type TrainingInstrumentStatus = '正常' | '维护中' | '校准中' | '维修中' | '停用';
export type TrainingMaintenanceType = '校准' | '维护' | '维修' | '核查';
export type TrainingAssessmentResult = '通过' | '不通过';

export const TRAINING_DEPARTMENT_OPTIONS = [
  '临床研究部',
  '受试库',
  '检测部（斑贴组）',
  '检测部（防晒组）',
  '质管部',
  '皮肤科学创新转化部',
  '统计室',
  '办公室',
] as const;

export const TRAINING_USER_ROLES: TrainingUserRole[] = [
  '管理员',
  '培训负责人',
  '培训考核编辑员',
  '培训考核查询员',
  '普通人员',
];

export const TRAINING_INSTRUMENT_STATUSES: TrainingInstrumentStatus[] = [
  '正常',
  '维护中',
  '校准中',
  '维修中',
  '停用',
];

export const TRAINING_MAINTENANCE_TYPES: TrainingMaintenanceType[] = [
  '校准',
  '维护',
  '维修',
  '核查',
];

export interface TrainingUser {
  id: number;
  name: string;
  employee_id?: string | null;
  department?: string | null;
  personnel_type?: TrainingPersonnelType | string;
  employment_status?: TrainingEmploymentStatus | string;
  role: TrainingUserRole | string;
  phone?: string | null;
  can_login?: boolean;
  must_change_password?: boolean;
  is_temporary_employee_id?: boolean;
  created_at?: string | null;
}

export interface EmployeeIdCorrectionResult {
  user_id: number;
  old_employee_id?: string | null;
  new_employee_id: string;
  reason: string;
  changed_by: number;
  created_at: string;
}

export interface TrainingInstrument {
  id: number;
  name: string;
  asset_code?: string | null;
  category?: string | null;
  manufacturer?: string | null;
  model?: string | null;
  serial_number?: string | null;
  location?: string | null;
  commissioned_date?: string | null;
  responsible_person_id?: number | null;
  status?: TrainingInstrumentStatus | string | null;
  responsible_person_name?: string | null;
  created_at?: string | null;
}

export interface InstrumentMaintenanceRecord {
  id: number;
  instrument_id: number;
  record_type: TrainingMaintenanceType | string;
  performed_date: string;
  next_due_date?: string | null;
  result?: string | null;
  service_provider?: string | null;
  reference_number?: string | null;
  notes?: string | null;
  created_by?: number | null;
  creator_name?: string | null;
  created_at: string;
}

export interface InstrumentMaintenanceReminder extends InstrumentMaintenanceRecord {
  instrument_name: string;
  instrument_asset_code?: string | null;
  days_until_due: number;
  reminder_level: 'expired' | 'urgent' | 'warning' | string;
}

export interface DuplicateInstrumentItem {
  id: number;
  name: string;
  model?: string | null;
  status: string;
  training_count: number;
  assessment_count: number;
  authorization_count: number;
}

export interface DuplicateInstrumentGroup {
  group_key: string;
  display_name: string;
  instruments: DuplicateInstrumentItem[];
}

export interface AuthorizationMergePreview {
  user_id: number;
  user_name?: string | null;
  canonical_auth_id?: number | null;
  source_auth_id: number;
  merged_is_authorized: boolean;
  merged_expiry_date?: string | null;
  action: string;
}

export interface InstrumentMergePreview {
  canonical_id: number;
  canonical_name: string;
  source_ids: number[];
  source_names: string[];
  training_records_to_move: number;
  assessment_records_to_move: number;
  maintenance_records_to_move: number;
  authorizations_to_move: number;
  authorizations_to_merge: AuthorizationMergePreview[];
  instruments_to_delete: number[];
}

export interface InstrumentMergeResult {
  canonical_id: number;
  final_canonical_id: number;
  canonical_name: string;
  merged_source_ids: number[];
  training_records_moved: number;
  assessment_records_moved: number;
  maintenance_records_moved: number;
  authorizations_moved: number;
  authorizations_merged: number;
  authorizations_deleted: number;
  deleted_instrument_ids: number[];
  id_resequence_applied?: boolean;
}

export interface TrainingSubjectCategory {
  id: number;
  name: string;
  sort_order: number;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
  subject_count?: number | null;
}

export interface TrainingSubject {
  id: number;
  category_id: number;
  code?: string | null;
  name: string;
  description?: string | null;
  requires_assessment: boolean;
  is_active: boolean;
  sort_order: number;
  created_at?: string;
  updated_at?: string;
  category_name?: string | null;
}

export interface TrainingAuthorization {
  id: number;
  user_id: number;
  instrument_id: number;
  is_authorized: boolean;
  authorized_by?: number | null;
  authorized_date?: string | null;
  expiry_date?: string | null;
  created_at?: string;
  updated_at?: string;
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
  user_id: number;
  instrument_id?: number | null;
  subject_id?: number | null;
  assessment_date: string;
  assessor: string;
  theory_score?: number | null;
  practical_score?: number | null;
  result: TrainingAssessmentResult | string;
  original_assessment_number?: string | null;
  created_at?: string;
  user_name?: string | null;
  instrument_name?: string | null;
  subject_name?: string | null;
  category_name?: string | null;
}

export interface TrainingRecordItem {
  id: number;
  user_id: number;
  instrument_id?: number | null;
  subject_id?: number | null;
  training_date: string;
  trainer: string;
  content?: string | null;
  duration_minutes?: number | null;
  original_training_number?: string | null;
  created_at?: string;
  user_name?: string | null;
  instrument_name?: string | null;
  subject_name?: string | null;
  category_name?: string | null;
}

export interface TrainingOperationLog {
  id: number;
  user_id?: number | null;
  action: string;
  target_type?: string | null;
  target_id?: number | null;
  created_at: string;
  operator_name?: string | null;
}

export interface LabExcelSheetInfo {
  sheet_names: string[];
  default_sheet: string;
}

export interface LabExcelImportResult {
  sheet_name: string;
  dry_run: boolean;
  rows_scanned: number;
  counters: {
    training_created: number;
    training_skipped: number;
    assessment_created: number;
    assessment_skipped: number;
    authorization_created: number;
    authorization_skipped: number;
    users_created: number;
    instruments_created: number;
  };
  issues: Array<{ row: number; message: string }>;
  total_issues: number;
  issues_truncated: boolean;
  import_batch_id?: number | null;
}

export interface HistoricalImportResult {
  dry_run: boolean;
  rows_scanned: number;
  counters: {
    categories_created: number;
    subjects_created: number;
    users_created: number;
    users_matched: number;
    training_created: number;
    training_skipped: number;
    assessment_created: number;
    assessment_skipped: number;
    events_skipped: number;
  };
  issues: Array<{ sheet: string; row: number; message: string }>;
  total_issues: number;
  issues_truncated: boolean;
  import_batch_id?: number | null;
}

export interface HistoricalNumberBackfillResult {
  dry_run: boolean;
  counters: {
    training_records_scanned: number;
    training_records_matched: number;
    training_records_updated: number;
    training_records_skipped: number;
    assessment_events_scanned: number;
    assessment_events_matched: number;
    assessment_records_updated: number;
    assessment_events_skipped: number;
  };
  issues: Array<{
    source: string;
    sheet?: string | null;
    row?: number | null;
    message: string;
  }>;
  total_issues: number;
  issues_truncated: boolean;
  import_batch_id?: number | null;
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

/* ── M3: Deterministic Safety & Combined Simple-Efficacy Analysis ── */
export interface SafetyNumericDesc {
  n: number;
  mean: number | null;
  sd: number | null;
  median: number | null;
  min: number | null;
  max: number | null;
  mean_sd_text: string;
  median_range_text: string;
}

export interface SafetyCategoryItem {
  category: string;
  count: number;
  pct: number;
  text: string;
}

export interface SafetyGradeBucket {
  count: number;
  pct: number;
  text: string;
}

export interface SafetyToleranceRow {
  metric_key: string;
  label: string;
  en_label: string;
  visit: string;
  is_baseline: boolean;
  n: number;
  mean: number | null;
  sd: number | null;
  mean_sd_text: string;
  median: number | null;
  min: number | null;
  max: number | null;
  median_range_text: string;
  grades: Record<string, SafetyGradeBucket>;
  positive_count: number;
  positive_pct: number;
  paired_n: number;
  mean_change: number | null;
  sd_change: number | null;
  mean_change_sd_text: string;
  median_change_text: string;
  improved_count: number;
  unchanged_count: number;
  worsened_count: number;
  method: string;
  p_value: number | null;
  p_text: string;
  significant: boolean;
  significance_label: string;
  all_zero: boolean;
}

export interface SafetyContinuousRow {
  metric_key: string;
  label: string;
  en_label: string;
  baseline_visit: string;
  visit: string;
  n: number;
  baseline_mean: number | null;
  baseline_sd: number | null;
  baseline_mean_sd: string;
  baseline_median_range: string;
  post_mean: number | null;
  post_sd: number | null;
  post_mean_sd: string;
  post_median_range: string;
  mean_change: number | null;
  sd_change: number | null;
  mean_change_sd: string;
  percent_mean_change: number | null;
  percent_mean_change_text: string;
  improved_count: number;
  improved_pct: number;
  improved_text: string;
  method: string;
  p_value: number | null;
  p_text: string;
  paired_t_p: number | null;
  paired_t_p_text: string;
  shapiro_p: number | null;
  significant: boolean;
  significance_label: string;
  all_zero: boolean;
}

export interface SafetyPositiveListing {
  subject_no: string;
  visit: string;
  metric_key: string;
  label: string;
  en_label: string;
  score: number;
}

export interface SafetyAnalysisResult {
  meta: {
    project_code: string;
    project_name: string;
    project_category: string;
    sponsor_study_no: string;
    rds_test_no: string;
    duration_label: string;
    baseline_visit: string;
    alpha: number;
  };
  disposition: {
    enrolled_count: number;
    screening_failure_count: number;
    screening_failure_ids: string[];
    dropout_count: number;
    dropout_ids: string[];
    manual_excluded_count: number;
    manual_excluded_ids: string[];
    safety_population_count: number;
    baseline_visit: string;
    alpha: number;
    exclude_screening_failures: boolean;
    exclude_dropouts: boolean;
  };
  demographics: {
    n: number;
    age: SafetyNumericDesc;
    gender: SafetyCategoryItem[];
    skin_type: SafetyCategoryItem[];
    fitzpatrick: SafetyCategoryItem[];
    sensitive_skin: SafetyCategoryItem[];
    has_contact_lens: boolean;
    contact_lens: SafetyCategoryItem[];
  };
  dermal_tolerance: {
    enabled: boolean;
    n_subjects?: number;
    visits: string[];
    rows: SafetyToleranceRow[];
    positive_listings: SafetyPositiveListing[];
    significant_worsening_count?: number;
  };
  acne_comedone: {
    enabled: boolean;
    n_subjects?: number;
    visits: string[];
    rows: SafetyContinuousRow[];
  };
  ocular_tolerance: {
    enabled: boolean;
    n_subjects?: number;
    visits?: string[];
    irritation_rows: SafetyToleranceRow[];
    visual_acuity_rows: SafetyContinuousRow[];
    positive_listings: SafetyPositiveListing[];
    slit_lamp_summary: Array<{
      visit: string;
      n: number;
      abnormal_count: number;
      abnormal_pct: number;
    }>;
  };
  subjective_tolerance: {
    enabled: boolean;
    n_subjects?: number;
    rows: SafetyToleranceRow[];
    positive_listings: SafetyPositiveListing[];
    relatedness: SafetyCategoryItem[];
    remote_summary: Array<{
      timepoint: string;
      n: number;
      compliant_count: number;
      compliant_pct: number;
      discomfort_count: number;
    }>;
  };
  product_weighing: {
    enabled: boolean;
    n_subjects?: number;
    overall: {
      initial: SafetyNumericDesc;
      final: SafetyNumericDesc;
      used: SafetyNumericDesc;
    } | null;
    by_shade: Array<SafetyNumericDesc & { shade: string }>;
  };
  simple_efficacy: {
    enabled: boolean;
    n_subjects?: number;
    visits: string[];
    rows: SafetyContinuousRow[];
  };
  rule_summary: string[];
}

export interface SafetyAnalysisHistoryItem {
  version: number;
  executed_by: string;
  executed_at: string;
  baseline_visit: string;
  alpha: number;
  safety_population_count: number;
  dermal_positive_count: number;
  ocular_positive_count: number;
  review_status: string;
  reviewed_by?: string;
  review_comment?: string;
}

export interface ProjectSafetyAnalysisWorkspace {
  project_id: number;
  initialized: boolean;
  baseline_visit: string;
  alpha: number;
  exclude_screening_failures: boolean;
  exclude_dropouts: boolean;
  status: string;
  review_status: string;
  analysis_version: number;
  executed_by: string;
  executed_at?: string | null;
  reviewed_by: string;
  reviewed_at?: string | null;
  review_comment: string;
  available_visits: string[];
  can_execute: boolean;
  can_review: boolean;
  result: SafetyAnalysisResult | null;
  history: SafetyAnalysisHistoryItem[];
}

/* ── M4: Word-Like Modular Report Workbench, Letters & Topline ── */
export type ReportDeliverableKey =
  | 'main_report'
  | 'derm_letter'
  | 'ocular_letter'
  | 'topline';

export interface SafetyReportSection {
  key: string;
  title: string;
  en_title: string;
  module_key: string;
  enabled: boolean;
  content: string;
  table_key: string;
  secondary_table_key?: string;
  requires_human_review: boolean;
}

export interface SafetyReportLetterDraft {
  enabled: boolean;
  title: string;
  date: string;
  signer_name: string;
  signer_title: string;
  body: string;
}

export interface SafetyReportEmbeddedTable {
  title: string;
  zh_title: string;
  headers: string[];
  rows: string[][];
}

export interface ProjectSafetyReportWorkspace {
  project_id: number;
  initialized: boolean;
  title: string;
  report_number: string;
  report_language: 'en' | 'zh' | string;
  version: number;
  status: string;
  review_status: string;
  updated_by: string;
  updated_at?: string | null;
  reviewed_by: string;
  reviewed_at?: string | null;
  review_comment: string;
  source_analysis_version: number;
  source_analysis_review_status: string;
  can_edit: boolean;
  can_review: boolean;
  ocular_enabled: boolean;
  sections: SafetyReportSection[];
  letters: {
    derm_letter: SafetyReportLetterDraft;
    ocular_letter: SafetyReportLetterDraft;
    topline: SafetyReportLetterDraft;
  };
  embedded_tables: Record<string, SafetyReportEmbeddedTable>;
  archived_documents: Array<{
    id: number;
    title: string;
    version: string;
    file_name: string;
    created_at?: string | null;
  }>;
}
