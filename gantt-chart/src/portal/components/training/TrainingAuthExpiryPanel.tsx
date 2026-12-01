import {
  AlertOutlined,
  CheckCircleOutlined,
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  PlusOutlined,
  SafetyCertificateOutlined,
  SearchOutlined,
  StopOutlined,
  SyncOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  DatePicker,
  Drawer,
  Form,
  Input,
  Modal,
  Popconfirm,
  Segmented,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  message,
} from 'antd';
import dayjs from 'dayjs';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createTrainingAuthorization,
  deleteTrainingAuthorization,
  grantTrainingAuthorization,
  listExpiringAuthorizations,
  processExpiredAuthorizations,
  revokeTrainingAuthorization,
  updateTrainingAuthorization,
} from '../../api/trainingClient';
import {
  TRAINING_DEPARTMENT_OPTIONS,
  type ExpiringAuthorization,
  type TrainingAuthorization,
  type TrainingInstrument,
  type TrainingUser,
} from '../../api/types';
import {
  downloadCsvFile,
  parseUserDepartments,
  type TrainingCapabilities,
} from '../../utils/trainingHelpers';
import { StatusPill } from '../StatusPill';

export function TrainingAuthExpiryPanel({
  trainingToken,
  currentUser,
  users,
  instruments,
  authorizations,
  initialExpiringAuths,
  caps,
  prefillAuth,
  onClearPrefill,
  onRefresh,
}: {
  trainingToken: string;
  currentUser: TrainingUser | null;
  users: TrainingUser[];
  instruments: TrainingInstrument[];
  authorizations: TrainingAuthorization[];
  initialExpiringAuths: ExpiringAuthorization[];
  caps: TrainingCapabilities;
  prefillAuth: { userId: number; instrumentId: number } | null;
  onClearPrefill: () => void;
  onRefresh: () => void;
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [deptFilter, setDeptFilter] = useState<string | undefined>();
  const [instFilter, setInstFilter] = useState<number | undefined>();

  /* ── Expiry Tab state ── */
  const [expiryDays, setExpiryDays] = useState<number>(30);
  const [expiringList, setExpiringList] =
    useState<ExpiringAuthorization[]>(initialExpiringAuths);
  const [expiringLoading, setExpiringLoading] = useState(false);
  const [processingExpired, setProcessingExpired] = useState(false);

  /* ── Create / Edit / Renew Drawer state ── */
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingAuth, setEditingAuth] = useState<TrainingAuthorization | null>(null);
  const [saveBusy, setSaveBusy] = useState(false);
  const [form] = Form.useForm();

  /* ── Quick Renew Modal state ── */
  const [renewTarget, setRenewTarget] = useState<TrainingAuthorization | null>(null);
  const [renewDate, setRenewDate] = useState<dayjs.Dayjs | null>(null);
  const [renewBusy, setRenewBusy] = useState(false);

  const userMap = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const eligibleUsers = useMemo(
    () => users.filter((u) => !u.employment_status || u.employment_status === '在岗'),
    [users]
  );

  useEffect(() => {
    setExpiringList(initialExpiringAuths);
  }, [initialExpiringAuths]);

  const loadExpiring = useCallback(
    async (days: number) => {
      if (!caps.canViewExpiring) return;
      setExpiringLoading(true);
      try {
        const list = await listExpiringAuthorizations(trainingToken, days);
        setExpiringList(list);
      } catch (err) {
        message.error(err instanceof Error ? err.message : '加载到期预警失败');
      } finally {
        setExpiringLoading(false);
      }
    },
    [trainingToken, caps.canViewExpiring]
  );

  /* Respond to 1-click "通过转授权" from Assessment tab */
  useEffect(() => {
    if (!prefillAuth) return;
    setEditingAuth(null);
    form.resetFields();
    form.setFieldsValue({
      user_id: prefillAuth.userId,
      instrument_id: prefillAuth.instrumentId,
      authorized_date: dayjs(),
      expiry_date: dayjs().add(1, 'year'),
      authorized_by: currentUser?.id,
    });
    setDrawerOpen(true);
    onClearPrefill();
  }, [prefillAuth, currentUser?.id, form, onClearPrefill]);

  const filteredAuths = useMemo(() => {
    const kw = search.trim().toLowerCase();
    return authorizations.filter((a) => {
      if (statusFilter === 'active' && !a.is_effective) return false;
      if (statusFilter === 'expired' && a.lifecycle_status !== 'expired' && !a.is_expired) {
        return false;
      }
      if (statusFilter === 'revoked' && a.lifecycle_status !== 'revoked') return false;
      if (instFilter && a.instrument_id !== instFilter) return false;
      if (deptFilter) {
        const u = userMap.get(a.user_id);
        if (!u || !parseUserDepartments(u.department).includes(deptFilter)) return false;
      }
      if (!kw) return true;
      const u = userMap.get(a.user_id);
      return [a.user_name, a.instrument_name, a.authorizer_name, u?.employee_id, u?.department]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(kw);
    });
  }, [authorizations, search, statusFilter, deptFilter, instFilter, userMap]);

  const openAuthDrawer = (auth?: TrainingAuthorization) => {
    setEditingAuth(auth ?? null);
    if (auth) {
      form.setFieldsValue({
        user_id: auth.user_id,
        instrument_id: auth.instrument_id,
        authorized_date: auth.authorized_date ? dayjs(auth.authorized_date) : undefined,
        expiry_date: auth.expiry_date ? dayjs(auth.expiry_date) : undefined,
        authorized_by: auth.authorized_by ?? currentUser?.id,
      });
    } else {
      form.resetFields();
      form.setFieldsValue({
        authorized_date: dayjs(),
        expiry_date: dayjs().add(1, 'year'),
        authorized_by: currentUser?.id,
      });
    }
    setDrawerOpen(true);
  };

  const handleSaveAuth = async () => {
    const v = await form.validateFields();
    setSaveBusy(true);
    try {
      if (editingAuth) {
        await updateTrainingAuthorization(trainingToken, editingAuth.id, {
          is_authorized: true,
          authorized_by: v.authorized_by ?? currentUser?.id ?? null,
          expiry_date: v.expiry_date ? dayjs(v.expiry_date).format('YYYY-MM-DD') : null,
        });
        message.success('授权有效期已更新');
      } else {
        await createTrainingAuthorization(trainingToken, {
          user_id: v.user_id,
          instrument_id: v.instrument_id,
          is_authorized: true,
          authorized_by: v.authorized_by ?? currentUser?.id ?? null,
          authorized_date: v.authorized_date
            ? dayjs(v.authorized_date).format('YYYY-MM-DD')
            : null,
          expiry_date: v.expiry_date ? dayjs(v.expiry_date).format('YYYY-MM-DD') : null,
        });
        message.success('仪器授权已签发');
      }
      setDrawerOpen(false);
      onRefresh();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '授权操作失败');
    } finally {
      setSaveBusy(false);
    }
  };

  const handleQuickRenew = async () => {
    if (!renewTarget) return;
    setRenewBusy(true);
    try {
      await grantTrainingAuthorization(trainingToken, renewTarget.id, {
        authorized_by: currentUser?.id ?? null,
        expiry_date: renewDate ? renewDate.format('YYYY-MM-DD') : null,
      });
      message.success(`已为 ${renewTarget.user_name} 续期/恢复授权`);
      setRenewTarget(null);
      onRefresh();
      void loadExpiring(expiryDays);
    } catch (err) {
      message.error(err instanceof Error ? err.message : '续期失败');
    } finally {
      setRenewBusy(false);
    }
  };

  const handleRevoke = async (authId: number) => {
    try {
      await revokeTrainingAuthorization(trainingToken, authId);
      message.success('已撤销该仪器授权');
      onRefresh();
      void loadExpiring(expiryDays);
    } catch (err) {
      message.error(err instanceof Error ? err.message : '撤销失败');
    }
  };

  const handleDelete = async (authId: number) => {
    try {
      await deleteTrainingAuthorization(trainingToken, authId);
      message.success('授权记录已删除');
      onRefresh();
      void loadExpiring(expiryDays);
    } catch (err) {
      message.error(err instanceof Error ? err.message : '删除失败');
    }
  };

  const handleProcessExpired = async () => {
    setProcessingExpired(true);
    try {
      const res = await processExpiredAuthorizations(trainingToken);
      message.success(`已批量处理 ${res.processed_count} 条过期授权记录`);
      onRefresh();
      void loadExpiring(expiryDays);
    } catch (err) {
      message.error(err instanceof Error ? err.message : '批量处理失败');
    } finally {
      setProcessingExpired(false);
    }
  };

  const renderStatus = (r: TrainingAuthorization) => {
    if (r.is_effective) return <StatusPill label="有效授权" tone="green" dot />;
    if (r.lifecycle_status === 'expired' || r.is_expired) {
      return <StatusPill label="已过期" tone="amber" dot />;
    }
    if (r.lifecycle_status === 'superseded') {
      return <StatusPill label="已替代" tone="gray" />;
    }
    return <StatusPill label="已撤销" tone="red" dot />;
  };

  return (
    <div>
      <Tabs
        defaultActiveKey="authorizations"
        items={[
          {
            key: 'authorizations',
            label: (
              <span>
                <SafetyCertificateOutlined /> 仪器授权台账 ({authorizations.length})
              </span>
            ),
            children: (
              <div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 10,
                    marginBottom: 12,
                    flexWrap: 'wrap',
                  }}
                >
                  <Space wrap>
                    <Input
                      allowClear
                      prefix={<SearchOutlined style={{ color: '#94A3B8' }} />}
                      placeholder="搜索姓名、工号、仪器、授权人..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      style={{ width: 220 }}
                    />
                    <Select
                      value={statusFilter}
                      onChange={setStatusFilter}
                      style={{ width: 125 }}
                      options={[
                        { label: '全部状态', value: 'all' },
                        { label: '有效授权', value: 'active' },
                        { label: '已过期', value: 'expired' },
                        { label: '已撤销', value: 'revoked' },
                      ]}
                    />
                    <Select
                      allowClear
                      placeholder="按部门"
                      value={deptFilter}
                      onChange={setDeptFilter}
                      style={{ width: 160 }}
                      options={TRAINING_DEPARTMENT_OPTIONS.map((d) => ({ label: d, value: d }))}
                    />
                    <Select
                      allowClear
                      showSearch
                      optionFilterProp="label"
                      placeholder="按仪器"
                      value={instFilter}
                      onChange={setInstFilter}
                      style={{ width: 190 }}
                      options={instruments.map((i) => ({ label: i.name, value: i.id }))}
                    />
                  </Space>
                  <Space wrap>
                    <Button
                      icon={<DownloadOutlined />}
                      onClick={() =>
                        downloadCsvFile(
                          `仪器授权台账_${dayjs().format('YYYYMMDD')}`,
                          ['ID', '姓名', '工号', '部门', '仪器名称', '状态', '授权日期', '到期日期', '剩余天数', '授权人'],
                          filteredAuths.map((a) => {
                            const u = userMap.get(a.user_id);
                            return [
                              a.id,
                              a.user_name || '',
                              u?.employee_id || '',
                              u?.department || '',
                              a.instrument_name || '',
                              a.is_effective ? '有效授权' : a.lifecycle_status,
                              a.authorized_date || '',
                              a.expiry_date || '长期有效',
                              a.days_until_expiry ?? '',
                              a.authorizer_name || '',
                            ];
                          })
                        )
                      }
                    >
                      导出 CSV
                    </Button>
                    {caps.canManageAuthorizations && (
                      <Button
                        type="primary"
                        icon={<PlusOutlined />}
                        onClick={() => openAuthDrawer()}
                      >
                        签发新授权
                      </Button>
                    )}
                  </Space>
                </div>

                <Table
                  rowKey="id"
                  size="middle"
                  dataSource={filteredAuths}
                  pagination={{ pageSize: 12, showTotal: (t) => `共 ${t} 条授权记录` }}
                  scroll={{ x: 960 }}
                  columns={[
                    {
                      title: '被授权人',
                      dataIndex: 'user_name',
                      width: 140,
                      render: (v, r) => {
                        const u = userMap.get(r.user_id);
                        return (
                          <div>
                            <strong>{v || '—'}</strong>
                            {u?.department && (
                              <div style={{ fontSize: 11, color: '#64748B' }}>{u.department}</div>
                            )}
                          </div>
                        );
                      },
                    },
                    {
                      title: '仪器设备',
                      dataIndex: 'instrument_name',
                      width: 210,
                      render: (v) => <strong>{v || '—'}</strong>,
                    },
                    {
                      title: '状态',
                      width: 105,
                      render: (_, r) => renderStatus(r),
                    },
                    {
                      title: '授权日期',
                      dataIndex: 'authorized_date',
                      width: 110,
                      render: (v) => v || '—',
                    },
                    {
                      title: '到期日期',
                      dataIndex: 'expiry_date',
                      width: 140,
                      render: (v, r) => (
                        <Space size={4}>
                          <span className="tabular-nums">{v || '长期有效'}</span>
                          {r.is_effective &&
                            r.days_until_expiry != null &&
                            r.days_until_expiry <= 30 && (
                              <Tag color={r.days_until_expiry <= 7 ? 'red' : 'orange'}>
                                剩{r.days_until_expiry}天
                              </Tag>
                            )}
                        </Space>
                      ),
                    },
                    {
                      title: '授权人',
                      dataIndex: 'authorizer_name',
                      width: 100,
                      render: (v) => v || '—',
                    },
                    ...(caps.canManageAuthorizations
                      ? [
                          {
                            title: '操作',
                            width: 215,
                            fixed: 'right' as const,
                            render: (_: unknown, r: TrainingAuthorization) => (
                              <Space size={2}>
                                <Button
                                  type="link"
                                  size="small"
                                  icon={<CheckCircleOutlined />}
                                  onClick={() => {
                                    setRenewTarget(r);
                                    setRenewDate(dayjs().add(1, 'year'));
                                  }}
                                >
                                  续期/恢复
                                </Button>
                                <Button
                                  type="link"
                                  size="small"
                                  icon={<EditOutlined />}
                                  onClick={() => openAuthDrawer(r)}
                                >
                                  编辑
                                </Button>
                                {r.is_effective && (
                                  <Popconfirm
                                    title={`撤销「${r.user_name} · ${r.instrument_name}」的授权？`}
                                    onConfirm={() => void handleRevoke(r.id)}
                                  >
                                    <Button
                                      type="link"
                                      size="small"
                                      danger
                                      icon={<StopOutlined />}
                                    >
                                      撤销
                                    </Button>
                                  </Popconfirm>
                                )}
                                <Popconfirm
                                  title="彻底删除此条授权记录？"
                                  onConfirm={() => void handleDelete(r.id)}
                                >
                                  <Button type="link" size="small" danger icon={<DeleteOutlined />} />
                                </Popconfirm>
                              </Space>
                            ),
                          },
                        ]
                      : []),
                  ]}
                />
              </div>
            ),
          },
          ...(caps.canViewExpiring
            ? [
                {
                  key: 'expiry',
                  label: (
                    <span>
                      <AlertOutlined /> 到期预警中心 ({expiringList.length})
                    </span>
                  ),
                  children: (
                    <div>
                      <Alert
                        type={expiringList.some((x) => (x.days_until_expiry ?? 0) <= 0) ? 'error' : 'info'}
                        showIcon
                        style={{ marginBottom: 14 }}
                        message="授权到期监控与一键清理"
                        description="切换预警窗口（7 / 30 / 60 / 90 天）查看临期与已过期授权；点击「批量处理全部过期授权」可将所有已超期记录自动归档为失效状态。"
                      />
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          marginBottom: 12,
                          gap: 10,
                          flexWrap: 'wrap',
                        }}
                      >
                        <Space>
                          <span style={{ fontSize: 13, color: '#475569' }}>预警时间窗口：</span>
                          <Segmented
                            value={expiryDays}
                            onChange={(v) => {
                              const d = Number(v);
                              setExpiryDays(d);
                              void loadExpiring(d);
                            }}
                            options={[
                              { label: '7 天内', value: 7 },
                              { label: '30 天内', value: 30 },
                              { label: '60 天内', value: 60 },
                              { label: '90 天内', value: 90 },
                            ]}
                          />
                        </Space>
                        <Space>
                          <Button
                            icon={<DownloadOutlined />}
                            onClick={() =>
                              downloadCsvFile(
                                `到期预警_${expiryDays}天_${dayjs().format('YYYYMMDD')}`,
                                ['姓名', '仪器名称', '到期日期', '剩余天数', '预警级别', '授权人'],
                                expiringList.map((e) => [
                                  e.user_name || '',
                                  e.instrument_name || '',
                                  e.expiry_date || '',
                                  e.days_until_expiry ?? '',
                                  e.reminder_level,
                                  e.authorizer_name || '',
                                ])
                              )
                            }
                          >
                            导出预警清单
                          </Button>
                          {caps.canManageAuthorizations && (
                            <Popconfirm
                              title="批量处理全部已过期授权？"
                              description="系统会将所有已过有效期但仍处于激活态的授权置为失效并记入操作日志。"
                              onConfirm={() => void handleProcessExpired()}
                            >
                              <Button
                                type="primary"
                                danger
                                icon={<SyncOutlined />}
                                loading={processingExpired}
                              >
                                批量处理全部过期授权
                              </Button>
                            </Popconfirm>
                          )}
                        </Space>
                      </div>

                      <Table
                        rowKey="id"
                        size="middle"
                        loading={expiringLoading}
                        dataSource={expiringList}
                        pagination={{ pageSize: 12, showTotal: (t) => `共 ${t} 条预警` }}
                        columns={[
                          {
                            title: '预警级别',
                            dataIndex: 'reminder_level',
                            width: 110,
                            render: (v: string, r) => {
                              const d = r.days_until_expiry ?? 0;
                              if (v === 'expired' || d <= 0) {
                                return <StatusPill label="已过期" tone="red" dot />;
                              }
                              if (v === 'urgent' || d <= 7) {
                                return <StatusPill label={`紧急 · ${d}天`} tone="red" dot />;
                              }
                              return <StatusPill label={`临期 · ${d}天`} tone="amber" dot />;
                            },
                          },
                          {
                            title: '人员',
                            dataIndex: 'user_name',
                            width: 130,
                            render: (v) => <strong>{v || '—'}</strong>,
                          },
                          {
                            title: '仪器设备',
                            dataIndex: 'instrument_name',
                            render: (v) => <strong>{v || '—'}</strong>,
                          },
                          { title: '原授权日', dataIndex: 'authorized_date', width: 110 },
                          { title: '到期日', dataIndex: 'expiry_date', width: 110 },
                          { title: '授权人', dataIndex: 'authorizer_name', width: 100 },
                          ...(caps.canManageAuthorizations
                            ? [
                                {
                                  title: '快速处置',
                                  width: 150,
                                  render: (_: unknown, r: ExpiringAuthorization) => (
                                    <Space size={4}>
                                      <Button
                                        type="primary"
                                        size="small"
                                        onClick={() => {
                                          setRenewTarget(r);
                                          setRenewDate(dayjs().add(1, 'year'));
                                        }}
                                      >
                                        续期 1 年
                                      </Button>
                                      <Popconfirm
                                        title="撤销此授权？"
                                        onConfirm={() => void handleRevoke(r.id)}
                                      >
                                        <Button size="small" danger>
                                          撤销
                                        </Button>
                                      </Popconfirm>
                                    </Space>
                                  ),
                                },
                              ]
                            : []),
                        ]}
                      />
                    </div>
                  ),
                },
              ]
            : []),
        ]}
      />

      {/* ── Create / Edit Authorization Drawer ── */}
      <Drawer
        title={editingAuth ? `编辑授权 · ${editingAuth.user_name}` : '签发仪器操作授权'}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        width={460}
        extra={
          <Button type="primary" loading={saveBusy} onClick={() => void handleSaveAuth()}>
            确认签发
          </Button>
        }
      >
        <Form form={form} layout="vertical">
          <Form.Item
            name="user_id"
            label="被授权人员"
            rules={[{ required: true, message: '请选择人员' }]}
          >
            <Select
              disabled={Boolean(editingAuth)}
              showSearch
              optionFilterProp="label"
              options={eligibleUsers.map((u) => ({
                label: u.employee_id ? `${u.name} (${u.employee_id})` : u.name,
                value: u.id,
              }))}
            />
          </Form.Item>
          <Form.Item
            name="instrument_id"
            label="授权仪器"
            rules={[{ required: true, message: '请选择仪器' }]}
          >
            <Select
              disabled={Boolean(editingAuth)}
              showSearch
              optionFilterProp="label"
              options={instruments.map((i) => ({
                label: i.asset_code ? `${i.name} (${i.asset_code})` : i.name,
                value: i.id,
              }))}
            />
          </Form.Item>
          {!editingAuth && (
            <Form.Item name="authorized_date" label="授权日期">
              <DatePicker style={{ width: '100%' }} />
            </Form.Item>
          )}
          <Form.Item
            name="expiry_date"
            label="授权到期日期（留空表示长期有效）"
          >
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="authorized_by" label="签发授权人">
            <Select
              allowClear
              showSearch
              optionFilterProp="label"
              options={users.map((u) => ({
                label: u.employee_id ? `${u.name} (${u.employee_id})` : u.name,
                value: u.id,
              }))}
            />
          </Form.Item>
        </Form>
      </Drawer>

      {/* ── Quick Renew / Grant Modal ── */}
      <Modal
        title={`续期 / 恢复授权 · ${renewTarget?.user_name || ''} · ${renewTarget?.instrument_name || ''}`}
        open={Boolean(renewTarget)}
        onCancel={() => setRenewTarget(null)}
        onOk={() => void handleQuickRenew()}
        confirmLoading={renewBusy}
        okText="确认续期/激活"
      >
        <div style={{ marginBottom: 10, color: '#475569' }}>
          设置新的授权到期日（默认顺延 1 年；留空则长期有效）：
        </div>
        <DatePicker
          style={{ width: '100%' }}
          value={renewDate}
          onChange={(d) => setRenewDate(d)}
        />
      </Modal>
    </div>
  );
}
