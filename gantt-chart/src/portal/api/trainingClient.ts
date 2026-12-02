import type {
  AssessmentRecordLite,
  DuplicateInstrumentGroup,
  EmployeeIdCorrectionResult,
  ExpiringAuthorization,
  HistoricalImportResult,
  HistoricalNumberBackfillResult,
  InstrumentMaintenanceRecord,
  InstrumentMaintenanceReminder,
  InstrumentMergePreview,
  InstrumentMergeResult,
  LabExcelImportResult,
  LabExcelSheetInfo,
  TrainingAssessmentResult,
  TrainingAuthorization,
  TrainingInstrument,
  TrainingOperationLog,
  TrainingRecordItem,
  TrainingSubject,
  TrainingSubjectCategory,
  TrainingUser,
} from './types';

// Route all unified portal training/instrument operations through the Portal BFF proxy,
// which enforces independent Portal multi-position RBAC & department/self data scoping.
const TRAINING_API = '/api/portal/training';

let trainingUnauthorizedHandler: (() => void) | null = null;

export function registerTrainingUnauthorizedHandler(
  handler: (() => void) | null
): void {
  trainingUnauthorizedHandler = handler;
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
    } else if (Array.isArray(data.detail)) {
      parsedDetail = data.detail
        .map((item) => {
          if (typeof item === 'string') return item;
          if (item && typeof item === 'object' && 'msg' in item) {
            return String((item as { msg?: unknown }).msg || '');
          }
          return '';
        })
        .filter(Boolean)
        .join('；');
    }
  } catch {
    /* ignore */
  }
  if (res.status === 401) {
    if (shouldNotify) {
      trainingUnauthorizedHandler?.();
      if (
        !parsedDetail ||
        /could not validate credentials/i.test(parsedDetail) ||
        /not authenticated/i.test(parsedDetail)
      ) {
        return '培训系统登录态已过期，请重新验证培训账号';
      }
    }
    return parsedDetail || '培训系统登录已失效';
  }
  if (parsedDetail) return parsedDetail;
  if (res.status === 403) return '当前培训账号无该项操作或查看权限';
  return `培训系统请求失败 (${res.status})`;
}

async function trainingFetch<T>(
  path: string,
  token: string,
  init: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    ...(init.headers as Record<string, string> | undefined),
  };
  const res = await fetch(`${TRAINING_API}${path}`, { ...init, headers });
  if (!res.ok) {
    throw new Error(await parseError(res));
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

async function fetchAllPaged<T>(
  basePath: string,
  token: string,
  pageSize = 500,
  maxPages = 12
): Promise<T[]> {
  const all: T[] = [];
  const sep = basePath.includes('?') ? '&' : '?';
  for (let page = 0; page < maxPages; page += 1) {
    const skip = page * pageSize;
    const batch = await trainingFetch<T[]>(
      `${basePath}${sep}skip=${skip}&limit=${pageSize}`,
      token
    );
    all.push(...batch);
    if (batch.length < pageSize) break;
  }
  return all;
}

function buildQuery(params: Record<string, string | number | boolean | undefined | null>): string {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      sp.set(k, String(v));
    }
  });
  const s = sp.toString();
  return s ? `?${s}` : '';
}

