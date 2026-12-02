import type {
  AssessmentRecordLite,
  PortalProfile,
  TrainingAuthorization,
  TrainingInstrument,
  TrainingRecordItem,
  TrainingUser,
} from '../api/types';

export interface TrainingCapabilities {
  scope?: 'all' | 'dept' | 'self' | string;
  isAdmin: boolean;
  canManageUsers: boolean;
  canManageInstruments: boolean;
  canManageSubjects: boolean;
  canManageTrainingRecords: boolean;
  canManageAssessments: boolean;
  canManageAuthorizations: boolean;
  canViewMaintenance: boolean;
  canViewStatistics: boolean;
  canViewExpiring: boolean;
  canImportAndLogs: boolean;
}

export function getTrainingCapabilitiesFromPortal(
  profile: PortalProfile | null | undefined
): TrainingCapabilities {
  const tc = profile?.training_capabilities;
  if (!tc) {
    return {
      scope: 'self',
      isAdmin: false,
      canManageUsers: false,
      canManageInstruments: false,
      canManageSubjects: false,
      canManageTrainingRecords: false,
      canManageAssessments: false,
      canManageAuthorizations: false,
      canViewMaintenance: false,
      canViewStatistics: false,
      canViewExpiring: false,
      canImportAndLogs: false,
    };
  }
  return {
    scope: tc.scope,
    isAdmin: tc.is_admin,
    canManageUsers: tc.can_manage_users,
    canManageInstruments: tc.can_manage_instruments,
    canManageSubjects: tc.can_manage_subjects,
    canManageTrainingRecords: tc.can_manage_training_records,
    canManageAssessments: tc.can_manage_assessments,
    canManageAuthorizations: tc.can_manage_authorizations,
    canViewMaintenance: tc.can_view_maintenance,
    canViewStatistics: tc.can_view_statistics,
    canViewExpiring: tc.can_view_expiring,
    canImportAndLogs: tc.can_import_and_logs || tc.can_view_audit_logs,
  };
}

export function getTrainingCapabilities(user: TrainingUser | null): TrainingCapabilities {
  const role = (user?.role || '').trim();
  const isAdmin = role === '管理员';
  const isTrainer = role === '培训负责人';
  const isEditor = role === '培训考核编辑员';
  const isViewer = role === '培训考核查询员';

  return {
    isAdmin,
    canManageUsers: isAdmin,
    canManageInstruments: isAdmin,
    canManageSubjects: isAdmin || isTrainer,
    canManageTrainingRecords: isAdmin || isTrainer || isEditor,
    canManageAssessments: isAdmin || isTrainer || isEditor,
    canManageAuthorizations: isAdmin,
    canViewMaintenance: Boolean(user) && !isViewer,
    canViewStatistics: isAdmin || isTrainer || isEditor,
    canViewExpiring: isAdmin || isTrainer || isEditor,
    canImportAndLogs: isAdmin,
  };
}

