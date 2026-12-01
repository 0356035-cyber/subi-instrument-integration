import { describe, expect, it } from 'vitest';
import type {
  AssessmentRecordLite,
  TrainingAuthorization,
  TrainingInstrument,
  TrainingRecordItem,
  TrainingUser,
} from '../../api/types';
import {
  buildCsvText,
  computeTrainingStatistics,
  getTrainingCapabilities,
  groupAssessmentRecordsBySession,
  groupTrainingRecordsBySession,
  isValidEventNumber,
  parseUserDepartments,
} from '../trainingHelpers';

describe('trainingHelpers', () => {
  it('maps training roles to exact backend capabilities', () => {
    const adminCaps = getTrainingCapabilities({
      id: 1,
      name: '管理员A',
      role: '管理员',
    });
    expect(adminCaps.isAdmin).toBe(true);
    expect(adminCaps.canManageUsers).toBe(true);
    expect(adminCaps.canManageAuthorizations).toBe(true);
    expect(adminCaps.canImportAndLogs).toBe(true);

    const trainerCaps = getTrainingCapabilities({
      id: 2,
      name: '负责人B',
      role: '培训负责人',
    });
    expect(trainerCaps.isAdmin).toBe(false);
    expect(trainerCaps.canManageSubjects).toBe(true);
    expect(trainerCaps.canManageTrainingRecords).toBe(true);
    expect(trainerCaps.canManageUsers).toBe(false);
    expect(trainerCaps.canManageAuthorizations).toBe(false);

    const viewerCaps = getTrainingCapabilities({
      id: 3,
      name: '查询员C',
      role: '培训考核查询员',
    });
    expect(viewerCaps.canViewMaintenance).toBe(false);
    expect(viewerCaps.canManageTrainingRecords).toBe(false);
    expect(viewerCaps.canViewStatistics).toBe(false);
  });

  it('validates original event numbers and parses multi-departments', () => {
    expect(isValidEventNumber('')).toBe(true);
    expect(isValidEventNumber('2025-07')).toBe(true);
    expect(isValidEventNumber('2026-105')).toBe(true);
    expect(isValidEventNumber('2026-1')).toBe(false);
    expect(isValidEventNumber('ABC-01')).toBe(false);

    expect(parseUserDepartments('临床研究部、质管部，统计室')).toEqual([
      '临床研究部',
      '质管部',
      '统计室',
    ]);
  });

  it('groups training and assessment records into sessions', () => {
    const tRecords: TrainingRecordItem[] = [
      {
        id: 1,
        user_id: 10,
        instrument_id: 1,
        training_date: '2026-03-01',
        trainer: '王老师',
        original_training_number: '2026-01',
        instrument_name: 'VISIA-CR',
      },
      {
        id: 2,
        user_id: 11,
        instrument_id: 1,
        training_date: '2026-03-01',
        trainer: '王老师',
        original_training_number: '2026-01',
        instrument_name: 'VISIA-CR',
      },
      {
        id: 3,
        user_id: 10,
        subject_id: 5,
        training_date: '2026-03-05',
        trainer: '李老师',
        subject_name: 'GCP 法规',
      },
    ];
    const tGroups = groupTrainingRecordsBySession(tRecords);
    expect(tGroups).toHaveLength(2);
    expect(tGroups[0].trainingDate).toBe('2026-03-05');
    expect(tGroups[1].records).toHaveLength(2);

    const aRecords: AssessmentRecordLite[] = [
      {
        id: 1,
        user_id: 10,
        instrument_id: 1,
        assessment_date: '2026-03-02',
        assessor: '王老师',
        result: '通过',
        instrument_name: 'VISIA-CR',
      },
      {
        id: 2,
        user_id: 11,
        instrument_id: 1,
        assessment_date: '2026-03-02',
        assessor: '王老师',
        result: '不通过',
        instrument_name: 'VISIA-CR',
      },
    ];
    const aGroups = groupAssessmentRecordsBySession(aRecords);
    expect(aGroups).toHaveLength(1);
    expect(aGroups[0].passedCount).toBe(1);
    expect(aGroups[0].failedCount).toBe(1);
  });

  it('computes multi-dimension statistics and builds escaped CSV', () => {
    const users: TrainingUser[] = [
      { id: 1, name: '张三', department: '临床研究部', role: '普通人员' },
      { id: 2, name: '李四', department: '检测部（斑贴组）', role: '普通人员' },
    ];
    const instruments: TrainingInstrument[] = [
      { id: 10, name: 'VISIA', asset_code: 'EQ-01', status: '正常' },
    ];
    const trainings: TrainingRecordItem[] = [
      {
        id: 1,
        user_id: 1,
        instrument_id: 10,
        training_date: '2026-02-10',
        trainer: 'T1',
      },
      {
        id: 2,
        user_id: 2,
        instrument_id: 10,
        training_date: '2026-04-10',
        trainer: 'T1',
      },
    ];
    const assessments: AssessmentRecordLite[] = [
      {
        id: 1,
        user_id: 1,
        instrument_id: 10,
        assessment_date: '2026-02-11',
        assessor: 'A1',
        result: '通过',
      },
      {
        id: 2,
        user_id: 2,
        instrument_id: 10,
        assessment_date: '2026-04-11',
        assessor: 'A1',
        result: '不通过',
      },
    ];
    const auths: TrainingAuthorization[] = [
      {
        id: 1,
        user_id: 1,
        instrument_id: 10,
        is_authorized: true,
        is_expired: false,
        is_effective: true,
        days_until_expiry: 15,
        lifecycle_status: 'active',
      },
    ];

    const stats = computeTrainingStatistics({
      users,
      instruments,
      trainingRecords: trainings,
      assessments,
      authorizations: auths,
      dateFrom: '2026-01-01',
      dateTo: '2026-03-31',
    });

    expect(stats.totalTrainings).toBe(1);
    expect(stats.totalAssessments).toBe(1);
    expect(stats.passRate).toBe(100);
    expect(stats.activeAuthCount).toBe(1);
    expect(stats.expiring30Count).toBe(1);

    const csv = buildCsvText(['姓名', '备注'], [['张三', '含"引号",逗号']]);
    expect(csv).toBe('姓名,备注\r\n张三,"含""引号"",逗号"');
  });
});
