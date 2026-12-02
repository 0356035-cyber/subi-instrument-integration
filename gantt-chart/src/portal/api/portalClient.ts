import type {
  PortalAccountAdminItem,
  PortalAuditLogItem,
  PortalCatalog,
  PortalLoginResponse,
  PortalProfile,
} from './types';

const PORTAL_API = '/api/portal';

async function parsePortalError(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { detail?: unknown };
    if (typeof data.detail === 'string') return data.detail;
    if (Array.isArray(data.detail)) {
      return data.detail
        .map((x) =>
          x && typeof x === 'object' && 'msg' in x
            ? String((x as { msg?: unknown }).msg || '')
            : String(x)
        )
        .filter(Boolean)
        .join('；');
    }
  } catch {
    /* ignore */
  }
  if (res.status === 401) return '登录态已过期，请重新登录';
  if (res.status === 403) return '当前账号无权执行此操作';
  return `请求失败 (${res.status})`;
}

async function portalFetch<T>(
  path: string,
  token: string | null,
  init: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    ...(init.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${PORTAL_API}${path}`, { ...init, headers });
  if (!res.ok) {
    throw new Error(await parsePortalError(res));
  }
  return (await res.json()) as T;
}

export function loginPortal(
  employeeId: string,
  password: string
): Promise<PortalLoginResponse> {
  return portalFetch<PortalLoginResponse>('/auth/login', null, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      employee_id: employeeId.trim(),
      password,
    }),
  });
}

export function getPortalMe(token: string): Promise<PortalProfile> {
  return portalFetch<PortalProfile>('/auth/me', token);
}

export function changePortalPassword(
  token: string,
  oldPassword: string,
  newPassword: string
): Promise<PortalLoginResponse> {
  return portalFetch<PortalLoginResponse>('/auth/change-password', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      old_password: oldPassword,
      new_password: newPassword,
    }),
  });
}

export function getPortalCatalog(token: string): Promise<PortalCatalog> {
  return portalFetch<PortalCatalog>('/catalog', token);
}

export function listPortalAccounts(
  token: string,
  params?: { only_eligible?: boolean; keyword?: string }
): Promise<PortalAccountAdminItem[]> {
  const sp = new URLSearchParams();
  if (params?.only_eligible) sp.set('only_eligible', 'true');
  if (params?.keyword?.trim()) sp.set('keyword', params.keyword.trim());
  const q = sp.toString() ? `?${sp.toString()}` : '';
  return portalFetch<PortalAccountAdminItem[]>(`/admin/accounts${q}`, token);
}

export function createPortalAccount(
  token: string,
  payload: {
    employee_id: string;
    full_name: string;
    is_in_department: boolean;
    employment_status: string;
    is_active: boolean;
    phone?: string;
    notes?: string;
    department_codes: string[];
    position_codes: string[];
    initial_password?: string;
  }
): Promise<PortalAccountAdminItem> {
  return portalFetch<PortalAccountAdminItem>('/admin/accounts', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function updatePortalAccount(
  token: string,
  employeeId: string,
  payload: {
    full_name?: string;
    is_in_department?: boolean;
    employment_status?: string;
    is_active?: boolean;
    phone?: string | null;
    notes?: string;
    department_codes?: string[];
    position_codes?: string[];
  }
): Promise<PortalAccountAdminItem> {
  return portalFetch<PortalAccountAdminItem>(
    `/admin/accounts/${encodeURIComponent(employeeId)}`,
    token,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
}

export function resetPortalAccountPassword(
  token: string,
  employeeId: string,
  newPassword?: string
): Promise<{ ok: boolean; employee_id: string; must_change_password: boolean; message: string }> {
  return portalFetch(`/admin/accounts/${encodeURIComponent(employeeId)}/reset-password`, token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(newPassword ? { new_password: newPassword } : {}),
  });
}

export function listPortalAuditLogs(
  token: string,
  params?: { category?: string; limit?: number }
): Promise<PortalAuditLogItem[]> {
  const sp = new URLSearchParams();
  if (params?.category) sp.set('category', params.category);
  if (params?.limit) sp.set('limit', String(params.limit));
  const q = sp.toString() ? `?${sp.toString()}` : '';
  return portalFetch<PortalAuditLogItem[]>(`/admin/audit-logs${q}`, token);
}
