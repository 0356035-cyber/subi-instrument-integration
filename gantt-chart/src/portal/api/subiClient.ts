import type {
  AnalysisAutoRunResult,
  AnalysisMeta,
  AnalysisPopulation,
  AnalysisSubmitAllResult,
  AnalysisTaskItem,
  AssignmentConflict,
  CalendarEventItem,
  CalendarSyncRequest,
  CalendarSyncResult,
  CollectionBlueprint,
  CollectionProtocolHints,
  CollectionRow,
  CollectionSyncDatasetResponse,
  DailyWorkLog,
  DatasetAnalysisOptions,
  DatasetItem,
  DatasetMeta,
  DatasetPreview,
  DepartmentRoster,
  DocumentCatalog,
  DocumentItem,
  DocumentPreview,
  MonthlyWorkReport,
  PendingChange,
  PersonalAvailability,
  ProjectCollectionResponse,
  ProjectItem,
  ProjectMember,
  ProjectMeta,
  ProjectOwnerCandidate,
  ProjectSafetyAnalysisWorkspace,
  ProjectSafetyReportWorkspace,
  ProjectStudyProfileResponse,
  ProjectTestStage,
  ProjectTestStagePayload,
  ProjectVisitNode,
  ProjectVisitNodeInput,
  ReportDeliverableKey,
  SafetyReportSection,
  ScheduleMeta,
  StudyProfileCatalog,
  StudyProfileConfig,
  SubiPermissions,
  SubiUser,
  TrainingInstrument,
  VisitTemplate,
} from './types';

const SUBI_API = '/api';

let subiUnauthorizedHandler: (() => void) | null = null;

export function registerSubiUnauthorizedHandler(
  handler: (() => void) | null
): void {
  subiUnauthorizedHandler = handler;
}

async function parseError(
  res: Response,
  options: { notifyUnauthorized?: boolean } = {}
): Promise<string> {
  const shouldNotify = options.notifyUnauthorized !== false;
  let parsedDetail = '';
  try {
    const data = (await res.json()) as { detail?: unknown };
    if (typeof data.detail === 'string') {
      parsedDetail = data.detail;
    } else if (
      data.detail &&
      typeof data.detail === 'object' &&
      'message' in data.detail
    ) {
      parsedDetail = String((data.detail as { message: unknown }).message);
    } else if (Array.isArray(data.detail)) {
      parsedDetail = data.detail
        .map((item) =>
          typeof item === 'object' && item && 'msg' in item
            ? String((item as { msg: unknown }).msg)
            : JSON.stringify(item)
        )
        .join('；');
    }
  } catch {
    /* ignore */
  }
  if (res.status === 401) {
    if (shouldNotify) {
      subiUnauthorizedHandler?.();
      if (
        !parsedDetail ||
        /could not validate credentials/i.test(parsedDetail) ||
        /not authenticated/i.test(parsedDetail)
      ) {
        return '登录状态已过期，请重新登录';
      }
    }
    return parsedDetail || '登录态已失效，请重新登录';
  }
  if (parsedDetail) return parsedDetail;
  if (res.status === 403) return '当前账号无权执行该操作';
  return `请求失败 (${res.status})`;
}

