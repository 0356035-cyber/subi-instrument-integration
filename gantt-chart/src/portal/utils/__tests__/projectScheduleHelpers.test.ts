import { describe, expect, it } from 'vitest';
import type { ProjectTestStage, ProjectVisitNode } from '../../api/types';
import {
  computeVisitDate,
  formatAssignmentPerson,
  formatDayOffset,
  formatStaffLabel,
  getStageNameFieldMeta,
  summarizeVisitCoverage,
  validateVisitNodeDrafts,
} from '../projectScheduleHelpers';

describe('projectScheduleHelpers', () => {
  it('computes ISO visit dates from baseline date and day offsets', () => {
    expect(computeVisitDate('2026-08-01', 0)).toBe('2026-08-01');
    expect(computeVisitDate('2026-08-01', 28)).toBe('2026-08-29');
    expect(computeVisitDate('2026-08-01', -3)).toBe('2026-07-29');
    expect(computeVisitDate('', 7)).toBeNull();
    expect(computeVisitDate('2026-02-30', 0)).toBeNull();
  });

  it('formats day offsets clearly', () => {
    expect(formatDayOffset(0)).toBe('D0（基线）');
    expect(formatDayOffset(14)).toBe('+14 天');
    expect(formatDayOffset(-1)).toBe('-1 天');
  });

  it('validates visit node drafts and normalizes sort order', () => {
    expect(validateVisitNodeDrafts([])).toEqual({
      ok: false,
      error: '至少需要配置一个访视节点',
    });

    const dup = validateVisitNodeDrafts([
      { key: '1', node_code: 'V0', name: '基线', day_offset: 0, notes: '' },
      { key: '2', node_code: ' V0 ', name: '重复', day_offset: 7, notes: '' },
    ]);
    expect(dup.ok).toBe(false);

    const invalidOffset = validateVisitNodeDrafts([
      { key: '1', node_code: 'V0', name: '基线', day_offset: 1.5, notes: '' },
    ]);
    expect(invalidOffset.ok).toBe(false);

    const valid = validateVisitNodeDrafts([
      { key: 'a', node_code: ' V0 ', name: ' 基线访视 ', day_offset: 0, notes: ' 首次 ' },
      { key: 'b', node_code: 'V1', name: '第7天回访', day_offset: 7, notes: '' },
    ]);
    expect(valid).toEqual({
      ok: true,
      nodes: [
        { node_code: 'V0', name: '基线访视', day_offset: 0, sort_order: 0, notes: '首次' },
        { node_code: 'V1', name: '第7天回访', day_offset: 7, sort_order: 1, notes: '' },
      ],
    });
  });

  it('matches custom stage name rules and staff formatting', () => {
    expect(getStageNameFieldMeta('其他').label).toBe('自定义测试环节名称');
    expect(getStageNameFieldMeta('仪器检测').label).toBe('环节名称');

    expect(
      formatStaffLabel({
        employee_id: '3267',
        full_name: '王建玟',
        department: '临床研究部',
        job_title: '系统维护',
      })
    ).toBe('王建玟（3267） · 临床研究部 · 系统维护');

    expect(formatAssignmentPerson('3223', '江文才')).toBe('江文才（3223）');
    expect(formatAssignmentPerson('3223', '')).toBe('3223');
  });

  it('summarizes visit coverage and detects uncovered and orphaned visit codes', () => {
    const nodes: ProjectVisitNode[] = [
      { id: 1, node_code: 'V0', name: '基线', day_offset: 0, sort_order: 0 },
      { id: 2, node_code: 'V1', name: '第7天', day_offset: 7, sort_order: 1 },
      { id: 3, node_code: 'V2', name: '第28天', day_offset: 28, sort_order: 2 },
    ];
    const stages: ProjectTestStage[] = [
      {
        id: 10,
        project_id: 1,
        stage_type: '仪器检测',
        name: 'TEWL测试',
        responsible_employee_id: '3267',
        responsible_full_name: '王建玟',
        visit_node_codes: ['V0', 'V1', 'V9'],
        created_by: '3267',
      },
    ];

    const summary = summarizeVisitCoverage(nodes, stages);
    expect(summary.byCode.V0).toHaveLength(1);
    expect(summary.byCode.V1).toHaveLength(1);
    expect(summary.byCode.V2).toHaveLength(0);
    expect(summary.uncoveredNodes.map((n) => n.node_code)).toEqual(['V2']);
    expect(summary.orphanedRefs).toEqual([
      { stageId: 10, stageName: 'TEWL测试', code: 'V9' },
    ]);
  });
});
