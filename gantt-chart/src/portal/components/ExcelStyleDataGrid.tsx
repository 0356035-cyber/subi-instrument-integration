import {
  DeleteOutlined,
  FilterOutlined,
  LockOutlined,
  PlusOutlined,
  SearchOutlined,
  ThunderboltOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import {
  Button,
  Input,
  Popconfirm,
  Select,
  Space,
  Switch,
  Tag,
  Tooltip,
  message,
} from 'antd';
import { useMemo, useState } from 'react';
import type { CollectionColumn, CollectionRow, CollectionSheet } from '../api/types';
import {
  applyClipboardPaste,
  buildColumnGroups,
  columnIndexToExcelLetter,
  evaluateCellStatus,
  recomputeRowFormulas,
  rowHasIssueOrAlert,
  toFiniteNumber,
} from '../utils/collectionGridHelpers';

interface ActiveCell {
  rowIndex: number; // actual index in rows[]
  colIndex: number;
}

export function ExcelStyleDataGrid({
  sheet,
  rows,
  canEdit,
  onChangeRows,
  onOpenBatchModal,
}: {
  sheet: CollectionSheet;
  rows: CollectionRow[];
  canEdit: boolean;
  onChangeRows: (nextRows: CollectionRow[]) => void;
  onOpenBatchModal: () => void;
}) {
  const columns = sheet.columns;
  const groups = useMemo(() => buildColumnGroups(columns), [columns]);

  const [activeCell, setActiveCell] = useState<ActiveCell | null>(null);
  const [editingCell, setEditingCell] = useState<ActiveCell | null>(null);
  const [searchText, setSearchText] = useState('');
  const [onlyAlerts, setOnlyAlerts] = useState(false);

  // Filtered indices preserve original rowIndex for safe editing
  const visibleRowIndices = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    const out: number[] = [];
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i];
      if (onlyAlerts && !rowHasIssueOrAlert(row, columns)) continue;
      if (q) {
        const hit = columns.some((c) =>
          String(row[c.key] ?? '')
            .toLowerCase()
            .includes(q)
        );
        if (!hit) continue;
      }
      out.push(i);
    }
    return out;
  }, [rows, columns, searchText, onlyAlerts]);

  // Quick stats for bottom Excel status bar
  const stats = useMemo(() => {
    let errorCount = 0;
    let alertCount = 0;
    const piiCount = columns.filter((c) => c.is_pii).length;
    for (const row of rows) {
      for (const col of columns) {
        const st = evaluateCellStatus(row[col.key], col);
        if (st.level === 'error') errorCount += 1;
        else if (st.level === 'alert') alertCount += 1;
      }
    }
    return { errorCount, alertCount, piiCount };
  }, [rows, columns]);

  const activeCol: CollectionColumn | null =
    activeCell && columns[activeCell.colIndex] ? columns[activeCell.colIndex] : null;
  const activeVal =
    activeCell && rows[activeCell.rowIndex] && activeCol
      ? rows[activeCell.rowIndex][activeCol.key] ?? ''
      : '';

  const updateCellValue = (
    rowIndex: number,
    col: CollectionColumn,
    rawValue: string | number | null
  ) => {
    if (!canEdit || col.data_type === 'computed') return;
    const next = rows.slice();
    const current = { ...(next[rowIndex] || {}) };
    if (
      (col.data_type === 'number' || col.data_type === 'score') &&
      rawValue !== '' &&
      rawValue !== null
    ) {
      const parsed = toFiniteNumber(rawValue);
      current[col.key] = parsed !== null ? parsed : String(rawValue);
    } else {
      current[col.key] = rawValue ?? '';
    }
    next[rowIndex] = recomputeRowFormulas(current, columns);
    onChangeRows(next);
  };

  const handleAddRow = () => {
    if (!canEdit) return;
    const nextNum = rows.length + 1;
    const blank: CollectionRow = {};
    for (const c of columns) {
      blank[c.key] = c.key === 'subject_no' ? String(nextNum).padStart(3, '0') : '';
    }
    onChangeRows([...rows, blank]);
  };

  const handleDeleteRow = (rowIndex: number) => {
    if (!canEdit) return;
    const next = rows.filter((_, idx) => idx !== rowIndex);
    onChangeRows(next);
    if (activeCell?.rowIndex === rowIndex) {
      setActiveCell(null);
      setEditingCell(null);
    }
  };

  const handleFillColumnZero = () => {
    if (!canEdit || !activeCol) return;
    if (activeCol.data_type !== 'score' && activeCol.data_type !== 'number') return;
    let filled = 0;
    const next = rows.map((row) => {
      const cur = row[activeCol.key];
      if (cur === null || cur === undefined || String(cur).trim() === '') {
        filled += 1;
        return recomputeRowFormulas({ ...row, [activeCol.key]: 0 }, columns);
      }
      return row;
    });
    if (filled === 0) {
      message.info(`「${activeCol.label}」列已无空白单元格`);
      return;
    }
    onChangeRows(next);
    message.success(`已将「${activeCol.label}」列的 ${filled} 个空白单元格批量填为 0`);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    if (!canEdit || !activeCell) return;
    // Do not intercept paste if user is typing directly inside an input for a single cell without tabs/newlines
    const rawText = e.clipboardData.getData('text/plain');
    if (!rawText) return;
    const isMultiCell = rawText.includes('\t') || rawText.includes('\n');
    if (editingCell && !isMultiCell) return;

    e.preventDefault();
    const { nextRows, pastedCells } = applyClipboardPaste(
      rows,
      columns,
      activeCell.rowIndex,
      activeCell.colIndex,
      rawText
    );
    if (pastedCells > 0) {
      onChangeRows(nextRows);
      setEditingCell(null);
      message.success(`已从剪贴板粘贴 ${pastedCells} 个单元格（记得点击「保存当前表」）`);
    }
  };

  const moveSelection = (dRow: number, dCol: number) => {
    if (!activeCell) return;
    const nextR = Math.max(0, Math.min(rows.length - 1, activeCell.rowIndex + dRow));
    const nextC = Math.max(0, Math.min(columns.length - 1, activeCell.colIndex + dCol));
    setActiveCell({ rowIndex: nextR, colIndex: nextC });
    setEditingCell(null);
  };

  const handleCellKeyDown = (
    e: React.KeyboardEvent,
    rowIndex: number,
    colIndex: number
  ) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      setEditingCell(null);
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (editingCell) {
        setEditingCell(null);
        if (rowIndex + 1 < rows.length) {
          setActiveCell({ rowIndex: rowIndex + 1, colIndex });
        }
      } else if (canEdit && columns[colIndex]?.data_type !== 'computed') {
        setEditingCell({ rowIndex, colIndex });
      }
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const step = e.shiftKey ? -1 : 1;
      const nextC = Math.max(0, Math.min(columns.length - 1, colIndex + step));
      setActiveCell({ rowIndex, colIndex: nextC });
      setEditingCell(null);
    }
  };

  return (
    <div className="excel-workbench" onPaste={handlePaste}>
      {/* 一、类 Excel 顶部公式与快捷工具栏 */}
      <div className="excel-formula-bar">
        <div className="excel-name-box tabular-nums">
          {activeCell
            ? `${columnIndexToExcelLetter(activeCell.colIndex)}${activeCell.rowIndex + 1}`
            : '—'}
        </div>

        <div className="excel-formula-fx">fx</div>

        <div style={{ flex: '1 1 220px', minWidth: 160 }}>
          {activeCell && activeCol ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span
                style={{
                  fontSize: 12,
                  color: '#475569',
                  fontWeight: 600,
                  whiteSpace: 'nowrap',
                }}
              >
                {activeCol.label}
                {activeCol.min_val !== null && activeCol.max_val !== null
                  ? ` (${activeCol.min_val}～${activeCol.max_val})`
                  : ''}
                ：
              </span>
              {activeCol.data_type === 'computed' ? (
                <Tag color="cyan" style={{ margin: 0 }}>
                  自动计算列 ({activeCol.formula || '公式'}) = {String(activeVal || '—')}
                </Tag>
              ) : activeCol.data_type === 'select' && activeCol.options.length > 0 ? (
                <Select
                  size="small"
                  allowClear
                  disabled={!canEdit}
                  style={{ minWidth: 160 }}
                  value={activeVal === '' ? undefined : String(activeVal)}
                  options={activeCol.options.map((o) => ({ label: o, value: o }))}
                  onChange={(v) =>
                    updateCellValue(activeCell.rowIndex, activeCol, v ?? '')
                  }
                />
              ) : (
                <Input
                  size="small"
                  disabled={!canEdit}
                  value={String(activeVal)}
                  onChange={(e) =>
                    updateCellValue(activeCell.rowIndex, activeCol, e.target.value)
                  }
                  placeholder="在此快速编辑当前选中单元格…"
                />
              )}
              {canEdit &&
                (activeCol.data_type === 'score' || activeCol.data_type === 'number') && (
                  <Tooltip title="安全性评估中多数正常受试者为 0 分，一键将本列空白格全部填为 0">
                    <Button
                      size="small"
                      icon={<ThunderboltOutlined />}
                      onClick={handleFillColumnZero}
                    >
                      本列空白填 0
                    </Button>
                  </Tooltip>
                )}
            </div>
          ) : (
            <span style={{ fontSize: 12.5, color: '#94A3B8' }}>
              点击任意单元格选中（支持双击行内编辑、Enter 换行、Tab 切列，以及直接从 Excel 复制粘贴多行多列）
            </span>
          )}
        </div>

        <Space size={8} wrap>
          <Input
            size="small"
            allowClear
            prefix={<SearchOutlined style={{ color: '#94A3B8' }} />}
            placeholder="搜索受试者或数值"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            style={{ width: 170 }}
          />
          <Tooltip title="仅显示包含阳性/非零反应或超范围错误的行">
            <Space size={4} style={{ fontSize: 12, color: '#475569' }}>
              <FilterOutlined />
              <span>仅看异常/阳性</span>
              <Switch size="small" checked={onlyAlerts} onChange={setOnlyAlerts} />
            </Space>
          </Tooltip>
          {canEdit && (
            <>
              <Button size="small" icon={<PlusOutlined />} onClick={handleAddRow}>
                新增行
              </Button>
              <Button size="small" onClick={onOpenBatchModal}>
                批量生成受试者
              </Button>
            </>
          )}
        </Space>
      </div>

      {/* 二、类 Excel 冻结表头与网格画布 */}
      <div className="excel-grid-scroll">
        <table className="excel-grid-table">
          <thead>
            {/* Row 1: 合并多级分组表头 */}
            <tr className="excel-header-group-row">
              <th className="excel-th-corner excel-sticky-idx" rowSpan={2}>
                #
              </th>
              {groups.map((grp, idx) => (
                <th
                  key={`${grp.label}-${idx}`}
                  colSpan={grp.colSpan}
                  className={
                    grp.isPii
                      ? 'excel-th-group excel-th-group-pii'
                      : grp.groupIndex % 2 === 0
                      ? 'excel-th-group excel-th-group-primary'
                      : 'excel-th-group excel-th-group-alt'
                  }
                >
                  {grp.isPii && <LockOutlined style={{ marginRight: 4 }} />}
                  {grp.label}
                </th>
              ))}
              {canEdit && (
                <th className="excel-th-corner" rowSpan={2} style={{ width: 46 }}>
                  操作
                </th>
              )}
            </tr>

            {/* Row 2: 具体列头 */}
            <tr className="excel-header-col-row">
              {columns.map((col, cIdx) => {
                const isFrozenSubject = cIdx === 0 && col.frozen;
                return (
                  <th
                    key={col.key}
                    style={{ minWidth: col.width, width: col.width }}
                    className={[
                      'excel-th-col',
                      col.is_pii ? 'excel-th-col-pii' : '',
                      isFrozenSubject ? 'excel-sticky-col0' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    title={`${col.label} / ${col.en_label}${
                      col.is_pii ? '（隐私字段：导出脱敏 Raw Data 时自动剔除）' : ''
                    }`}
                  >
                    <div className="excel-col-title-line">
                      <span>{col.label}</span>
                      {col.required && <span style={{ color: '#DC2626' }}>*</span>}
                    </div>
                    <div className="excel-col-sub-line">
                      <span>{columnIndexToExcelLetter(cIdx)}</span>
                      {col.is_pii ? (
                        <span className="excel-pii-badge">PII 脱敏</span>
                      ) : col.data_type === 'computed' ? (
                        <span className="excel-formula-badge">自动计算</span>
                      ) : col.min_val !== null && col.max_val !== null ? (
                        <span>
                          {col.min_val}～{col.max_val}
                        </span>
                      ) : col.en_label && col.en_label !== col.label ? (
                        <span className="excel-en-hint">{col.en_label}</span>
                      ) : null}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody>
            {visibleRowIndices.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length + (canEdit ? 2 : 1)}
                  style={{
                    textAlign: 'center',
                    padding: '36px 16px',
                    color: '#64748B',
                    background: '#FFFFFF',
                  }}
                >
                  {rows.length === 0 ? (
                    <Space direction="vertical" size={10}>
                      <span>当前工作表「{sheet.title}」尚无数据行</span>
                      {canEdit && (
                        <Space>
                          <Button type="primary" size="small" onClick={onOpenBatchModal}>
                            一键批量生成受试者编号（如 001～030）
                          </Button>
                          <Button size="small" icon={<PlusOutlined />} onClick={handleAddRow}>
                            先添加 1 行
                          </Button>
                        </Space>
                      )}
                    </Space>
                  ) : (
                    '当前筛选条件下没有匹配的数据行'
                  )}
                </td>
              </tr>
            ) : (
              visibleRowIndices.map((rowIndex) => {
                const row = rows[rowIndex];
                return (
                  <tr key={rowIndex} className="excel-body-row">
                    <td className="excel-td-idx excel-sticky-idx tabular-nums">
                      {rowIndex + 1}
                    </td>

                    {columns.map((col, colIndex) => {
                      const val = row[col.key] ?? '';
                      const isActive =
                        activeCell?.rowIndex === rowIndex &&
                        activeCell?.colIndex === colIndex;
                      const isEditing =
                        editingCell?.rowIndex === rowIndex &&
                        editingCell?.colIndex === colIndex;
                      const status = evaluateCellStatus(val, col);
                      const isFrozenSubject = colIndex === 0 && col.frozen;
                      const isNumeric =
                        col.data_type === 'number' ||
                        col.data_type === 'score' ||
                        col.data_type === 'computed';

                      const cellClass = [
                        'excel-td-cell',
                        isFrozenSubject ? 'excel-sticky-col0' : '',
                        isActive ? 'excel-cell-active' : '',
                        status.level === 'error'
                          ? 'excel-cell-error'
                          : status.level === 'alert'
                          ? 'excel-cell-alert'
                          : '',
                        col.data_type === 'computed' ? 'excel-cell-computed' : '',
                        isNumeric ? 'tabular-nums excel-align-center' : '',
                      ]
                        .filter(Boolean)
                        .join(' ');

                      return (
                        <td
                          key={col.key}
                          className={cellClass}
                          tabIndex={0}
                          title={status.message || undefined}
                          onClick={() => {
                            setActiveCell({ rowIndex, colIndex });
                            if (
                              canEdit &&
                              col.data_type === 'select' &&
                              col.options.length > 0
                            ) {
                              setEditingCell({ rowIndex, colIndex });
                            }
                          }}
                          onDoubleClick={() => {
                            setActiveCell({ rowIndex, colIndex });
                            if (canEdit && col.data_type !== 'computed') {
                              setEditingCell({ rowIndex, colIndex });
                            }
                          }}
                          onKeyDown={(e) => handleCellKeyDown(e, rowIndex, colIndex)}
                        >
                          {isEditing && canEdit && col.data_type !== 'computed' ? (
                            col.data_type === 'select' && col.options.length > 0 ? (
                              <select
                                autoFocus
                                className="excel-inline-select"
                                value={String(val)}
                                onChange={(e) => {
                                  updateCellValue(rowIndex, col, e.target.value);
                                  setEditingCell(null);
                                }}
                                onBlur={() => setEditingCell(null)}
                              >
                                <option value="">— 清空 —</option>
                                {col.options.map((opt) => (
                                  <option key={opt} value={opt}>
                                    {opt}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <input
                                autoFocus
                                type={col.data_type === 'date' ? 'date' : 'text'}
                                className="excel-inline-input"
                                value={String(val)}
                                onChange={(e) =>
                                  updateCellValue(rowIndex, col, e.target.value)
                                }
                                onBlur={() => setEditingCell(null)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    moveSelection(1, 0);
                                  } else if (e.key === 'Tab') {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    moveSelection(0, e.shiftKey ? -1 : 1);
                                  } else if (e.key === 'Escape') {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    setEditingCell(null);
                                  }
                                }}
                              />
                            )
                          ) : (
                            <div className="excel-cell-display">
                              <span>
                                {val === '' || val === null || val === undefined
                                  ? ''
                                  : String(val)}
                              </span>
                              {status.level !== 'ok' && (
                                <WarningOutlined
                                  className={
                                    status.level === 'error'
                                      ? 'excel-cell-icon-error'
                                      : 'excel-cell-icon-alert'
                                  }
                                />
                              )}
                            </div>
                          )}
                        </td>
                      );
                    })}

                    {canEdit && (
                      <td className="excel-td-action">
                        <Popconfirm
                          title="删除该受试者行？"
                          okText="删除"
                          cancelText="取消"
                          onConfirm={() => handleDeleteRow(rowIndex)}
                        >
                          <Button
                            type="text"
                            danger
                            size="small"
                            icon={<DeleteOutlined />}
                          />
                        </Popconfirm>
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* 三、底部 Excel 风格状态栏 */}
      <div className="excel-status-bar tabular-nums">
        <Space size={14} wrap>
          <span>
            显示 <strong>{visibleRowIndices.length}</strong> / {rows.length} 行 ·{' '}
            {columns.length} 列
          </span>
          {stats.alertCount > 0 && (
            <span style={{ color: '#B45309', fontWeight: 600 }}>
              阳性/非零警示：{stats.alertCount} 格
            </span>
          )}
          {stats.errorCount > 0 && (
            <span style={{ color: '#DC2626', fontWeight: 600 }}>
              校验错误：{stats.errorCount} 格
            </span>
          )}
          {stats.piiCount > 0 && (
            <span style={{ color: '#9F1239' }}>
              <LockOutlined style={{ marginRight: 4 }} />
              含 {stats.piiCount} 列隐私字段（导出 Raw Data 自动脱敏剔除）
            </span>
          )}
        </Space>
        <span style={{ color: '#64748B', fontSize: 12 }}>
          双击/Enter 行内编辑 · Tab 切列 · 支持从 Excel/WPS 直接 Ctrl+V 粘贴多行多列
        </span>
      </div>
    </div>
  );
}
