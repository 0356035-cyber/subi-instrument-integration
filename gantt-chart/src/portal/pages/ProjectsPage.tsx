import {
  AppstoreOutlined,
  ArrowLeftOutlined,
  DownloadOutlined,
  EditOutlined,
  ExportOutlined,
  FileTextOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
  TeamOutlined,
  UnorderedListOutlined,
} from '@ant-design/icons';
import {
  Button,
  Descriptions,
  Drawer,
  Empty,
  Form,
  Input,
  Segmented,
  Select,
  Skeleton,
  Space,
  Table,
  Tabs,
  Tag,
  message,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useEffect, useMemo, useState } from 'react';
import {
  createProject,
  downloadDocument,
  getProjectDetail,
  getProjectMembers,
  getProjectMeta,
  getProjectOwnerCandidates,
  listDocuments,
  updateProject,
} from '../api/subiClient';
import type {
  DocumentItem,
  ProjectItem,
  ProjectMember,
  ProjectMeta,
  ProjectOwnerCandidate,
} from '../api/types';
import {
  StatusPill,
  projectStatusTone,
  reportProgressTone,
} from '../components/StatusPill';
import { useAuthStore } from '../store/authStore';

function getLegacySubiUrl(): string {
  if (typeof window === 'undefined') return 'http://127.0.0.1:8510';
  return `${window.location.protocol}//${window.location.hostname}:8510`;
}

function ProjectStageBar({ project }: { project: ProjectItem }) {
  const statusVal = (project.status || '').trim();
  const reportVal = (project.report_progress || '未启动').trim();

  let states: Array<'done' | 'active' | 'pending'>;
  if (statusVal === '已完成' || reportVal === '已完成正式报告') {
    states = ['done', 'done', 'done', 'done'];
  } else if (reportVal === '已完成草稿' || reportVal === '已发申办方审核') {
    states = ['done', 'done', 'done', 'active'];
  } else if (project.dataset_count > 0) {
    states = ['done', 'done', 'active', 'pending'];
  } else if (statusVal === '进行中' || project.document_count > 0) {
    states = ['done', 'active', 'pending', 'pending'];
  } else {
    states = ['active', 'pending', 'pending', 'pending'];
  }

  const steps = [
    { num: '01', name: '立项与团队', desc: `当前状态：${statusVal || '筹备中'}` },
    {
      num: '02',
      name: '方案资料与排期',
      desc: `资料 ${project.document_count} 份 · 访视 ${project.visit_node_count} 个`,
    },
    {
      num: '03',
      name: '数据集与统计审核',
      desc:
        project.dataset_count > 0
          ? `已建数据集 ${project.dataset_count} 个`
          : '待上传数据集',
    },
    { num: '04', name: '报告草稿与交付', desc: `报告进展：${reportVal}` },
  ];

  return (
    <div className="stage-stepper">
      {steps.map((step, idx) => {
        const st = states[idx];
        return (
          <div key={step.num} className={`stage-step ${st}`}>
            <div className="stage-step-kicker">
              {st === 'done' ? '✓ ' : st === 'active' ? '● ' : ''}STAGE {step.num}
            </div>
            <div className="stage-step-name">{step.name}</div>
            <div className="stage-step-desc">{step.desc}</div>
          </div>
        );
      })}
    </div>
  );
}

