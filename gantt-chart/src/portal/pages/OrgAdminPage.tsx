import {
  AuditOutlined,
  KeyOutlined,
  PlusOutlined,
  ReloadOutlined,
  SafetyOutlined,
  TeamOutlined,
  UserSwitchOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Switch,
  Table,
  Tabs,
  Tag,
  Typography,
  message,
} from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createPortalAccount,
  getPortalCatalog,
  listPortalAccounts,
  listPortalAuditLogs,
  resetPortalAccountPassword,
  updatePortalAccount,
} from '../api/portalClient';
import type {
  PortalAccountAdminItem,
  PortalAuditLogItem,
  PortalCatalog,
} from '../api/types';
import { useAuthStore } from '../store/authStore';

const { Text } = Typography;

const EMPLOYMENT_STATUS_OPTIONS = ['在岗', '离职', '退休', '调离'];

export function OrgAdminPage() {
  const { portalToken, portalProfile, refreshProfile } = useAuthStore();

  const [loading, setLoading] = useState(false);
  const [accounts, setAccounts] = useState<PortalAccountAdminItem[]>([]);
  const [catalog, setCatalog] = useState<PortalCatalog | null>(null);
  const [auditLogs, setAuditLogs] = useState<PortalAuditLogItem[]>([]);

  const [keyword, setKeyword] = useState('');
  const [onlyEligible, setOnlyEligible] = useState(false);
  const [auditCategory, setAuditCategory] = useState<string | undefined>(undefined);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PortalAccountAdminItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm();

  const loadAll = useCallback(async () => {
    if (!portalToken) return;
    setLoading(true);
    try {
      const [accRes, catRes, logRes] = await Promise.all([
        listPortalAccounts(portalToken),
        getPortalCatalog(portalToken),
        listPortalAuditLogs(portalToken, { category: auditCategory, limit: 150 }),
      ]);
      setAccounts(accRes);
      setCatalog(catRes);
      setAuditLogs(logRes);
    } catch (err) {
      message.error(err instanceof Error ? err.message : '加载组织与权限数据失败');
    } finally {
      setLoading(false);
    }
  }, [portalToken, auditCategory]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filteredAccounts = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return accounts.filter((a) => {
      if (onlyEligible && !a.login_eligible) return false;
      if (!kw) return true;
      return (
        a.employee_id.toLowerCase().includes(kw) ||
        a.full_name.toLowerCase().includes(kw) ||
        a.department_names.join(' ').toLowerCase().includes(kw) ||
        a.position_names.join(' ').toLowerCase().includes(kw) ||
        a.employment_status.toLowerCase().includes(kw)
      );
    });
  }, [accounts, keyword, onlyEligible]);

  const stats = useMemo(() => {
    const eligibleCount = accounts.filter((a) => a.login_eligible).length;
    const blockedCount = accounts.length - eligibleCount;
    const pendingPwdCount = accounts.filter(
      (a) => a.login_eligible && a.must_change_password
    ).length;
    return { eligibleCount, blockedCount, pendingPwdCount };
  }, [accounts]);

  const deptOptions = useMemo(() => {
    if (!catalog) return [];
    const byCode = new Map(catalog.departments.map((d) => [d.code, d]));
    return catalog.departments.map((d) => ({
      value: d.code,
      label: d.parent_code
        ? `${d.name}（隶属 ${byCode.get(d.parent_code)?.name || d.parent_code}）`
        : d.name,
    }));
  }, [catalog]);

  const positionOptions = useMemo(() => {
    if (!catalog) return [];
    const groups = new Map<string, Array<{ value: string; label: string }>>();
    for (const p of catalog.positions) {
      if (!groups.has(p.group_name)) groups.set(p.group_name, []);
      groups.get(p.group_name)!.push({ value: p.code, label: p.name });
    }
    return Array.from(groups.entries()).map(([label, options]) => ({
      label,
      options,
    }));
  }, [catalog]);

  const openCreateModal = () => {
    setEditing(null);
    form.resetFields();
    form.setFieldsValue({
      is_in_department: true,
      employment_status: '在岗',
      is_active: true,
      department_codes: [],
      position_codes: [],
    });
    setModalOpen(true);
  };

  const openEditModal = (rec: PortalAccountAdminItem) => {
    setEditing(rec);
    form.setFieldsValue({
      employee_id: rec.employee_id,
      full_name: rec.full_name,
      is_in_department: rec.is_in_department,
      employment_status: rec.employment_status,
      is_active: rec.is_active,
      phone: rec.phone || '',
      notes: rec.notes || '',
      department_codes: rec.department_codes,
      position_codes: rec.position_codes,
    });
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!portalToken) return;
    const values = await form.validateFields();
    setSaving(true);
    try {
      if (editing) {
        await updatePortalAccount(portalToken, editing.employee_id, {
          full_name: values.full_name,
          is_in_department: values.is_in_department,
          employment_status: values.employment_status,
          is_active: values.is_active,
          phone: values.phone || null,
          notes: values.notes || '',
          department_codes: values.department_codes || [],
          position_codes: values.position_codes || [],
        });
        message.success(`已更新 ${values.full_name}（${editing.employee_id}）的部门与职务`);
        if (editing.employee_id === portalProfile?.employee_id) {
          await refreshProfile();
        }
      } else {
        await createPortalAccount(portalToken, {
          employee_id: values.employee_id,
          full_name: values.full_name,
          is_in_department: values.is_in_department,
          employment_status: values.employment_status,
          is_active: values.is_active,
          phone: values.phone || undefined,
          notes: values.notes || '',
          department_codes: values.department_codes || [],
          position_codes: values.position_codes || [],
          initial_password: values.initial_password || undefined,
        });
        message.success(`已新增平台账号 ${values.full_name}（${values.employee_id}）`);
      }
      setModalOpen(false);
      await loadAll();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const handleResetPassword = async (rec: PortalAccountAdminItem) => {
    if (!portalToken) return;
    try {
      const res = await resetPortalAccountPassword(portalToken, rec.employee_id);
      message.success(`${rec.full_name}（${rec.employee_id}）：${res.message}`);
      await loadAll();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '重置密码失败');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="page-header-row">
        <div>
          <h2 className="page-title">组织架构、职务与独立账号管理</h2>
          <p className="page-subtitle">
            维护本科室在岗准入名单、一人多部门与多职务分配；修改后实时生效，完全独立于旧版系统账号。
          </p>
        </div>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={() => void loadAll()} loading={loading}>
            刷新
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreateModal}>
            新增在岗人员
          </Button>
        </Space>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-card-top">
            <span className="kpi-label">本科室在岗可登录</span>
            <span className="kpi-icon-badge green">
              <TeamOutlined />
            </span>
          </div>
          <div className="kpi-value">{stats.eligibleCount}</div>
          <div className="kpi-foot">满足「本科室 + 在岗 + 启用」准入条件</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-card-top">
            <span className="kpi-label">已拦截 / 停用账号</span>
            <span className="kpi-icon-badge amber">
              <SafetyOutlined />
            </span>
          </div>
          <div className="kpi-value">{stats.blockedCount}</div>
          <div className="kpi-foot">离职、退休、调离或手动停用人员</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-card-top">
            <span className="kpi-label">待首次修改密码</span>
            <span className="kpi-icon-badge blue">
              <KeyOutlined />
            </span>
          </div>
          <div className="kpi-value">{stats.pendingPwdCount}</div>
          <div className="kpi-foot">首次登录将强制要求设置个人专属密码</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-card-top">
            <span className="kpi-label">受控标准职务 / 部门</span>
            <span className="kpi-icon-badge teal">
              <UserSwitchOutlined />
            </span>
          </div>
          <div className="kpi-value">
            {catalog?.positions.length || 28} / {catalog?.departments.length || 9}
          </div>
          <div className="kpi-foot">支持一人多部门与多职务并集授权</div>
        </div>
      </div>

      <div className="cr-card">
        <Tabs
          items={[
            {
              key: 'roster',
              label: `在岗人员与多职务台账（${filteredAccounts.length}）`,
              children: (
                <div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 12,
                      marginBottom: 14,
                    }}
                  >
                    <Space wrap>
                      <Input.Search
                        placeholder="按工号、姓名、部门或职务搜索"
                        value={keyword}
                        onChange={(e) => setKeyword(e.target.value)}
                        style={{ width: 280 }}
                        allowClear
                      />
                      <Space size={6}>
                        <Switch
                          size="small"
                          checked={onlyEligible}
                          onChange={setOnlyEligible}
                        />
                        <Text type="secondary">仅看当前可登录在岗人员</Text>
                      </Space>
                    </Space>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      提示：将人员改为「离职/退休/调离」或取消「本科室」后，其在线会话将在下次请求立即失效。
                    </Text>
                  </div>

                  <Table
                    rowKey="employee_id"
                    size="small"
                    loading={loading}
                    dataSource={filteredAccounts}
                    pagination={{ pageSize: 20, showSizeChanger: true }}
                    scroll={{ x: 1080 }}
                    columns={[
                      {
                        title: '工号',
                        dataIndex: 'employee_id',
                        width: 82,
                        fixed: 'left',
                        render: (v: string) => <strong>{v}</strong>,
                      },
                      {
                        title: '姓名',
                        dataIndex: 'full_name',
                        width: 90,
                        fixed: 'left',
                      },
                      {
                        title: '准入状态',
                        width: 140,
                        render: (_, rec) =>
                          rec.login_eligible ? (
                            <Tag color="success">允许登录（在岗）</Tag>
                          ) : (
                            <Tag color="error">
                              禁止（{rec.is_in_department ? rec.employment_status : '非本科室'}）
                            </Tag>
                          ),
                      },
                      {
                        title: '所属部门（支持多部门）',
                        dataIndex: 'department_names',
                        width: 210,
                        render: (names: string[]) => (
                          <Space size={[4, 4]} wrap>
                            {names.length > 0 ? (
                              names.map((n) => (
                                <Tag key={n} color="blue">
                                  {n}
                                </Tag>
                              ))
                            ) : (
                              <Text type="secondary">未分配</Text>
                            )}
                          </Space>
                        ),
                      },
                      {
                        title: '标准职务（多职务并集权限）',
                        dataIndex: 'position_names',
                        render: (names: string[]) => (
                          <Space size={[4, 4]} wrap>
                            {names.length > 0 ? (
                              names.map((n) => (
                                <Tag key={n} color="geekblue">
                                  {n}
                                </Tag>
                              ))
                            ) : (
                              <Text type="secondary">无专项职务</Text>
                            )}
                          </Space>
                        ),
                      },
                      {
                        title: '密码状态',
                        width: 110,
                        render: (_, rec) =>
                          rec.must_change_password ? (
                            <Tag color="warning">待首次改密</Tag>
                          ) : (
                            <Tag color="default">已设个人密码</Tag>
                          ),
                      },
                      {
                        title: '可见板块',
                        dataIndex: 'visible_modules',
                        width: 85,
                        render: (mods: string[]) => `${mods.length} 个`,
                      },
                      {
                        title: '操作',
                        width: 165,
                        fixed: 'right',
                        render: (_, rec) => (
                          <Space size={4}>
                            <Button
                              size="small"
                              type="link"
                              onClick={() => openEditModal(rec)}
                            >
                              编辑职务
                            </Button>
                            <Popconfirm
                              title={`确认重置 ${rec.full_name}（${rec.employee_id}）的平台密码？`}
                              description="重置为初始临时密码，该人员下次登录将被强制修改为个人密码。"
                              onConfirm={() => void handleResetPassword(rec)}
                            >
                              <Button size="small" type="link" danger>
                                重置密码
                              </Button>
                            </Popconfirm>
                          </Space>
                        ),
                      },
                    ]}
                  />
                </div>
              ),
            },
            {
              key: 'catalog',
              label: '部门树、28 项标准职务与板块注册表',
              children: (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                  <div>
                    <h4 style={{ margin: '0 0 10px' }}>部门层级（含上下级归属）</h4>
                    <Table
                      rowKey="code"
                      size="small"
                      pagination={false}
                      dataSource={catalog?.departments || []}
                      columns={[
                        { title: '部门名称', dataIndex: 'name', width: 200 },
                        { title: '编码', dataIndex: 'code', width: 160 },
                        {
                          title: '上级部门',
                          dataIndex: 'parent_code',
                          width: 160,
                          render: (v?: string | null) =>
                            v ? (
                              <Tag color="purple">
                                {catalog?.departments.find((d) => d.code === v)?.name || v}
                              </Tag>
                            ) : (
                              <Text type="secondary">一级部门</Text>
                            ),
                        },
                        { title: '说明', dataIndex: 'description' },
                      ]}
                    />
                  </div>

                  <div>
                    <h4 style={{ margin: '0 0 10px' }}>
                      平台板块注册表（含未来全科室扩展预留位）
                    </h4>
                    <Table
                      rowKey="code"
                      size="small"
                      pagination={false}
                      dataSource={catalog?.modules || []}
                      columns={[
                        { title: '板块名称', dataIndex: 'label', width: 170 },
                        { title: '分组', dataIndex: 'group_name', width: 130 },
                        {
                          title: '状态',
                          width: 120,
                          render: (_, m) =>
                            m.is_implemented ? (
                              <Tag color="success">已上线</Tag>
                            ) : (
                              <Tag color="default">扩展预留</Tag>
                            ),
                        },
                        {
                          title: '开放规则',
                          width: 220,
                          render: (_, m) =>
                            m.is_public ? (
                              <Tag color="green">全科室在岗全员开放</Tag>
                            ) : (
                              <Text type="secondary">
                                {m.department_codes.length > 0
                                  ? `部门: ${m.department_codes.join(', ')}`
                                  : '按特定职务开放'}
                              </Text>
                            ),
                        },
                        { title: '说明', dataIndex: 'description' },
                      ]}
                    />
                  </div>

                  <div>
                    <h4 style={{ margin: '0 0 10px' }}>28 项受控标准职务与权限映射</h4>
                    <Table
                      rowKey="code"
                      size="small"
                      pagination={{ pageSize: 15 }}
                      dataSource={catalog?.positions || []}
                      columns={[
                        { title: '分组', dataIndex: 'group_name', width: 150 },
                        {
                          title: '职务名称',
                          dataIndex: 'name',
                          width: 175,
                          render: (v: string) => <strong>{v}</strong>,
                        },
                        { title: '职责说明', dataIndex: 'description', width: 280 },
                        {
                          title: '绑定权限码',
                          dataIndex: 'permissions',
                          render: (perms: string[]) => (
                            <Space size={[3, 3]} wrap>
                              {perms.length > 0 ? (
                                perms.map((p) => (
                                  <Tag key={p} style={{ fontSize: 11 }}>
                                    {p}
                                  </Tag>
                                ))
                              ) : (
                                <Text type="secondary">继承在岗基础权限 + 所属部门板块</Text>
                              )}
                            </Space>
                          ),
                        },
                      ]}
                    />
                  </div>
                </div>
              ),
            },
            {
              key: 'audit',
              label: (
                <span>
                  <AuditOutlined /> 安全与培训代调审计日志
                </span>
              ),
              children: (
                <div>
                  <Space style={{ marginBottom: 12 }}>
                    <Select
                      allowClear
                      placeholder="按日志分类筛选"
                      style={{ width: 200 }}
                      value={auditCategory}
                      onChange={setAuditCategory}
                      options={[
                        { value: 'auth', label: '登录与密码变更 (auth)' },
                        { value: 'org', label: '组织与职务变更 (org)' },
                        { value: 'training_bff', label: '培训授权写入留痕 (training_bff)' },
                      ]}
                    />
                  </Space>
                  <Table
                    rowKey="id"
                    size="small"
                    loading={loading}
                    dataSource={auditLogs}
                    pagination={{ pageSize: 20 }}
                    columns={[
                      {
                        title: '时间',
                        dataIndex: 'created_at',
                        width: 165,
                        render: (v?: string | null) =>
                          v ? v.slice(0, 19).replace('T', ' ') : '—',
                      },
                      {
                        title: '真实操作人',
                        width: 135,
                        render: (_, r) => `${r.actor_name}（${r.actor_employee_id}）`,
                      },
                      {
                        title: '分类',
                        dataIndex: 'category',
                        width: 115,
                        render: (v: string) => <Tag color="blue">{v}</Tag>,
                      },
                      { title: '动作', dataIndex: 'action', width: 200 },
                      { title: '详情', dataIndex: 'detail' },
                      {
                        title: '审批状态',
                        dataIndex: 'approval_status',
                        width: 110,
                        render: (v: string) =>
                          v ? <Tag color="geekblue">{v}</Tag> : <Text type="secondary">—</Text>,
                      },
                    ]}
                  />
                </div>
              ),
            },
          ]}
        />
      </div>

      <Modal
        title={
          editing
            ? `编辑人员部门与职务：${editing.full_name}（${editing.employee_id}）`
            : '新增本科室在岗人员账号'
        }
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={() => void handleSave()}
        confirmLoading={saving}
        width={620}
      >
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 14 }}
          message="仅当「本科室人员 = 是」「在岗状态 = 在岗」「账号启用 = 是」三项同时满足时，该工号方可登录一体化平台。"
        />
        <Form form={form} layout="vertical">
          <Space style={{ width: '100%' }} size={12} align="start">
            <Form.Item
              name="employee_id"
              label="工号"
              rules={[{ required: true, message: '请输入工号' }]}
              style={{ width: 180 }}
            >
              <Input disabled={Boolean(editing)} placeholder="如 3815" />
            </Form.Item>
            <Form.Item
              name="full_name"
              label="姓名"
              rules={[{ required: true, message: '请输入姓名' }]}
              style={{ width: 200 }}
            >
              <Input placeholder="请输入真实姓名" />
            </Form.Item>
            <Form.Item
              name="employment_status"
              label="在岗状态"
              rules={[{ required: true }]}
              style={{ width: 150 }}
            >
              <Select
                options={EMPLOYMENT_STATUS_OPTIONS.map((s) => ({ value: s, label: s }))}
              />
            </Form.Item>
          </Space>

          <Space size={28} style={{ marginBottom: 12 }}>
            <Form.Item
              name="is_in_department"
              label="本科室人员"
              valuePropName="checked"
              style={{ marginBottom: 0 }}
            >
              <Switch checkedChildren="是" unCheckedChildren="否" />
            </Form.Item>
            <Form.Item
              name="is_active"
              label="账号启用"
              valuePropName="checked"
              style={{ marginBottom: 0 }}
            >
              <Switch checkedChildren="启用" unCheckedChildren="停用" />
            </Form.Item>
          </Space>

          <Form.Item name="department_codes" label="所属部门（可多选，受试库隶属临床研究部）">
            <Select
              mode="multiple"
              allowClear
              placeholder="请选择所属部门"
              options={deptOptions}
            />
          </Form.Item>

          <Form.Item
            name="position_codes"
            label="标准职务（可多选，系统自动按职务并集赋予权限）"
          >
            <Select
              mode="multiple"
              allowClear
              placeholder="请选择一项或多项标准职务"
              options={positionOptions}
            />
          </Form.Item>

          {!editing && (
            <Form.Item
              name="initial_password"
              label="初始密码（留空则使用平台默认初始密码，首次登录强制改密）"
              rules={[{ min: 6, message: '密码不少于 6 位' }]}
            >
              <Input.Password placeholder="留空使用默认初始密码" />
            </Form.Item>
          )}

          <Form.Item name="notes" label="备注">
            <Input.TextArea rows={2} placeholder="可记录调岗、借调或特殊权限说明" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
