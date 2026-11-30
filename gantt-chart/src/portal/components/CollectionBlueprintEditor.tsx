import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  DeleteOutlined,
  LockOutlined,
  PlusOutlined,
  SaveOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Input,
  InputNumber,
  Popconfirm,
  Select,
  Space,
  Switch,
  Tag,
  message,
} from 'antd';
import { useEffect, useState } from 'react';
import type {
  CollectionBlueprint,
  CollectionColumn,
  CollectionColumnType,
  CollectionSheet,
} from '../api/types';

const DATA_TYPE_OPTIONS: Array<{ value: CollectionColumnType; label: string }> = [
  { value: 'text', label: '文本' },
  { value: 'number', label: '数值' },
  { value: 'score', label: '分级评分' },
  { value: 'select', label: '下拉选项' },
  { value: 'date', label: '日期' },
  { value: 'computed', label: '自动公式' },
];

export function CollectionBlueprintEditor({
  blueprint,
  canEdit,
  saving,
  onSaveBlueprint,
}: {
  blueprint: CollectionBlueprint;
  canEdit: boolean;
  saving: boolean;
  onSaveBlueprint: (nextBlueprint: CollectionBlueprint) => Promise<void>;
}) {
  const [draft, setDraft] = useState<CollectionBlueprint>(blueprint);
  const [selectedSheetKey, setSelectedSheetKey] = useState<string>(
    blueprint.sheets[0]?.key || ''
  );
  const [newVisitInput, setNewVisitInput] = useState('');

  useEffect(() => {
    setDraft(blueprint);
    if (
      !blueprint.sheets.some((s) => s.key === selectedSheetKey) &&
      blueprint.sheets[0]
    ) {
      setSelectedSheetKey(blueprint.sheets[0].key);
    }
  }, [blueprint, selectedSheetKey]);

  const activeSheet: CollectionSheet | undefined =
    draft.sheets.find((s) => s.key === selectedSheetKey) || draft.sheets[0];

  const updateSheet = (
    sheetKey: string,
    updater: (s: CollectionSheet) => CollectionSheet
  ) => {
    setDraft((prev) => ({
      ...prev,
      sheets: prev.sheets.map((s) => (s.key === sheetKey ? updater(s) : s)),
    }));
  };

  const handleAddVisit = () => {
    const code = newVisitInput.trim();
    if (!code) return;
    if (draft.visit_codes.includes(code)) {
      message.warning(`访视节点 ${code} 已存在`);
      return;
    }
    setDraft((prev) => ({ ...prev, visit_codes: [...prev.visit_codes, code] }));
    setNewVisitInput('');
  };

  const handleRemoveVisit = (code: string) => {
    if (draft.visit_codes.length <= 1) {
      message.warning('至少保留 1 个访视节点');
      return;
    }
    setDraft((prev) => ({
      ...prev,
      visit_codes: prev.visit_codes.filter((v) => v !== code),
    }));
  };

  const handleAddCustomSheet = () => {
    const idx = draft.sheets.length + 1;
    const key = `custom_sheet_${Date.now().toString(36)}`;
    const newSheet: CollectionSheet = {
      key,
      title: `自定义采集表 ${idx}`,
      en_title: `Custom Sheet ${idx}`,
      module_key: 'custom',
      description: '项目自定义扩展数据采集工作表',
      enabled: true,
      columns: [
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
          key: 'metric_1',
          label: '自定义参数 1',
          en_label: 'Custom Metric 1',
          group: '评估参数',
          data_type: 'number',
          width: 130,
          required: false,
          is_pii: false,
          frozen: false,
          visit_code: draft.visit_codes[0] || 'D0',
          metric_key: 'metric_1',
          min_val: null,
          max_val: null,
          alert_gt: null,
          options: [],
          formula: '',
        },
      ],
    };
    setDraft((prev) => ({ ...prev, sheets: [...prev.sheets, newSheet] }));
    setSelectedSheetKey(key);
  };

  const handleDeleteSheet = (sheetKey: string) => {
    if (draft.sheets.length <= 1) {
      message.warning('至少保留 1 个工作表');
      return;
    }
    const nextSheets = draft.sheets.filter((s) => s.key !== sheetKey);
    setDraft((prev) => ({ ...prev, sheets: nextSheets }));
    if (selectedSheetKey === sheetKey && nextSheets[0]) {
      setSelectedSheetKey(nextSheets[0].key);
    }
  };

  const handleAddColumn = () => {
    if (!activeSheet) return;
    const cIdx = activeSheet.columns.length + 1;
    const newCol: CollectionColumn = {
      key: `col_${Date.now().toString(36)}_${cIdx}`,
      label: `新字段 ${cIdx}`,
      en_label: `Field ${cIdx}`,
      group: activeSheet.columns[activeSheet.columns.length - 1]?.group || '评估参数',
      data_type: 'score',
      width: 118,
      required: false,
      is_pii: false,
      frozen: false,
      visit_code: draft.visit_codes[0] || '',
      metric_key: `field_${cIdx}`,
      min_val: 0,
      max_val: 3,
      alert_gt: 0,
      options: [],
      formula: '',
    };
    updateSheet(activeSheet.key, (s) => ({
      ...s,
      columns: [...s.columns, newCol],
    }));
  };

  const handleUpdateColumn = (
    colIndex: number,
    patch: Partial<CollectionColumn>
  ) => {
    if (!activeSheet) return;
    updateSheet(activeSheet.key, (s) => ({
      ...s,
      columns: s.columns.map((c, idx) => (idx === colIndex ? { ...c, ...patch } : c)),
    }));
  };

  const handleMoveColumn = (colIndex: number, delta: -1 | 1) => {
    if (!activeSheet) return;
    const target = colIndex + delta;
    if (target < 0 || target >= activeSheet.columns.length) return;
    updateSheet(activeSheet.key, (s) => {
      const next = s.columns.slice();
      const [moved] = next.splice(colIndex, 1);
      next.splice(target, 0, moved);
      return { ...s, columns: next };
    });
  };

  const handleDeleteColumn = (colIndex: number) => {
    if (!activeSheet) return;
    if (activeSheet.columns.length <= 1) {
      message.warning('每个工作表至少保留 1 列');
      return;
    }
    updateSheet(activeSheet.key, (s) => ({
      ...s,
      columns: s.columns.filter((_, idx) => idx !== colIndex),
    }));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <Alert
        type="info"
        showIcon
        message="可微调数据采集蓝图（对照方案 / CRF 自由增删列、分组表头、量表范围与隐私 PII 脱敏标记）"
        description="保存蓝图后，在线类 Excel 录入表、导出的 .xlsx 采集模板以及脱敏 Raw Data.xlsx 会自动保持结构一致。"
      />

      {/* 顶部访视节点与保存条 */}
      <div
        className="cr-subtle-panel"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
        <Space wrap size={8}>
          <span style={{ fontWeight: 650, color: '#0F172A', fontSize: 13 }}>
            研究访视节点：
          </span>
          {draft.visit_codes.map((code) => (
            <Tag
              key={code}
              color="cyan"
              closable={canEdit && draft.visit_codes.length > 1}
              onClose={() => handleRemoveVisit(code)}
            >
              {code}
            </Tag>
          ))}
          {canEdit && (
            <Space.Compact size="small">
              <Input
                style={{ width: 90 }}
                placeholder="如 W4 / D28"
                value={newVisitInput}
                onChange={(e) => setNewVisitInput(e.target.value)}
                onPressEnter={handleAddVisit}
              />
              <Button icon={<PlusOutlined />} onClick={handleAddVisit}>
                添加访视
              </Button>
            </Space.Compact>
          )}
        </Space>

        {canEdit && (
          <Button
            type="primary"
            icon={<SaveOutlined />}
            loading={saving}
            onClick={() => void onSaveBlueprint(draft)}
          >
            保存蓝图变更
          </Button>
        )}
      </div>

      {/* 左右分栏：左侧工作表清单，右侧列结构编辑 */}
      <div className="blueprint-split-layout">
        <div className="cr-section-box" style={{ padding: 14 }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 10,
            }}
          >
            <strong style={{ color: '#0F172A', fontSize: 13.5 }}>
              工作表清单（{draft.sheets.length}）
            </strong>
            {canEdit && (
              <Button
                size="small"
                icon={<PlusOutlined />}
                onClick={handleAddCustomSheet}
              >
                新增工作表
              </Button>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {draft.sheets.map((sheet) => {
              const active = sheet.key === activeSheet?.key;
              return (
                <div
                  key={sheet.key}
                  className={`dataset-list-item${active ? ' active' : ''}`}
                  onClick={() => setSelectedSheetKey(sheet.key)}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div
                      style={{
                        fontWeight: 650,
                        fontSize: 13,
                        color: sheet.enabled ? '#0F172A' : '#94A3B8',
                      }}
                    >
                      {sheet.title}
                    </div>
                    <div style={{ fontSize: 11.5, color: '#64748B', marginTop: 2 }}>
                      {sheet.en_title} · {sheet.columns.length} 列
                    </div>
                  </div>
                  <Space
                    size={4}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Switch
                      size="small"
                      disabled={!canEdit}
                      checked={sheet.enabled}
                      onChange={(checked) =>
                        updateSheet(sheet.key, (s) => ({ ...s, enabled: checked }))
                      }
                    />
                    {canEdit && draft.sheets.length > 1 && (
                      <Popconfirm
                        title={`删除工作表「${sheet.title}」？`}
                        okText="删除"
                        cancelText="取消"
                        onConfirm={() => handleDeleteSheet(sheet.key)}
                      >
                        <Button
                          size="small"
                          type="text"
                          danger
                          icon={<DeleteOutlined />}
                        />
                      </Popconfirm>
                    )}
                  </Space>
                </div>
              );
            })}
          </div>
        </div>

        <div className="cr-section-box" style={{ minWidth: 0 }}>
          {activeSheet && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                  gap: 10,
                }}
              >
                <div>
                  <div style={{ fontSize: 12, color: '#64748B', marginBottom: 4 }}>
                    工作表中文名
                  </div>
                  <Input
                    disabled={!canEdit}
                    value={activeSheet.title}
                    onChange={(e) =>
                      updateSheet(activeSheet.key, (s) => ({
                        ...s,
                        title: e.target.value,
                      }))
                    }
                  />
                </div>
                <div>
                  <div style={{ fontSize: 12, color: '#64748B', marginBottom: 4 }}>
                    英文工作表名（用于导出 Raw Data）
                  </div>
                  <Input
                    disabled={!canEdit}
                    value={activeSheet.en_title}
                    onChange={(e) =>
                      updateSheet(activeSheet.key, (s) => ({
                        ...s,
                        en_title: e.target.value,
                      }))
                    }
                  />
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <strong style={{ fontSize: 13.5, color: '#0F172A' }}>
                  列定义（{activeSheet.columns.length} 列）
                </strong>
                {canEdit && (
                  <Button
                    size="small"
                    type="dashed"
                    icon={<PlusOutlined />}
                    onClick={handleAddColumn}
                  >
                    新增一列
                  </Button>
                )}
              </div>

              <div style={{ overflowX: 'auto' }}>
                <table className="blueprint-col-table">
                  <thead>
                    <tr>
                      <th style={{ width: 64 }}>顺序</th>
                      <th style={{ minWidth: 135 }}>分组表头 (Row 1)</th>
                      <th style={{ minWidth: 135 }}>中文列名</th>
                      <th style={{ minWidth: 140 }}>英文列名</th>
                      <th style={{ width: 105 }}>数据类型</th>
                      <th style={{ width: 78 }}>访视</th>
                      <th style={{ width: 136 }}>范围 / 警示(&gt;)</th>
                      <th style={{ minWidth: 150 }}>下拉选项（逗号分隔）</th>
                      <th style={{ width: 78 }}>
                        <LockOutlined /> PII
                      </th>
                      {canEdit && <th style={{ width: 46 }}>删</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {activeSheet.columns.map((col, idx) => (
                      <tr key={`${col.key}-${idx}`}>
                        <td>
                          <Space size={2}>
                            <Button
                              size="small"
                              type="text"
                              disabled={!canEdit || idx === 0}
                              icon={<ArrowUpOutlined />}
                              onClick={() => handleMoveColumn(idx, -1)}
                            />
                            <Button
                              size="small"
                              type="text"
                              disabled={!canEdit || idx === activeSheet.columns.length - 1}
                              icon={<ArrowDownOutlined />}
                              onClick={() => handleMoveColumn(idx, 1)}
                            />
                          </Space>
                        </td>
                        <td>
                          <Input
                            size="small"
                            disabled={!canEdit}
                            value={col.group}
                            onChange={(e) =>
                              handleUpdateColumn(idx, { group: e.target.value })
                            }
                          />
                        </td>
                        <td>
                          <Input
                            size="small"
                            disabled={!canEdit}
                            value={col.label}
                            onChange={(e) =>
                              handleUpdateColumn(idx, { label: e.target.value })
                            }
                          />
                        </td>
                        <td>
                          <Input
                            size="small"
                            disabled={!canEdit}
                            value={col.en_label}
                            onChange={(e) =>
                              handleUpdateColumn(idx, { en_label: e.target.value })
                            }
                          />
                        </td>
                        <td>
                          <Select
                            size="small"
                            disabled={!canEdit}
                            style={{ width: '100%' }}
                            value={col.data_type}
                            options={DATA_TYPE_OPTIONS}
                            onChange={(v) =>
                              handleUpdateColumn(idx, { data_type: v })
                            }
                          />
                        </td>
                        <td>
                          <Input
                            size="small"
                            disabled={!canEdit}
                            placeholder="D0"
                            value={col.visit_code}
                            onChange={(e) =>
                              handleUpdateColumn(idx, { visit_code: e.target.value })
                            }
                          />
                        </td>
                        <td>
                          {col.data_type === 'number' || col.data_type === 'score' ? (
                            <Space size={2}>
                              <InputNumber
                                size="small"
                                controls={false}
                                disabled={!canEdit}
                                placeholder="min"
                                style={{ width: 42 }}
                                value={col.min_val}
                                onChange={(v) =>
                                  handleUpdateColumn(idx, {
                                    min_val: v === null ? null : Number(v),
                                  })
                                }
                              />
                              <InputNumber
                                size="small"
                                controls={false}
                                disabled={!canEdit}
                                placeholder="max"
                                style={{ width: 42 }}
                                value={col.max_val}
                                onChange={(v) =>
                                  handleUpdateColumn(idx, {
                                    max_val: v === null ? null : Number(v),
                                  })
                                }
                              />
                              <InputNumber
                                size="small"
                                controls={false}
                                disabled={!canEdit}
                                placeholder=">?"
                                style={{ width: 42 }}
                                value={col.alert_gt}
                                onChange={(v) =>
                                  handleUpdateColumn(idx, {
                                    alert_gt: v === null ? null : Number(v),
                                  })
                                }
                              />
                            </Space>
                          ) : (
                            <span style={{ color: '#94A3B8', fontSize: 12 }}>—</span>
                          )}
                        </td>
                        <td>
                          {col.data_type === 'select' ? (
                            <Input
                              size="small"
                              disabled={!canEdit}
                              placeholder="Yes, No"
                              value={col.options.join(', ')}
                              onChange={(e) =>
                                handleUpdateColumn(idx, {
                                  options: e.target.value
                                    .split(/[,，]/)
                                    .map((s) => s.trim())
                                    .filter(Boolean),
                                })
                              }
                            />
                          ) : (
                            <span style={{ color: '#94A3B8', fontSize: 12 }}>—</span>
                          )}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <Switch
                            size="small"
                            disabled={!canEdit}
                            checked={col.is_pii}
                            onChange={(checked) =>
                              handleUpdateColumn(idx, { is_pii: checked })
                            }
                          />
                        </td>
                        {canEdit && (
                          <td>
                            <Button
                              size="small"
                              type="text"
                              danger
                              disabled={col.key === 'subject_no'}
                              icon={<DeleteOutlined />}
                              onClick={() => handleDeleteColumn(idx)}
                            />
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
