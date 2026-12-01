import type {
  AssessmentRecordLite,
  ExpiringAuthorization,
  TrainingAuthorization,
  TrainingInstrument,
  TrainingRecordItem,
  TrainingUser,
} from './types';

const TRAINING_API = '/training-api';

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
    if (typeof data.detail === 'string') parsedDetail = data.detail;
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
  if (res.status === 403) return '当前培训账号无该项查看权限';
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
  return (await res.json()) as T;
}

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

export function listTrainingUsers(token: string): Promise<TrainingUser[]> {
  return trainingFetch<TrainingUser[]>('/users?limit=500', token);
}

export function listTrainingInstruments(
  token: string
): Promise<TrainingInstrument[]> {
  return trainingFetch<TrainingInstrument[]>('/instruments?limit=500', token);
}

export function listTrainingAuthorizations(
  token: string
): Promise<TrainingAuthorization[]> {
  return trainingFetch<TrainingAuthorization[]>('/authorizations?limit=500', token);
}

export function listExpiringAuthorizations(
  token: string,
  days = 30
): Promise<ExpiringAuthorization[]> {
  return trainingFetch<ExpiringAuthorization[]>(
    `/authorizations/expiring?days=${days}&limit=100`,
    token
  );
}

export function listTrainingRecordsLite(
  token: string
): Promise<TrainingRecordItem[]> {
  return trainingFetch<TrainingRecordItem[]>('/training-records?limit=500', token);
}

export function listAssessmentRecordsLite(
  token: string
): Promise<AssessmentRecordLite[]> {
  return trainingFetch<AssessmentRecordLite[]>('/assessment-records?limit=500', token);
}

/* ── P2-A: Training System Management CRUD ── */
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
    location?: string | null;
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

export function createTrainingUser(
  token: string,
  payload: {
    name: string;
    employee_id?: string | null;
    department?: string | null;
    phone?: string | null;
    role?: string | null;
  }
): Promise<TrainingUser> {
  return trainingFetch<TrainingUser>('/users', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function createTrainingRecord(
  token: string,
  payload: {
    user_id: number;
    instrument_id: number;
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

export function createAssessmentRecord(
  token: string,
  payload: {
    user_id: number;
    instrument_id: number;
    assessment_date: string;
    assessor: string;
    theory_score?: number | null;
    practical_score?: number | null;
    result: '通过' | '未通过';
    original_assessment_number?: string | null;
  }
): Promise<AssessmentRecordLite> {
  return trainingFetch<AssessmentRecordLite>('/assessment-records', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function createTrainingAuthorization(
  token: string,
  payload: {
    user_id: number;
    instrument_id: number;
    is_authorized?: boolean;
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

export function revokeTrainingAuthorization(
  token: string,
  authId: number
): Promise<TrainingAuthorization> {
  return trainingFetch<TrainingAuthorization>(`/authorizations/${authId}/revoke`, token, {
    method: 'POST',
  });
}