/* ── Auth ── */
export async function loginTraining(
  employeeId: string,
  password: string
): Promise<{ access_token: string; user: TrainingUser }> {
  const res = await fetch(`${TRAINING_API}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      employee_id: employeeId.trim(),
      password,
    }),
  });
  if (!res.ok) {
    throw new Error(await parseError(res, { notifyUnauthorized: false }));
  }
  return (await res.json()) as { access_token: string; user: TrainingUser };
}

export function getTrainingMe(token: string): Promise<TrainingUser> {
  return trainingFetch<TrainingUser>('/auth/me', token);
}

export function changeTrainingPassword(
  token: string,
  oldPassword: string,
  newPassword: string
): Promise<{ message?: string }> {
  return trainingFetch<{ message?: string }>('/auth/change-password', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      old_password: oldPassword,
      new_password: newPassword,
    }),
  });
}

/* ── Personnel (01) ── */
export function listTrainingUsers(token: string): Promise<TrainingUser[]> {
  return fetchAllPaged<TrainingUser>('/users', token);
}

export function createTrainingUser(
  token: string,
  payload: {
    name: string;
    employee_id?: string | null;
    department?: string | null;
    departments?: string[] | null;
    personnel_type?: string;
    employment_status?: string;
    role?: string;
    phone?: string | null;
    password?: string | null;
    can_login?: boolean;
  }
): Promise<TrainingUser> {
  return trainingFetch<TrainingUser>('/users', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function updateTrainingUser(
  token: string,
  userId: number,
  payload: {
    name?: string;
    department?: string | null;
    departments?: string[] | null;
    personnel_type?: string;
    employment_status?: string;
    role?: string;
    phone?: string | null;
    password?: string | null;
    can_login?: boolean;
  }
): Promise<TrainingUser> {
  return trainingFetch<TrainingUser>(`/users/${userId}`, token, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function deleteTrainingUser(token: string, userId: number): Promise<void> {
  return trainingFetch<void>(`/users/${userId}`, token, {
    method: 'DELETE',
  });
}

export function correctUserEmployeeId(
  token: string,
  userId: number,
  payload: { employee_id: string; reason: string }
): Promise<EmployeeIdCorrectionResult> {
  return trainingFetch<EmployeeIdCorrectionResult>(
    `/users/${userId}/correct-employee-id`,
    token,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
}

/* ── Instruments & Maintenance & Duplicate Merge (02) ── */
export function listTrainingInstruments(token: string): Promise<TrainingInstrument[]> {
  return fetchAllPaged<TrainingInstrument>('/instruments', token);
}

export function createTrainingInstrument(
  token: string,
  payload: {
    name: string;
    asset_code?: string | null;
    category?: string | null;
    manufacturer?: string | null;
    model?: string | null;
    serial_number?: string | null;
    location?: string | null;
    commissioned_date?: string | null;
    responsible_person_id?: number | null;
    status?: string | null;
  }
): Promise<TrainingInstrument> {
  return trainingFetch<TrainingInstrument>('/instruments', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function updateTrainingInstrument(
  token: string,
  instrumentId: number,
  payload: {
    name?: string;
    asset_code?: string | null;
    category?: string | null;
    manufacturer?: string | null;
    model?: string | null;
    serial_number?: string | null;
    location?: string | null;
    commissioned_date?: string | null;
    responsible_person_id?: number | null;
    status?: string | null;
  }
): Promise<TrainingInstrument> {
  return trainingFetch<TrainingInstrument>(`/instruments/${instrumentId}`, token, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function deleteTrainingInstrument(
  token: string,
  instrumentId: number
): Promise<void> {
  return trainingFetch<void>(`/instruments/${instrumentId}`, token, {
    method: 'DELETE',
  });
}

export function listDuplicateInstrumentGroups(
  token: string
): Promise<DuplicateInstrumentGroup[]> {
  return trainingFetch<DuplicateInstrumentGroup[]>('/instruments/duplicate-groups', token);
}

export function previewInstrumentMerge(
  token: string,
  payload: { canonical_id: number; source_ids: number[]; canonical_name?: string | null }
): Promise<InstrumentMergePreview> {
  return trainingFetch<InstrumentMergePreview>('/instruments/merge/preview', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function mergeInstruments(
  token: string,
  payload: { canonical_id: number; source_ids: number[]; canonical_name?: string | null }
): Promise<InstrumentMergeResult> {
  return trainingFetch<InstrumentMergeResult>('/instruments/merge', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function listInstrumentMaintenance(
  token: string,
  instrumentId: number
): Promise<InstrumentMaintenanceRecord[]> {
  return trainingFetch<InstrumentMaintenanceRecord[]>(
    `/instruments/${instrumentId}/maintenance-records?limit=200`,
    token
  );
}

export function createInstrumentMaintenance(
  token: string,
  instrumentId: number,
  payload: {
    record_type: string;
    performed_date: string;
    next_due_date?: string | null;
    result?: string | null;
    service_provider?: string | null;
    reference_number?: string | null;
    notes?: string | null;
  }
): Promise<InstrumentMaintenanceRecord> {
  return trainingFetch<InstrumentMaintenanceRecord>(
    `/instruments/${instrumentId}/maintenance-records`,
    token,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
}

export function updateInstrumentMaintenance(
  token: string,
  instrumentId: number,
  recordId: number,
  payload: {
    record_type?: string;
    performed_date?: string;
    next_due_date?: string | null;
    result?: string | null;
    service_provider?: string | null;
    reference_number?: string | null;
    notes?: string | null;
  }
): Promise<InstrumentMaintenanceRecord> {
  return trainingFetch<InstrumentMaintenanceRecord>(
    `/instruments/${instrumentId}/maintenance-records/${recordId}`,
    token,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
}

export function deleteInstrumentMaintenance(
  token: string,
  instrumentId: number,
  recordId: number
): Promise<void> {
  return trainingFetch<void>(
    `/instruments/${instrumentId}/maintenance-records/${recordId}`,
    token,
    { method: 'DELETE' }
  );
}

export function listMaintenanceReminders(
  token: string,
  days = 30
): Promise<InstrumentMaintenanceReminder[]> {
  return trainingFetch<InstrumentMaintenanceReminder[]>(
    `/instrument-maintenance/reminders?days=${days}`,
    token
  );
}

/* ── Training Subjects & Categories (11) ── */
export function listSubjectCategories(
  token: string,
  activeOnly = false
): Promise<TrainingSubjectCategory[]> {
  return trainingFetch<TrainingSubjectCategory[]>(
    `/training-subject-categories${buildQuery({ limit: 500, active_only: activeOnly })}`,
    token
  );
}

export function createSubjectCategory(
  token: string,
  payload: { name: string; sort_order?: number; is_active?: boolean }
): Promise<TrainingSubjectCategory> {
  return trainingFetch<TrainingSubjectCategory>('/training-subject-categories', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function updateSubjectCategory(
  token: string,
  categoryId: number,
  payload: { name?: string; sort_order?: number; is_active?: boolean }
): Promise<TrainingSubjectCategory> {
  return trainingFetch<TrainingSubjectCategory>(
    `/training-subject-categories/${categoryId}`,
    token,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
}

export function deleteSubjectCategory(
  token: string,
  categoryId: number
): Promise<void> {
  return trainingFetch<void>(`/training-subject-categories/${categoryId}`, token, {
    method: 'DELETE',
  });
}

export function listTrainingSubjects(
  token: string,
  params: { category_id?: number; active_only?: boolean; requires_assessment?: boolean } = {}
): Promise<TrainingSubject[]> {
  return trainingFetch<TrainingSubject[]>(
    `/training-subjects${buildQuery({ limit: 500, ...params })}`,
    token
  );
}

export function createTrainingSubject(
  token: string,
  payload: {
    category_id: number;
    code?: string | null;
    name: string;
    description?: string | null;
    requires_assessment?: boolean;
    is_active?: boolean;
    sort_order?: number;
  }
): Promise<TrainingSubject> {
  return trainingFetch<TrainingSubject>('/training-subjects', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function updateTrainingSubject(
  token: string,
  subjectId: number,
  payload: {
    category_id?: number;
    code?: string | null;
    name?: string;
    description?: string | null;
    requires_assessment?: boolean;
    is_active?: boolean;
    sort_order?: number;
  }
): Promise<TrainingSubject> {
  return trainingFetch<TrainingSubject>(`/training-subjects/${subjectId}`, token, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function deleteTrainingSubject(
  token: string,
  subjectId: number
): Promise<void> {
  return trainingFetch<void>(`/training-subjects/${subjectId}`, token, {
    method: 'DELETE',
  });
}

/* ── Training Records (03) ── */
export function listTrainingRecordsLite(token: string): Promise<TrainingRecordItem[]> {
  return fetchAllPaged<TrainingRecordItem>('/training-records', token);
}

export function createTrainingRecord(
  token: string,
  payload: {
    user_id: number;
    instrument_id?: number | null;
    subject_id?: number | null;
    training_date: string;
    trainer: string;
    content?: string | null;
    duration_minutes?: number | null;
    original_training_number?: string | null;
  }
): Promise<TrainingRecordItem> {
  return trainingFetch<TrainingRecordItem>('/training-records', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function batchCreateTrainingRecords(
  token: string,
  payload: {
    user_ids: number[];
    instrument_id?: number | null;
    subject_id?: number | null;
    training_date: string;
    trainer: string;
    content?: string | null;
    duration_minutes?: number | null;
    original_training_number?: string | null;
  }
): Promise<TrainingRecordItem[]> {
  return trainingFetch<TrainingRecordItem[]>('/training-records/batch', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function updateTrainingRecord(
  token: string,
  recordId: number,
  payload: {
    user_id?: number;
    instrument_id?: number | null;
    subject_id?: number | null;
    training_date?: string;
    trainer?: string;
    content?: string | null;
    duration_minutes?: number | null;
    original_training_number?: string | null;
  }
): Promise<TrainingRecordItem> {
  return trainingFetch<TrainingRecordItem>(`/training-records/${recordId}`, token, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function deleteTrainingRecord(token: string, recordId: number): Promise<void> {
  return trainingFetch<void>(`/training-records/${recordId}`, token, {
    method: 'DELETE',
  });
}

export function batchConvertTrainingToInstrument(
  token: string,
  payload: { record_ids: number[]; instrument_ids: number[] }
): Promise<TrainingRecordItem[]> {
  return trainingFetch<TrainingRecordItem[]>(
    '/training-records/batch-convert-to-instrument',
    token,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
}

/* ── Assessment Records (04) ── */
export function listAssessmentRecordsLite(
  token: string
): Promise<AssessmentRecordLite[]> {
  return fetchAllPaged<AssessmentRecordLite>('/assessment-records', token);
}

export function createAssessmentRecord(
  token: string,
  payload: {
    user_id: number;
    instrument_id?: number | null;
    subject_id?: number | null;
    assessment_date: string;
    assessor: string;
    theory_score?: number | null;
    practical_score?: number | null;
    result: TrainingAssessmentResult;
    original_assessment_number?: string | null;
  }
): Promise<AssessmentRecordLite> {
  return trainingFetch<AssessmentRecordLite>('/assessment-records', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function batchCreateAssessmentRecords(
  token: string,
  payload: {
    user_ids: number[];
    instrument_id?: number | null;
    subject_id?: number | null;
    assessment_date: string;
    assessor: string;
    theory_score?: number | null;
    practical_score?: number | null;
    result?: TrainingAssessmentResult | null;
    participant_scores?: Array<{
      user_id: number;
      theory_score?: number | null;
      practical_score?: number | null;
      result: TrainingAssessmentResult;
    }> | null;
    original_assessment_number?: string | null;
  }
): Promise<AssessmentRecordLite[]> {
  return trainingFetch<AssessmentRecordLite[]>('/assessment-records/batch', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function updateAssessmentRecord(
  token: string,
  recordId: number,
  payload: {
    user_id?: number;
    instrument_id?: number | null;
    subject_id?: number | null;
    assessment_date?: string;
    assessor?: string;
    theory_score?: number | null;
    practical_score?: number | null;
    result?: TrainingAssessmentResult;
    original_assessment_number?: string | null;
  }
): Promise<AssessmentRecordLite> {
  return trainingFetch<AssessmentRecordLite>(`/assessment-records/${recordId}`, token, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function deleteAssessmentRecord(
  token: string,
  recordId: number
): Promise<void> {
  return trainingFetch<void>(`/assessment-records/${recordId}`, token, {
    method: 'DELETE',
  });
}

export function batchConvertAssessmentToInstrument(
  token: string,
  payload: { record_ids: number[]; instrument_ids: number[] }
): Promise<AssessmentRecordLite[]> {
  return trainingFetch<AssessmentRecordLite[]>(
    '/assessment-records/batch-convert-to-instrument',
    token,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
}

/* ── Authorizations & Expiry (05 & 09) ── */
export function listTrainingAuthorizations(
  token: string
): Promise<TrainingAuthorization[]> {
  return fetchAllPaged<TrainingAuthorization>('/authorizations', token);
}

export function listExpiringAuthorizations(
  token: string,
  days = 30
): Promise<ExpiringAuthorization[]> {
  return trainingFetch<ExpiringAuthorization[]>(
    `/authorizations/expiring?days=${days}&limit=500`,
    token
  );
}

export function createTrainingAuthorization(
  token: string,
  payload: {
    user_id: number;
    instrument_id: number;
    is_authorized?: boolean;
    authorized_by?: number | null;
    authorized_date?: string | null;
    expiry_date?: string | null;
  }
): Promise<TrainingAuthorization> {
  return trainingFetch<TrainingAuthorization>('/authorizations', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function updateTrainingAuthorization(
  token: string,
  authId: number,
  payload: {
    is_authorized?: boolean;
    authorized_by?: number | null;
    expiry_date?: string | null;
  }
): Promise<TrainingAuthorization> {
  return trainingFetch<TrainingAuthorization>(`/authorizations/${authId}`, token, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function grantTrainingAuthorization(
  token: string,
  authId: number,
  params: { authorized_by?: number | null; expiry_date?: string | null } = {}
): Promise<TrainingAuthorization> {
  return trainingFetch<TrainingAuthorization>(
    `/authorizations/${authId}/grant${buildQuery(params)}`,
    token,
    { method: 'POST' }
  );
}

export function revokeTrainingAuthorization(
  token: string,
  authId: number
): Promise<TrainingAuthorization> {
  return trainingFetch<TrainingAuthorization>(`/authorizations/${authId}/revoke`, token, {
    method: 'POST',
  });
}

export function deleteTrainingAuthorization(
  token: string,
  authId: number
): Promise<void> {
  return trainingFetch<void>(`/authorizations/${authId}`, token, {
    method: 'DELETE',
  });
}

export function processExpiredAuthorizations(
  token: string
): Promise<{ processed_count: number }> {
  return trainingFetch<{ processed_count: number }>(
    '/authorizations/process-expired',
    token,
    { method: 'POST' }
  );
}

/* ── Excel Imports (08) ── */
export function previewLabExcelSheets(
  token: string,
  file: File
): Promise<LabExcelSheetInfo> {
  const form = new FormData();
  form.append('file', file);
  return trainingFetch<LabExcelSheetInfo>('/imports/lab-excel/sheets', token, {
    method: 'POST',
    body: form,
  });
}

export function importLabExcel(
  token: string,
  file: File,
  sheetName: string,
  dryRun: boolean
): Promise<LabExcelImportResult> {
  const form = new FormData();
  form.append('file', file);
  return trainingFetch<LabExcelImportResult>(
    `/imports/lab-excel${buildQuery({ sheet_name: sheetName, dry_run: dryRun })}`,
    token,
    { method: 'POST', body: form }
  );
}

export function importHistoricalClassified(
  token: string,
  file: File,
  dryRun: boolean
): Promise<HistoricalImportResult> {
  const form = new FormData();
  form.append('file', file);
  return trainingFetch<HistoricalImportResult>(
    `/imports/historical-classified${buildQuery({ dry_run: dryRun })}`,
    token,
    { method: 'POST', body: form }
  );
}

export function importHistoricalNumberBackfill(
  token: string,
  trainingFile: File,
  assessmentFile: File,
  dryRun: boolean
): Promise<HistoricalNumberBackfillResult> {
  const form = new FormData();
  form.append('training_file', trainingFile);
  form.append('assessment_file', assessmentFile);
  return trainingFetch<HistoricalNumberBackfillResult>(
    `/imports/historical-number-backfill${buildQuery({ dry_run: dryRun })}`,
    token,
    { method: 'POST', body: form }
  );
}

/* ── Operation Audit Logs (06) ── */
export function listOperationLogs(
  token: string,
  params: {
    skip?: number;
    limit?: number;
    user_id?: number;
    action?: string;
    target_type?: string;
    created_from?: string;
    created_to?: string;
  } = {}
): Promise<TrainingOperationLog[]> {
  return trainingFetch<TrainingOperationLog[]>(
    `/operation-logs${buildQuery({ limit: 200, ...params })}`,
    token
  );
}
