import type {
  AssignmentConflict,
  CalendarEventItem,
  DailyWorkLog,
  DepartmentRoster,
  DocumentCatalog,
  DocumentItem,
  DocumentPreview,
  MonthlyWorkReport,
  PendingChange,
  PersonalAvailability,
  ProjectItem,
  ProjectMember,
  ProjectMeta,
  ProjectOwnerCandidate,
  ScheduleMeta,
  SubiPermissions,
  SubiUser,
  TrainingInstrument,
} from './types';

const SUBI_API = '/api';

async function parseError(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { detail?: unknown };
    if (typeof data.detail === 'string') return data.detail;
    if (data.detail && typeof data.detail === 'object' && 'message' in data.detail) {
      return String((data.detail as { message: unknown }).message);
    }
    if (Array.isArray(data.detail)) {
      return data.detail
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
  if (res.status === 401) return '登录态已失效，请重新登录';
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
    throw new Error(await parseError(res));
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

export function getProjectOwnerCandidates(
  token: string
): Promise<ProjectOwnerCandidate[]> {
  return subiFetch<ProjectOwnerCandidate[]>('/projects/owner-candidates', token);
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
