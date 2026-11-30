import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  CalendarOutlined,
  CheckCircleOutlined,
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  SaveOutlined,
  SyncOutlined,
  ThunderboltOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Checkbox,
  DatePicker,
  Empty,
  Input,
  InputNumber,
  Popconfirm,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Tooltip,
  message,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import dayjs, { type Dayjs } from 'dayjs';
import { useEffect, useMemo, useState } from 'react';
import {
  applyVisitTemplate,
  deleteCalendarEvent,
  replaceProjectVisitNodes,
  syncProjectCalendar,
} from '../api/subiClient';
import type {
  CalendarEventItem,
  CalendarSyncResult,
  ProjectItem,
  ProjectTestStage,
  ProjectVisitNode,
  VisitTemplate,
} from '../api/types';
import {
  computeVisitDate,
  formatAssignmentPerson,
  formatDayOffset,
  summarizeVisitCoverage,
  validateVisitNodeDrafts,
  type VisitNodeDraft,
} from '../utils/projectScheduleHelpers';
import { StatusPill } from './StatusPill';

const SYNC_SLOT_OPTIONS = [
  { label: '上午', value: '上午' },
  { label: '下午', value: '下午' },
  { label: '晚上', value: '晚上' },
];

function nodesToDrafts(nodes: ProjectVisitNode[]): VisitNodeDraft[] {
  return nodes.map((n, idx) => ({
    key: `node-${n.id ?? idx}-${n.node_code}`,
    node_code: n.node_code,
    name: n.name,
    day_offset: n.day_offset,
    notes: n.notes || '',
  }));
}

function nextNodeCode(drafts: VisitNodeDraft[]): string {
  const existing = new Set(drafts.map((d) => d.node_code.trim()));
  let idx = drafts.length;
  while (existing.has(`V${idx}`)) {
    idx += 1;
  }
  return `V${idx}`;
}

