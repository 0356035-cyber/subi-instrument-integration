import {
  DeleteOutlined,
  EditOutlined,
  ExperimentOutlined,
  PlusOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Drawer,
  Empty,
  Form,
  Input,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
  message,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useMemo, useState } from 'react';
import {
  createProjectTestStage,
  deleteProjectTestStage,
  updateProjectTestStage,
} from '../api/subiClient';
import {
  TEST_STAGE_TYPES,
  type ProjectItem,
  type ProjectOwnerCandidate,
  type ProjectTestStage,
  type ProjectVisitNode,
} from '../api/types';
import {
  formatAssignmentPerson,
  formatStaffLabel,
  getStageNameFieldMeta,
  stageTypeTone,
  summarizeVisitCoverage,
} from '../utils/projectScheduleHelpers';
import { StatusPill } from './StatusPill';

export function ProjectTestStagesTab({
  token,
  project,
  visitNodes,
  testStaff,
  stages,
  loading,
  canEdit,
  onDataChanged,
  onJumpToSchedule,
  onJumpToMembers,
}: {
  token: string;
  project: ProjectItem;
  visitNodes: ProjectVisitNode[];
  testStaff: ProjectOwnerCandidate[];
  stages: ProjectTestStage[];
  loading: boolean;
  canEdit: boolean;
  onDataChanged: () => Promise<void>;
  onJumpToSchedule?: () => void;
  onJumpToMembers?: () => void;
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingStage, setEditingStage] = useState<ProjectTestStage | null>(null);
  const [saving, setSaving] = useState(false);
  const [filterType, setFilterType] = useState<string | undefined>();
  const [filterNodeCode, setFilterNodeCode] = useState<string | undefined>();
  const [form] = Form.useForm();

  const watchedStageType = Form.useWatch('stage_type', form) as string | undefined;
  const nameFieldMeta = getStageNameFieldMeta(watchedStageType || '临床评估');

  const staffById = useMemo(
    () => new Map(testStaff.map((s) => [s.employee_id, s])),
    [testStaff]
  );

  const nodesByCode = useMemo(
    () => new Map(visitNodes.map((n) => [n.node_code, n])),
    [visitNodes]
  );

  const coverage = useMemo(
    () => summarizeVisitCoverage(visitNodes, stages),
    [visitNodes, stages]
  );

  const filteredStages = useMemo(() => {
    return stages.filter((s) => {
      if (filterType && s.stage_type !== filterType) return false;
      if (filterNodeCode && !(s.visit_node_codes || []).includes(filterNodeCode)) {
        return false;
      }
      return true;
    });
  }, [stages, filterType, filterNodeCode]);

  const missingVisitNodes = visitNodes.length === 0;
  const missingStaff = testStaff.length === 0;
  const canCreateStage = canEdit && !missingVisitNodes && !missingStaff;

  const openCreateDrawer = () => {
    setEditingStage(null);
    form.resetFields();
    form.setFieldsValue({
      stage_type: TEST_STAGE_TYPES[0],
      responsible_employee_id: testStaff[0]?.employee_id,
      visit_node_codes: visitNodes.map((n) => n.node_code),
      description: '',
    });
    setDrawerOpen(true);
  };

  const openEditDrawer = (stage: ProjectTestStage) => {
    setEditingStage(stage);
    const validResponsible = staffById.has(stage.responsible_employee_id)
      ? stage.responsible_employee_id
      : undefined;
    const validCodes = (stage.visit_node_codes || []).filter((c) => nodesByCode.has(c));
    form.setFieldsValue({
      stage_type: stage.stage_type,
      name: stage.name,
      responsible_employee_id: validResponsible,
      visit_node_codes: validCodes,
      description: stage.description || '',
    });
    setDrawerOpen(true);
  };

  const handleSubmit = async () => {
    const values = await form.validateFields();
    const payload = {
      stage_type: values.stage_type,
      name: String(values.name || '').trim(),
      responsible_employee_id: values.responsible_employee_id,
      visit_node_codes: values.visit_node_codes || [],
      description: String(values.description || '').trim(),
    };
    setSaving(true);
    try {
      if (editingStage) {
        await updateProjectTestStage(token, project.id, editingStage.id, payload);
        message.success('测试环节已更新，关联日历人员安排已自动同步');
      } else {
        await createProjectTestStage(token, project.id, payload);
        message.success('测试环节已创建，关联日历人员安排已自动同步');
      }
      setDrawerOpen(false);
      setEditingStage(null);
      await onDataChanged();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '保存测试环节失败');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (stageId: number) => {
    try {
      await deleteProjectTestStage(token, project.id, stageId);
      message.success('测试环节已删除，对应自动日历安排已清理');
      await onDataChanged();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '删除测试环节失败');
    }
  };

  const columns: ColumnsType<ProjectTestStage> = [
    {
      title: '测试环节',
      render: (_, stage) => (
        <div>
          <Space size={8} wrap>
            <StatusPill label={stage.stage_type} tone={stageTypeTone(stage.stage_type)} />
            <strong style={{ color: '#0F172A', fontSize: 14 }}>{stage.name}</strong>
          </Space>
          {stage.description && (
            <div style={{ marginTop: 4, fontSize: 12.5, color: '#64748B', lineHeight: 1.5 }}>
              {stage.description}
            </div>
          )}
        </div>
      ),
    },
    {
      title: '负责工作人员',
      width: 210,
      render: (_, stage) => {
        const activeInProject = staffById.has(stage.responsible_employee_id);
        return (
          <Space direction="vertical" size={2}>
            <span style={{ fontWeight: 600, color: '#0F172A' }}>
              {formatAssignmentPerson(
                stage.responsible_employee_id,
                stage.responsible_full_name
              )}
            </span>
            {!activeInProject && (
              <Tag color="warning" style={{ marginInlineEnd: 0 }}>
                原负责人已不在项目成员中
              </Tag>
            )}
          </Space>
        );
      },
    },
    {
      title: '执行访视节点',
      width: 280,
      render: (_, stage) => (
        <Space size={[6, 6]} wrap>
          {(stage.visit_node_codes || []).map((code) => {
            const node = nodesByCode.get(code);
            if (!node) {
              return (
                <Tag key={code} color="error" style={{ marginInlineEnd: 0 }}>
                  {code}（节点已移除）
                </Tag>
              );
            }
            return (
              <Tag key={code} color="cyan" style={{ marginInlineEnd: 0 }}>
                {node.node_code} · {node.name}
              </Tag>
            );
          })}
        </Space>
      ),
    },
    ...(canEdit
      ? [
          {
            title: '操作',
            width: 140,
            render: (_: unknown, stage: ProjectTestStage) => (
              <Space size={4}>
                <Button
                  size="small"
                  icon={<EditOutlined />}
                  disabled={missingVisitNodes || missingStaff}
                  onClick={() => openEditDrawer(stage)}
                >
                  编辑
                </Button>
                <Popconfirm
                  title="确认删除该测试环节？"
                  description="将同步清理该环节自动生成的项目日历人员安排，不影响人工安排。"
                  okText="确认删除"
                  cancelText="取消"
                  onConfirm={() => void handleDelete(stage.id)}
                >
                  <Button size="small" danger icon={<DeleteOutlined />} />
                </Popconfirm>
              </Space>
            ),
          },
        ]
      : []),
  ];

  const editingStaffMissing =
    editingStage !== null && !staffById.has(editingStage.responsible_employee_id);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* 顶部说明与操作栏 */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <div style={{ fontWeight: 650, color: '#0F172A', fontSize: 15 }}>
            <ExperimentOutlined style={{ color: '#0D5C75', marginRight: 6 }} />
            项目测试环节与人员责任分配
          </div>
          <div style={{ fontSize: 12.5, color: '#64748B', marginTop: 4 }}>
            每个测试环节指定一名项目负责人或项目成员，并关联一个或多个访视节点；新增、修改或删除会自动同步到项目日历的人员安排中。
          </div>
        </div>

        {canEdit && (
          <Tooltip
            title={
              missingVisitNodes
                ? '请先在「排期与访视节点」配置访视节点'
                : missingStaff
                  ? '请先指定项目负责人或添加项目成员'
                  : undefined
            }
          >
            <Button
              type="primary"
              icon={<PlusOutlined />}
              disabled={!canCreateStage}
              onClick={openCreateDrawer}
            >
              新增测试环节
            </Button>
          </Tooltip>
        )}
      </div>

      {/* 前置条件缺失引导 */}
      {canEdit && (missingVisitNodes || missingStaff) && (
        <Alert
          type="warning"
          showIcon
          icon={<WarningOutlined />}
          message="创建或编辑测试环节前，需先完成以下前置配置"
          description={
            <Space wrap style={{ marginTop: 6 }}>
              {missingVisitNodes && (
                <span>
                  尚未配置项目访视节点
                  {onJumpToSchedule && (
                    <Button
                      size="small"
                      type="link"
                      style={{ paddingInline: 6 }}
                      onClick={onJumpToSchedule}
                    >
                      去配置访视节点 →
                    </Button>
                  )}
                </span>
              )}
              {missingStaff && (
                <span>
                  尚未指定启用的项目负责人或成员
                  {onJumpToMembers && (
                    <Button
                      size="small"
                      type="link"
                      style={{ paddingInline: 6 }}
                      onClick={onJumpToMembers}
                    >
                      去管理项目成员 →
                    </Button>
                  )}
                </span>
              )}
            </Space>
          }
        />
      )}

      {/* 访视节点覆盖概览 */}
      {visitNodes.length > 0 && (
        <div className="cr-subtle-panel">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 8,
              marginBottom: 10,
            }}
          >
            <span style={{ fontSize: 12.5, fontWeight: 650, color: '#334155' }}>
              访视节点覆盖情况（点击可按节点筛选）
            </span>
            {filterNodeCode && (
              <Button size="small" type="link" onClick={() => setFilterNodeCode(undefined)}>
                清除节点筛选
              </Button>
            )}
          </div>
          <Space size={[8, 8]} wrap>
            {visitNodes.map((node) => {
              const count = (coverage.byCode[node.node_code] || []).length;
              const active = filterNodeCode === node.node_code;
              return (
                <button
                  key={node.id}
                  type="button"
                  className={`visit-coverage-pill ${count > 0 ? 'covered' : 'uncovered'} ${
                    active ? 'active' : ''
                  }`}
                  onClick={() =>
                    setFilterNodeCode((prev) =>
                      prev === node.node_code ? undefined : node.node_code
                    )
                  }
                >
                  <span style={{ fontWeight: 700 }}>{node.node_code}</span>
                  <span>{node.name}</span>
                  <span className="visit-coverage-count tabular-nums">{count} 项</span>
                </button>
              );
            })}
          </Space>
        </div>
      )}

      {coverage.orphanedRefs.length > 0 && (
        <Alert
          type="warning"
          showIcon
          message={`有 ${coverage.orphanedRefs.length} 处测试环节关联了已移除的访视节点代号，建议编辑相应环节重新选择访视节点。`}
        />
      )}

      {/* 筛选条 */}
      {stages.length > 0 && (
        <Space wrap size={10}>
          <Select
            allowClear
            placeholder="按测试类型筛选"
            style={{ width: 170 }}
            value={filterType}
            onChange={setFilterType}
            options={TEST_STAGE_TYPES.map((t) => ({ label: t, value: t }))}
          />
          <Select
            allowClear
            placeholder="按访视节点筛选"
            style={{ width: 210 }}
            value={filterNodeCode}
            onChange={setFilterNodeCode}
            options={visitNodes.map((n) => ({
              value: n.node_code,
              label: `${n.node_code} · ${n.name}`,
            }))}
          />
          {(filterType || filterNodeCode) && (
            <span style={{ fontSize: 12.5, color: '#64748B' }}>
              当前显示 {filteredStages.length} / {stages.length} 项
            </span>
          )}
        </Space>
      )}

      {/* 测试环节表格 */}
      {filteredStages.length === 0 ? (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={
            stages.length === 0
              ? '尚未创建测试环节'
              : '没有符合筛选条件的测试环节'
          }
        />
      ) : (
        <Table
          rowKey="id"
          loading={loading}
          dataSource={filteredStages}
          columns={columns}
          pagination={{ pageSize: 12, hideOnSinglePage: true }}
        />
      )}

      {/* 新增 / 编辑测试环节抽屉 */}
      <Drawer
        title={editingStage ? '编辑测试环节' : '新增测试环节'}
        open={drawerOpen}
        onClose={() => {
          setDrawerOpen(false);
          setEditingStage(null);
        }}
        width={500}
        extra={
          <Space>
            <Button
              onClick={() => {
                setDrawerOpen(false);
                setEditingStage(null);
              }}
            >
              取消
            </Button>
            <Button type="primary" loading={saving} onClick={() => void handleSubmit()}>
              保存环节
            </Button>
          </Space>
        }
      >
        {editingStaffMissing && (
          <Alert
            type="warning"
            showIcon
            style={{ marginBottom: 16 }}
            message="该环节原负责人已不在当前项目成员中，请重新选择负责人后再保存。"
          />
        )}

        <Form form={form} layout="vertical">
          <Form.Item
            name="stage_type"
            label="测试类型"
            rules={[{ required: true, message: '请选择测试类型' }]}
          >
            <Select options={TEST_STAGE_TYPES.map((t) => ({ label: t, value: t }))} />
          </Form.Item>

          <Form.Item
            name="name"
            label={nameFieldMeta.label}
            rules={[
              { required: true, message: '请填写环节名称' },
              {
                validator: (_, value) =>
                  String(value || '').trim()
                    ? Promise.resolve()
                    : Promise.reject(new Error('环节名称不能为空白')),
              },
            ]}
          >
            <Input maxLength={200} placeholder={nameFieldMeta.placeholder} />
          </Form.Item>

          <Form.Item
            name="responsible_employee_id"
            label="负责工作人员"
            rules={[{ required: true, message: '请选择负责工作人员' }]}
            extra="仅可从本项目负责人与项目成员中选择；同一工作人员可负责多个环节。"
          >
            <Select
              showSearch
              optionFilterProp="label"
              placeholder="选择项目工作人员"
              options={testStaff.map((s) => ({
                value: s.employee_id,
                label: formatStaffLabel(s),
              }))}
            />
          </Form.Item>

          <Form.Item
            name="visit_node_codes"
            label={
              <Space size={10}>
                <span>执行访视节点</span>
                <Button
                  size="small"
                  type="link"
                  style={{ padding: 0, height: 'auto' }}
                  onClick={() =>
                    form.setFieldValue(
                      'visit_node_codes',
                      visitNodes.map((n) => n.node_code)
                    )
                  }
                >
                  全选 ({visitNodes.length})
                </Button>
                <Button
                  size="small"
                  type="link"
                  style={{ padding: 0, height: 'auto', color: '#64748B' }}
                  onClick={() => form.setFieldValue('visit_node_codes', [])}
                >
                  清空
                </Button>
              </Space>
            }
            rules={[{ required: true, message: '请至少选择一个执行访视节点' }]}
          >
            <Select
              mode="multiple"
              placeholder="选择该测试环节执行的访视节点"
              options={visitNodes.map((n) => ({
                value: n.node_code,
                label: `${n.node_code} · ${n.name}（${n.day_offset === 0 ? 'D0' : `+${n.day_offset}天`}）`,
              }))}
            />
          </Form.Item>

          <Form.Item name="description" label="环节说明">
            <Input.TextArea
              rows={4}
              placeholder="可选：测试仪器要求、受试者准备事项、注意事项等"
            />
          </Form.Item>
        </Form>
      </Drawer>
    </div>
  );
}