export function ProjectsPage({
  projects,
  loading,
  selectedProjectId,
  onSelectProject,
  onRefreshProjects,
}: {
  projects: ProjectItem[];
  loading: boolean;
  selectedProjectId: number | null;
  onSelectProject: (id: number | null) => void;
  onRefreshProjects: () => Promise<void>;
}) {
  const { subiToken, permissions, subiUser } = useAuthStore();

  const [statusFilter, setStatusFilter] = useState<string>('全部');
  const [searchText, setSearchText] = useState('');
  const [viewMode, setViewMode] = useState<'card' | 'table'>('card');

  const [detail, setDetail] = useState<ProjectItem | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [projectDocs, setProjectDocs] = useState<DocumentItem[]>([]);
  const [projectMembers, setProjectMembers] = useState<ProjectMember[]>([]);

  const [meta, setMeta] = useState<ProjectMeta | null>(null);
  const [ownerCandidates, setOwnerCandidates] = useState<ProjectOwnerCandidate[]>([]);
  const [drawerMode, setDrawerMode] = useState<'create' | 'edit' | null>(null);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm();

  const canCreate = Boolean(
    permissions?.can_upload ||
      permissions?.has_full_business_access ||
      permissions?.is_project_lead
  );

  // 加载元数据
  useEffect(() => {
    if (!subiToken) return;
    void getProjectMeta(subiToken).then(setMeta).catch(() => null);
    void getProjectOwnerCandidates(subiToken)
      .then(setOwnerCandidates)
      .catch(() => []);
  }, [subiToken]);

  // 加载单个项目详情
  useEffect(() => {
    if (!subiToken || !selectedProjectId) {
      setDetail(null);
      setProjectDocs([]);
      setProjectMembers([]);
      return;
    }
    let cancelled = false;
    setDetailLoading(true);
    void Promise.all([
      getProjectDetail(subiToken, selectedProjectId),
      listDocuments(subiToken, { project_id: selectedProjectId }).catch(() => []),
      getProjectMembers(subiToken, selectedProjectId).catch(() => []),
    ])
      .then(([proj, docs, members]) => {
        if (cancelled) return;
        setDetail(proj);
        setProjectDocs(docs);
        setProjectMembers(members);
      })
      .catch((err) => {
        if (!cancelled) {
          message.error(err instanceof Error ? err.message : '加载项目详情失败');
        }
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [subiToken, selectedProjectId]);

  const filteredProjects = useMemo(() => {
    const kw = searchText.trim().toLowerCase();
    return projects.filter((p) => {
      if (statusFilter !== '全部' && (p.status || '') !== statusFilter) {
        return false;
      }
      if (!kw) return true;
      const haystack = [
        p.name,
        p.project_code,
        p.sponsor,
        p.claim_type,
        p.tags,
        p.owner_employee_id,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(kw);
    });
  }, [projects, statusFilter, searchText]);

  const openCreateDrawer = () => {
    form.resetFields();
    form.setFieldsValue({
      status: meta?.statuses[0] || '筹备中',
      report_progress: meta?.report_progress_options[0] || '未启动',
      owner_employee_id: subiUser?.employee_id || '',
    });
    setDrawerMode('create');
  };

  const openEditDrawer = (proj: ProjectItem) => {
    form.setFieldsValue({
      name: proj.name,
      project_code: proj.project_code || '',
      sponsor: proj.sponsor || '',
      claim_type: proj.claim_type || '',
      ethics_type: proj.ethics_type || '',
      status: proj.status || '筹备中',
      report_progress: proj.report_progress || '未启动',
      owner_employee_id: proj.owner_employee_id || '',
      baseline_date: proj.baseline_date || '',
      tags: proj.tags || '',
      trial_samples: proj.trial_samples || '',
      summary: proj.summary || '',
    });
    setDrawerMode('edit');
  };

  const handleSaveProject = async () => {
    if (!subiToken) return;
    const values = await form.validateFields();
    setSaving(true);
    try {
      const payload = {
        ...values,
        project_code: values.project_code?.trim() || null,
      };
      if (drawerMode === 'create') {
        const created = await createProject(subiToken, payload);
        message.success(`项目「${created.name}」已创建`);
        setDrawerMode(null);
        await onRefreshProjects();
        onSelectProject(created.id);
      } else if (drawerMode === 'edit' && detail) {
        const updated = await updateProject(subiToken, detail.id, payload);
        setDetail(updated);
        message.success('项目信息已更新');
        setDrawerMode(null);
        await onRefreshProjects();
      }
    } catch (err) {
      message.error(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const tableColumns: ColumnsType<ProjectItem> = [
    {
      title: '项目编号',
      dataIndex: 'project_code',
      width: 145,
      render: (val: string | null) => (
        <span className="tabular-nums" style={{ fontWeight: 600, color: '#0D5C75' }}>
          {val || '未编号'}
        </span>
      ),
    },
    {
      title: '项目名称',
      dataIndex: 'name',
      ellipsis: true,
      render: (val: string) => (
        <span style={{ fontWeight: 650, color: '#0F172A' }}>{val}</span>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 105,
      render: (val: string) => (
        <StatusPill label={val || '未填'} tone={projectStatusTone(val)} dot />
      ),
    },
    {
      title: '报告进展',
      dataIndex: 'report_progress',
      width: 135,
      render: (val: string) => (
        <StatusPill label={val || '未启动'} tone={reportProgressTone(val)} />
      ),
    },
    {
      title: '申办方',
      dataIndex: 'sponsor',
      width: 160,
      ellipsis: true,
      render: (val: string | null) => val || '—',
    },
    {
      title: '负责人',
      dataIndex: 'owner_employee_id',
      width: 100,
      render: (val: string | null) => (
        <span className="tabular-nums">{val || '—'}</span>
      ),
    },
    {
      title: '资料 / 数据集',
      width: 120,
      render: (_, row) => (
        <span className="tabular-nums" style={{ color: '#64748B', fontSize: 12.5 }}>
          {row.document_count} 份 / {row.dataset_count} 个
        </span>
      ),
    },
  ];

  // ── 项目详情工作台视图 ──
  if (selectedProjectId !== null) {
    return (
      <div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
            marginBottom: 14,
          }}
        >
          <Button
            icon={<ArrowLeftOutlined />}
            onClick={() => onSelectProject(null)}
          >
            返回项目列表
          </Button>
          <Space>
            {detail?.can_edit && (
              <Button
                type="primary"
                icon={<EditOutlined />}
                onClick={() => openEditDrawer(detail)}
              >
                编辑项目信息
              </Button>
            )}
            <Button
              icon={<ExportOutlined />}
              onClick={() => window.open(getLegacySubiUrl(), '_blank', 'noopener')}
            >
              在旧版打开分析 / 报告 (:8510)
            </Button>
          </Space>
        </div>

        {detailLoading || !detail ? (
          <div className="cr-card">
            <Skeleton active paragraph={{ rows: 6 }} />
          </div>
        ) : (
          <>
            <div className="project-hero-banner">
              <Space size={8} wrap style={{ marginBottom: 10 }}>
                {detail.project_code && (
                  <StatusPill label={detail.project_code} tone="blue" />
                )}
                <StatusPill
                  label={detail.status || '未设置'}
                  tone={projectStatusTone(detail.status)}
                  dot
                />
                <StatusPill
                  label={`报告：${detail.report_progress || '未启动'}`}
                  tone={reportProgressTone(detail.report_progress)}
                />
              </Space>
              <h1 className="page-title" style={{ marginBottom: 10 }}>
                {detail.name}
              </h1>
              <div
                className="tabular-nums"
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '8px 22px',
                  fontSize: 13,
                  color: '#64748B',
                }}
              >
                <span>
                  <strong style={{ color: '#334155' }}>负责人：</strong>
                  {detail.owner_employee_id || '未指定'}
                </span>
                <span>
                  <strong style={{ color: '#334155' }}>申办方：</strong>
                  {detail.sponsor || '未填写'}
                </span>
                <span>
                  <strong style={{ color: '#334155' }}>基线日：</strong>
                  {detail.baseline_date || '未设置'}
                </span>
                <span>
                  <strong style={{ color: '#334155' }}>项目资料：</strong>
                  {detail.document_count} 份
                </span>
                <span>
                  <strong style={{ color: '#334155' }}>数据集：</strong>
                  {detail.dataset_count} 个
                </span>
                <span>
                  <strong style={{ color: '#334155' }}>最近更新：</strong>
                  {(detail.updated_at || '').slice(0, 10)}
                </span>
              </div>
            </div>

            <ProjectStageBar project={detail} />

            <div className="cr-card">
              <Tabs
                defaultActiveKey="overview"
                items={[
                  {
                    key: 'overview',
                    label: '项目概览',
                    children: (
                      <Descriptions
                        column={{ xs: 1, md: 2 }}
                        bordered
                        size="middle"
                        labelStyle={{ width: 130, background: '#F8FAFC', fontWeight: 600 }}
                      >
                        <Descriptions.Item label="申办方">
                          {detail.sponsor || '—'}
                        </Descriptions.Item>
                        <Descriptions.Item label="功效宣称">
                          {detail.claim_type || '—'}
                        </Descriptions.Item>
                        <Descriptions.Item label="伦理类型">
                          {detail.ethics_type || '—'}
                        </Descriptions.Item>
                        <Descriptions.Item label="基线日期">
                          <span className="tabular-nums">
                            {detail.baseline_date || '未设置'}
                          </span>
                        </Descriptions.Item>
                        <Descriptions.Item label="试验样品" span={2}>
                          {detail.trial_samples || '暂无试验样品说明'}
                        </Descriptions.Item>
                        <Descriptions.Item label="标签" span={2}>
                          {detail.tags ? (
                            <Space size={[6, 6]} wrap>
                              {detail.tags
                                .split(',')
                                .map((t) => t.trim())
                                .filter(Boolean)
                                .map((tag) => (
                                  <Tag key={tag} color="cyan">
                                    {tag}
                                  </Tag>
                                ))}
                            </Space>
                          ) : (
                            '无标签'
                          )}
                        </Descriptions.Item>
                        <Descriptions.Item label="项目要求" span={2}>
                          <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.65 }}>
                            {detail.summary || '暂无项目要求'}
                          </div>
                        </Descriptions.Item>
                      </Descriptions>
                    ),
                  },
                  {
                    key: 'docs',
                    label: (
                      <span>
                        <FileTextOutlined /> 项目资料（{projectDocs.length}）
                      </span>
                    ),
                    children:
                      projectDocs.length === 0 ? (
                        <Empty description="该项目暂无关联资料，可在旧版 Sub-I 上传归档" />
                      ) : (
                        <Table
                          rowKey="id"
                          dataSource={projectDocs}
                          pagination={{ pageSize: 10, hideOnSinglePage: true }}
                          columns={[
                            {
                              title: '资料标题',
                              dataIndex: 'title',
                              render: (t: string) => (
                                <strong style={{ color: '#0F172A' }}>{t}</strong>
                              ),
                            },
                            {
                              title: '类型',
                              dataIndex: 'document_type',
                              width: 130,
                              render: (v: string) => (
                                <StatusPill label={v || 'Other'} tone="teal" />
                              ),
                            },
                            {
                              title: '版本 / 状态',
                              width: 150,
                              render: (_, doc) => (
                                <Space size={6}>
                                  <StatusPill label={doc.version || 'V1.0'} tone="gray" />
                                  <StatusPill
                                    label={doc.status || '现行'}
                                    tone={doc.status === '废止' ? 'red' : 'green'}
                                  />
                                </Space>
                              ),
                            },
                            {
                              title: '生效日期',
                              dataIndex: 'effective_date',
                              width: 120,
                              render: (v: string) => (
                                <span className="tabular-nums">{v || '—'}</span>
                              ),
                            },
                            {
                              title: '操作',
                              width: 110,
                              render: (_, doc) => (
                                <Button
                                  size="small"
                                  icon={<DownloadOutlined />}
                                  onClick={async () => {
                                    if (!subiToken) return;
                                    try {
                                      await downloadDocument(
                                        subiToken,
                                        doc.id,
                                        doc.file_name || `${doc.title}.file`
                                      );
                                    } catch (err) {
                                      message.error(
                                        err instanceof Error ? err.message : '下载失败'
                                      );
                                    }
                                  }}
                                >
                                  下载
                                </Button>
                              ),
                            },
                          ]}
                        />
                      ),
                  },
                  {
                    key: 'members',
                    label: (
                      <span>
                        <TeamOutlined /> 项目成员（{projectMembers.length}）
                      </span>
                    ),
                    children:
                      projectMembers.length === 0 ? (
                        <Empty description="暂无额外项目成员（负责人默认拥有管理权限）" />
                      ) : (
                        <div
                          style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
                            gap: 12,
                          }}
                        >
                          {projectMembers.map((m) => (
                            <div
                              key={m.id}
                              style={{
                                border: '1px solid #E2E8F0',
                                borderRadius: 12,
                                padding: '12px 14px',
                                background: '#F8FAFC',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 10,
                              }}
                            >
                              <div className="portal-user-avatar">
                                {(m.full_name || m.employee_id).slice(-2)}
                              </div>
                              <div>
                                <div style={{ fontWeight: 650, color: '#0F172A' }}>
                                  {m.full_name || '未命名用户'}
                                </div>
                                <div
                                  className="tabular-nums"
                                  style={{ fontSize: 12, color: '#64748B' }}
                                >
                                  工号 {m.employee_id} · 只读成员
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      ),
                  },
                ]}
              />
            </div>
          </>
        )}

        <ProjectFormDrawer
          open={drawerMode !== null}
          mode={drawerMode || 'edit'}
          form={form}
          meta={meta}
          ownerCandidates={ownerCandidates}
          saving={saving}
          onClose={() => setDrawerMode(null)}
          onSubmit={() => void handleSaveProject()}
        />
      </div>
    );
  }

  // ── 项目列表主视图 ──
  return (
    <div>
      <div className="page-hero">
        <div>
          <div className="page-eyebrow">SUB-I CLINICAL RESEARCH PORTFOLIO</div>
          <h1 className="page-title">临床研究项目中心</h1>
          <p className="page-subtitle">
            支持无刷新分段筛选、卡片与表格双视图切换，点击任意项目进入工作台详情。
          </p>
        </div>
        <Space>
          <Button
            icon={<ReloadOutlined />}
            onClick={() => void onRefreshProjects()}
            loading={loading}
          >
            刷新
          </Button>
          {canCreate && (
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreateDrawer}>
              新建项目
            </Button>
          )}
        </Space>
      </div>

      {/* 单行清爽筛选工具条 */}
      <div
        className="cr-card"
        style={{
          marginBottom: 18,
          padding: '14px 18px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <Segmented
          value={statusFilter}
          onChange={(val) => setStatusFilter(String(val))}
          options={[
            { label: `全部 (${projects.length})`, value: '全部' },
            { label: '进行中', value: '进行中' },
            { label: '筹备中', value: '筹备中' },
            { label: '已完成', value: '已完成' },
            { label: '暂停', value: '暂停' },
          ]}
        />

        <Space wrap size={10}>
          <Input
            allowClear
            prefix={<SearchOutlined style={{ color: '#94A3B8' }} />}
            placeholder="搜索项目名、编号、申办方、功效、标签..."
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            style={{ width: 290 }}
          />
          <Segmented
            value={viewMode}
            onChange={(val) => setViewMode(val as 'card' | 'table')}
            options={[
              { value: 'card', icon: <AppstoreOutlined />, label: '卡片' },
              { value: 'table', icon: <UnorderedListOutlined />, label: '表格' },
            ]}
          />
        </Space>
      </div>

      {loading && projects.length === 0 ? (
        <div className="cr-card">
          <Skeleton active paragraph={{ rows: 6 }} />
        </div>
      ) : filteredProjects.length === 0 ? (
        <div className="cr-card">
          <Empty description="没有符合条件的临床研究项目" />
        </div>
      ) : viewMode === 'table' ? (
        <div className="cr-card" style={{ padding: 0, overflow: 'hidden' }}>
          <Table
            rowKey="id"
            columns={tableColumns}
            dataSource={filteredProjects}
            pagination={{ pageSize: 12, showTotal: (t) => `共 ${t} 个项目` }}
            onRow={(record) => ({
              onClick: () => onSelectProject(record.id),
              style: { cursor: 'pointer' },
            })}
          />
        </div>
      ) : (
        <div className="project-card-grid">
          {filteredProjects.map((proj) => (
            <div
              key={proj.id}
              className="project-card"
              onClick={() => onSelectProject(proj.id)}
            >
              <div className="project-card-head">
                <h3 className="project-card-title">{proj.name}</h3>
                <StatusPill
                  label={proj.status || '未填'}
                  tone={projectStatusTone(proj.status)}
                  dot
                />
              </div>

              <Space size={6} wrap>
                <StatusPill label={proj.project_code || '未编号'} tone="blue" />
                <StatusPill
                  label={`报告：${proj.report_progress || '未启动'}`}
                  tone={reportProgressTone(proj.report_progress)}
                />
                {proj.ethics_type && (
                  <StatusPill label={proj.ethics_type} tone="purple" />
                )}
              </Space>

              <div className="project-card-meta tabular-nums">
                <span>
                  <strong>申办方：</strong>
                  {proj.sponsor || '未填'}
                </span>
                <span>
                  <strong>负责人：</strong>
                  {proj.owner_employee_id || '未指定'}
                </span>
                <span>
                  <strong>功效：</strong>
                  {proj.claim_type || '未填'}
                </span>
                <span>
                  <strong>资料 / 数据集：</strong>
                  {proj.document_count} 份 / {proj.dataset_count} 个
                </span>
              </div>

              <div className="project-card-summary">
                {proj.summary || '暂无项目要求说明'}
              </div>

              <div className="project-card-foot">
                <span className="tabular-nums" style={{ fontSize: 12, color: '#94A3B8' }}>
                  更新于 {(proj.updated_at || '').slice(0, 10)}
                </span>
                <span style={{ fontSize: 13, fontWeight: 600, color: '#0D5C75' }}>
                  进入工作台 →
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      <ProjectFormDrawer
        open={drawerMode !== null}
        mode={drawerMode || 'create'}
        form={form}
        meta={meta}
        ownerCandidates={ownerCandidates}
        saving={saving}
        onClose={() => setDrawerMode(null)}
        onSubmit={() => void handleSaveProject()}
      />
    </div>
  );
}

function ProjectFormDrawer({
  open,
  mode,
  form,
  meta,
  ownerCandidates,
  saving,
  onClose,
  onSubmit,
}: {
  open: boolean;
  mode: 'create' | 'edit';
  form: ReturnType<typeof Form.useForm>[0];
  meta: ProjectMeta | null;
  ownerCandidates: ProjectOwnerCandidate[];
  saving: boolean;
  onClose: () => void;
  onSubmit: () => void;
}) {
  return (
    <Drawer
      title={mode === 'create' ? '新建临床研究项目' : '编辑项目信息'}
      open={open}
      onClose={onClose}
      width={540}
      extra={
        <Space>
          <Button onClick={onClose}>取消</Button>
          <Button type="primary" loading={saving} onClick={onSubmit}>
            保存
          </Button>
        </Space>
      }
    >
      <Form form={form} layout="vertical">
        <Form.Item
          name="name"
          label="项目名称"
          rules={[{ required: true, message: '请输入项目名称' }]}
        >
          <Input placeholder="请输入临床研究项目全称" />
        </Form.Item>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <Form.Item name="project_code" label="项目编号">
            <Input placeholder="如 CS-2026-001" />
          </Form.Item>
          <Form.Item name="sponsor" label="申办方">
            <Input placeholder="公司/机构名称" />
          </Form.Item>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <Form.Item name="status" label="项目状态">
            <Select
              options={(meta?.statuses || ['筹备中', '进行中', '已完成', '暂停']).map(
                (v) => ({ label: v, value: v })
              )}
            />
          </Form.Item>
          <Form.Item name="report_progress" label="报告进展">
            <Select
              options={(
                meta?.report_progress_options || [
                  '未启动',
                  '已完成草稿',
                  '已发申办方审核',
                  '已完成正式报告',
                ]
              ).map((v) => ({ label: v, value: v }))}
            />
          </Form.Item>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <Form.Item name="ethics_type" label="伦理类型">
            <Select
              allowClear
              placeholder="选择伦理类型"
              options={(meta?.ethics_types || []).map((v) => ({ label: v, value: v }))}
            />
          </Form.Item>
          <Form.Item name="owner_employee_id" label="项目负责人">
            <Select
              allowClear
              showSearch
              optionFilterProp="label"
              placeholder="选择启用中的负责人工号"
              options={ownerCandidates.map((u) => ({
                value: u.employee_id,
                label: `${u.full_name}（${u.employee_id}）`,
              }))}
            />
          </Form.Item>
        </div>
        <Form.Item name="claim_type" label="功效宣称（逗号分隔）">
          <Input placeholder="如：保湿,修护,舒缓" />
        </Form.Item>
        <Form.Item name="tags" label="标签（逗号分隔）">
          <Input placeholder="如：敏感肌,仪器检测" />
        </Form.Item>
        <Form.Item name="trial_samples" label="试验样品">
          <Input.TextArea rows={2} placeholder="样品名称、规格、批号或分组说明" />
        </Form.Item>
        <Form.Item name="summary" label="项目要求">
          <Input.TextArea rows={4} placeholder="项目执行要点与备注" />
        </Form.Item>
      </Form>
    </Drawer>
  );
}
