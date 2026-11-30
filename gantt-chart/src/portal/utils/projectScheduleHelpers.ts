import dayjs from 'dayjs';
import type {
  ProjectOwnerCandidate,
  ProjectTestStage,
  ProjectVisitNode,
  ProjectVisitNodeInput,
} from '../api/types';
import type { PillTone } from '../components/StatusPill';

export interface VisitNodeDraft {
  key: string;
  node_code: string;
  name: string;
  day_offset: number | null;
  notes: string;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * 根据基线日期与相对偏移天数推算访视日期（YYYY-MM-DD）。
 */
export function computeVisitDate(
  baselineDate?: string | null,
  dayOffset = 0
): string | null {
  const raw = (baselineDate || '').trim();
  if (!ISO_DATE_RE.test(raw)) return null;
  const parsed = dayjs(raw);
  if (!parsed.isValid() || parsed.format('YYYY-MM-DD') !== raw) return null;
  if (!Number.isFinite(dayOffset)) return null;
  return parsed.add(Math.trunc(dayOffset), 'day').format('YYYY-MM-DD');
}

export function formatDayOffset(dayOffset: number): string {
  if (dayOffset === 0) return 'D0（基线）';
  if (dayOffset > 0) return `+${dayOffset} 天`;
  return `${dayOffset} 天`;
}

export function validateVisitNodeDrafts(
  drafts: VisitNodeDraft[]
): { ok: true; nodes: ProjectVisitNodeInput[] } | { ok: false; error: string } {
  if (!drafts.length) {
    return { ok: false, error: '至少需要配置一个访视节点' };
  }
  const seenCodes = new Set<string>();
  const normalized: ProjectVisitNodeInput[] = [];

  for (let i = 0; i < drafts.length; i += 1) {
    const row = drafts[i];
    const rowNo = i + 1;
    const code = (row.node_code || '').trim();
    const name = (row.name || '').trim();
    const offset = row.day_offset;

    if (!code) {
      return { ok: false, error: `第 ${rowNo} 行缺少节点代号（如 V0、V1）` };
    }
    if (!name) {
      return { ok: false, error: `第 ${rowNo} 行（${code}）缺少节点名称` };
    }
    if (offset === null || offset === undefined || !Number.isInteger(offset)) {
      return { ok: false, error: `第 ${rowNo} 行（${code}）的相对基线天数必须为整数` };
    }
    if (seenCodes.has(code)) {
      return { ok: false, error: `节点代号「${code}」重复，请保持每个访视节点代号唯一` };
    }
    seenCodes.add(code);
    normalized.push({
      node_code: code,
      name,
      day_offset: offset,
      sort_order: i,
      notes: (row.notes || '').trim(),
    });
  }

  return { ok: true, nodes: normalized };
}

export function getStageNameFieldMeta(stageType: string): {
  label: string;
  placeholder: string;
} {
  if (stageType === '其他') {
    return {
      label: '自定义测试环节名称',
      placeholder: '请输入自定义测试环节名称',
    };
  }
  return {
    label: '环节名称',
    placeholder: '例如：第 4 周皮肤临床评估 / TEWL 水分测试',
  };
}

export function formatStaffLabel(staff: ProjectOwnerCandidate): string {
  const details = [staff.department, staff.job_title].filter(Boolean).join(' · ');
  const suffix = details ? ` · ${details}` : '';
  return `${staff.full_name || '未命名'}（${staff.employee_id}）${suffix}`;
}

export function formatAssignmentPerson(
  employeeId?: string | null,
  fullName?: string | null
): string {
  const emp = (employeeId || '').trim() || '未填写工号';
  const name = (fullName || '').trim();
  return name ? `${name}（${emp}）` : emp;
}

export interface VisitCoverageSummary {
  byCode: Record<string, ProjectTestStage[]>;
  uncoveredNodes: ProjectVisitNode[];
  orphanedRefs: Array<{ stageId: number; stageName: string; code: string }>;
}

export function summarizeVisitCoverage(
  visitNodes: ProjectVisitNode[],
  stages: ProjectTestStage[]
): VisitCoverageSummary {
  const byCode: Record<string, ProjectTestStage[]> = {};
  const validCodes = new Set<string>();

  for (const node of visitNodes) {
    validCodes.add(node.node_code);
    byCode[node.node_code] = [];
  }

  const orphanedRefs: VisitCoverageSummary['orphanedRefs'] = [];
  for (const stage of stages) {
    for (const code of stage.visit_node_codes || []) {
      if (validCodes.has(code)) {
        byCode[code].push(stage);
      } else {
        orphanedRefs.push({
          stageId: stage.id,
          stageName: stage.name,
          code,
        });
      }
    }
  }

  const uncoveredNodes = visitNodes.filter(
    (node) => (byCode[node.node_code] || []).length === 0
  );

  return { byCode, uncoveredNodes, orphanedRefs };
}

export function stageTypeTone(stageType?: string | null): PillTone {
  switch (stageType) {
    case '临床评估':
      return 'blue';
    case '仪器检测':
      return 'teal';
    case '乳酸试验':
      return 'amber';
    case '自评问卷':
    case '筛选问卷':
      return 'purple';
    case '产品使用':
    case '知情同意':
      return 'green';
    default:
      return 'gray';
  }
}