export function parseUserDepartments(department?: string | null): string[] {
  if (!department) return [];
  return department
    .split(/[、,，;；]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function isValidEventNumber(value?: string | null): boolean {
  if (!value || !value.trim()) return true;
  return /^\d{4}-\d{2,3}$/.test(value.trim());
}

export interface TrainingSessionGroup {
  sessionKey: string;
  trainingDate: string;
  targetType: 'instrument' | 'subject';
  targetId: number | null;
  targetName: string;
  categoryName?: string | null;
  trainer: string;
  originalNumber?: string | null;
  content?: string | null;
  durationMinutes?: number | null;
  records: TrainingRecordItem[];
}

export function groupTrainingRecordsBySession(
  records: TrainingRecordItem[]
): TrainingSessionGroup[] {
  const map = new Map<string, TrainingSessionGroup>();
  for (const r of records) {
    const targetType = r.instrument_id ? 'instrument' : 'subject';
    const targetId = r.instrument_id ?? r.subject_id ?? null;
    const targetName = r.instrument_name || r.subject_name || '未指定对象';
    const key = [
      r.training_date,
      targetType,
      targetId ?? 'none',
      r.trainer || '',
      r.original_training_number || '',
    ].join('|');

    const existing = map.get(key);
    if (existing) {
      existing.records.push(r);
    } else {
      map.set(key, {
        sessionKey: key,
        trainingDate: r.training_date,
        targetType,
        targetId,
        targetName,
        categoryName: r.category_name,
        trainer: r.trainer,
        originalNumber: r.original_training_number,
        content: r.content,
        durationMinutes: r.duration_minutes,
        records: [r],
      });
    }
  }
  return Array.from(map.values()).sort((a, b) =>
    b.trainingDate.localeCompare(a.trainingDate)
  );
}

export interface AssessmentSessionGroup {
  sessionKey: string;
  assessmentDate: string;
  targetType: 'instrument' | 'subject';
  targetId: number | null;
  targetName: string;
  categoryName?: string | null;
  assessor: string;
  originalNumber?: string | null;
  passedCount: number;
  failedCount: number;
  records: AssessmentRecordLite[];
}

export function groupAssessmentRecordsBySession(
  records: AssessmentRecordLite[]
): AssessmentSessionGroup[] {
  const map = new Map<string, AssessmentSessionGroup>();
  for (const r of records) {
    const targetType = r.instrument_id ? 'instrument' : 'subject';
    const targetId = r.instrument_id ?? r.subject_id ?? null;
    const targetName = r.instrument_name || r.subject_name || '未指定对象';
    const key = [
      r.assessment_date,
      targetType,
      targetId ?? 'none',
      r.assessor || '',
      r.original_assessment_number || '',
    ].join('|');

    const isPass = r.result === '通过';
    const existing = map.get(key);
    if (existing) {
      existing.records.push(r);
      if (isPass) existing.passedCount += 1;
      else existing.failedCount += 1;
    } else {
      map.set(key, {
        sessionKey: key,
        assessmentDate: r.assessment_date,
        targetType,
        targetId,
        targetName,
        categoryName: r.category_name,
        assessor: r.assessor,
        originalNumber: r.original_assessment_number,
        passedCount: isPass ? 1 : 0,
        failedCount: isPass ? 0 : 1,
        records: [r],
      });
    }
  }
  return Array.from(map.values()).sort((a, b) =>
    b.assessmentDate.localeCompare(a.assessmentDate)
  );
}

export interface DepartmentStatRow {
  department: string;
  staffCount: number;
  trainingCount: number;
  assessmentCount: number;
  passRate: number | null;
  activeAuthCount: number;
}

export interface InstrumentStatRow {
  instrumentId: number;
  instrumentName: string;
  assetCode: string;
  status: string;
  trainingCount: number;
  assessmentCount: number;
  passedCount: number;
  passRate: number | null;
  activeAuthUsers: number;
}

export interface TrainingStatisticsSummary {
  totalTrainings: number;
  uniqueTrainedUsers: number;
  totalAssessments: number;
  passedAssessments: number;
  passRate: number | null;
  activeAuthCount: number;
  expiring30Count: number;
  expiredAuthCount: number;
  byDepartment: DepartmentStatRow[];
  byInstrument: InstrumentStatRow[];
}

export function computeTrainingStatistics(params: {
  users: TrainingUser[];
  instruments: TrainingInstrument[];
  trainingRecords: TrainingRecordItem[];
  assessments: AssessmentRecordLite[];
  authorizations: TrainingAuthorization[];
  dateFrom?: string | null;
  dateTo?: string | null;
  department?: string | null;
  instrumentId?: number | null;
}): TrainingStatisticsSummary {
  const {
    users,
    instruments,
    trainingRecords,
    assessments,
    authorizations,
    dateFrom,
    dateTo,
    department,
    instrumentId,
  } = params;

  const userMap = new Map<number, TrainingUser>();
  for (const u of users) userMap.set(u.id, u);

  const matchDept = (userId: number): boolean => {
    if (!department) return true;
    const u = userMap.get(userId);
    if (!u) return false;
    return parseUserDepartments(u.department).includes(department);
  };

  const matchDate = (d?: string | null): boolean => {
    if (!d) return !dateFrom && !dateTo;
    if (dateFrom && d < dateFrom) return false;
    if (dateTo && d > dateTo) return false;
    return true;
  };

  const filteredTrainings = trainingRecords.filter(
    (r) =>
      matchDate(r.training_date) &&
      matchDept(r.user_id) &&
      (!instrumentId || r.instrument_id === instrumentId)
  );

  const filteredAssessments = assessments.filter(
    (r) =>
      matchDate(r.assessment_date) &&
      matchDept(r.user_id) &&
      (!instrumentId || r.instrument_id === instrumentId)
  );

  const filteredAuths = authorizations.filter(
    (a) =>
      matchDept(a.user_id) && (!instrumentId || a.instrument_id === instrumentId)
  );

  const activeAuths = filteredAuths.filter((a) => a.is_effective);
  const expiring30Count = activeAuths.filter(
    (a) => a.days_until_expiry != null && a.days_until_expiry >= 0 && a.days_until_expiry <= 30
  ).length;
  const expiredAuthCount = filteredAuths.filter(
    (a) => a.lifecycle_status === 'expired' || (a.is_authorized && a.is_expired)
  ).length;

  const passedAssessments = filteredAssessments.filter((a) => a.result === '通过').length;
  const passRate =
    filteredAssessments.length > 0
      ? Number(((passedAssessments / filteredAssessments.length) * 100).toFixed(1))
      : null;

  // Department breakdown
  const deptSet = new Set<string>();
  for (const u of users) {
    const depts = parseUserDepartments(u.department);
    if (depts.length === 0) deptSet.add('未分部门');
    else depts.forEach((d) => deptSet.add(d));
  }
  const byDepartment: DepartmentStatRow[] = Array.from(deptSet)
    .filter((d) => !department || d === department)
    .map((dept) => {
      const deptUserIds = new Set(
        users
          .filter((u) => {
            const depts = parseUserDepartments(u.department);
            return dept === '未分部门' ? depts.length === 0 : depts.includes(dept);
          })
          .map((u) => u.id)
      );
      const tCount = filteredTrainings.filter((r) => deptUserIds.has(r.user_id)).length;
      const aList = filteredAssessments.filter((r) => deptUserIds.has(r.user_id));
      const aPass = aList.filter((r) => r.result === '通过').length;
      const authCount = activeAuths.filter((a) => deptUserIds.has(a.user_id)).length;
      return {
        department: dept,
        staffCount: deptUserIds.size,
        trainingCount: tCount,
        assessmentCount: aList.length,
        passRate:
          aList.length > 0 ? Number(((aPass / aList.length) * 100).toFixed(1)) : null,
        activeAuthCount: authCount,
      };
    })
    .sort((a, b) => b.activeAuthCount - a.activeAuthCount || b.trainingCount - a.trainingCount);

  // Instrument breakdown
  const byInstrument: InstrumentStatRow[] = instruments
    .filter((inst) => !instrumentId || inst.id === instrumentId)
    .map((inst) => {
      const tCount = filteredTrainings.filter((r) => r.instrument_id === inst.id).length;
      const aList = filteredAssessments.filter((r) => r.instrument_id === inst.id);
      const aPass = aList.filter((r) => r.result === '通过').length;
      const authUsers = new Set(
        activeAuths.filter((a) => a.instrument_id === inst.id).map((a) => a.user_id)
      ).size;
      return {
        instrumentId: inst.id,
        instrumentName: inst.name,
        assetCode: inst.asset_code || '—',
        status: inst.status || '正常',
        trainingCount: tCount,
        assessmentCount: aList.length,
        passedCount: aPass,
        passRate:
          aList.length > 0 ? Number(((aPass / aList.length) * 100).toFixed(1)) : null,
        activeAuthUsers: authUsers,
      };
    })
    .sort((a, b) => b.activeAuthUsers - a.activeAuthUsers || b.trainingCount - a.trainingCount);

  return {
    totalTrainings: filteredTrainings.length,
    uniqueTrainedUsers: new Set(filteredTrainings.map((r) => r.user_id)).size,
    totalAssessments: filteredAssessments.length,
    passedAssessments,
    passRate,
    activeAuthCount: activeAuths.length,
    expiring30Count,
    expiredAuthCount,
    byDepartment,
    byInstrument,
  };
}

export function buildCsvText(
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>
): string {
  const escapeCell = (val: string | number | boolean | null | undefined): string => {
    const s = val === null || val === undefined ? '' : String(val);
    if (/[",\r\n]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  return [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ].join('\r\n');
}

export function downloadCsvFile(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>
): void {
  const csv = '\uFEFF' + buildCsvText(headers, rows);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
