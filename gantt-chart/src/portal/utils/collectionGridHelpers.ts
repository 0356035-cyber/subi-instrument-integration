import type { CollectionColumn, CollectionRow } from '../api/types';

export interface ColumnGroupSpan {
  label: string;
  colSpan: number;
  isPii: boolean;
  groupIndex: number;
}

export interface CellStatus {
  level: 'ok' | 'alert' | 'error';
  message?: string;
}

/** Convert 0-based column index to Excel letter (0 -> A, 25 -> Z, 26 -> AA). */
export function columnIndexToExcelLetter(index: number): string {
  let n = index + 1;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result || 'A';
}

/** Merge contiguous columns with the same group & PII status for 2-row Excel headers. */
export function buildColumnGroups(columns: CollectionColumn[]): ColumnGroupSpan[] {
  const groups: ColumnGroupSpan[] = [];
  let gIdx = 0;
  for (const col of columns) {
    const label = col.group || '通用字段';
    const isPii = Boolean(col.is_pii);
    const prev = groups[groups.length - 1];
    if (prev && prev.label === label && prev.isPii === isPii) {
      prev.colSpan += 1;
    } else {
      groups.push({ label, colSpan: 1, isPii, groupIndex: gIdx });
      gIdx += 1;
    }
  }
  return groups;
}

/** Compute deterministic formula cells (e.g. diff:w_init,w_final) on the client immediately. */
export function recomputeRowFormulas(
  row: CollectionRow,
  columns: CollectionColumn[]
): CollectionRow {
  let changed = false;
  let next = row;
  for (const col of columns) {
    if (col.data_type === 'computed' && col.formula?.startsWith('diff:')) {
      const [keyA, keyB] = col.formula
        .slice(5)
        .split(',')
        .map((s) => s.trim());
      if (!keyA || !keyB) continue;
      const a = toFiniteNumber(row[keyA]);
      const b = toFiniteNumber(row[keyB]);
      const computed =
        a !== null && b !== null ? Math.round((a - b) * 100) / 100 : '';
      if (row[col.key] !== computed) {
        if (!changed) {
          next = { ...row };
          changed = true;
        }
        next[col.key] = computed;
      }
    }
  }
  return next;
}

export function toFiniteNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

/** Evaluate live cell validation & clinical tolerance alert status. */
export function evaluateCellStatus(
  value: unknown,
  col: CollectionColumn
): CellStatus {
  const empty = value === null || value === undefined || String(value).trim() === '';
  if (col.required && empty) {
    return { level: 'error', message: `必填字段「${col.label}」为空` };
  }
  if (empty) return { level: 'ok' };

  if (col.data_type === 'number' || col.data_type === 'score') {
    const num = toFiniteNumber(value);
    if (num === null) {
      return { level: 'error', message: `「${col.label}」必须为数值` };
    }
    if (col.min_val !== null && col.min_val !== undefined && num < col.min_val) {
      return { level: 'error', message: `低于允许下限 ${col.min_val}` };
    }
    if (col.max_val !== null && col.max_val !== undefined && num > col.max_val) {
      return { level: 'error', message: `超过允许上限 ${col.max_val}` };
    }
    if (col.alert_gt !== null && col.alert_gt !== undefined && num > col.alert_gt) {
      return { level: 'alert', message: `非零/阳性反应：${col.label} = ${num}` };
    }
  } else if (col.data_type === 'select' && col.options.length > 0) {
    if (!col.options.includes(String(value).trim())) {
      return {
        level: 'alert',
        message: `不在预设选项内（${col.options.join(' / ')}）`,
      };
    }
  }
  return { level: 'ok' };
}

/** Parse tab-separated Excel / WPS clipboard content into a 2D string matrix. */
export function parseExcelClipboardTsv(rawText: string): string[][] {
  if (!rawText) return [];
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');
  // Strip single trailing empty line added by Excel copy
  if (lines.length > 1 && lines[lines.length - 1] === '') {
    lines.pop();
  }
  return lines.map((line) => line.split('\t').map((cell) => cell.trim()));
}

/** Paste TSV matrix starting at (startRowIdx, startColIdx), extending rows when needed. */
export function applyClipboardPaste(
  rows: CollectionRow[],
  columns: CollectionColumn[],
  startRowIdx: number,
  startColIdx: number,
  rawText: string
): { nextRows: CollectionRow[]; pastedCells: number } {
  const matrix = parseExcelClipboardTsv(rawText);
  if (matrix.length === 0) return { nextRows: rows, pastedCells: 0 };

  const nextRows = rows.map((r) => ({ ...r }));
  let pastedCells = 0;

  for (let rOff = 0; rOff < matrix.length; rOff += 1) {
    const targetRowIdx = startRowIdx + rOff;
    while (nextRows.length <= targetRowIdx) {
      const blank: CollectionRow = {};
      for (const c of columns) blank[c.key] = '';
      nextRows.push(blank);
    }
    const rowData = nextRows[targetRowIdx];
    const lineCells = matrix[rOff];
    for (let cOff = 0; cOff < lineCells.length; cOff += 1) {
      const targetColIdx = startColIdx + cOff;
      if (targetColIdx >= columns.length) break;
      const col = columns[targetColIdx];
      if (col.data_type === 'computed') continue;
      const rawVal = lineCells[cOff];
      if (col.data_type === 'number' || col.data_type === 'score') {
        const parsed = toFiniteNumber(rawVal);
        rowData[col.key] = parsed !== null ? parsed : rawVal;
      } else {
        rowData[col.key] = rawVal;
      }
      pastedCells += 1;
    }
    nextRows[targetRowIdx] = recomputeRowFormulas(rowData, columns);
  }
  return { nextRows, pastedCells };
}

/** Batch-create sequential subject rows (e.g. 001..035) without duplicating existing subject_no. */
export function generateBatchSubjectRows(
  existingRows: CollectionRow[],
  columns: CollectionColumn[],
  count: number,
  startNumber = 1
): CollectionRow[] {
  const safeCount = Math.max(0, Math.min(300, Math.floor(count)));
  const existingIds = new Set(
    existingRows
      .map((r) => String(r.subject_no ?? '').trim())
      .filter(Boolean)
  );
  const appended: CollectionRow[] = [];
  for (let i = 0; i < safeCount; i += 1) {
    const num = startNumber + i;
    const code = String(num).padStart(3, '0');
    if (existingIds.has(code)) continue;
    const blank: CollectionRow = {};
    for (const c of columns) {
      blank[c.key] = c.key === 'subject_no' ? code : '';
    }
    appended.push(blank);
  }
  return [...existingRows, ...appended];
}

/** Check whether a row has any clinical alert or validation error. */
export function rowHasIssueOrAlert(
  row: CollectionRow,
  columns: CollectionColumn[]
): boolean {
  for (const col of columns) {
    const st = evaluateCellStatus(row[col.key], col);
    if (st.level !== 'ok') return true;
  }
  return false;
}