async function subiFetch<T>(
  path: string,
  token: string,
  init: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    ...(init.headers as Record<string, string> | undefined),
  };
  const res = await fetch(`${SUBI_API}${path}`, { ...init, headers });
  if (!res.ok) {
    throw new Error(await parseError(res));
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export async function loginSubi(
  employeeId: string,
  password: string
): Promise<string> {
  const body = new URLSearchParams();
  body.set('username', employeeId.trim());
  body.set('password', password);
  const res = await fetch(`${SUBI_API}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  if (!res.ok) {
    throw new Error(await parseError(res, { notifyUnauthorized: false }));
  }
  const data = (await res.json()) as { access_token?: string };
  if (!data.access_token) {
    throw new Error('登录响应缺少令牌');
  }
  return data.access_token;
}

export function getSubiMe(token: string): Promise<SubiUser> {
  return subiFetch<SubiUser>('/me', token);
}

export function getSubiPermissions(token: string): Promise<SubiPermissions> {
  return subiFetch<SubiPermissions>('/me/permissions', token);
}

export function getPendingChanges(token: string): Promise<PendingChange[]> {
  return subiFetch<PendingChange[]>('/notifications/pending-changes', token);
}

export function markAllNotificationsRead(token: string): Promise<unknown> {
  return subiFetch('/notifications/mark-all-read', token, { method: 'POST' });
}

/* ── Projects ── */
export function listProjects(
  token: string,
  params?: Record<string, string | undefined>
): Promise<ProjectItem[]> {
  const qs = new URLSearchParams();
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      if (v) qs.set(k, v);
    }
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return subiFetch<ProjectItem[]>(`/projects${suffix}`, token);
}

export function getProjectMeta(token: string): Promise<ProjectMeta> {
  return subiFetch<ProjectMeta>('/projects/meta', token);
}

export function getProjectDetail(token: string, projectId: number): Promise<ProjectItem> {
  return subiFetch<ProjectItem>(`/projects/${projectId}`, token);
}

export function updateProject(
  token: string,
  projectId: number,
  payload: Record<string, unknown>
): Promise<ProjectItem> {
  return subiFetch<ProjectItem>(`/projects/${projectId}`, token, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function createProject(
  token: string,
  payload: Record<string, unknown>
): Promise<ProjectItem> {
  return subiFetch<ProjectItem>('/projects', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function getProjectMembers(
  token: string,
  projectId: number
): Promise<ProjectMember[]> {
  return subiFetch<ProjectMember[]>(`/projects/${projectId}/members`, token);
}

export function getProjectMemberCandidates(
  token: string,
  projectId: number
): Promise<ProjectOwnerCandidate[]> {
  return subiFetch<ProjectOwnerCandidate[]>(
    `/projects/${projectId}/member-candidates`,
    token
  );
}

export function updateProjectMembers(
  token: string,
  projectId: number,
  employeeIds: string[]
): Promise<ProjectMember[]> {
  return subiFetch<ProjectMember[]>(`/projects/${projectId}/members`, token, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ employee_ids: employeeIds }),
  });
}

export function getProjectOwnerCandidates(
  token: string
): Promise<ProjectOwnerCandidate[]> {
  return subiFetch<ProjectOwnerCandidate[]>('/projects/owner-candidates', token);
}

/* ── Study Classification & Modular Profile ── */
export function getStudyProfileCatalog(
  token: string
): Promise<StudyProfileCatalog> {
  return subiFetch<StudyProfileCatalog>('/study-profiles/catalog', token);
}

export function getProjectStudyProfile(
  token: string,
  projectId: number
): Promise<ProjectStudyProfileResponse> {
  return subiFetch<ProjectStudyProfileResponse>(
    `/projects/${projectId}/study-profile`,
    token
  );
}

export function updateProjectStudyProfile(
  token: string,
  projectId: number,
  payload: Partial<StudyProfileConfig>
): Promise<ProjectStudyProfileResponse> {
  return subiFetch<ProjectStudyProfileResponse>(
    `/projects/${projectId}/study-profile`,
    token,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
}

export function updateProjectCategory(
  token: string,
  projectId: number,
  payload: { project_category: string; apply_default_modules?: boolean }
): Promise<ProjectStudyProfileResponse> {
  return subiFetch<ProjectStudyProfileResponse>(
    `/projects/${projectId}/category`,
    token,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
}

/* ── Visit Nodes & Calendar Sync ── */
export function listVisitTemplates(token: string): Promise<VisitTemplate[]> {
  return subiFetch<VisitTemplate[]>('/visit-templates', token);
}

export function listProjectVisitNodes(
  token: string,
  projectId: number
): Promise<ProjectVisitNode[]> {
  return subiFetch<ProjectVisitNode[]>(`/projects/${projectId}/visit-nodes`, token);
}

export function replaceProjectVisitNodes(
  token: string,
  projectId: number,
  nodes: ProjectVisitNodeInput[]
): Promise<ProjectVisitNode[]> {
  return subiFetch<ProjectVisitNode[]>(`/projects/${projectId}/visit-nodes`, token, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nodes }),
  });
}

export function applyVisitTemplate(
  token: string,
  projectId: number,
  templateId: number
): Promise<{ message: string; count: number }> {
  const qs = new URLSearchParams({ template_id: String(templateId) });
  return subiFetch<{ message: string; count: number }>(
    `/projects/${projectId}/visit-nodes/apply-template?${qs.toString()}`,
    token,
    { method: 'POST' }
  );
}

export function syncProjectCalendar(
  token: string,
  projectId: number,
  payload: CalendarSyncRequest
): Promise<CalendarSyncResult> {
  return subiFetch<CalendarSyncResult>(`/projects/${projectId}/calendar/sync`, token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

/* ── Project Test Stages ── */
export function listProjectTestStaff(
  token: string,
  projectId: number
): Promise<ProjectOwnerCandidate[]> {
  return subiFetch<ProjectOwnerCandidate[]>(
    `/projects/${projectId}/test-staff`,
    token
  );
}

export function listProjectTestStages(
  token: string,
  projectId: number
): Promise<ProjectTestStage[]> {
  return subiFetch<ProjectTestStage[]>(`/projects/${projectId}/test-stages`, token);
}

export function createProjectTestStage(
  token: string,
  projectId: number,
  payload: ProjectTestStagePayload
): Promise<ProjectTestStage> {
  return subiFetch<ProjectTestStage>(`/projects/${projectId}/test-stages`, token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function updateProjectTestStage(
  token: string,
  projectId: number,
  stageId: number,
  payload: Partial<ProjectTestStagePayload>
): Promise<ProjectTestStage> {
  return subiFetch<ProjectTestStage>(
    `/projects/${projectId}/test-stages/${stageId}`,
    token,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
}

export function deleteProjectTestStage(
  token: string,
  projectId: number,
  stageId: number
): Promise<{ message: string }> {
  return subiFetch<{ message: string }>(
    `/projects/${projectId}/test-stages/${stageId}`,
    token,
    { method: 'DELETE' }
  );
}

/* ── Datasets & Analysis Population ── */
export function getAnalysisPopulation(
  token: string,
  projectId: number
): Promise<AnalysisPopulation> {
  return subiFetch<AnalysisPopulation>(
    `/projects/${projectId}/analysis-population`,
    token
  );
}

export function updateAnalysisPopulation(
  token: string,
  projectId: number,
  excludedSubjectIds: string[]
): Promise<AnalysisPopulation> {
  return subiFetch<AnalysisPopulation>(
    `/projects/${projectId}/analysis-population`,
    token,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ excluded_subject_ids: excludedSubjectIds }),
    }
  );
}

export function getDatasetsMeta(
  token: string,
  projectId: number
): Promise<DatasetMeta> {
  return subiFetch<DatasetMeta>(`/projects/${projectId}/datasets/meta`, token);
}

export function listProjectDatasets(
  token: string,
  projectId: number
): Promise<DatasetItem[]> {
  return subiFetch<DatasetItem[]>(`/projects/${projectId}/datasets`, token);
}

export function getProjectDataset(
  token: string,
  projectId: number,
  datasetId: number
): Promise<DatasetItem> {
  return subiFetch<DatasetItem>(
    `/projects/${projectId}/datasets/${datasetId}`,
    token
  );
}

export async function uploadProjectDataset(
  token: string,
  projectId: number,
  params: { name: string; datasetType: string; file: File }
): Promise<DatasetItem> {
  const form = new FormData();
  form.append('name', params.name);
  form.append('dataset_type', params.datasetType);
  form.append('file', params.file);
  const res = await fetch(`${SUBI_API}/projects/${projectId}/datasets`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  if (!res.ok) {
    throw new Error(await parseError(res));
  }
  return (await res.json()) as DatasetItem;
}

export async function replaceProjectDatasetFile(
  token: string,
  projectId: number,
  datasetId: number,
  file: File
): Promise<DatasetItem> {
  const form = new FormData();
  form.append('file', file);
  const res = await fetch(
    `${SUBI_API}/projects/${projectId}/datasets/${datasetId}/replace`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    }
  );
  if (!res.ok) {
    throw new Error(await parseError(res));
  }
  return (await res.json()) as DatasetItem;
}

export function previewProjectDataset(
  token: string,
  projectId: number,
  datasetId: number,
  sheetName: string
): Promise<DatasetPreview> {
  const qs = new URLSearchParams({ sheet_name: sheetName });
  return subiFetch<DatasetPreview>(
    `/projects/${projectId}/datasets/${datasetId}/preview?${qs.toString()}`,
    token
  );
}

export function updateProjectDataset(
  token: string,
  projectId: number,
  datasetId: number,
  payload: Record<string, unknown>
): Promise<DatasetItem> {
  return subiFetch<DatasetItem>(
    `/projects/${projectId}/datasets/${datasetId}`,
    token,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
}

export function deleteProjectDataset(
  token: string,
  projectId: number,
  datasetId: number
): Promise<{ message: string }> {
  return subiFetch<{ message: string }>(
    `/projects/${projectId}/datasets/${datasetId}`,
    token,
    { method: 'DELETE' }
  );
}

/* ── Analysis Tasks & Review ── */
export function getAnalysisMeta(
  token: string,
  projectId: number
): Promise<AnalysisMeta> {
  return subiFetch<AnalysisMeta>(`/projects/${projectId}/analysis/meta`, token);
}

export function getDatasetAnalysisOptions(
  token: string,
  projectId: number,
  datasetId: number
): Promise<DatasetAnalysisOptions> {
  return subiFetch<DatasetAnalysisOptions>(
    `/projects/${projectId}/datasets/${datasetId}/analysis-options`,
    token
  );
}

export function listAnalysisTasks(
  token: string,
  projectId: number
): Promise<AnalysisTaskItem[]> {
  return subiFetch<AnalysisTaskItem[]>(`/projects/${projectId}/analysis`, token);
}

export function createAnalysisTask(
  token: string,
  projectId: number,
  payload: Record<string, unknown>
): Promise<AnalysisTaskItem> {
  return subiFetch<AnalysisTaskItem>(`/projects/${projectId}/analysis`, token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function executeAnalysisTask(
  token: string,
  projectId: number,
  taskId: number
): Promise<AnalysisTaskItem> {
  return subiFetch<AnalysisTaskItem>(
    `/projects/${projectId}/analysis/${taskId}/execute`,
    token,
    { method: 'POST' }
  );
}

export function runAutoPairedAnalysis(
  token: string,
  projectId: number,
  rerunExisting = true
): Promise<AnalysisAutoRunResult> {
  const qs = new URLSearchParams({
    rerun_existing: rerunExisting ? 'true' : 'false',
  });
  return subiFetch<AnalysisAutoRunResult>(
    `/projects/${projectId}/analysis/auto-paired?${qs.toString()}`,
    token,
    { method: 'POST' }
  );
}

export function runAutoQuestionnaireAnalysis(
  token: string,
  projectId: number,
  rerunExisting = true
): Promise<AnalysisAutoRunResult> {
  const qs = new URLSearchParams({
    rerun_existing: rerunExisting ? 'true' : 'false',
  });
  return subiFetch<AnalysisAutoRunResult>(
    `/projects/${projectId}/analysis/auto-questionnaire?${qs.toString()}`,
    token,
    { method: 'POST' }
  );
}

export function submitAnalysisReview(
  token: string,
  projectId: number,
  taskId: number
): Promise<AnalysisTaskItem> {
  return subiFetch<AnalysisTaskItem>(
    `/projects/${projectId}/analysis/${taskId}/submit-review`,
    token,
    { method: 'POST' }
  );
}

export function submitAllAnalysisReviews(
  token: string,
  projectId: number
): Promise<AnalysisSubmitAllResult> {
  return subiFetch<AnalysisSubmitAllResult>(
    `/projects/${projectId}/analysis/submit-review`,
    token,
    { method: 'POST' }
  );
}

export function reviewAnalysisTask(
  token: string,
  projectId: number,
  taskId: number,
  payload: { action: 'approve' | 'reject'; comment: string }
): Promise<AnalysisTaskItem> {
  return subiFetch<AnalysisTaskItem>(
    `/projects/${projectId}/analysis/${taskId}/review`,
    token,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
}

export function deleteAnalysisTask(
  token: string,
  projectId: number,
  taskId: number
): Promise<{ message: string }> {
  return subiFetch<{ message: string }>(
    `/projects/${projectId}/analysis/${taskId}`,
    token,
    { method: 'DELETE' }
  );
}

/* ── Documents ── */
export function getDocumentCatalog(token: string): Promise<DocumentCatalog> {
  return subiFetch<DocumentCatalog>('/categories', token);
}

export function listDocuments(
  token: string,
  params?: Record<string, string | number | undefined>
): Promise<DocumentItem[]> {
  const qs = new URLSearchParams();
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    }
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return subiFetch<DocumentItem[]>(`/documents${suffix}`, token);
}

export function getDocumentVersions(
  token: string,
  docId: number
): Promise<DocumentItem[]> {
  return subiFetch<DocumentItem[]>(`/documents/${docId}/versions`, token);
}

export function getDocumentPreview(
  token: string,
  docId: number
): Promise<DocumentPreview> {
  return subiFetch<DocumentPreview>(`/documents/${docId}/preview`, token);
}

export async function uploadDocument(
  token: string,
  formData: FormData
): Promise<DocumentItem> {
  const res = await fetch(`${SUBI_API}/documents`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
  });
  if (!res.ok) {
    throw new Error(await parseError(res));
  }
  return (await res.json()) as DocumentItem;
}

export async function fetchDocumentBlobUrl(
  token: string,
  docId: number
): Promise<string> {
  const res = await fetch(`${SUBI_API}/documents/${docId}/download`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error(await parseError(res));
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export async function downloadDocument(
  token: string,
  docId: number,
  fallbackName: string
): Promise<void> {
  const url = await fetchDocumentBlobUrl(token, docId);
  const a = document.createElement('a');
  a.href = url;
  a.download = fallbackName || `document_${docId}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/* ── Schedule & Roster ── */
export function getScheduleMeta(token: string): Promise<ScheduleMeta> {
  return subiFetch<ScheduleMeta>('/schedule/meta', token);
}

export function listCalendarEvents(
  token: string,
  params: { year?: number; month?: number; start_date?: string; end_date?: string; project_id?: number }
): Promise<CalendarEventItem[]> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') qs.set(k, String(v));
  }
  return subiFetch<CalendarEventItem[]>(`/calendar/events?${qs.toString()}`, token);
}

export function createCalendarEvent(
  token: string,
  payload: {
    project_id: number;
    event_date: string;
    time_slot: string;
    title: string;
    event_type?: string;
    notes?: string;
  }
): Promise<CalendarEventItem> {
  return subiFetch<CalendarEventItem>('/calendar/events', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function deleteCalendarEvent(token: string, eventId: number): Promise<unknown> {
  return subiFetch(`/calendar/events/${eventId}`, token, { method: 'DELETE' });
}

export function listMyAvailability(
  token: string,
  startDate: string,
  endDate: string
): Promise<PersonalAvailability[]> {
  const qs = new URLSearchParams({ start_date: startDate, end_date: endDate });
  return subiFetch<PersonalAvailability[]>(`/availability?${qs.toString()}`, token);
}

export function getDepartmentRoster(
  token: string,
  startDate: string,
  endDate: string
): Promise<DepartmentRoster> {
  const qs = new URLSearchParams({ start_date: startDate, end_date: endDate });
  return subiFetch<DepartmentRoster>(
    `/availability/department-roster?${qs.toString()}`,
    token
  );
}

export function listScheduleConflicts(
  token: string,
  startDate: string,
  endDate: string
): Promise<AssignmentConflict[]> {
  const qs = new URLSearchParams({ start_date: startDate, end_date: endDate });
  return subiFetch<AssignmentConflict[]>(
    `/schedule/conflicts?${qs.toString()}`,
    token
  );
}

export function batchSaveAvailability(
  token: string,
  items: Array<{
    avail_date: string;
    time_slot: string;
    status: string;
    notes?: string;
    project_id?: number | null;
  }>
): Promise<{ message: string; count: number }> {
  return subiFetch<{ message: string; count: number }>('/availability/batch', token, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items }),
  });
}

