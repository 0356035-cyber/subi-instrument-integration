import { describe, expect, it } from 'vitest';
import type { AnalysisTaskItem, DatasetItem } from '../../api/types';
import {
  buildAutoPairedSummaryRows,
  classifyProjectDatasets,
  compareVisitNames,
  extractPairedChartData,
  extractProportionChartData,
  formatPValue,
  parseSubjectIdList,
  significanceMarker,
} from '../projectAnalysisHelpers';

function makeBaseTask(partial: Partial<AnalysisTaskItem>): AnalysisTaskItem {
  return {
    id: 1,
    project_id: 1,
    dataset_id: 10,
    name: '测试任务',
    analysis_type: 'paired_comparison',
    analysis_type_label: '使用前后配对比较',
    population: '',
    endpoint: '',
    baseline_visit: 'BL',
    comparison_visit: 'D28',
    variable_column: 'TEWL',
    method: '',
    normality_test: '',
    alpha: 0.05,
    parameters_json: {},
    status: '已执行',
    result_json: {},
    log_json: {},
    execution_history_json: [],
    created_by: '3267',
    executed_by: '3267',
    analysis_version: 1,
    review_status: '未提交',
    reviewed_by: '',
    review_comment: '',
    can_edit: true,
    can_submit_review: true,
    can_review: false,
    ...partial,
  };
}

describe('projectAnalysisHelpers', () => {
  it('parses subject ID exclusion lists with mixed separators and deduplicates', () => {
    expect(parseSubjectIdList('7, 12；28\n7  35，12')).toEqual([
      '7',
      '12',
      '28',
      '35',
    ]);
    expect(parseSubjectIdList('   ')).toEqual([]);
  });

  it('classifies datasets into analysis, source archives, and others', () => {
    const datasets = [
      { id: 1, dataset_type: 'Analysis Dataset', source_dataset_id: 2 } as DatasetItem,
      { id: 2, dataset_type: 'Instrument Data', source_dataset_id: null } as DatasetItem,
      { id: 3, dataset_type: 'Raw Data', source_dataset_id: null } as DatasetItem,
    ];
    const grouped = classifyProjectDatasets(datasets);
    expect(grouped.analysisDatasets.map((d) => d.id)).toEqual([1]);
    expect(grouped.sourceArchives.map((d) => d.id)).toEqual([2]);
    expect(grouped.otherDatasets.map((d) => d.id)).toEqual([3]);
  });

  it('sorts visits chronologically with BL first', () => {
    const visits = ['W4', 'D7', 'BL', '15min', 'D14', 'D1'];
    expect([...visits].sort(compareVisitNames)).toEqual([
      'BL',
      '15min',
      'D1',
      'D7',
      'D14',
      'W4',
    ]);
  });

  it('formats P values and significance markers accurately', () => {
    expect(formatPValue(0.0004)).toBe('0.000');
    expect(formatPValue(0.0423)).toBe('0.042');
    expect(formatPValue(null)).toBe('-');
    expect(significanceMarker(0.0002, true)).toBe('***');
    expect(significanceMarker(0.008, true)).toBe('**');
    expect(significanceMarker(0.031, true)).toBe('*');
    expect(significanceMarker(0.18, false)).toBe('ns');
  });

  it('extracts multi-visit paired comparison chart series in chronological order', () => {
    const task = makeBaseTask({
      result_json: {
        batch: true,
        baseline_visit: 'BL',
        items: [
          {
            variable_column: 'TEWL',
            comparison_visit: 'D28',
            statistics: {
              data_kind: 'continuous',
              p_value: 0.004,
              significant: true,
              method_label: '配对t检验',
              method_reason: '差值服从正态分布',
              descriptive: {
                n: 30,
                baseline: { mean: 18.4, sd: 3.1 },
                comparison: { mean: 14.2, sd: 2.5 },
                diff_mean: -4.2,
                diff_sd: 2.1,
                change_rate: { mean: -22.8, sd: 9.4 },
              },
            },
          },
          {
            variable_column: 'TEWL',
            comparison_visit: 'D7',
            statistics: {
              data_kind: 'continuous',
              p_value: 0.082,
              significant: false,
              method_label: '配对t检验',
              method_reason: '差值服从正态分布',
              descriptive: {
                n: 30,
                baseline: { mean: 18.4, sd: 3.1 },
                comparison: { mean: 17.1, sd: 2.9 },
                diff_mean: -1.3,
                diff_sd: 2.0,
                change_rate: { mean: -7.0, sd: 8.2 },
              },
            },
          },
        ],
      },
    });

    const groups = extractPairedChartData(task);
    expect(groups).toHaveLength(1);
    expect(groups[0].variable).toBe('TEWL');
    expect(groups[0].points.map((p) => p.visit)).toEqual(['D7', 'D28']);
    expect(groups[0].points[1].changeRateMean).toBe(-22.8);
    expect(groups[0].points[1].significant).toBe(true);
  });

  it('extracts proportion chart items and ignores zero-sample rows', () => {
    const task = makeBaseTask({
      analysis_type: 'proportion',
      result_json: {
        items: [
          {
            variable_column: 'Q1 温和不刺激',
            visit: 'D28',
            threshold: 4,
            success_rule: 'gte',
            null_proportion: 0.67,
            counts: { n: 30, success: 27, failure: 3 },
            proportion_pct: 90,
            ci_95: [0.735, 0.979],
            p_value: 0.006,
          },
          {
            variable_column: 'Q2 空题',
            visit: 'D28',
            threshold: 4,
            success_rule: 'gte',
            null_proportion: 0.67,
            counts: { n: 0, success: 0, failure: 0 },
            proportion_pct: 0,
            ci_95: null,
            p_value: null,
          },
        ],
      },
    });

    const items = extractProportionChartData(task);
    expect(items).toHaveLength(1);
    expect(items[0].ratePct).toBe(90);
    expect(items[0].nullPct).toBeCloseTo(67);
    expect(items[0].ciLowPct).toBeCloseTo(73.5);
  });

  it('builds sorted automatic paired summary table rows', () => {
    const task = makeBaseTask({
      parameters_json: { execution_mode: 'automatic' },
      result_json: {
        table: {
          columns: [
            '指标',
            '对比访视',
            'N',
            '基线描述统计',
            '对比访视描述统计',
            '差值 Mean±SD',
            '改变率 Mean±SD (%)',
            '方法',
            'P值（双尾）',
            '是否显著',
          ],
          rows: [
            ['TEWL', 'D28', 30, '18.40±3.10', '14.20±2.50', '-4.20±2.10', '-22.80±9.40', '配对t检验', '0.004', '是'],
            ['TEWL', 'D7', 30, '18.40±3.10', '17.10±2.90', '-1.30±2.00', '-7.00±8.20', '配对t检验', '0.082', '否'],
          ],
        },
      },
    });
    const rows = buildAutoPairedSummaryRows(
      [task],
      [{ id: 10, name: 'TEWL 数据集', sheet_name: 'Analysis', variable_columns: ['TEWL'] }]
    );
    expect(rows.map((r) => r.comparisonVisit)).toEqual(['D7', 'D28']);
    expect(rows[1].pValue).toBe('0.004');
  });
});
