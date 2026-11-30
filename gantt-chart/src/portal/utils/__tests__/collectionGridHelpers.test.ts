import { describe, expect, it } from 'vitest';
import type { CollectionColumn } from '../../api/types';
import {
  applyClipboardPaste,
  buildColumnGroups,
  columnIndexToExcelLetter,
  evaluateCellStatus,
  generateBatchSubjectRows,
  recomputeRowFormulas,
} from '../collectionGridHelpers';

const sampleColumns: CollectionColumn[] = [
  {
    key: 'subject_no',
    label: '受试者编号',
    en_label: 'Subject No.',
    group: '基础信息',
    data_type: 'text',
    width: 110,
    required: true,
    is_pii: false,
    frozen: true,
    visit_code: '',
    metric_key: '',
    min_val: null,
    max_val: null,
    alert_gt: null,
    options: [],
    formula: '',
  },
  {
    key: 'd0_erythema',
    label: '红斑',
    en_label: 'Erythema',
    group: '基线期 (D0)',
    data_type: 'score',
    width: 100,
    required: false,
    is_pii: false,
    frozen: false,
    visit_code: 'D0',
    metric_key: 'erythema',
    min_val: 0,
    max_val: 3,
    alert_gt: 0,
    options: [],
    formula: '',
  },
  {
    key: 'd0_edema',
    label: '水肿',
    en_label: 'Edema',
    group: '基线期 (D0)',
    data_type: 'score',
    width: 100,
    required: false,
    is_pii: false,
    frozen: false,
    visit_code: 'D0',
    metric_key: 'edema',
    min_val: 0,
    max_val: 3,
    alert_gt: 0,
    options: [],
    formula: '',
  },
  {
    key: 'w_used',
    label: '实际用量',
    en_label: 'Used',
    group: '称量',
    data_type: 'computed',
    width: 100,
    required: false,
    is_pii: false,
    frozen: false,
    visit_code: '',
    metric_key: '',
    min_val: null,
    max_val: null,
    alert_gt: null,
    options: [],
    formula: 'diff:w_init,w_final',
  },
];

describe('collectionGridHelpers', () => {
  it('converts column indices to Excel letters', () => {
    expect(columnIndexToExcelLetter(0)).toBe('A');
    expect(columnIndexToExcelLetter(25)).toBe('Z');
    expect(columnIndexToExcelLetter(26)).toBe('AA');
  });

  it('merges contiguous columns sharing group header', () => {
    const groups = buildColumnGroups(sampleColumns);
    expect(groups.map((g) => [g.label, g.colSpan])).toEqual([
      ['基础信息', 1],
      ['基线期 (D0)', 2],
      ['称量', 1],
    ]);
  });

  it('evaluates range errors and positive tolerance alerts', () => {
    expect(evaluateCellStatus('', sampleColumns[0]).level).toBe('error');
    expect(evaluateCellStatus(0, sampleColumns[1]).level).toBe('ok');
    expect(evaluateCellStatus(1, sampleColumns[1]).level).toBe('alert');
    expect(evaluateCellStatus(5, sampleColumns[1]).level).toBe('error');
  });

  it('computes diff formula accurately', () => {
    const updated = recomputeRowFormulas(
      { subject_no: '001', w_init: 50.5, w_final: 38.25, w_used: '' },
      sampleColumns
    );
    expect(updated.w_used).toBe(12.25);
  });

  it('pastes multi-row Excel TSV clipboard data and extends rows', () => {
    const { nextRows, pastedCells } = applyClipboardPaste(
      [{ subject_no: '001', d0_erythema: '', d0_edema: '', w_used: '' }],
      sampleColumns,
      0,
      1,
      '0\t1\n2\t0\n'
    );
    expect(pastedCells).toBe(4);
    expect(nextRows).toHaveLength(2);
    expect(nextRows[0].d0_erythema).toBe(0);
    expect(nextRows[0].d0_edema).toBe(1);
    expect(nextRows[1].d0_erythema).toBe(2);
  });

  it('batch-generates padded subject rows without duplicates', () => {
    const rows = generateBatchSubjectRows(
      [{ subject_no: '002' }],
      sampleColumns,
      3,
      1
    );
    expect(rows.map((r) => r.subject_no)).toEqual(['002', '001', '003']);
  });
});