/* ── Worklogs & Monthly Report ── */
export function listDailyWorkLogs(
  token: string,
  startDate: string,
  endDate: string
): Promise<{ items: DailyWorkLog[]; warnings: string[] }> {
  const qs = new URLSearchParams({ start_date: startDate, end_date: endDate });
  return subiFetch<{ items: DailyWorkLog[]; warnings: string[] }>(
    `/worklogs/daily?${qs.toString()}`,
    token
  );
}

export function pullDailyWorkLogs(
  token: string,
  startDate: string,
  endDate: string
): Promise<{
  created_count: number;
  updated_count: number;
  unchanged_count: number;
  skipped_count: number;
  warnings: string[];
  items: DailyWorkLog[];
}> {
  return subiFetch('/worklogs/daily/pull', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ start_date: startDate, end_date: endDate }),
  });
}

export function createDailyWorkLog(
  token: string,
  payload: {
    work_date: string;
    project_id?: number | null;
    work_content: string;
    quantity_text?: string;
    notes?: string;
    time_slot?: string;
  }
): Promise<DailyWorkLog> {
  return subiFetch<DailyWorkLog>('/worklogs/daily', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function updateDailyWorkLog(
  token: string,
  logId: number,
  payload: Record<string, unknown>
): Promise<DailyWorkLog> {
  return subiFetch<DailyWorkLog>(`/worklogs/daily/${logId}`, token, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function deleteDailyWorkLog(token: string, logId: number): Promise<unknown> {
  return subiFetch(`/worklogs/daily/${logId}`, token, { method: 'DELETE' });
}

export function getMonthlyWorkReport(
  token: string,
  yearMonth: string
): Promise<MonthlyWorkReport> {
  return subiFetch<MonthlyWorkReport>(`/worklogs/monthly/${yearMonth}`, token);
}

export function generateMonthlyWorkReport(
  token: string,
  yearMonth: string
): Promise<MonthlyWorkReport> {
  return subiFetch<MonthlyWorkReport>(`/worklogs/monthly/${yearMonth}/generate`, token, {
    method: 'POST',
  });
}

export function importNextMonthPlan(
  token: string,
  yearMonth: string
): Promise<{
  report: MonthlyWorkReport;
  next_year_month: string;
  imported_count: number;
  duplicate_count: number;
  source_count: number;
}> {
  return subiFetch(`/worklogs/monthly/${yearMonth}/import-next-plan`, token, {
    method: 'POST',
  });
}

export function updateMonthlyWorkReport(
  token: string,
  yearMonth: string,
  payload: {
    summary_items?: MonthlyWorkReport['summary_items'];
    plan_items?: MonthlyWorkReport['plan_items'];
    issues?: MonthlyWorkReport['issues'];
    overtime_items?: MonthlyWorkReport['overtime_items'];
  }
): Promise<MonthlyWorkReport> {
  return subiFetch<MonthlyWorkReport>(`/worklogs/monthly/${yearMonth}`, token, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

/* ── Training BFF ── */
export function listBffTrainingInstruments(
  token: string
): Promise<TrainingInstrument[]> {
  return subiFetch<TrainingInstrument[]>(
    '/integrations/training/instruments?limit=500',
    token
  );
}

export function queryBffQualificationsByPerson(
  token: string,
  params: { employee_id?: string; user_name?: string; instrument_id?: number }
): Promise<Record<string, unknown>> {
  const qs = new URLSearchParams();
  if (params.employee_id) qs.set('employee_id', params.employee_id.trim());
  if (params.user_name) qs.set('user_name', params.user_name.trim());
  if (params.instrument_id) qs.set('instrument_id', String(params.instrument_id));
  return subiFetch<Record<string, unknown>>(
    `/integrations/training/qualifications?${qs.toString()}`,
    token
  );
}

export function queryBffQualificationsByInstrument(
  token: string,
  instrumentId: number,
  onlyValid = false
): Promise<Record<string, unknown>> {
  const qs = new URLSearchParams({
    instrument_id: String(instrumentId),
    only_valid: String(onlyValid),
  });
  return subiFetch<Record<string, unknown>>(
    `/integrations/training/qualifications/by-instrument?${qs.toString()}`,
    token
  );
}

/* ── M2: Study Data Collection Blueprint & Office-Like Spreadsheet ── */
export function getProjectCollection(
  token: string,
  projectId: number
): Promise<ProjectCollectionResponse> {
  return subiFetch<ProjectCollectionResponse>(
    `/projects/${projectId}/collection`,
    token
  );
}

export function extractCollectionHints(
  token: string,
  projectId: number,
  documentIds: number[]
): Promise<CollectionProtocolHints> {
  return subiFetch<CollectionProtocolHints>(
    `/projects/${projectId}/collection/extract-hints`,
    token,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ document_ids: documentIds }),
    }
  );
}

export function generateCollectionBlueprint(
  token: string,
  projectId: number,
  payload: {
    visit_codes?: string[];
    preserve_data?: boolean;
    protocol_hints?: Record<string, unknown>;
    source_doc_ids?: number[];
  }
): Promise<ProjectCollectionResponse> {
  return subiFetch<ProjectCollectionResponse>(
    `/projects/${projectId}/collection/generate-blueprint`,
    token,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
}

export function saveCollectionBlueprint(
  token: string,
  projectId: number,
  blueprint: CollectionBlueprint
): Promise<ProjectCollectionResponse> {
  return subiFetch<ProjectCollectionResponse>(
    `/projects/${projectId}/collection/blueprint`,
    token,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ blueprint }),
    }
  );
}

export function saveCollectionData(
  token: string,
  projectId: number,
  payload: {
    sheet_key?: string;
    rows?: CollectionRow[];
    sheets?: Record<string, CollectionRow[]>;
  }
): Promise<ProjectCollectionResponse> {
  return subiFetch<ProjectCollectionResponse>(
    `/projects/${projectId}/collection/data`,
    token,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
}

async function fetchSubiBlob(
  path: string,
  token: string
): Promise<{ blob: Blob; filename: string; headers: Headers }> {
  const res = await fetch(`${SUBI_API}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error(await parseError(res));
  }
  const cd = res.headers.get('Content-Disposition') || '';
  const utf8Match = cd.match(/filename\*=UTF-8''([^;]+)/i);
  const plainMatch = cd.match(/filename="?([^";]+)"?/i);
  const filename = utf8Match
    ? decodeURIComponent(utf8Match[1])
    : plainMatch
    ? plainMatch[1]
    : 'export.xlsx';
  const blob = await res.blob();
  return { blob, filename, headers: res.headers };
}

export function downloadCollectionTemplate(
  token: string,
  projectId: number,
  prefillCount = 0
): Promise<{ blob: Blob; filename: string; headers: Headers }> {
  const qs = new URLSearchParams({ prefill_count: String(prefillCount) });
  return fetchSubiBlob(
    `/projects/${projectId}/collection/export-template?${qs.toString()}`,
    token
  );
}

export function downloadAnonymizedRawData(
  token: string,
  projectId: number,
  options: {
    excludeScreeningFailures?: boolean;
    language?: 'en' | 'bilingual' | 'zh';
  } = {}
): Promise<{ blob: Blob; filename: string; headers: Headers }> {
  const qs = new URLSearchParams({
    exclude_screening_failures: String(options.excludeScreeningFailures ?? true),
    language: options.language ?? 'en',
  });
  return fetchSubiBlob(
    `/projects/${projectId}/collection/export-raw-data?${qs.toString()}`,
    token
  );
}

export async function importCollectionWorkbook(
  token: string,
  projectId: number,
  file: File,
  mode: 'replace' | 'merge' = 'replace'
): Promise<ProjectCollectionResponse> {
  const formData = new FormData();
  formData.append('file', file);
  const res = await fetch(
    `${SUBI_API}/projects/${projectId}/collection/import-xlsx?mode=${mode}`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    }
  );
  if (!res.ok) {
    throw new Error(await parseError(res));
  }
  return (await res.json()) as ProjectCollectionResponse;
}

export function syncCollectionSheetToDataset(
  token: string,
  projectId: number,
  payload: {
    sheet_key: string;
    dataset_name?: string;
    dataset_type?: string;
  }
): Promise<CollectionSyncDatasetResponse> {
  return subiFetch<CollectionSyncDatasetResponse>(
    `/projects/${projectId}/collection/sync-dataset`,
    token,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
}

/* ── M3: Safety & Combined Simple-Efficacy Rule Engine Analysis ── */
export function getProjectSafetyAnalysis(
  token: string,
  projectId: number
): Promise<ProjectSafetyAnalysisWorkspace> {
  return subiFetch<ProjectSafetyAnalysisWorkspace>(
    `/projects/${projectId}/safety-analysis`,
    token
  );
}

export function runProjectSafetyAnalysis(
  token: string,
  projectId: number,
  payload: {
    baseline_visit: string;
    alpha: number;
    exclude_screening_failures: boolean;
    exclude_dropouts: boolean;
  }
): Promise<ProjectSafetyAnalysisWorkspace> {
  return subiFetch<ProjectSafetyAnalysisWorkspace>(
    `/projects/${projectId}/safety-analysis/run`,
    token,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
}

export function submitSafetyAnalysisReview(
  token: string,
  projectId: number,
  comment = ''
): Promise<ProjectSafetyAnalysisWorkspace> {
  return subiFetch<ProjectSafetyAnalysisWorkspace>(
    `/projects/${projectId}/safety-analysis/submit-review`,
    token,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ comment }),
    }
  );
}

export function reviewSafetyAnalysis(
  token: string,
  projectId: number,
  payload: { decision: '已通过' | '已驳回'; comment: string }
): Promise<ProjectSafetyAnalysisWorkspace> {
  return subiFetch<ProjectSafetyAnalysisWorkspace>(
    `/projects/${projectId}/safety-analysis/review`,
    token,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
}

export function downloadSafetyAnalysisXlsx(
  token: string,
  projectId: number
): Promise<{ blob: Blob; filename: string; headers: Headers }> {
  return fetchSubiBlob(`/projects/${projectId}/safety-analysis/export-xlsx`, token);
}

/* ── M4: Word-Like Modular Report Workbench ── */
export function getProjectSafetyReport(
  token: string,
  projectId: number
): Promise<ProjectSafetyReportWorkspace> {
  return subiFetch<ProjectSafetyReportWorkspace>(
    `/projects/${projectId}/safety-report`,
    token
  );
}

export function saveProjectSafetyReport(
  token: string,
  projectId: number,
  payload: {
    title?: string;
    report_number?: string;
    report_language?: 'en' | 'zh';
    sections?: SafetyReportSection[];
    letters?: ProjectSafetyReportWorkspace['letters'];
  }
): Promise<ProjectSafetyReportWorkspace> {
  return subiFetch<ProjectSafetyReportWorkspace>(
    `/projects/${projectId}/safety-report`,
    token,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
}

export function syncProjectSafetyReport(
  token: string,
  projectId: number,
  payload: { preserve_manual_text?: boolean; report_language?: 'en' | 'zh' }
): Promise<ProjectSafetyReportWorkspace> {
  return subiFetch<ProjectSafetyReportWorkspace>(
    `/projects/${projectId}/safety-report/sync`,
    token,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
}

export function submitSafetyReportReview(
  token: string,
  projectId: number,
  comment = ''
): Promise<ProjectSafetyReportWorkspace> {
  return subiFetch<ProjectSafetyReportWorkspace>(
    `/projects/${projectId}/safety-report/submit-review`,
    token,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ comment }),
    }
  );
}

export function reviewProjectSafetyReport(
  token: string,
  projectId: number,
  payload: { decision: '已通过' | '已驳回'; comment: string }
): Promise<ProjectSafetyReportWorkspace> {
  return subiFetch<ProjectSafetyReportWorkspace>(
    `/projects/${projectId}/safety-report/review`,
    token,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
}

export function downloadSafetyReportDocx(
  token: string,
  projectId: number,
  deliverable: ReportDeliverableKey
): Promise<{ blob: Blob; filename: string; headers: Headers }> {
  return fetchSubiBlob(
    `/projects/${projectId}/safety-report/export-docx?deliverable=${deliverable}`,
    token
  );
}

export function archiveSafetyReportToDocuments(
  token: string,
  projectId: number,
  payload: {
    deliverable: ReportDeliverableKey;
    version_label?: string;
    summary?: string;
  }
): Promise<{
  document_id: number;
  title: string;
  version: string;
  file_name: string;
  deliverable: ReportDeliverableKey;
}> {
  return subiFetch(`/projects/${projectId}/safety-report/archive`, token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}
