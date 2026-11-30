import type { AnalysisMeta, AnalysisTaskItem, DatasetItem } from '../api/types';
import type { PillTone } from '../components/StatusPill';

export const DATASET_TYPE_LABELS: Record<string, string> = {
  'Raw Data': '原始数据',
  'Cleaned Data': '清洗后数据',
  'Instrument Data': '仪器数据',
  'Questionnaire Data': '问卷数据',
  'Safety Data': '安全性数据',
  'Analysis Dataset': '分析数据集',
};

export const ANALYSIS_TYPE_LABELS: Record<string, string> = {
  paired_comparison: '使用前后配对比较',
  change_rate: '改变率',
  proportion: '有效率/同意率',
  demographic_summary: '受试者人口学汇总',
};

export function datasetTypeLabel(type?: string | null): string {
  if (!type) return '未分类';
  return DATASET_TYPE_LABELS[type] || type;
}

export function reviewStatusMeta(status?: string | null): {
  label: string;
  tone: PillTone;
} {
  switch (status) {
    case '待审核':
      return { label: '待审核', tone: 'amber' };
    case '已通过':
      return { label: '审核通过', tone: 'green' };
    case '已驳回':
      return { label: '审核驳回', tone: 'red' };
    default:
      return { label: '未提交审核', tone: 'gray' };
  }
}

export function taskStatusTone(status?: string | null): PillTone {
  if (status === '已执行') return 'teal';
  if (status === '已驳回') return 'red';
  return 'amber';
}

export function parseSubjectIdList(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const token of raw.trim().split(/[,;\s，；]+/)) {
    const val = token.trim();
    if (val && !seen.has(val)) {
      seen.add(val);
      out.push(val);
    }
  }
  return out;
}

export function isInstrumentSourceArchive(ds: DatasetItem): boolean {
  return ds.dataset_type === 'Instrument Data' && !ds.source_dataset_id;
}

export function classifyProjectDatasets(datasets: DatasetItem[]): {
  analysisDatasets: DatasetItem[];
  sourceArchives: DatasetItem[];
  otherDatasets: DatasetItem[];
} {
  const analysisDatasets: DatasetItem[] = [];
  const sourceArchives: DatasetItem[] = [];
  const otherDatasets: DatasetItem[] = [];

  for (const ds of datasets) {
    if (ds.dataset_type === 'Analysis Dataset') {
      analysisDatasets.push(ds);
    } else if (isInstrumentSourceArchive(ds)) {
      sourceArchives.push(ds);
    } else {
      otherDatasets.push(ds);
    }
  }

  return { analysisDatasets, sourceArchives, otherDatasets };
}

export function formatPValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '-';
  const num = Number(value);
  if (!Number.isFinite(num)) return String(value);
  return num.toFixed(3);
}

export function significanceMarker(
  pValue: number | null | undefined,
  significant?: boolean
): '***' | '**' | '*' | 'ns' {
  if (pValue === null || pValue === undefined || !Number.isFinite(pValue)) {
    return significant ? '*' : 'ns';
  }
  if (pValue < 0.001) return '***';
  if (pValue < 0.01) return '**';
  if (pValue < 0.05 || significant) return '*';
  return 'ns';
}

function visitSortTuple(visit: string): [number, number, string] {
  const norm = String(visit || '').trim().toUpperCase();
  if (norm === 'BL' || norm === 'D0' || norm === 'V0') {
    return [0, 0, norm];
  }
  const patterns: Array<[RegExp, number]> = [
    [/^(\d+(?:\.\d+)?)\s*(?:MIN|MINS|MINUTE|MINUTES)$/, 1 / 1440],
    [/^(\d+(?:\.\d+)?)\s*(?:H|HR|HRS|HOUR|HOURS)$/, 1 / 24],
    [/^(?:D|DAY)\s*(\d+(?:\.\d+)?)$/, 1],
    [/^(?:W|WK|WEEK)\s*(\d+(?:\.\d+)?)$/, 7],
    [/^(?:M|MON|MONTH)\s*(\d+(?:\.\d+)?)$/, 30],
  ];
  for (const [regex, factor] of patterns) {
    const m = norm.match(regex);
    if (m) {
      return [1, parseFloat(m[1]) * factor, norm];
    }
  }
  return [2, 0, norm];
}

export function compareVisitNames(a: string, b: string): number {
  const ta = visitSortTuple(a);
  const tb = visitSortTuple(b);
  if (ta[0] !== tb[0]) return ta[0] - tb[0];
  if (ta[1] !== tb[1]) return ta[1] - tb[1];
  return ta[2].localeCompare(tb[2]);
}

function toFiniteNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export interface PairedComparisonPoint {
  visit: string;
  n: number;
  baselineValue: number | null;
  baselineSd: number | null;
  comparisonValue: number | null;
  comparisonSd: number | null;
  diffMean: number | null;
  diffSd: number | null;
  changeRateMean: number | null;
  changeRateSd: number | null;
  pValue: number | null;
  significant: boolean;
  methodLabel: string;
  methodReason: string;
}

export interface PairedChartGroup {
  variable: string;
  dataKind: 'continuous' | 'ordinal';
  baselineVisit: string;
  points: PairedComparisonPoint[];
}

export function extractPairedChartData(task: AnalysisTaskItem): PairedChartGroup[] {
  if (task.analysis_type !== 'paired_comparison') return [];
  const result = (task.result_json || {}) as Record<string, unknown>;
  const baselineVisit = String(result.baseline_visit || task.baseline_visit || 'BL');

  const rawItems: Array<{
    variable: string;
    visit: string;
    statistics: Record<string, unknown>;
  }> = [];

  if (Array.isArray(result.items) && result.items.length > 0) {
    for (const raw of result.items) {
      if (!raw || typeof raw !== 'object') continue;
      const item = raw as Record<string, unknown>;
      const stats = item.statistics as Record<string, unknown> | undefined;
      if (!stats) continue;
      rawItems.push({
        variable: String(item.variable_column || task.variable_column || '指标'),
        visit: String(item.comparison_visit || result.comparison_visit || task.comparison_visit || '对比'),
        statistics: stats,
      });
    }
  } else if (result.statistics && typeof result.statistics === 'object') {
    rawItems.push({
      variable: String(result.variable_column || task.variable_column || '指标'),
      visit: String(result.comparison_visit || task.comparison_visit || '对比'),
      statistics: result.statistics as Record<string, unknown>,
    });
  }

  const groupMap = new Map<string, PairedChartGroup>();
  for (const entry of rawItems) {
    const stats = entry.statistics;
    const dataKind = stats.data_kind === 'ordinal' ? 'ordinal' : 'continuous';
    const desc = (stats.descriptive || {}) as Record<string, unknown>;
    const bl = (desc.baseline || {}) as Record<string, unknown>;
    const cmp = (desc.comparison || {}) as Record<string, unknown>;
    const cr = (desc.change_rate || {}) as Record<string, unknown>;

    const point: PairedComparisonPoint = {
      visit: entry.visit,
      n: toFiniteNumber(desc.n) ?? 0,
      baselineValue:
        dataKind === 'continuous'
          ? toFiniteNumber(bl.mean)
          : toFiniteNumber(bl.median),
      baselineSd: dataKind === 'continuous' ? toFiniteNumber(bl.sd) : null,
      comparisonValue:
        dataKind === 'continuous'
          ? toFiniteNumber(cmp.mean)
          : toFiniteNumber(cmp.median),
      comparisonSd: dataKind === 'continuous' ? toFiniteNumber(cmp.sd) : null,
      diffMean: toFiniteNumber(desc.diff_mean),
      diffSd: toFiniteNumber(desc.diff_sd),
      changeRateMean: toFiniteNumber(cr.mean),
      changeRateSd: toFiniteNumber(cr.sd),
      pValue: toFiniteNumber(stats.p_value),
      significant: Boolean(stats.significant),
      methodLabel: String(stats.method_label || stats.method || ''),
      methodReason: String(stats.method_reason || ''),
    };

    if (!groupMap.has(entry.variable)) {
      groupMap.set(entry.variable, {
        variable: entry.variable,
        dataKind,
        baselineVisit,
        points: [],
      });
    }
    groupMap.get(entry.variable)!.points.push(point);
  }

  const groups = Array.from(groupMap.values());
  for (const g of groups) {
    g.points.sort((a, b) => compareVisitNames(a.visit, b.visit));
  }
  return groups;
}

export interface ProportionChartDatum {
  key: string;
  variable: string;
  visit: string;
  n: number;
  success: number;
  failure: number;
  ratePct: number;
  ciLowPct: number | null;
  ciHighPct: number | null;
  nullPct: number;
  pValue: number | null;
  ruleLabel: string;
}

