import { create } from 'zustand';
import { clearCloudAuth, loadCloudAuth, saveCloudAuth } from '../../utils/ganttCloud';
import {
  getPendingChanges,
  getSubiMe,
  getSubiPermissions,
  loginSubi,
  markAllNotificationsRead,
  registerSubiUnauthorizedHandler,
} from '../api/subiClient';
import {
  getTrainingMe,
  loginTraining,
  registerTrainingUnauthorizedHandler,
} from '../api/trainingClient';
import type {
  PendingChange,
  SubiPermissions,
  SubiUser,
  TrainingUser,
} from '../api/types';

const TRAINING_AUTH_KEY = 'clinical-training-auth-v1';

function loadTrainingToken(): string | null {
  try {
    return localStorage.getItem(TRAINING_AUTH_KEY);
  } catch {
    return null;
  }
}

function saveTrainingToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TRAINING_AUTH_KEY, token);
    else localStorage.removeItem(TRAINING_AUTH_KEY);
  } catch {
    /* ignore */
  }
}

interface AuthState {
  initializing: boolean;
  subiToken: string | null;
  subiUser: SubiUser | null;
  permissions: SubiPermissions | null;
  pendingChanges: PendingChange[];

  trainingToken: string | null;
  trainingUser: TrainingUser | null;
  trainingNotice: string | null;
  sessionNotice: string | null;

  bootstrap: () => Promise<void>;
  loginBoth: (employeeId: string, password: string) => Promise<void>;
  loginTrainingOnly: (employeeId: string, password: string) => Promise<void>;
  dismissPendingChanges: () => Promise<void>;
  logoutAll: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  initializing: true,
  subiToken: null,
  subiUser: null,
  permissions: null,
  pendingChanges: [],

  trainingToken: null,
  trainingUser: null,
  trainingNotice: null,
  sessionNotice: null,

  bootstrap: async () => {
    const cloud = loadCloudAuth();
    const savedTraining = loadTrainingToken();

    let subiToken: string | null = cloud?.accessToken ?? null;
    let subiUser: SubiUser | null = null;
    let permissions: SubiPermissions | null = null;
    let pendingChanges: PendingChange[] = [];

    if (subiToken) {
      try {
        const [me, perms, changes] = await Promise.all([
          getSubiMe(subiToken),
          getSubiPermissions(subiToken).catch(() => null),
          getPendingChanges(subiToken).catch(() => []),
        ]);
        subiUser = me;
        permissions = perms;
        pendingChanges = changes;
      } catch {
        clearCloudAuth();
        subiToken = null;
      }
    }

    let trainingToken: string | null = savedTraining;
    let trainingUser: TrainingUser | null = null;
    if (trainingToken) {
      try {
        trainingUser = await getTrainingMe(trainingToken);
      } catch {
        saveTrainingToken(null);
        trainingToken = null;
      }
    }

    set({
      initializing: false,
      subiToken,
      subiUser,
      permissions,
      pendingChanges,
      trainingToken,
      trainingUser,
    });
  },

  loginBoth: async (employeeId: string, password: string) => {
    const token = await loginSubi(employeeId, password);
    saveCloudAuth({ accessToken: token, employeeId: employeeId.trim() });

    const [me, perms, changes] = await Promise.all([
      getSubiMe(token),
      getSubiPermissions(token).catch(() => null),
      getPendingChanges(token).catch(() => []),
    ]);

    // 静默尝试使用相同工号密码建立培训系统会话（失败不阻断主登录）
    let trainingToken: string | null = null;
    let trainingUser: TrainingUser | null = null;
    let trainingNotice: string | null = null;
    try {
      const tr = await loginTraining(employeeId, password);
      trainingToken = tr.access_token;
      trainingUser = tr.user;
      saveTrainingToken(trainingToken);
    } catch (err) {
      saveTrainingToken(null);
      trainingNotice =
        err instanceof Error
          ? err.message
          : '培训系统未自动连通，可在培训中心内单独登录';
    }

    set({
      subiToken: token,
      subiUser: me,
      permissions: perms,
      pendingChanges: changes,
      trainingToken,
      trainingUser,
      trainingNotice,
      sessionNotice: null,
    });
  },

  loginTrainingOnly: async (employeeId: string, password: string) => {
    const tr = await loginTraining(employeeId, password);
    saveTrainingToken(tr.access_token);
    set({
      trainingToken: tr.access_token,
      trainingUser: tr.user,
      trainingNotice: null,
    });
  },

  dismissPendingChanges: async () => {
    const token = get().subiToken;
    if (!token) return;
    await markAllNotificationsRead(token);
    set({ pendingChanges: [] });
  },

  logoutAll: () => {
    clearCloudAuth();
    saveTrainingToken(null);
    set({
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

// 全局 401 令牌过期保护：任何接口返回 401 时自动清理失效凭证并提示重新登录
registerSubiUnauthorizedHandler(() => {
  const state = useAuthStore.getState();
  if (!state.subiToken && state.initializing) return;
  clearCloudAuth();
  useAuthStore.setState({
    subiToken: null,
    subiUser: null,
    permissions: null,
    pendingChanges: [],
    sessionNotice: '当前登录凭证已过期（超过 8 小时），请重新登录工作台。',
  });
});

registerTrainingUnauthorizedHandler(() => {
  const state = useAuthStore.getState();
  if (!state.trainingToken) return;
  saveTrainingToken(null);
  useAuthStore.setState({
    trainingToken: null,
    trainingUser: null,
    trainingNotice: '培训系统登录状态已过期，请重新验证培训账号。',
  });
});
