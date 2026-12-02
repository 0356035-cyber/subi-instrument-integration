import { create } from 'zustand';
import { clearCloudAuth, loadCloudAuth, saveCloudAuth } from '../../utils/ganttCloud';
import {
  changePortalPassword,
  getPortalMe,
  loginPortal,
} from '../api/portalClient';
import {
  getPendingChanges,
  getSubiPermissions,
  markAllNotificationsRead,
  registerSubiUnauthorizedHandler,
} from '../api/subiClient';
import { registerTrainingUnauthorizedHandler } from '../api/trainingClient';
import type {
  PendingChange,
  PortalProfile,
  SubiPermissions,
  SubiUser,
  TrainingUser,
} from '../api/types';

const PORTAL_TOKEN_KEY = 'portal-auth-token-v2';

function loadPortalToken(): string | null {
  try {
    return localStorage.getItem(PORTAL_TOKEN_KEY);
  } catch {
    return null;
  }
}

function savePortalToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(PORTAL_TOKEN_KEY, token);
    else localStorage.removeItem(PORTAL_TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

function deriveSubiUser(profile: PortalProfile): SubiUser {
  const perms = new Set(profile.permissions);
  let compatRole = 'viewer';
  if (perms.has('project.edit.all') && perms.has('org.manage')) {
    compatRole = 'schedule_manager';
  } else if (perms.has('project.edit.all')) {
    compatRole = 'admin';
  } else if (perms.has('org.rbac.config')) {
    compatRole = 'system_maintainer';
  } else if (perms.has('project.create') || perms.has('doc.public.write')) {
    compatRole = 'editor';
  }

  return {
    id: 0,
    employee_id: profile.employee_id,
    full_name: profile.full_name,
    role: compatRole,
    department: profile.departments.map((d) => d.name).join('、'),
    phone: profile.phone,
    job_title: profile.positions.map((p) => p.name).join('、'),
    is_active: profile.is_active,
    must_change_password: profile.must_change_password,
  };
}

function deriveTrainingUser(profile: PortalProfile): TrainingUser {
  const tc = profile.training_capabilities;
  let compatRole = '普通人员';
  if (tc.is_admin || tc.can_manage_authorizations || tc.can_manage_instruments) {
    compatRole = '管理员';
  } else if (tc.can_manage_subjects) {
    compatRole = '培训负责人';
  } else if (tc.can_manage_training_records) {
    compatRole = '培训考核编辑员';
  } else if (tc.scope === 'all' || tc.scope === 'dept') {
    compatRole = '培训考核查询员';
  }

  return {
    id: 0,
    employee_id: profile.employee_id,
    name: profile.full_name,
    role: compatRole,
    department: profile.departments.map((d) => d.name).join('、'),
    employment_status: profile.employment_status,
    personnel_type: profile.is_in_department ? '本科室人员' : '外部人员',
    can_login: true,
  };
}

function buildFallbackPermissions(profile: PortalProfile): SubiPermissions {
  const perms = new Set(profile.permissions);
  return {
    role: deriveSubiUser(profile).role,
    job_title: profile.positions.map((p) => p.name).join('、'),
    is_project_lead: perms.has('project.create') || perms.has('project.edit.own'),
    lead_project_ids: [],
    member_project_ids: [],
    has_full_business_access: perms.has('project.edit.all'),
    can_manage_users: perms.has('org.manage'),
    can_upload: perms.has('doc.public.write') || perms.has('project.edit.all'),
    pending_notifications_count: 0,
  };
}

interface AuthState {
  initializing: boolean;
  portalToken: string | null;
  portalProfile: PortalProfile | null;
  visibleModules: string[];
  portalPermissions: string[];

  // Compatibility aliases so existing business modules seamlessly reuse the unified Portal JWT
  subiToken: string | null;
  subiUser: SubiUser | null;
  permissions: SubiPermissions | null;
  pendingChanges: PendingChange[];

  trainingToken: string | null;
  trainingUser: TrainingUser | null;
  trainingNotice: string | null;
  sessionNotice: string | null;

  hasPerm: (perm: string) => boolean;
  hasModule: (moduleCode: string) => boolean;
  bootstrap: () => Promise<void>;
  loginPortalAccount: (employeeId: string, password: string) => Promise<void>;
  loginBoth: (employeeId: string, password: string) => Promise<void>;
  changePassword: (oldPassword: string, newPassword: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
  dismissPendingChanges: () => Promise<void>;
  logoutAll: () => void;
}

async function hydrateBusinessState(token: string, profile: PortalProfile) {
  if (profile.must_change_password) {
    return {
      permissions: buildFallbackPermissions(profile),
      pendingChanges: [] as PendingChange[],
    };
  }
  const [perms, changes] = await Promise.all([
    getSubiPermissions(token).catch(() => buildFallbackPermissions(profile)),
    getPendingChanges(token).catch(() => []),
  ]);
  return { permissions: perms, pendingChanges: changes };
}

export const useAuthStore = create<AuthState>((set, get) => ({
  initializing: true,
  portalToken: null,
  portalProfile: null,
  visibleModules: [],
  portalPermissions: [],

  subiToken: null,
  subiUser: null,
  permissions: null,
  pendingChanges: [],

  trainingToken: null,
  trainingUser: null,
  trainingNotice: null,
  sessionNotice: null,

  hasPerm: (perm: string) => get().portalPermissions.includes(perm),
  hasModule: (moduleCode: string) => get().visibleModules.includes(moduleCode),

  bootstrap: async () => {
    const saved = loadPortalToken();
    // Clear any legacy cloud token if portal token isn't present so users cleanly switch to Portal Auth
    if (!saved) {
      if (loadCloudAuth()) clearCloudAuth();
      set({ initializing: false });
      return;
    }

    try {
      const profile = await getPortalMe(saved);
      saveCloudAuth({ accessToken: saved, employeeId: profile.employee_id });
      const { permissions, pendingChanges } = await hydrateBusinessState(saved, profile);
      set({
        initializing: false,
        portalToken: saved,
        portalProfile: profile,
        visibleModules: profile.visible_modules,
        portalPermissions: profile.permissions,
        subiToken: saved,
        subiUser: deriveSubiUser(profile),
        permissions,
        pendingChanges,
        trainingToken: saved,
        trainingUser: deriveTrainingUser(profile),
        trainingNotice: null,
        sessionNotice: null,
      });
    } catch {
      savePortalToken(null);
      clearCloudAuth();
      set({
        initializing: false,
        portalToken: null,
        portalProfile: null,
        visibleModules: [],
        portalPermissions: [],
        subiToken: null,
        subiUser: null,
        permissions: null,
        pendingChanges: [],
        trainingToken: null,
        trainingUser: null,
      });
    }
  },

  loginPortalAccount: async (employeeId: string, password: string) => {
    const res = await loginPortal(employeeId, password);
    const token = res.access_token;
    const profile = res.profile;
    savePortalToken(token);
    saveCloudAuth({ accessToken: token, employeeId: profile.employee_id });

    const { permissions, pendingChanges } = await hydrateBusinessState(token, profile);
    set({
      portalToken: token,
      portalProfile: profile,
      visibleModules: profile.visible_modules,
      portalPermissions: profile.permissions,
      subiToken: token,
      subiUser: deriveSubiUser(profile),
      permissions,
      pendingChanges,
      trainingToken: token,
      trainingUser: deriveTrainingUser(profile),
      trainingNotice: null,
      sessionNotice: null,
    });
  },

  loginBoth: async (employeeId: string, password: string) => {
    await get().loginPortalAccount(employeeId, password);
  },

  changePassword: async (oldPassword: string, newPassword: string) => {
    const token = get().portalToken;
    if (!token) throw new Error('请先登录一体化平台');
    const res = await changePortalPassword(token, oldPassword, newPassword);
    const newToken = res.access_token;
    const profile = res.profile;
    savePortalToken(newToken);
    saveCloudAuth({ accessToken: newToken, employeeId: profile.employee_id });
    const { permissions, pendingChanges } = await hydrateBusinessState(newToken, profile);
    set({
      portalToken: newToken,
      portalProfile: profile,
      visibleModules: profile.visible_modules,
      portalPermissions: profile.permissions,
      subiToken: newToken,
      subiUser: deriveSubiUser(profile),
      permissions,
      pendingChanges,
      trainingToken: newToken,
      trainingUser: deriveTrainingUser(profile),
      trainingNotice: null,
      sessionNotice: null,
    });
  },

  refreshProfile: async () => {
    const token = get().portalToken;
    if (!token) return;
    const profile = await getPortalMe(token);
    const { permissions, pendingChanges } = await hydrateBusinessState(token, profile);
    set({
      portalProfile: profile,
      visibleModules: profile.visible_modules,
      portalPermissions: profile.permissions,
      subiUser: deriveSubiUser(profile),
      permissions,
      pendingChanges,
      trainingUser: deriveTrainingUser(profile),
    });
  },

  dismissPendingChanges: async () => {
    const token = get().portalToken;
    if (!token) return;
    await markAllNotificationsRead(token);
    set({ pendingChanges: [] });
  },

  logoutAll: () => {
    savePortalToken(null);
    clearCloudAuth();
    set({
      portalToken: null,
      portalProfile: null,
      visibleModules: [],
      portalPermissions: [],
      subiToken: null,
      subiUser: null,
      permissions: null,
      pendingChanges: [],
      trainingToken: null,
      trainingUser: null,
      trainingNotice: null,
      sessionNotice: null,
    });
  },
}));

function handleUnifiedUnauthorized(notice: string) {
  const state = useAuthStore.getState();
  if (!state.portalToken && state.initializing) return;
  savePortalToken(null);
  clearCloudAuth();
  useAuthStore.setState({
    portalToken: null,
    portalProfile: null,
    visibleModules: [],
    portalPermissions: [],
    subiToken: null,
    subiUser: null,
    permissions: null,
    pendingChanges: [],
    trainingToken: null,
    trainingUser: null,
    sessionNotice: notice,
  });
}

registerSubiUnauthorizedHandler(() => {
  handleUnifiedUnauthorized('当前一体化平台登录凭证已过期或被停用，请重新登录。');
});

registerTrainingUnauthorizedHandler(() => {
  handleUnifiedUnauthorized('当前一体化平台登录凭证已失效，请重新登录。');
});