export function extractProportionChartData(
  task: AnalysisTaskItem
): ProportionChartDatum[] {
  if (task.analysis_type !== 'proportion') return [];
  const result = (task.result_json || {}) as Record<string, unknown>;
  const rawItems: Array<Record<string, unknown>> = [];

  if (Array.isArray(result.items) && result.items.length > 0) {
    for (const raw of result.items) {
      if (raw && typeof raw === 'object') rawItems.push(raw as Record<string, unknown>);
    }
  } else if (result.counts && typeof result.counts === 'object') {
    rawItems.push(result);
  }

  const out: ProportionChartDatum[] = [];
  rawItems.forEach((item, idx) => {
    const counts = (item.counts || {}) as Record<string, unknown>;
    const n = toFiniteNumber(counts.n) ?? 0;
    if (n <= 0) return;
    const ratePct = toFiniteNumber(item.proportion_pct) ?? 0;
    const ci = Array.isArray(item.ci_95) ? item.ci_95 : null;
    const ciLowPct = ci && ci.length >= 2 ? (toFiniteNumber(ci[0]) ?? 0) * 100 : null;
    const ciHighPct = ci && ci.length >= 2 ? (toFiniteNumber(ci[1]) ?? 0) * 100 : null;
    const nullProp = toFiniteNumber(item.null_proportion) ?? 0.5;
    const variable = String(item.variable_column || task.variable_column || `指标${idx + 1}`);
    const visit = String(item.visit || task.comparison_visit || '全部');
    const rule = String(item.success_rule || 'gte');
    const threshold = item.threshold ?? 4;
    const ruleSymbol = rule === 'gt' ? '>' : rule === 'eq' ? '=' : '≥';
    out.push({
      key: `${visit}::${variable}::${idx}`,
      variable,
      visit,
      n,
      success: toFiniteNumber(counts.success) ?? 0,
      failure: toFiniteNumber(counts.failure) ?? 0,
      ratePct,
      ciLowPct,
      ciHighPct,
      nullPct: nullProp * 100,
      pValue: toFiniteNumber(item.p_value),
      ruleLabel: `${ruleSymbol} ${threshold}`,
    });
  });

  return out;
}

export interface AutoPairedSummaryRow {
  key: string;
  taskId: number;
  datasetName: string;
  variable: string;
  baselineVisit: string;
  comparisonVisit: string;
  n: string | number;
  baselineStats: string;
  comparisonStats: string;
  diffDisplay: string;
  changeRateDisplay: string;
  method: string;
  pValue: string;
  significant: string;
  reviewStatus: string;
}

export function buildAutoPairedSummaryRows(
  tasks: AnalysisTaskItem[],
  confirmedDatasets: AnalysisMeta['confirmed_datasets']
): AutoPairedSummaryRow[] {
  const dsNameById = new Map(confirmedDatasets.map((d) => [d.id, d.name]));
  const dsOrderById = new Map(confirmedDatasets.map((d, idx) => [d.id, idx]));
  const paramOrder = new Map<string, number>();
  for (const d of confirmedDatasets) {
    (d.variable_columns || []).forEach((col, idx) => {
      paramOrder.set(`${d.id}::${col}`, idx);
    });
  }

  const entries: Array<{
    row: AutoPairedSummaryRow;
    dsOrder: number;
    pOrder: number;
    visit: string;
  }> = [];

  for (const task of tasks) {
    const params = task.parameters_json || {};
    if (params.execution_mode !== 'automatic' || task.status !== '已执行') continue;
    const table = (task.result_json?.table || {}) as {
      columns?: string[];
      rows?: unknown[][];
    };
    const columns = table.columns || [];
    const visitInTable = columns[1] === '对比访视';

    (table.rows || []).forEach((rawRow, rowIdx) => {
      if (!Array.isArray(rawRow)) return;
      let comparisonVisit: string;
      let nVal: unknown;
      let blStats: unknown;
      let cmpStats: unknown;
      let diffVal: unknown;
      let crVal: unknown;
      let method: unknown;
      let pVal: unknown;
      let sig: unknown;

      if (visitInTable) {
        if (rawRow.length < 10) return;
        comparisonVisit = String(rawRow[1] ?? '-');
        nVal = rawRow[2];
        blStats = rawRow[3];
        cmpStats = rawRow[4];
        diffVal = rawRow[5];
        crVal = rawRow[6];
        method = rawRow[7];
        pVal = rawRow[8];
        sig = rawRow[9];
      } else {
        if (rawRow.length < 8) return;
        comparisonVisit = task.comparison_visit || '-';
        nVal = rawRow[1];
        blStats = rawRow[2];
        cmpStats = rawRow[3];
        if (rawRow.length >= 9) {
          diffVal = rawRow[4];
          crVal = rawRow[5];
          method = rawRow[6];
          pVal = rawRow[7];
          sig = rawRow[8];
        } else {
          diffVal = rawRow[4];
          crVal = '需重新分析（旧结果）';
          method = rawRow[5];
          pVal = rawRow[6];
          sig = rawRow[7];
        }
      }

      const variable = String(rawRow[0] ?? '');
      entries.push({
        dsOrder: dsOrderById.get(task.dataset_id) ?? 999999,
        pOrder: paramOrder.get(`${task.dataset_id}::${variable}`) ?? 999999,
        visit: comparisonVisit,
        row: {
          key: `${task.id}-${rowIdx}-${variable}-${comparisonVisit}`,
          taskId: task.id,
          datasetName: dsNameById.get(task.dataset_id) || `数据集 #${task.dataset_id}`,
          variable,
          baselineVisit: task.baseline_visit || 'BL',
          comparisonVisit,
          n: typeof nVal === 'number' ? nVal : String(nVal ?? '-'),
          baselineStats: String(blStats ?? '-'),
          comparisonStats: String(cmpStats ?? '-'),
          diffDisplay: String(diffVal ?? '-'),
          changeRateDisplay: String(crVal ?? '-'),
          method: String(method ?? '-'),
          pValue: formatPValue(pVal),
          significant: String(sig ?? '-'),
          reviewStatus: task.review_status || '未提交',
        },
      });
    });
  }

  entries.sort((a, b) => {
    if (a.dsOrder !== b.dsOrder) return a.dsOrder - b.dsOrder;
    if (a.pOrder !== b.pOrder) return a.pOrder - b.pOrder;
    const vCmp = compareVisitNames(a.visit, b.visit);
    if (vCmp !== 0) return vCmp;
    return a.row.variable.localeCompare(b.row.variable);
  });

  return entries.map((e) => e.row);
}

