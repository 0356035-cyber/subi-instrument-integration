import {
  EditOutlined,
  PlusOutlined,
  SearchOutlined,
  StopOutlined,
} from '@ant-design/icons';
import {
  Button,
  DatePicker,
  Drawer,
  Form,
  Input,
  InputNumber,
  Popconfirm,
  Segmented,
  Select,
  Space,
  Table,
  Tag,
  message,
} from 'antd';
import dayjs from 'dayjs';
import { useMemo, useState } from 'react';
import {
  createAssessmentRecord,
  createTrainingAuthorization,
  createTrainingInstrument,
  createTrainingRecord,
  createTrainingUser,
  revokeTrainingAuthorization,
  updateTrainingInstrument,
} from '../api/trainingClient';
import type {
  AssessmentRecordLite,
  TrainingAuthorization,
  TrainingInstrument,
  TrainingRecordItem,
  TrainingUser,
} from '../api/types';
import { StatusPill } from './StatusPill';

export function TrainingRecordsCenter({
  trainingToken,
  users,
  instruments,
  authorizations,
  trainingRecords,
  assessments,
  canManage,
  onRefresh,
}: {
  trainingToken: string;
  users: TrainingUser[];
  instruments: TrainingInstrument[];
  authorizations: TrainingAuthorization[];
  trainingRecords: TrainingRecordItem[];
  assessments: AssessmentRecordLite[];
  canManage: boolean;
  onRefresh: () => void;
}) {
  const [subTab, setSubTab] = useState<'auth' | 'training' | 'assessment'>('auth');
  const [searchText, setSearchText] = useState('');
  const [authStatusFilter, setAuthStatusFilter] = useState<string>('all');

  // Drawers
  const [authDrawerOpen, setAuthDrawerOpen] = useState(false);
  const [trainDrawerOpen, setTrainDrawerOpen] = useState(false);
  const [assessDrawerOpen, setAssessDrawerOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [authForm] = Form.useForm();
  const [trainForm] = Form.useForm();
  const [assessForm] = Form.useForm();

  const userOptions = useMemo(
    () =>
      users.map((u) => ({
        label: u.employee_id ? `${u.name}（${u.employee_id}）` : u.name,
        value: u.id,
      })),
    [users]
  );

  const instOptions = useMemo(
    () =>
      instruments.map((i) => ({
        label: i.asset_code ? `${i.name}（${i.asset_code}）` : i.name,
        value: i.id,
      })),
    [instruments]
  );

  const kw = searchText.trim().toLowerCase();

  const filteredAuths = useMemo(() => {
    return authorizations.filter((a) => {
      if (authStatusFilter !== 'all' && a.lifecycle_status !== authStatusFilter) {
        return false;
      }
      if (!kw) return true;
      return [a.user_name, a.instrument_name, a.authorizer_name, a.expiry_date]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(kw);
    });
  }, [authorizations, authStatusFilter, kw]);

  const filteredTrainings = useMemo(() => {
    return trainingRecords.filter((r) => {
      if (!kw) return true;
      return [
        r.user_name,
        r.instrument_name,
        r.subject_name,
        r.trainer,
        r.content,
        r.original_training_number,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(kw);
    });
  }, [trainingRecords, kw]);

  const filteredAssessments = useMemo(() => {
    return assessments.filter((r) => {
      if (!kw) return true;
      return [
        r.user_name,
        r.instrument_name,
        r.subject_name,
        r.assessor,
        r.result,
        r.original_assessment_number,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(kw);
    });
  }, [assessments, kw]);

  const handleCreateAuth = async () => {
    const v = await authForm.validateFields();
    setSubmitting(true);
    try {
      await createTrainingAuthorization(trainingToken, {
        user_id: v.user_id,
        instrument_id: v.instrument_id,
        is_authorized: true,
        authorized_date: v.authorized_date
          ? dayjs(v.authorized_date).format('YYYY-MM-DD')
          : dayjs().format('YYYY-MM-DD'),
        expiry_date: v.expiry_date
          ? dayjs(v.expiry_date).format('YYYY-MM-DD')
          : null,
      });
      message.success('仪器授权记录已创建');
      setAuthDrawerOpen(false);
      authForm.resetFields();
      onRefresh();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '新增授权失败');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevokeAuth = async (authId: number) => {
    try {
      await revokeTrainingAuthorization(trainingToken, authId);
      message.success('授权已撤销');
      onRefresh();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '撤销授权失败');
    }
  };

  const handleCreateTraining = async () => {
    const v = await trainForm.validateFields();
    setSubmitting(true);
    try {
      await createTrainingRecord(trainingToken, {
        user_id: v.user_id,
        instrument_id: v.instrument_id,
        training_date: dayjs(v.training_date).format('YYYY-MM-DD'),
        trainer: String(v.trainer || '').trim(),
        duration_minutes: v.duration_minutes ? Number(v.duration_minutes) : null,
        content: v.content ? String(v.content).trim() : null,
        original_training_number: v.original_training_number
          ? String(v.original_training_number).trim()
          : null,
      });
      message.success('培训记录已登记');
      setTrainDrawerOpen(false);
      trainForm.resetFields();
      onRefresh();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '新增培训记录失败');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateAssessment = async () => {
    const v = await assessForm.validateFields();
    setSubmitting(true);
    try {
      await createAssessmentRecord(trainingToken, {
        user_id: v.user_id,
        instrument_id: v.instrument_id,
        assessment_date: dayjs(v.assessment_date).format('YYYY-MM-DD'),
        assessor: String(v.assessor || '').trim(),
        theory_score:
          v.theory_score !== undefined && v.theory_score !== null
            ? Number(v.theory_score)
            : null,
        practical_score:
          v.practical_score !== undefined && v.practical_score !== null
            ? Number(v.practical_score)
            : null,
        result: v.result,
        original_assessment_number: v.original_assessment_number
          ? String(v.original_assessment_number).trim()
          : null,
      });
      message.success('考核记录已登记');
      setAssessDrawerOpen(false);
      assessForm.resetFields();
      onRefresh();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '新增考核记录失败');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
        <Space wrap size={10}>
          <Segmented
            value={subTab}
            onChange={(v) => setSubTab(v as 'auth' | 'training' | 'assessment')}
            options={[
              { label: `授权台账 (${authorizations.length})`, value: 'auth' },
              { label: `培训记录 (${trainingRecords.length})`, value: 'training' },
              { label: `考核记录 (${assessments.length})`, value: 'assessment' },
            ]}
          />
          {subTab === 'auth' && (
            <Select
              size="small"
              style={{ width: 120 }}
              value={authStatusFilter}
              onChange={setAuthStatusFilter}
              options={[
                { label: '全部状态', value: 'all' },
                { label: '有效授权', value: 'active' },
                { label: '已过期', value: 'expired' },
                { label: '已撤销', value: 'revoked' },
              ]}
            />
          )}
        </Space>

        <Space wrap size={8}>
          <Input
            allowClear
            size="small"
            prefix={<SearchOutlined style={{ color: '#94A3B8' }} />}
            placeholder="搜索姓名、仪器、培训/考核人..."
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            style={{ width: 220 }}
          />
          {canManage && subTab === 'auth' && (
            <Button
              type="primary"
              size="small"
              icon={<PlusOutlined />}
              onClick={() => {
                authForm.setFieldsValue({
                  authorized_date: dayjs(),
                  expiry_date: dayjs().add(1, 'year'),
                });
                setAuthDrawerOpen(true);
              }}
            >
              新增授权
            </Button>
          )}
          {canManage && subTab === 'training' && (
            <Button
              type="primary"
              size="small"
              icon={<PlusOutlined />}
              onClick={() => {
                trainForm.setFieldsValue({ training_date: dayjs(), duration_minutes: 60 });
                setTrainDrawerOpen(true);
              }}
            >
              登记培训
            </Button>
          )}
          {canManage && subTab === 'assessment' && (
            <Button
              type="primary"
              size="small"
              icon={<PlusOutlined />}
              onClick={() => {
                assessForm.setFieldsValue({ assessment_date: dayjs(), result: '通过' });
                setAssessDrawerOpen(true);
              }}
            >
              登记考核
            </Button>
          )}
        </Space>
      </div>

      {subTab === 'auth' && (
        <Table
          rowKey="id"
          size="small"
          dataSource={filteredAuths}
          pagination={{ pageSize: 10, hideOnSinglePage: true }}
          columns={[
            { title: '人员', dataIndex: 'user_name', render: (v) => <strong>{v || '—'}</strong> },
            { title: '仪器设备', dataIndex: 'instrument_name', render: (v) => v || '—' },
            {
              title: '状态',
              dataIndex: 'lifecycle_status',
              width: 105,
              render: (st: string) => {
                const map: Record<string, { label: string; tone: 'green' | 'red' | 'amber' | 'gray' }> = {
                  active: { label: '有效', tone: 'green' },
                  expired: { label: '已过期', tone: 'red' },
                  revoked: { label: '已撤销', tone: 'gray' },
                  superseded: { label: '已替代', tone: 'amber' },
                };
                const m = map[st] || { label: st, tone: 'gray' };
                return <StatusPill label={m.label} tone={m.tone} dot />;
              },
            },
            {
              title: '授权日期',
              dataIndex: 'authorized_date',
              width: 112,
              render: (v) => <span className="tabular-nums">{v || '—'}</span>,
            },
            {
              title: '到期日期',
              dataIndex: 'expiry_date',
              width: 112,
              render: (v) => <span className="tabular-nums">{v || '长期'}</span>,
            },
            { title: '授权人', dataIndex: 'authorizer_name', width: 95, render: (v) => v || '—' },
            ...(canManage
              ? [
                  {
                    title: '操作',
                    width: 84,
                    render: (_: unknown, r: TrainingAuthorization) =>
                      r.lifecycle_status === 'active' ? (
                        <Popconfirm
                          title="确认撤销该仪器授权？"
                          okText="撤销"
                          cancelText="取消"
                          onConfirm={() => void handleRevokeAuth(r.id)}
                        >
                          <Button type="link" danger size="small" icon={<StopOutlined />}>
                            撤销
                          </Button>
                        </Popconfirm>
                      ) : (
                        '—'
                      ),
                  },
                ]
              : []),
          ]}
        />
      )}

      {subTab === 'training' && (
        <Table
          rowKey="id"
          size="small"
          dataSource={filteredTrainings}
          pagination={{ pageSize: 10, hideOnSinglePage: true }}
          columns={[
            { title: '受训人员', dataIndex: 'user_name', width: 110, render: (v) => <strong>{v || '—'}</strong> },
            {
              title: '仪器 / 科目',
              render: (_, r) => r.instrument_name || r.subject_name || '—',
            },
            {
              title: '培训日期',
              dataIndex: 'training_date',
              width: 112,
              render: (v) => <span className="tabular-nums">{v || '—'}</span>,
            },
            { title: '培训师', dataIndex: 'trainer', width: 100 },
            {
              title: '时长',
              dataIndex: 'duration_minutes',
              width: 82,
              render: (v) => (v ? `${v} 分钟` : '—'),
            },
            { title: '原始编号', dataIndex: 'original_training_number', width: 95, render: (v) => v || '—' },
            { title: '培训内容', dataIndex: 'content', ellipsis: true, render: (v) => v || '—' },
          ]}
        />
      )}

      {subTab === 'assessment' && (
        <Table
          rowKey="id"
          size="small"
          dataSource={filteredAssessments}
          pagination={{ pageSize: 10, hideOnSinglePage: true }}
          columns={[
            { title: '被考核人', dataIndex: 'user_name', width: 110, render: (v) => <strong>{v || '—'}</strong> },
            {
              title: '仪器 / 科目',
              render: (_, r) => r.instrument_name || r.subject_name || '—',
            },
            {
              title: '考核日期',
              dataIndex: 'assessment_date',
              width: 112,
              render: (v) => <span className="tabular-nums">{v || '—'}</span>,
            },
            { title: '考核人', dataIndex: 'assessor', width: 100 },
            {
              title: '理论 / 实操',
              width: 110,
              render: (_, r) => (
                <span className="tabular-nums">
                  {r.theory_score ?? '—'} / {r.practical_score ?? '—'}
                </span>
              ),
            },
            {
              title: '结果',
              dataIndex: 'result',
              width: 90,
              render: (v) => (
                <StatusPill label={v || '—'} tone={v === '通过' ? 'green' : 'red'} dot />
              ),
            },
            { title: '原始编号', dataIndex: 'original_assessment_number', width: 95, render: (v) => v || '—' },
          ]}
        />
      )}

      {/* 新增授权抽屉 */}
      <Drawer
        title="新增仪器操作授权"
        width={440}
        open={authDrawerOpen}
        onClose={() => setAuthDrawerOpen(false)}
        footer={
          <div style={{ textAlign: 'right' }}>
            <Space>
              <Button onClick={() => setAuthDrawerOpen(false)}>取消</Button>
              <Button type="primary" loading={submitting} onClick={() => void handleCreateAuth()}>
                保存授权
              </Button>
            </Space>
          </div>
        }
      >
        <Form layout="vertical" form={authForm}>
          <Form.Item name="user_id" label="被授权人员" rules={[{ required: true, message: '请选择人员' }]}>
            <Select showSearch optionFilterProp="label" options={userOptions} placeholder="选择人员" />
          </Form.Item>
          <Form.Item name="instrument_id" label="目标仪器" rules={[{ required: true, message: '请选择仪器' }]}>
            <Select showSearch optionFilterProp="label" options={instOptions} placeholder="选择仪器" />
          </Form.Item>
          <Form.Item name="authorized_date" label="授权生效日期">
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="expiry_date" label="授权到期日期">
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Drawer>

      {/* 新增培训记录抽屉 */}
      <Drawer
        title="登记仪器培训记录"
        width={460}
        open={trainDrawerOpen}
        onClose={() => setTrainDrawerOpen(false)}
        footer={
          <div style={{ textAlign: 'right' }}>
            <Space>
              <Button onClick={() => setTrainDrawerOpen(false)}>取消</Button>
              <Button type="primary" loading={submitting} onClick={() => void handleCreateTraining()}>
                保存培训记录
              </Button>
            </Space>
          </div>
        }
      >
        <Form layout="vertical" form={trainForm}>
          <Form.Item name="user_id" label="受训人员" rules={[{ required: true, message: '请选择人员' }]}>
            <Select showSearch optionFilterProp="label" options={userOptions} placeholder="选择人员" />
          </Form.Item>
          <Form.Item name="instrument_id" label="培训仪器" rules={[{ required: true, message: '请选择仪器' }]}>
            <Select showSearch optionFilterProp="label" options={instOptions} placeholder="选择仪器" />
          </Form.Item>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Form.Item name="training_date" label="培训日期" rules={[{ required: true, message: '请选择日期' }]}>
              <DatePicker style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="trainer" label="培训师" rules={[{ required: true, message: '请输入培训师' }]}>
              <Input placeholder="姓名" />
            </Form.Item>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Form.Item name="duration_minutes" label="时长（分钟）">
              <InputNumber min={1} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="original_training_number" label="原始编号（如 2026-01）">
              <Input placeholder="可选：YYYY-NN" />
            </Form.Item>
          </div>
          <Form.Item name="content" label="培训内容">
            <Input.TextArea rows={3} placeholder="仪器操作原理、SOP 与维护要点" />
          </Form.Item>
        </Form>
      </Drawer>

      {/* 新增考核记录抽屉 */}
      <Drawer
        title="登记仪器考核记录"
        width={460}
        open={assessDrawerOpen}
        onClose={() => setAssessDrawerOpen(false)}
        footer={
          <div style={{ textAlign: 'right' }}>
            <Space>
              <Button onClick={() => setAssessDrawerOpen(false)}>取消</Button>
              <Button type="primary" loading={submitting} onClick={() => void handleCreateAssessment()}>
                保存考核记录
              </Button>
            </Space>
          </div>
        }
      >
        <Form layout="vertical" form={assessForm}>
          <Form.Item name="user_id" label="被考核人员" rules={[{ required: true, message: '请选择人员' }]}>
            <Select showSearch optionFilterProp="label" options={userOptions} placeholder="选择人员" />
          </Form.Item>
          <Form.Item name="instrument_id" label="考核仪器" rules={[{ required: true, message: '请选择仪器' }]}>
            <Select showSearch optionFilterProp="label" options={instOptions} placeholder="选择仪器" />
          </Form.Item>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Form.Item name="assessment_date" label="考核日期" rules={[{ required: true, message: '请选择日期' }]}>
              <DatePicker style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="assessor" label="考核人" rules={[{ required: true, message: '请输入考核人' }]}>
              <Input placeholder="姓名" />
            </Form.Item>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
            <Form.Item name="theory_score" label="理论分">
              <InputNumber min={0} max={100} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="practical_score" label="实操分">
              <InputNumber min={0} max={100} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="result" label="考核结果" rules={[{ required: true }]}>
              <Select
                options={[
                  { label: '通过', value: '通过' },
                  { label: '未通过', value: '未通过' },
                ]}
              />
            </Form.Item>
          </div>
          <Form.Item name="original_assessment_number" label="原始考核编号（如 2026-01）">
            <Input placeholder="可选：YYYY-NN" />
          </Form.Item>
        </Form>
      </Drawer>
    </div>
  );
}

export function TrainingDirectoryPanel({
  trainingToken,
  users,
  instruments,
  canManage,
  onRefresh,
}: {
  trainingToken: string;
  users: TrainingUser[];
  instruments: TrainingInstrument[];
  canManage: boolean;
  onRefresh: () => void;
}) {
  const [subTab, setSubTab] = useState<'instruments' | 'users'>('instruments');
  const [searchText, setSearchText] = useState('');

  const [instDrawerOpen, setInstDrawerOpen] = useState(false);
  const [editingInst, setEditingInst] = useState<TrainingInstrument | null>(null);
  const [userDrawerOpen, setUserDrawerOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [instForm] = Form.useForm();
  const [userForm] = Form.useForm();

  const kw = searchText.trim().toLowerCase();
  const filteredInst = useMemo(
    () =>
      instruments.filter(
        (i) =>
          !kw ||
          [i.name, i.asset_code, i.category, i.model, i.location, i.responsible_person_name]
            .filter(Boolean)
            .join(' ')
            .toLowerCase()
            .includes(kw)
      ),
    [instruments, kw]
  );

  const filteredUsers = useMemo(
    () =>
      users.filter(
        (u) =>
          !kw ||
          [u.name, u.employee_id, u.department, u.role]
            .filter(Boolean)
            .join(' ')
            .toLowerCase()
            .includes(kw)
      ),
    [users, kw]
  );

  const handleSaveInst = async () => {
    const v = await instForm.validateFields();
    setSubmitting(true);
    try {
      if (editingInst) {
        await updateTrainingInstrument(trainingToken, editingInst.id, v);
        message.success('仪器信息已更新');
      } else {
        await createTrainingInstrument(trainingToken, v);
        message.success('新仪器已登记');
      }
      setInstDrawerOpen(false);
      setEditingInst(null);
      instForm.resetFields();
      onRefresh();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '保存仪器失败');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateUser = async () => {
    const v = await userForm.validateFields();
    setSubmitting(true);
    try {
      await createTrainingUser(trainingToken, v);
      message.success('人员已登记');
      setUserDrawerOpen(false);
      userForm.resetFields();
      onRefresh();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '新增人员失败');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
        <Segmented
          value={subTab}
          onChange={(v) => setSubTab(v as 'instruments' | 'users')}
          options={[
            { label: `仪器设备台账 (${instruments.length})`, value: 'instruments' },
            { label: `在册人员台账 (${users.length})`, value: 'users' },
          ]}
        />
        <Space wrap size={8}>
          <Input
            allowClear
            size="small"
            prefix={<SearchOutlined style={{ color: '#94A3B8' }} />}
            placeholder="搜索名称、编号、部门、型号..."
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            style={{ width: 220 }}
          />
          {canManage && subTab === 'instruments' && (
            <Button
              type="primary"
              size="small"
              icon={<PlusOutlined />}
              onClick={() => {
                setEditingInst(null);
                instForm.resetFields();
                instForm.setFieldsValue({ status: '正常' });
                setInstDrawerOpen(true);
              }}
            >
              新增仪器
            </Button>
          )}
          {canManage && subTab === 'users' && (
            <Button
              type="primary"
              size="small"
              icon={<PlusOutlined />}
              onClick={() => {
                userForm.resetFields();
                setUserDrawerOpen(true);
              }}
            >
              新增人员
            </Button>
          )}
        </Space>
      </div>

      {subTab === 'instruments' ? (
        <Table
          rowKey="id"
          size="small"
          dataSource={filteredInst}
          pagination={{ pageSize: 10, hideOnSinglePage: true }}
          columns={[
            {
              title: '资产编号',
              dataIndex: 'asset_code',
              width: 120,
              render: (v) => (
                <span className="tabular-nums" style={{ fontWeight: 600, color: '#0D5C75' }}>
                  {v || '—'}
                </span>
              ),
            },
            { title: '仪器名称', dataIndex: 'name', render: (v) => <strong>{v}</strong> },
            { title: '分类', dataIndex: 'category', width: 115, render: (v) => v || '—' },
            {
              title: '型号 / 位置',
              render: (_, r) => [r.model, r.location].filter(Boolean).join(' · ') || '—',
            },
            { title: '负责人', dataIndex: 'responsible_person_name', width: 100, render: (v) => v || '—' },
            {
              title: '状态',
              dataIndex: 'status',
              width: 90,
              render: (v: string) => (
                <StatusPill
                  label={v || '正常'}
                  tone={v === '停用' ? 'red' : v && v !== '正常' ? 'amber' : 'green'}
                  dot
                />
              ),
            },
            ...(canManage
              ? [
                  {
                    title: '操作',
                    width: 72,
                    render: (_: unknown, r: TrainingInstrument) => (
                      <Button
                        type="link"
                        size="small"
                        icon={<EditOutlined />}
                        onClick={() => {
                          setEditingInst(r);
                          instForm.setFieldsValue(r);
                          setInstDrawerOpen(true);
                        }}
                      >
                        编辑
                      </Button>
                    ),
                  },
                ]
              : []),
          ]}
        />
      ) : (
        <Table
          rowKey="id"
          size="small"
          dataSource={filteredUsers}
          pagination={{ pageSize: 10, hideOnSinglePage: true }}
          columns={[
            { title: '工号', dataIndex: 'employee_id', width: 110, render: (v) => <span className="tabular-nums">{v || '—'}</span> },
            { title: '姓名', dataIndex: 'name', width: 120, render: (v) => <strong>{v}</strong> },
            { title: '科室 / 部门', dataIndex: 'department', render: (v) => v || '—' },
            {
              title: '系统角色',
              dataIndex: 'role',
              width: 120,
              render: (v) => <Tag color="cyan">{v || '普通人员'}</Tag>,
            },
          ]}
        />
      )}

      {/* 新增/编辑仪器抽屉 */}
      <Drawer
        title={editingInst ? `编辑仪器：${editingInst.name}` : '登记新仪器设备'}
        width={460}
        open={instDrawerOpen}
        onClose={() => setInstDrawerOpen(false)}
        footer={
          <div style={{ textAlign: 'right' }}>
            <Space>
              <Button onClick={() => setInstDrawerOpen(false)}>取消</Button>
              <Button type="primary" loading={submitting} onClick={() => void handleSaveInst()}>
                保存
              </Button>
            </Space>
          </div>
        }
      >
        <Form layout="vertical" form={instForm}>
          <Form.Item name="name" label="仪器名称" rules={[{ required: true, message: '请输入仪器名称' }]}>
            <Input placeholder="如 VISIA-CR / Corneometer CM825" />
          </Form.Item>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Form.Item name="asset_code" label="资产编号">
              <Input />
            </Form.Item>
            <Form.Item name="category" label="仪器分类">
              <Input placeholder="如 皮肤影像 / 屏障检测" />
            </Form.Item>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Form.Item name="manufacturer" label="生产厂家">
              <Input />
            </Form.Item>
            <Form.Item name="model" label="规格型号">
              <Input />
            </Form.Item>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Form.Item name="location" label="存放位置">
              <Input placeholder="如 3 楼评估室" />
            </Form.Item>
            <Form.Item name="status" label="设备状态">
              <Select
                options={[
                  { label: '正常', value: '正常' },
                  { label: '维护中', value: '维护中' },
                  { label: '停用', value: '停用' },
                ]}
              />
            </Form.Item>
          </div>
        </Form>
      </Drawer>

      {/* 新增人员抽屉 */}
      <Drawer
        title="登记培训系统人员"
        width={420}
        open={userDrawerOpen}
        onClose={() => setUserDrawerOpen(false)}
        footer={
          <div style={{ textAlign: 'right' }}>
            <Space>
              <Button onClick={() => setUserDrawerOpen(false)}>取消</Button>
              <Button type="primary" loading={submitting} onClick={() => void handleCreateUser()}>
                保存人员
              </Button>
            </Space>
          </div>
        }
      >
        <Form layout="vertical" form={userForm}>
          <Form.Item name="name" label="姓名" rules={[{ required: true, message: '请输入姓名' }]}>
            <Input />
          </Form.Item>
          <Form.Item name="employee_id" label="工号">
            <Input placeholder="建议与 Sub-I 工号一致以自动联邦关联" />
          </Form.Item>
          <Form.Item name="department" label="所属科室 / 部门">
            <Input placeholder="临床研究部" />
          </Form.Item>
          <Form.Item name="phone" label="联系电话">
            <Input />
          </Form.Item>
        </Form>
      </Drawer>
    </div>
  );
}