export function ProjectVisitScheduleTab({
  token,
  project,
  visitNodes,
  templates,
  testStages,
  calendarEvents,
  loading,
  canEdit,
  onDataChanged,
  onJumpToTestStages,
}: {
  token: string;
  project: ProjectItem;
  visitNodes: ProjectVisitNode[];
  templates: VisitTemplate[];
  testStages: ProjectTestStage[];
  calendarEvents: CalendarEventItem[];
  loading: boolean;
  canEdit: boolean;
  onDataChanged: () => Promise<void>;
  onJumpToTestStages?: () => void;
}) {
  const [selectedTemplateId, setSelectedTemplateId] = useState<number | undefined>();
  const [applyingTemplate, setApplyingTemplate] = useState(false);

  const [editingNodes, setEditingNodes] = useState(false);
  const [drafts, setDrafts] = useState<VisitNodeDraft[]>([]);
  const [savingNodes, setSavingNodes] = useState(false);

  const [baselineDate, setBaselineDate] = useState<Dayjs | null>(() => {
    if (project.baseline_date && dayjs(project.baseline_date).isValid()) {
      return dayjs(project.baseline_date);
    }
    return dayjs();
  });
  const [syncSlots, setSyncSlots] = useState<string[]>(['上午']);
  const [replaceAuto, setReplaceAuto] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncResult, setLastSyncResult] = useState<CalendarSyncResult | null>(null);

  useEffect(() => {
    if (project.baseline_date && dayjs(project.baseline_date).isValid()) {
      setBaselineDate(dayjs(project.baseline_date));
    }
  }, [project.id, project.baseline_date]);

  useEffect(() => {
    if (!selectedTemplateId && templates.length > 0) {
      setSelectedTemplateId(templates[0].id);
    }
  }, [templates, selectedTemplateId]);

  useEffect(() => {
    setEditingNodes(false);
    setLastSyncResult(null);
  }, [project.id]);

  const coverage = useMemo(
    () => summarizeVisitCoverage(visitNodes, testStages),
    [visitNodes, testStages]
  );

  const selectedTemplate = useMemo(
    () => templates.find((t) => t.id === selectedTemplateId) || null,
    [templates, selectedTemplateId]
  );

  const effectiveBaselineStr = baselineDate
    ? baselineDate.format('YYYY-MM-DD')
    : project.baseline_date || null;

  const autoEventCount = useMemo(
    () => calendarEvents.filter((e) => e.is_auto_generated).length,
    [calendarEvents]
  );

  const startEditNodes = () => {
    if (visitNodes.length > 0) {
      setDrafts(nodesToDrafts(visitNodes));
    } else {
      setDrafts([
        { key: `new-${Date.now()}-0`, node_code: 'V0', name: '基线访视', day_offset: 0, notes: '' },
        { key: `new-${Date.now()}-1`, node_code: 'V1', name: '第 7 天回访', day_offset: 7, notes: '' },
      ]);
    }
    setEditingNodes(true);
  };

  const updateDraft = (key: string, patch: Partial<VisitNodeDraft>) => {
    setDrafts((prev) => prev.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  };

  const addDraftRow = () => {
    setDrafts((prev) => {
      const lastOffset = prev.length > 0 ? prev[prev.length - 1].day_offset ?? 0 : -7;
      return [
        ...prev,
        {
          key: `new-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          node_code: nextNodeCode(prev),
          name: '',
          day_offset: lastOffset + 7,
          notes: '',
        },
      ];
    });
  };

  const removeDraftRow = (key: string) => {
    setDrafts((prev) => prev.filter((row) => row.key !== key));
  };

  const moveDraftRow = (index: number, delta: -1 | 1) => {
    setDrafts((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const handleSaveNodes = async () => {
    const validated = validateVisitNodeDrafts(drafts);
    if (!validated.ok) {
      message.warning(validated.error);
      return;
    }
    setSavingNodes(true);
    try {
      await replaceProjectVisitNodes(token, project.id, validated.nodes);
      message.success(`已保存 ${validated.nodes.length} 个访视节点`);
      setEditingNodes(false);
      await onDataChanged();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '保存访视节点失败');
    } finally {
      setSavingNodes(false);
    }
  };

  const handleApplyTemplate = async () => {
    if (!selectedTemplateId) return;
    setApplyingTemplate(true);
    try {
      const res = await applyVisitTemplate(token, project.id, selectedTemplateId);
      message.success(res.message || '访视模板已应用');
      setEditingNodes(false);
      await onDataChanged();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '应用模板失败');
    } finally {
      setApplyingTemplate(false);
    }
  };

  const handleSyncCalendar = async () => {
    if (!baselineDate) {
      message.warning('请先选择基线日期');
      return;
    }
    if (syncSlots.length === 0) {
      message.warning('请至少选择一个同步时段');
      return;
    }
    setSyncing(true);
    try {
      const res = await syncProjectCalendar(token, project.id, {
        baseline_date: baselineDate.format('YYYY-MM-DD'),
        replace_auto: replaceAuto,
        time_slots: syncSlots,
      });
      setLastSyncResult(res);
      message.success(
        `已生成 ${res.created_count} 条回访日历事件（时段：${res.time_slots.join('、')}）`
      );
      await onDataChanged();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '同步项目日历失败');
    } finally {
      setSyncing(false);
    }
  };

  const handleDeleteEvent = async (eventId: number) => {
    try {
      await deleteCalendarEvent(token, eventId);
      message.success('日历事件已删除');
      await onDataChanged();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '删除事件失败');
    }
  };

  const readonlyColumns: ColumnsType<ProjectVisitNode> = [
    {
      title: '序号',
      width: 64,
      render: (_, __, idx) => (
        <span className="tabular-nums" style={{ color: '#64748B' }}>
          {idx + 1}
        </span>
      ),
    },
    {
      title: '节点代号',
      dataIndex: 'node_code',
      width: 110,
      render: (code: string) => <StatusPill label={code} tone="blue" />,
    },
    {
      title: '访视名称',
      dataIndex: 'name',
      render: (name: string) => <strong style={{ color: '#0F172A' }}>{name}</strong>,
    },
    {
      title: '相对基线',
      dataIndex: 'day_offset',
      width: 120,
      render: (offset: number) => (
        <span className="tabular-nums" style={{ fontWeight: 600, color: '#0D5C75' }}>
          {formatDayOffset(offset)}
        </span>
      ),
    },
    {
      title: '预计日期',
      width: 130,
      render: (_, node) => {
        const dt = computeVisitDate(project.baseline_date, node.day_offset);
        return (
          <span className="tabular-nums" style={{ color: dt ? '#0F172A' : '#94A3B8' }}>
            {dt || '待设基线日'}
          </span>
        );
      },
    },
    {
      title: '已配测试环节',
      width: 140,
      render: (_, node) => {
        const linked = coverage.byCode[node.node_code] || [];
        return linked.length > 0 ? (
          <StatusPill label={`${linked.length} 项环节`} tone="teal" />
        ) : (
          <StatusPill label="待配置环节" tone="amber" />
        );
      },
    },
    {
      title: '备注',
      dataIndex: 'notes',
      ellipsis: true,
      render: (val?: string | null) => val || '—',
    },
  ];

  const eventColumns: ColumnsType<CalendarEventItem> = [
    {
      title: '日期 / 时段',
      width: 165,
      render: (_, ev) => (
        <Space size={6}>
          <span className="tabular-nums" style={{ fontWeight: 600, color: '#0F172A' }}>
            {ev.event_date}
          </span>
          <Tag color={ev.time_slot === '上午' ? 'cyan' : ev.time_slot === '下午' ? 'blue' : 'purple'}>
            {ev.time_slot || '上午'}
          </Tag>
        </Space>
      ),
    },
    {
      title: '日历事项',
      dataIndex: 'title',
      render: (title: string, ev) => (
        <div>
          <span style={{ fontWeight: 600, color: '#0F172A' }}>{title}</span>
          <span style={{ marginLeft: 8 }}>
            <StatusPill
              label={ev.is_auto_generated ? '自动访视' : '手动事项'}
              tone={ev.is_auto_generated ? 'teal' : 'gray'}
            />
          </span>
        </div>
      ),
    },
    {
      title: '人员安排（含测试环节自动联动）',
      render: (_, ev) => {
        const items = ev.assignments || [];
        if (items.length === 0) {
          return <span style={{ color: '#94A3B8', fontSize: 12.5 }}>暂无人员安排</span>;
        }
        return (
          <Space size={[6, 6]} wrap>
            {items.map((a) => {
              const isStage = a.source_type === 'test_stage';
              return (
                <Tag
                  key={a.id}
                  color={isStage ? 'processing' : 'default'}
                  style={{ marginInlineEnd: 0 }}
                >
                  {isStage ? '[测试环节] ' : '[人工] '}
                  {formatAssignmentPerson(a.employee_id, a.employee_full_name)}
                  {a.role_name ? ` · ${a.role_name}` : ''}
                </Tag>
              );
            })}
          </Space>
        );
      },
    },
    ...(canEdit
      ? [
          {
            title: '操作',
            width: 84,
            render: (_: unknown, ev: CalendarEventItem) => (
              <Popconfirm
                title={ev.is_auto_generated ? '删除自动日历事件？' : '删除手动日历事项？'}
                description={
                  ev.is_auto_generated
                    ? '删除后会移除该事件的自动人员安排；下次重新同步项目日历时会再次生成。'
                    : '删除后不可恢复。'
                }
                okText="确认删除"
                cancelText="取消"
                onConfirm={() => void handleDeleteEvent(ev.id)}
              >
                <Button size="small" type="text" danger icon={<DeleteOutlined />} />
              </Popconfirm>
            ),
          },
        ]
      : []),
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* 顶部访视节奏时间轴总览 */}
      <div className="cr-subtle-panel">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
            marginBottom: visitNodes.length > 0 ? 12 : 0,
          }}
        >
          <Space size={16} wrap className="tabular-nums">
            <span>
              <strong style={{ color: '#334155' }}>项目基线日：</strong>
              <span style={{ color: '#0D5C75', fontWeight: 650 }}>
                {project.baseline_date || '尚未同步设定'}
              </span>
            </span>
            <span>
              <strong style={{ color: '#334155' }}>访视节点：</strong>
              {visitNodes.length} 个
            </span>
            <span>
              <strong style={{ color: '#334155' }}>项目日历事件：</strong>
              {calendarEvents.length} 条（自动 {autoEventCount} 条）
            </span>
          </Space>
          {onJumpToTestStages && visitNodes.length > 0 && (
            <Button size="small" onClick={onJumpToTestStages}>
              前往维护测试环节 ({testStages.length}) →
            </Button>
          )}
        </div>

        {visitNodes.length > 0 && (
          <div className="visit-timeline-strip">
            {visitNodes.map((node) => {
              const dt = computeVisitDate(project.baseline_date, node.day_offset);
              const stageCount = (coverage.byCode[node.node_code] || []).length;
              return (
                <div key={node.id} className="visit-timeline-chip">
                  <div className="visit-timeline-chip-head">
                    <span className="visit-timeline-code">{node.node_code}</span>
                    <span className="visit-timeline-offset tabular-nums">
                      {formatDayOffset(node.day_offset)}
                    </span>
                  </div>
                  <div className="visit-timeline-name">{node.name}</div>
                  <div className="visit-timeline-foot tabular-nums">
                    <span>{dt || '基线日未设'}</span>
                    <span style={{ color: stageCount > 0 ? '#0F766E' : '#B45309' }}>
                      {stageCount > 0 ? `${stageCount} 项测试` : '待配测试'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 一、标准访视模板与节点配置 */}
      <div className="cr-section-box">
        <div className="cr-section-box-head">
          <div>
            <h3 className="cr-section-box-title">1. 访视节点配置</h3>
            <p className="cr-section-box-sub">
              可一键套用标准访视模板，或按临床方案直接增删与调整相对基线天数。
            </p>
          </div>
          {canEdit && (
            <Space wrap>
              {!editingNodes ? (
                <Button icon={<EditOutlined />} onClick={startEditNodes}>
                  {visitNodes.length > 0 ? '编辑访视节点' : '手动添加节点'}
                </Button>
              ) : (
                <>
                  <Button icon={<PlusOutlined />} onClick={addDraftRow}>
                    添加节点
                  </Button>
                  <Button onClick={() => setEditingNodes(false)}>取消</Button>
                  <Button
                    type="primary"
                    icon={<SaveOutlined />}
                    loading={savingNodes}
                    onClick={() => void handleSaveNodes()}
                  >
                    保存节点
                  </Button>
                </>
              )}
            </Space>
          )}
        </div>

        {canEdit && templates.length > 0 && !editingNodes && (
          <div className="cr-template-bar">
            <Space wrap size={10} style={{ width: '100%', justifyContent: 'space-between' }}>
              <Space wrap size={10}>
                <span style={{ fontWeight: 600, color: '#334155', fontSize: 13 }}>
                  <ThunderboltOutlined style={{ color: '#0D5C75', marginRight: 6 }} />
                  标准模板：
                </span>
                <Select
                  style={{ minWidth: 260 }}
                  value={selectedTemplateId}
                  onChange={setSelectedTemplateId}
                  options={templates.map((t) => ({
                    value: t.id,
                    label: `${t.name}（${t.nodes.length} 节点）`,
                  }))}
                />
                {selectedTemplate && (
                  <Space size={4} wrap>
                    {selectedTemplate.nodes.map((n) => (
                      <Tag key={`${selectedTemplate.id}-${n.node_code}`} style={{ margin: 0 }}>
                        {n.node_code} {n.day_offset === 0 ? 'D0' : `+${n.day_offset}天`}
                      </Tag>
                    ))}
                  </Space>
                )}
              </Space>

              {visitNodes.length > 0 ? (
                <Popconfirm
                  title="套用模板将替换当前全部访视节点"
                  description="替换后请检查已配置的测试环节与项目日历是否需要重新同步。"
                  okText="确认替换"
                  cancelText="取消"
                  onConfirm={() => void handleApplyTemplate()}
                >
                  <Button loading={applyingTemplate}>应用到本项目</Button>
                </Popconfirm>
              ) : (
                <Button
                  type="primary"
                  loading={applyingTemplate}
                  onClick={() => void handleApplyTemplate()}
                >
                  应用到本项目
                </Button>
              )}
            </Space>
          </div>
        )}

        {editingNodes ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <Table
              rowKey="key"
              size="small"
              pagination={false}
              dataSource={drafts}
              columns={[
                {
                  title: '排序',
                  width: 84,
                  render: (_, __, idx) => (
                    <Space size={2}>
                      <Button
                        size="small"
                        type="text"
                        icon={<ArrowUpOutlined />}
                        disabled={idx === 0}
                        onClick={() => moveDraftRow(idx, -1)}
                      />
                      <Button
                        size="small"
                        type="text"
                        icon={<ArrowDownOutlined />}
                        disabled={idx === drafts.length - 1}
                        onClick={() => moveDraftRow(idx, 1)}
                      />
                    </Space>
                  ),
                },
                {
                  title: '节点代号 *',
                  width: 120,
                  render: (_, row) => (
                    <Input
                      value={row.node_code}
                      placeholder="如 V0"
                      onChange={(e) => updateDraft(row.key, { node_code: e.target.value })}
                    />
                  ),
                },
                {
                  title: '节点名称 *',
                  width: 220,
                  render: (_, row) => (
                    <Input
                      value={row.name}
                      placeholder="如 基线访视 / 第 7 天回访"
                      onChange={(e) => updateDraft(row.key, { name: e.target.value })}
                    />
                  ),
                },
                {
                  title: '相对基线(天) *',
                  width: 135,
                  render: (_, row) => (
                    <InputNumber
                      style={{ width: '100%' }}
                      precision={0}
                      value={row.day_offset}
                      onChange={(val) =>
                        updateDraft(row.key, {
                          day_offset: typeof val === 'number' ? val : null,
                        })
                      }
                    />
                  ),
                },
                {
                  title: '预计日期预览',
                  width: 120,
                  render: (_, row) => {
                    const dt =
                      row.day_offset !== null
                        ? computeVisitDate(effectiveBaselineStr, row.day_offset)
                        : null;
                    return (
                      <span className="tabular-nums" style={{ color: '#64748B', fontSize: 12.5 }}>
                        {dt || '—'}
                      </span>
                    );
                  },
                },
                {
                  title: '备注',
                  render: (_, row) => (
                    <Input
                      value={row.notes}
                      placeholder="可选说明"
                      onChange={(e) => updateDraft(row.key, { notes: e.target.value })}
                    />
                  ),
                },
                {
                  title: '',
                  width: 52,
                  render: (_, row) => (
                    <Button
                      size="small"
                      type="text"
                      danger
                      icon={<DeleteOutlined />}
                      disabled={drafts.length <= 1}
                      onClick={() => removeDraftRow(row.key)}
                    />
                  ),
                },
              ]}
            />
          </div>
        ) : visitNodes.length === 0 ? (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="该项目尚未配置访视节点，请套用上方标准模板或点击「手动添加节点」"
          />
        ) : (
          <Table
            rowKey="id"
            size="middle"
            loading={loading}
            pagination={false}
            dataSource={visitNodes}
            columns={readonlyColumns}
          />
        )}
      </div>

      {/* 二、基线日期与项目日历同步 */}
      {canEdit && (
        <div className="cr-section-box">
          <div className="cr-section-box-head">
            <div>
              <h3 className="cr-section-box-title">2. 同步到项目日历</h3>
              <p className="cr-section-box-sub">
                按基线日期与选中时段批量生成访视日历事件，并自动为已配置的测试环节同步负责人安排。
              </p>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: '14px 24px',
              padding: '14px 16px',
              background: '#F8FAFC',
              borderRadius: 12,
              border: '1px solid #E2E8F0',
            }}
          >
            <div>
              <div style={{ fontSize: 12, color: '#64748B', marginBottom: 4, fontWeight: 600 }}>
                基线日期（D0）
              </div>
              <DatePicker
                value={baselineDate}
                onChange={setBaselineDate}
                format="YYYY-MM-DD"
                allowClear={false}
                style={{ width: 165 }}
              />
            </div>

            <div>
              <div style={{ fontSize: 12, color: '#64748B', marginBottom: 6, fontWeight: 600 }}>
                同步时段（可多选）
              </div>
              <Checkbox.Group
                options={SYNC_SLOT_OPTIONS}
                value={syncSlots}
                onChange={(vals) => setSyncSlots(vals as string[])}
              />
            </div>

            <div>
              <div style={{ fontSize: 12, color: '#64748B', marginBottom: 6, fontWeight: 600 }}>
                覆盖旧自动事件
              </div>
              <Tooltip title="开启后会重建自动访视事件与测试环节自动安排，已有人工安排不会被删除。">
                <Space size={8}>
                  <Switch checked={replaceAuto} onChange={setReplaceAuto} />
                  <span style={{ fontSize: 12.5, color: '#475569' }}>
                    {replaceAuto ? '重建自动事件（保留人工安排）' : '仅追加不覆盖'}
                  </span>
                </Space>
              </Tooltip>
            </div>

            <div style={{ marginLeft: 'auto' }}>
              <Button
                type="primary"
                icon={<SyncOutlined />}
                loading={syncing}
                disabled={visitNodes.length === 0 || syncSlots.length === 0 || !baselineDate}
                onClick={() => void handleSyncCalendar()}
              >
                生成 / 同步回访日历
              </Button>
            </div>
          </div>

          {visitNodes.length > 0 && baselineDate && syncSlots.length > 0 && (
            <div style={{ marginTop: 10, fontSize: 12.5, color: '#64748B' }}>
              <CalendarOutlined style={{ marginRight: 6, color: '#0D5C75' }} />
              预计本次生成{' '}
              <strong className="tabular-nums" style={{ color: '#0F172A' }}>
                {visitNodes.length * syncSlots.length}
              </strong>{' '}
              条日历事件（{visitNodes.length} 个访视节点 × {syncSlots.join('、')}），
              日期范围：
              <span className="tabular-nums" style={{ fontWeight: 600, color: '#0D5C75' }}>
                {computeVisitDate(
                  baselineDate.format('YYYY-MM-DD'),
                  Math.min(...visitNodes.map((n) => n.day_offset))
                )}{' '}
                ～{' '}
                {computeVisitDate(
                  baselineDate.format('YYYY-MM-DD'),
                  Math.max(...visitNodes.map((n) => n.day_offset))
                )}
              </span>
              。
            </div>
          )}

          {lastSyncResult && (
            <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <Alert
                type="success"
                showIcon
                icon={<CheckCircleOutlined />}
                message={`日历同步完成：共生成 ${lastSyncResult.created_count} 条访视事件（基线 ${lastSyncResult.baseline_date} · ${lastSyncResult.time_slots.join('、')}）`}
                description={
                  lastSyncResult.test_stage_assignment_sync
                    ? `测试环节人员安排自动同步：新增 ${lastSyncResult.test_stage_assignment_sync.created} 条，更新 ${lastSyncResult.test_stage_assignment_sync.updated} 条，清理 ${lastSyncResult.test_stage_assignment_sync.deleted} 条。`
                    : undefined
                }
              />

              {lastSyncResult.conflicts && lastSyncResult.conflicts.length > 0 && (
                <Alert
                  type="warning"
                  showIcon
                  icon={<WarningOutlined />}
                  message={`检测到 ${lastSyncResult.conflicts.length} 项跨项目人员冲突预警（同人、同日、同时段多项目）`}
                  description={
                    <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                      {lastSyncResult.conflicts.map((c, idx) => (
                        <li key={`${c.employee_id}-${c.assignment_date}-${c.time_slot}-${idx}`}>
                          <strong>
                            {formatAssignmentPerson(c.employee_id, c.employee_full_name)}
                          </strong>{' '}
                          在 <span className="tabular-nums">{c.assignment_date}</span>{' '}
                          {c.time_slot || '全天'} 同时涉及 {c.project_count} 个项目：
                          {c.projects
                            .map((p) => p.project_name || `项目#${p.project_id}`)
                            .join('、')}
                        </li>
                      ))}
                    </ul>
                  }
                />
              )}
            </div>
          )}
        </div>
      )}

      {/* 三、本项目日历事件预览 */}
      <div className="cr-section-box">
        <div className="cr-section-box-head">
          <div>
            <h3 className="cr-section-box-title">
              3. 本项目日历事件（{calendarEvents.length}）
            </h3>
            <p className="cr-section-box-sub">
              测试环节自动生成的人员安排标注为「测试环节」，如需变更负责人请回到「测试环节」Tab 修改。
            </p>
          </div>
        </div>
        {calendarEvents.length === 0 ? (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="本项目尚无日历事件，配置访视节点后点击上方「生成 / 同步回访日历」即可自动生成"
          />
        ) : (
          <Table
            rowKey="id"
            size="middle"
            loading={loading}
            dataSource={calendarEvents}
            columns={eventColumns}
            pagination={{ pageSize: 10, hideOnSinglePage: true }}
          />
        )}
      </div>
    </div>
  );
}