export interface AutoQuestionnaireSummaryRow {
  key: string;
  taskId: number;
  datasetName: string;
  variable: string;
  visit: string;
  rule: string;
  nullProportion: string;
  n: number;
  successCount: number;
  failureCount: number;
  ratePct: string;
  ci95: string;
  pValue: string;
  reviewStatus: string;
}

export function buildAutoQuestionnaireSummaryRows(
  tasks: AnalysisTaskItem[],
  confirmedDatasets: AnalysisMeta['confirmed_datasets']
): AutoQuestionnaireSummaryRow[] {
  const dsNameById = new Map(confirmedDatasets.map((d) => [d.id, d.name]));
  const dsOrderById = new Map(confirmedDatasets.map((d, idx) => [d.id, idx]));

  const entries: Array<{
    row: AutoQuestionnaireSummaryRow;
    dsOrder: number;
    visit: string;
    qOrder: number;
  }> = [];

  for (const task of tasks) {
    const params = task.parameters_json || {};
    if (params.execution_mode !== 'questionnaire_auto' || task.status !== '已执行') {
      continue;
    }
    const table = (task.result_json?.table || {}) as { rows?: unknown[][] };
    const varCols = Array.isArray(params.variable_columns)
      ? params.variable_columns.map(String)
      : [];
    const qOrderMap = new Map(varCols.map((c, i) => [c, i]));

    (table.rows || []).forEach((rawRow, rowIdx) => {
      if (!Array.isArray(rawRow) || rawRow.length < 10) return;
      const sampleSize = toFiniteNumber(rawRow[4]) ?? 0;
      if (sampleSize <= 0) return;
      const variable = String(rawRow[0] ?? '');
      const visit = String(rawRow[1] ?? '');
      entries.push({
        dsOrder: dsOrderById.get(task.dataset_id) ?? 999999,
        visit,
        qOrder: qOrderMap.get(variable) ?? 999999,
        row: {
          key: `${task.id}-${rowIdx}-${visit}-${variable}`,
          taskId: task.id,
          datasetName: dsNameById.get(task.dataset_id) || `数据集 #${task.dataset_id}`,
          variable,
          visit,
          rule: String(rawRow[2] ?? '-'),
          nullProportion: String(rawRow[3] ?? '-'),
          n: sampleSize,
          successCount: toFiniteNumber(rawRow[5]) ?? 0,
          failureCount: toFiniteNumber(rawRow[6]) ?? 0,
          ratePct: String(rawRow[7] ?? '-'),
          ci95: String(rawRow[8] ?? '-'),
          pValue: formatPValue(rawRow[9]),
          reviewStatus: task.review_status || '未提交',
        },
      });
    });
  }

  entries.sort((a, b) => {
    if (a.dsOrder !== b.dsOrder) return a.dsOrder - b.dsOrder;
    const vCmp = compareVisitNames(a.visit, b.visit);
    if (vCmp !== 0) return vCmp;
    if (a.qOrder !== b.qOrder) return a.qOrder - b.qOrder;
    return a.row.variable.localeCompare(b.row.variable);
  });

  return entries.map((e) => e.row);
}
