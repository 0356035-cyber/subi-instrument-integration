import type {
  AssessmentRecordLite,
  ExpiringAuthorization,
  TrainingAuthorization,
  TrainingInstrument,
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

export function listTrainingRecordsLite(token: string): Promise<unknown[]> {
  return trainingFetch<unknown[]>('/training-records?limit=500', token);
}

export function listAssessmentRecordsLite(
  token: string
): Promise<AssessmentRecordLite[]> {
  return trainingFetch<AssessmentRecordLite[]>('/assessment-records?limit=500', token);
}
