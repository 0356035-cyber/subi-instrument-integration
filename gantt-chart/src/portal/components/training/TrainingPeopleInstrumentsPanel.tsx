import {
  AlertOutlined,
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  ExperimentOutlined,
  IdcardOutlined,
  MergeCellsOutlined,
  PlusOutlined,
  SearchOutlined,
  TeamOutlined,
  ToolOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  DatePicker,
  Descriptions,
  Drawer,
  Empty,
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
  message,
} from 'antd';
import dayjs from 'dayjs';
import { useMemo, useState } from 'react';
import {
  correctUserEmployeeId,
  createInstrumentMaintenance,
  createTrainingInstrument,
  createTrainingUser,
  deleteInstrumentMaintenance,
  deleteTrainingInstrument,
  deleteTrainingUser,
  listDuplicateInstrumentGroups,
  listInstrumentMaintenance,
  mergeInstruments,
  previewInstrumentMerge,
  updateInstrumentMaintenance,
  updateTrainingInstrument,
  updateTrainingUser,
} from '../../api/trainingClient';
import {
  TRAINING_DEPARTMENT_OPTIONS,
  TRAINING_INSTRUMENT_STATUSES,
  TRAINING_MAINTENANCE_TYPES,
  TRAINING_USER_ROLES,
  type DuplicateInstrumentGroup,
  type InstrumentMaintenanceRecord,
  type InstrumentMaintenanceReminder,
  type InstrumentMergePreview,
  type TrainingInstrument,
  type TrainingUser,
} from '../../api/types';
import {
  downloadCsvFile,
  parseUserDepartments,
  type TrainingCapabilities,
} from '../../utils/trainingHelpers';
import { StatusPill } from '../StatusPill';

export function TrainingPeopleInstrumentsPanel({
  trainingToken,
  users,
  instruments,
  maintenanceReminders,
  caps,
  onRefresh,
}: {
  trainingToken: string;
  users: TrainingUser[];
  instruments: TrainingInstrument[];
  maintenanceReminders: InstrumentMaintenanceReminder[];
  caps: TrainingCapabilities;
  onRefresh: () => void;
}) {
  /* ── Personnel state ── */
  const [userSearch, setUserSearch] = useState('');
  const [userDeptFilter, setUserDeptFilter] = useState<string | undefined>();
  const [userStatusFilter, setUserStatusFilter] = useState<string | undefined>();
  const [userRoleFilter, setUserRoleFilter] = useState<string | undefined>();

  const [userDrawerOpen, setUserDrawerOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<TrainingUser | null>(null);
  const [userBusy, setUserBusy] = useState(false);
  const [userForm] = Form.useForm();
  const personnelTypeWatch = Form.useWatch('personnel_type', userForm);
  const employmentStatusWatch = Form.useWatch('employment_status', userForm);

  const [correctModalUser, setCorrectModalUser] = useState<TrainingUser | null>(null);
  const [correctBusy, setCorrectBusy] = useState(false);
  const [correctForm] = Form.useForm();

  /* ── Instruments state ── */
  const [instSearch, setInstSearch] = useState('');
  const [instStatusFilter, setInstStatusFilter] = useState<string | undefined>();
  const [instDrawerOpen, setInstDrawerOpen] = useState(false);
  const [editingInst, setEditingInst] = useState<TrainingInstrument | null>(null);
  const [instBusy, setInstBusy] = useState(false);
  const [instForm] = Form.useForm();

  /* ── Maintenance Drawer state ── */
  const [maintInst, setMaintInst] = useState<TrainingInstrument | null>(null);
  const [maintRecords, setMaintRecords] = useState<InstrumentMaintenanceRecord[]>([]);
  const [maintLoading, setMaintLoading] = useState(false);
  const [maintEditing, setMaintEditing] = useState<InstrumentMaintenanceRecord | null>(null);
  const [maintSaving, setMaintSaving] = useState(false);
  const [maintForm] = Form.useForm();

  /* ── Duplicate Merge Modal state ── */
  const [mergeOpen, setMergeOpen] = useState(false);
  const [dupLoading, setDupLoading] = useState(false);
  const [dupGroups, setDupGroups] = useState<DuplicateInstrumentGroup[]>([]);
  const [canonicalId, setCanonicalId] = useState<number | undefined>();
  const [sourceIds, setSourceIds] = useState<number[]>([]);
  const [canonicalName, setCanonicalName] = useState('');
  const [mergePreview, setMergePreview] = useState<InstrumentMergePreview | null>(null);
  const [mergeBusy, setMergeBusy] = useState(false);

  const filteredUsers = useMemo(() => {
    const kw = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (userDeptFilter && !parseUserDepartments(u.department).includes(userDeptFilter)) {
        return false;
      }
      if (userStatusFilter && u.employment_status !== userStatusFilter) return false;
      if (userRoleFilter && u.role !== userRoleFilter) return false;
      if (!kw) return true;
      return [u.name, u.employee_id, u.department, u.phone, u.role]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(kw);
    });
  }, [users, userSearch, userDeptFilter, userStatusFilter, userRoleFilter]);

  const filteredInstruments = useMemo(() => {
    const kw = instSearch.trim().toLowerCase();
    return instruments.filter((i) => {
      if (instStatusFilter && (i.status || '正常') !== instStatusFilter) return false;
      if (!kw) return true;
      return [
        i.name,
        i.asset_code,
        i.category,
        i.manufacturer,
        i.model,
        i.serial_number,
        i.location,
        i.responsible_person_name,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(kw);
    });
  }, [instruments, instSearch, instStatusFilter]);

  /* ── Personnel Handlers ── */
  const openUserDrawer = (u?: TrainingUser) => {
    setEditingUser(u ?? null);
    if (u) {
      userForm.setFieldsValue({
        name: u.name,
        employee_id: u.employee_id || undefined,
        departments: parseUserDepartments(u.department),
        department_external: u.personnel_type === '外部人员' ? u.department || '' : '',
        personnel_type: u.personnel_type || '本科室人员',
        employment_status: u.employment_status || '在岗',
        role: u.role || '普通人员',
        phone: u.phone || undefined,
        can_login: Boolean(u.can_login),
        password: '',
      });
    } else {
      userForm.resetFields();
      userForm.setFieldsValue({
        personnel_type: '本科室人员',
        employment_status: '在岗',
        role: '普通人员',
        can_login: false,
      });
    }
    setUserDrawerOpen(true);
  };

  const handleSaveUser = async () => {
    const v = await userForm.validateFields();
    setUserBusy(true);
    try {
      const isInternal = (v.personnel_type || '本科室人员') === '本科室人员';
      const commonPayload = {
        name: v.name.trim(),
        personnel_type: v.personnel_type,
        employment_status: v.employment_status,
        role: v.role,
        phone: v.phone?.trim() || null,
        can_login: Boolean(v.can_login),
        ...(isInternal
          ? { departments: v.departments || [] }
          : { department: v.department_external?.trim() || null }),
        ...(v.password?.trim() ? { password: v.password.trim() } : {}),
      };

      if (editingUser) {
        await updateTrainingUser(trainingToken, editingUser.id, commonPayload);
        message.success('人员信息已更新');
      } else {
        await createTrainingUser(trainingToken, {
          ...commonPayload,
          employee_id: v.employee_id?.trim() || null,
        });
        message.success('人员已新增');
      }
      setUserDrawerOpen(false);
      onRefresh();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '保存人员失败');
    } finally {
      setUserBusy(false);
    }
  };

  const handleDeleteUser = async (userId: number) => {
    try {
      await deleteTrainingUser(trainingToken, userId);
      message.success('已删除人员');
      onRefresh();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '删除人员失败');
    }
  };

  const openCorrectModal = (u: TrainingUser) => {
    setCorrectModalUser(u);
    correctForm.resetFields();
    correctForm.setFieldsValue({ employee_id: u.employee_id || '' });
  };

  const handleCorrectEmployeeId = async () => {
    if (!correctModalUser) return;
    const v = await correctForm.validateFields();
    setCorrectBusy(true);
    try {
      await correctUserEmployeeId(trainingToken, correctModalUser.id, {
        employee_id: v.employee_id.trim(),
        reason: v.reason.trim(),
      });
      message.success('工号更正成功并已写入审计记录');
      setCorrectModalUser(null);
      onRefresh();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '工号更正失败');
    } finally {
      setCorrectBusy(false);
    }
  };

  /* ── Instrument Handlers ── */
  const openInstDrawer = (inst?: TrainingInstrument) => {
    setEditingInst(inst ?? null);
    if (inst) {
      instForm.setFieldsValue({
        name: inst.name,
        asset_code: inst.asset_code || undefined,
        category: inst.category || undefined,
        manufacturer: inst.manufacturer || undefined,
        model: inst.model || undefined,
        serial_number: inst.serial_number || undefined,
        location: inst.location || undefined,
        commissioned_date: inst.commissioned_date ? dayjs(inst.commissioned_date) : undefined,
        responsible_person_id: inst.responsible_person_id ?? undefined,
        status: inst.status || '正常',
      });
    } else {
      instForm.resetFields();
      instForm.setFieldsValue({ status: '正常' });
    }
    setInstDrawerOpen(true);
  };

  const handleSaveInstrument = async () => {
    const v = await instForm.validateFields();
    setInstBusy(true);
    try {
      const payload = {
        name: v.name.trim(),
        asset_code: v.asset_code?.trim() || null,
        category: v.category?.trim() || null,
        manufacturer: v.manufacturer?.trim() || null,
        model: v.model?.trim() || null,
        serial_number: v.serial_number?.trim() || null,
        location: v.location?.trim() || null,
        commissioned_date: v.commissioned_date
          ? dayjs(v.commissioned_date).format('YYYY-MM-DD')
          : null,
        responsible_person_id: v.responsible_person_id ?? null,
        status: v.status || '正常',
      };
      if (editingInst) {
        await updateTrainingInstrument(trainingToken, editingInst.id, payload);
        message.success('仪器台账已更新');
      } else {
        await createTrainingInstrument(trainingToken, payload);
        message.success('仪器已入库');
      }
      setInstDrawerOpen(false);
      onRefresh();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '保存仪器失败');
    } finally {
      setInstBusy(false);
    }
  };

  const handleDeleteInstrument = async (instId: number) => {
    try {
      await deleteTrainingInstrument(trainingToken, instId);
      message.success('仪器已删除');
      onRefresh();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '删除仪器失败');
    }
  };

  /* ── Maintenance Drawer Handlers ── */
  const openMaintenanceDrawer = async (inst: TrainingInstrument) => {
    setMaintInst(inst);
    setMaintEditing(null);
    maintForm.resetFields();
    maintForm.setFieldsValue({
      record_type: '校准',
      performed_date: dayjs(),
      result: '合格',
    });
    setMaintLoading(true);
    try {
      const list = await listInstrumentMaintenance(trainingToken, inst.id);
      setMaintRecords(list);
    } catch (err) {
      message.error(err instanceof Error ? err.message : '读取维护校准记录失败');
      setMaintRecords([]);
    } finally {
      setMaintLoading(false);
    }
  };

  const handleSaveMaintenance = async () => {
    if (!maintInst) return;
    const v = await maintForm.validateFields();
    setMaintSaving(true);
    try {
      const payload = {
        record_type: v.record_type,
        performed_date: dayjs(v.performed_date).format('YYYY-MM-DD'),
        next_due_date: v.next_due_date ? dayjs(v.next_due_date).format('YYYY-MM-DD') : null,
        result: v.result?.trim() || null,
        service_provider: v.service_provider?.trim() || null,
        reference_number: v.reference_number?.trim() || null,
        notes: v.notes?.trim() || null,
      };
      if (maintEditing) {
        await updateInstrumentMaintenance(
          trainingToken,
          maintInst.id,
          maintEditing.id,
          payload
        );
        message.success('维护校准记录已更新');
      } else {
        await createInstrumentMaintenance(trainingToken, maintInst.id, payload);
        message.success('维护校准记录已登记');
      }
      setMaintEditing(null);
      maintForm.resetFields();
      maintForm.setFieldsValue({ record_type: '校准', performed_date: dayjs(), result: '合格' });
      const list = await listInstrumentMaintenance(trainingToken, maintInst.id);
      setMaintRecords(list);
      onRefresh();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '保存维护校准记录失败');
    } finally {
      setMaintSaving(false);
    }
  };

  const handleDeleteMaintenance = async (recordId: number) => {
    if (!maintInst) return;
    try {
      await deleteInstrumentMaintenance(trainingToken, maintInst.id, recordId);
      message.success('已删除该条维护记录');
      const list = await listInstrumentMaintenance(trainingToken, maintInst.id);
      setMaintRecords(list);
      onRefresh();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '删除失败');
    }
  };

  /* ── Duplicate Merge Handlers ── */
  const openMergeModal = async () => {
    setMergeOpen(true);
    setMergePreview(null);
    setCanonicalId(undefined);
    setSourceIds([]);
    setCanonicalName('');
    setDupLoading(true);
    try {
      const groups = await listDuplicateInstrumentGroups(trainingToken);
      setDupGroups(groups);
    } catch (err) {
      message.error(err instanceof Error ? err.message : '查重扫描失败');
      setDupGroups([]);
    } finally {
      setDupLoading(false);
    }
  };

  const applyDupGroup = (group: DuplicateInstrumentGroup) => {
    if (group.instruments.length < 2) return;
    const sorted = [...group.instruments].sort(
      (a, b) =>
        b.authorization_count +
        b.training_count +
        b.assessment_count -
        (a.authorization_count + a.training_count + a.assessment_count)
    );
    setCanonicalId(sorted[0].id);
    setSourceIds(sorted.slice(1).map((x) => x.id));
    setCanonicalName(sorted[0].name);
    setMergePreview(null);
  };

  const handlePreviewMerge = async () => {
    if (!canonicalId || sourceIds.length === 0) {
      message.warning('请先选择保留的主仪器与至少 1 台待合并仪器');
      return;
    }
    setMergeBusy(true);
    try {
      const preview = await previewInstrumentMerge(trainingToken, {
        canonical_id: canonicalId,
        source_ids: sourceIds,
        canonical_name: canonicalName.trim() || null,
      });
      setMergePreview(preview);
    } catch (err) {
      message.error(err instanceof Error ? err.message : '合并预演失败');
    } finally {
      setMergeBusy(false);
    }
  };

  const handleConfirmMerge = async () => {
    if (!canonicalId || sourceIds.length === 0) return;
    setMergeBusy(true);
    try {
      const res = await mergeInstruments(trainingToken, {
        canonical_id: canonicalId,
        source_ids: sourceIds,
        canonical_name: canonicalName.trim() || null,
      });
      message.success(
        `合并成功：迁移培训 ${res.training_records_moved} 条、考核 ${res.assessment_records_moved} 条、维护 ${res.maintenance_records_moved} 条、授权迁移 ${res.authorizations_moved} / 合并 ${res.authorizations_merged} 条`
      );
      setMergeOpen(false);
      onRefresh();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '执行合并失败');
    } finally {
      setMergeBusy(false);
    }
  };

  return (
    <div>
      {maintenanceReminders.length > 0 && (
        <Alert
          type={
            maintenanceReminders.some((r) => r.days_until_due <= 0) ? 'error' : 'warning'
          }
          showIcon
          icon={<AlertOutlined />}
          style={{ marginBottom: 14 }}
          message={`仪器校准 / 维护到期提醒（${maintenanceReminders.length} 项）`}
          description={
            <Space wrap size={[8, 6]}>
              {maintenanceReminders.slice(0, 8).map((r) => (
                <Tag
                  key={r.id}
                  color={r.days_until_due <= 0 ? 'red' : r.days_until_due <= 7 ? 'orange' : 'gold'}
                  style={{ cursor: 'pointer' }}
                  onClick={() => {
                    const inst = instruments.find((i) => i.id === r.instrument_id);
                    if (inst) void openMaintenanceDrawer(inst);
                  }}
                >
                  {r.instrument_name} · {r.record_type}（
                  {r.days_until_due <= 0
                    ? `已逾期 ${Math.abs(r.days_until_due)} 天`
                    : `剩 ${r.days_until_due} 天`}
                  ）
                </Tag>
              ))}
            </Space>
          }
        />
      )}

      <Tabs
        defaultActiveKey="instruments"
        items={[
          {
            key: 'instruments',
            label: (
              <span>
                <ExperimentOutlined /> 仪器台账与维护校准 ({instruments.length})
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
                      placeholder="搜索仪器名称、资产编号、型号、序列号、位置..."
                      value={instSearch}
                      onChange={(e) => setInstSearch(e.target.value)}
                      style={{ width: 300 }}
                    />
                    <Select
                      allowClear
                      placeholder="按设备状态"
                      value={instStatusFilter}
                      onChange={setInstStatusFilter}
                      style={{ width: 130 }}
                      options={TRAINING_INSTRUMENT_STATUSES.map((s) => ({ label: s, value: s }))}
                    />
                  </Space>
                  <Space wrap>
                    <Button
                      icon={<DownloadOutlined />}
                      onClick={() =>
                        downloadCsvFile(
                          `仪器台账_${dayjs().format('YYYYMMDD')}`,
                          [
                            'ID',
                            '资产编号',
                            '仪器名称',
                            '分类',
                            '厂家',
                            '型号',
                            '序列号',
                            '放置位置',
                            '启用日期',
                            '负责人',
                            '状态',
                          ],
                          filteredInstruments.map((i) => [
                            i.id,
                            i.asset_code,
                            i.name,
                            i.category,
                            i.manufacturer,
                            i.model,
                            i.serial_number,
                            i.location,
                            i.commissioned_date,
                            i.responsible_person_name,
                            i.status || '正常',
                          ])
                        )
                      }
                    >
                      导出 CSV
                    </Button>
                    {caps.canManageInstruments && (
                      <>
                        <Button
                          icon={<MergeCellsOutlined />}
                          onClick={() => void openMergeModal()}
                        >
                          重复仪器查重与合并
                        </Button>
                        <Button
                          type="primary"
                          icon={<PlusOutlined />}
                          onClick={() => openInstDrawer()}
                        >
                          新增仪器
                        </Button>
                      </>
                    )}
                  </Space>
                </div>

                <Table
                  rowKey="id"
                  size="middle"
                  dataSource={filteredInstruments}
                  pagination={{ pageSize: 12, showTotal: (t) => `共 ${t} 台仪器` }}
                  scroll={{ x: 960 }}
                  columns={[
                    {
                      title: '资产编号',
                      dataIndex: 'asset_code',
                      width: 120,
                      render: (v: string) => (
                        <span className="tabular-nums" style={{ fontWeight: 600, color: '#0D5C75' }}>
                          {v || '—'}
                        </span>
                      ),
                    },
                    {
                      title: '仪器名称',
                      dataIndex: 'name',
                      width: 210,
                      render: (v: string, r) => (
                        <div>
                          <strong>{v}</strong>
                          {r.manufacturer && (
                            <div style={{ fontSize: 12, color: '#64748B' }}>{r.manufacturer}</div>
                          )}
                        </div>
                      ),
                    },
                    { title: '分类', dataIndex: 'category', width: 110, render: (v) => v || '—' },
                    {
                      title: '型号 / 序列号',
                      width: 170,
                      render: (_, r) => (
                        <div style={{ fontSize: 12 }}>
                          <div>{r.model || '—'}</div>
                          {r.serial_number && (
                            <div style={{ color: '#64748B' }}>SN: {r.serial_number}</div>
                          )}
                        </div>
                      ),
                    },
                    { title: '位置', dataIndex: 'location', width: 120, render: (v) => v || '—' },
                    {
                      title: '负责人',
                      dataIndex: 'responsible_person_name',
                      width: 95,
                      render: (v) => v || '—',
                    },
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
                    {
                      title: '操作',
                      width: 195,
                      fixed: 'right',
                      render: (_, r) => (
                        <Space size={2}>
                          {caps.canViewMaintenance && (
                            <Button
                              type="link"
                              size="small"
                              icon={<ToolOutlined />}
                              onClick={() => void openMaintenanceDrawer(r)}
                            >
                              校准维护
                            </Button>
                          )}
                          {caps.canManageInstruments && (
                            <>
                              <Button
                                type="link"
                                size="small"
                                icon={<EditOutlined />}
                                onClick={() => openInstDrawer(r)}
                              >
                                编辑
                              </Button>
                              <Popconfirm
                                title={`确定删除仪器「${r.name}」？`}
                                description="如已有培训/考核/授权记录将无法删除，建议改状态为停用。"
                                onConfirm={() => void handleDeleteInstrument(r.id)}
                              >
                                <Button type="link" size="small" danger icon={<DeleteOutlined />} />
                              </Popconfirm>
                            </>
                          )}
                        </Space>
                      ),
                    },
                  ]}
                />
              </div>
            ),
          },
          {
            key: 'users',
            label: (
              <span>
                <TeamOutlined /> 人员档案与角色 ({users.length})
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
                      placeholder="搜索姓名、工号、部门、电话..."
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      style={{ width: 240 }}
                    />
                    <Select
                      allowClear
                      placeholder="按部门"
                      value={userDeptFilter}
                      onChange={setUserDeptFilter}
                      style={{ width: 165 }}
                      options={TRAINING_DEPARTMENT_OPTIONS.map((d) => ({ label: d, value: d }))}
                    />
                    <Select
                      allowClear
                      placeholder="在岗状态"
                      value={userStatusFilter}
                      onChange={setUserStatusFilter}
                      style={{ width: 110 }}
                      options={['在岗', '退休', '离职'].map((s) => ({ label: s, value: s }))}
                    />
                    <Select
                      allowClear
                      placeholder="角色"
                      value={userRoleFilter}
                      onChange={setUserRoleFilter}
                      style={{ width: 145 }}
                      options={TRAINING_USER_ROLES.map((r) => ({ label: r, value: r }))}
                    />
                  </Space>
                  <Space wrap>
                    <Button
                      icon={<DownloadOutlined />}
                      onClick={() =>
                        downloadCsvFile(
                          `培训系统人员台账_${dayjs().format('YYYYMMDD')}`,
                          ['ID', '工号', '姓名', '人员类型', '部门', '在岗状态', '角色', '可登录', '电话'],
                          filteredUsers.map((u) => [
                            u.id,
                            u.employee_id || '',
                            u.name,
                            u.personnel_type || '',
                            u.department || '',
                            u.employment_status || '',
                            u.role,
                            u.can_login ? '是' : '否',
                            u.phone || '',
                          ])
                        )
                      }
                    >
                      导出 CSV
                    </Button>
                    {caps.canManageUsers && (
                      <Button
                        type="primary"
                        icon={<PlusOutlined />}
                        onClick={() => openUserDrawer()}
                      >
                        新增人员
                      </Button>
                    )}
                  </Space>
                </div>

                <Table
                  rowKey="id"
                  size="middle"
                  dataSource={filteredUsers}
                  pagination={{ pageSize: 12, showTotal: (t) => `共 ${t} 人` }}
                  scroll={{ x: 960 }}
                  columns={[
                    {
                      title: '工号',
                      dataIndex: 'employee_id',
                      width: 115,
                      render: (v: string, r) => (
                        <Space size={4}>
                          <span className="tabular-nums" style={{ fontWeight: 600 }}>
                            {v || '—'}
                          </span>
                          {r.is_temporary_employee_id && <Tag color="orange">临</Tag>}
                        </Space>
                      ),
                    },
                    {
                      title: '姓名',
                      dataIndex: 'name',
                      width: 110,
                      render: (v: string) => <strong>{v}</strong>,
                    },
                    {
                      title: '归属与部门',
                      width: 220,
                      render: (_, r) => (
                        <div>
                          <div style={{ fontSize: 13 }}>{r.department || '—'}</div>
                          <div style={{ fontSize: 11, color: '#64748B' }}>
                            {r.personnel_type || '本科室人员'}
                          </div>
                        </div>
                      ),
                    },
                    {
                      title: '在岗状态',
                      dataIndex: 'employment_status',
                      width: 90,
                      render: (v: string) => (
                        <StatusPill
                          label={v || '在岗'}
                          tone={v === '在岗' || !v ? 'green' : 'gray'}
                        />
                      ),
                    },
                    {
                      title: '系统角色',
                      dataIndex: 'role',
                      width: 130,
                      render: (v: string) => (
                        <StatusPill
                          label={v}
                          tone={v === '管理员' ? 'blue' : v === '培训负责人' ? 'teal' : 'gray'}
                        />
                      ),
                    },
                    {
                      title: '登录权限',
                      dataIndex: 'can_login',
                      width: 90,
                      render: (v: boolean) => (
                        <Tag color={v ? 'green' : 'default'}>{v ? '已开通' : '未开通'}</Tag>
                      ),
                    },
                    { title: '联系电话', dataIndex: 'phone', width: 125, render: (v) => v || '—' },
                    ...(caps.canManageUsers
                      ? [
                          {
                            title: '操作',
                            width: 175,
                            fixed: 'right' as const,
                            render: (_: unknown, r: TrainingUser) => (
                              <Space size={2}>
                                <Button
                                  type="link"
                                  size="small"
                                  icon={<EditOutlined />}
                                  onClick={() => openUserDrawer(r)}
                                >
                                  编辑
                                </Button>
                                {r.personnel_type !== '外部人员' &&
                                  (r.employment_status === '在岗' || !r.employment_status) && (
                                    <Button
                                      type="link"
                                      size="small"
                                      icon={<IdcardOutlined />}
                                      onClick={() => openCorrectModal(r)}
                                    >
                                      改工号
                                    </Button>
                                  )}
                                <Popconfirm
                                  title={`确定删除人员「${r.name}」？`}
                                  description="如该人员已有历史记录，建议编辑状态为退休/离职而非删除。"
                                  onConfirm={() => void handleDeleteUser(r.id)}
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
        ]}
      />

      {/* ── Personnel Create/Edit Drawer ── */}
      <Drawer
        title={editingUser ? `编辑人员 · ${editingUser.name}` : '新增培训系统人员'}
        open={userDrawerOpen}
        onClose={() => setUserDrawerOpen(false)}
        width={480}
        extra={
          <Button type="primary" loading={userBusy} onClick={() => void handleSaveUser()}>
            保存
          </Button>
        }
      >
        <Form form={userForm} layout="vertical">
          <Form.Item name="name" label="姓名" rules={[{ required: true, message: '请输入姓名' }]}>
            <Input />
          </Form.Item>
          <Space style={{ display: 'flex' }} size={12}>
            <Form.Item name="personnel_type" label="人员归属" style={{ flex: 1 }}>
              <Select
                options={[
                  { label: '本科室人员', value: '本科室人员' },
                  { label: '外部人员', value: '外部人员' },
                ]}
              />
            </Form.Item>
            <Form.Item name="employment_status" label="在岗状态" style={{ flex: 1 }}>
              <Select
                options={[
                  { label: '在岗', value: '在岗' },
                  { label: '退休', value: '退休' },
                  { label: '离职', value: '离职' },
                ]}
              />
            </Form.Item>
          </Space>

          {!editingUser ? (
            <Form.Item
              name="employee_id"
              label="工号"
              rules={
                personnelTypeWatch === '本科室人员' && employmentStatusWatch === '在岗'
                  ? [{ required: true, message: '本科室在岗人员必须填写工号' }]
                  : []
              }
            >
              <Input placeholder="本科室在岗人员必填；外部/离退休人员可留空" />
            </Form.Item>
          ) : (
            <Alert
              type="info"
              showIcon
              style={{ marginBottom: 14 }}
              message={`当前工号：${editingUser.employee_id || '无'}`}
              description="按审计规范，常规编辑不可修改工号；如需修正工号，请使用列表中的「改工号」专用流程。"
            />
          )}

          {personnelTypeWatch === '外部人员' ? (
            <Form.Item name="department_external" label="所属单位 / 部门">
              <Input placeholder="填写外部人员所属单位或科室" />
            </Form.Item>
          ) : (
            <Form.Item
              name="departments"
              label="所属部门（标准目录，可多选）"
              rules={[{ required: true, message: '请选择至少一个标准部门' }]}
            >
              <Select
                mode="multiple"
                placeholder="从标准部门目录选择"
                options={TRAINING_DEPARTMENT_OPTIONS.map((d) => ({ label: d, value: d }))}
              />
            </Form.Item>
          )}

          <Form.Item name="role" label="系统角色" rules={[{ required: true }]}>
            <Select options={TRAINING_USER_ROLES.map((r) => ({ label: r, value: r }))} />
          </Form.Item>
          <Form.Item name="phone" label="联系电话">
            <Input />
          </Form.Item>
          <Form.Item name="can_login" label="开通培训系统登录权限" valuePropName="checked">
            <Switch checkedChildren="可登录" unCheckedChildren="仅档案" />
          </Form.Item>
          <Form.Item
            name="password"
            label={editingUser ? '重置密码（留空则不修改）' : '初始密码（至少 6 位，可留空）'}
            rules={[
              {
                validator: (_, val) =>
                  !val || String(val).trim().length >= 6
                    ? Promise.resolve()
                    : Promise.reject(new Error('密码长度至少 6 位')),
              },
            ]}
          >
            <Input.Password placeholder="至少 6 位字符" />
          </Form.Item>
        </Form>
      </Drawer>

      {/* ── Employee ID Correction Modal ── */}
      <Modal
        title={`工号更正审计 · ${correctModalUser?.name || ''}`}
        open={Boolean(correctModalUser)}
        onCancel={() => setCorrectModalUser(null)}
        onOk={() => void handleCorrectEmployeeId()}
        confirmLoading={correctBusy}
        okText="确认更正"
      >
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 14 }}
          message={`原工号：${correctModalUser?.employee_id || '（空）'}`}
          description="工号更正操作会同步写入审计日志，请如实填写更正原因（至少 3 个字）。"
        />
        <Form form={correctForm} layout="vertical">
          <Form.Item
            name="employee_id"
            label="新工号"
            rules={[{ required: true, message: '请输入新工号' }]}
          >
            <Input placeholder="例如 3267" />
          </Form.Item>
          <Form.Item
            name="reason"
            label="更正原因"
            rules={[
              { required: true, message: '请填写更正原因' },
              { min: 3, message: '原因至少 3 个字' },
            ]}
          >
            <Input.TextArea rows={3} placeholder="例如：历史 Excel 导入时临时占位工号替换为正式工号" />
          </Form.Item>
        </Form>
      </Modal>

      {/* ── Instrument Create/Edit Drawer ── */}
      <Drawer
        title={editingInst ? `编辑仪器 · ${editingInst.name}` : '新增仪器设备'}
        open={instDrawerOpen}
        onClose={() => setInstDrawerOpen(false)}
        width={480}
        extra={
          <Button type="primary" loading={instBusy} onClick={() => void handleSaveInstrument()}>
            保存
          </Button>
        }
      >
        <Form form={instForm} layout="vertical">
          <Form.Item name="name" label="仪器名称" rules={[{ required: true, message: '请输入仪器名称' }]}>
            <Input />
          </Form.Item>
          <Space style={{ display: 'flex' }} size={12}>
            <Form.Item name="asset_code" label="资产编号" style={{ flex: 1 }}>
              <Input placeholder="如 EQ-001" />
            </Form.Item>
            <Form.Item name="category" label="设备分类" style={{ flex: 1 }}>
              <Input placeholder="如 图像采集 / 水分检测" />
            </Form.Item>
          </Space>
          <Space style={{ display: 'flex' }} size={12}>
            <Form.Item name="manufacturer" label="生产厂家" style={{ flex: 1 }}>
              <Input />
            </Form.Item>
            <Form.Item name="model" label="规格型号" style={{ flex: 1 }}>
              <Input />
            </Form.Item>
          </Space>
          <Space style={{ display: 'flex' }} size={12}>
            <Form.Item name="serial_number" label="设备序列号 (SN)" style={{ flex: 1 }}>
              <Input />
            </Form.Item>
            <Form.Item name="commissioned_date" label="启用日期" style={{ flex: 1 }}>
              <DatePicker style={{ width: '100%' }} />
            </Form.Item>
          </Space>
          <Form.Item name="location" label="放置位置">
            <Input placeholder="如 二楼检测室 203" />
          </Form.Item>
          <Space style={{ display: 'flex' }} size={12}>
            <Form.Item name="responsible_person_id" label="设备负责人" style={{ flex: 1 }}>
              <Select
                allowClear
                showSearch
                optionFilterProp="label"
                placeholder="选择负责人"
                options={users.map((u) => ({
                  label: u.employee_id ? `${u.name} (${u.employee_id})` : u.name,
                  value: u.id,
                }))}
              />
            </Form.Item>
            <Form.Item name="status" label="设备状态" style={{ flex: 1 }}>
              <Select
                options={TRAINING_INSTRUMENT_STATUSES.map((s) => ({ label: s, value: s }))}
              />
            </Form.Item>
          </Space>
        </Form>
      </Drawer>

      {/* ── Instrument Maintenance & Calibration Drawer ── */}
      <Drawer
        title={maintInst ? `维护与校准记录 · ${maintInst.name}` : '维护与校准记录'}
        open={Boolean(maintInst)}
        onClose={() => setMaintInst(null)}
        width={760}
      >
        {caps.canManageInstruments && (
          <div
            style={{
              background: '#F8FAFC',
              border: '1px solid #E2E8F0',
              borderRadius: 10,
              padding: 14,
              marginBottom: 16,
            }}
          >
            <div style={{ fontWeight: 600, marginBottom: 10 }}>
              {maintEditing ? `编辑维护记录 #${maintEditing.id}` : '登记新的维护 / 校准 / 维修 / 核查记录'}
            </div>
            <Form form={maintForm} layout="vertical" size="small">
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                <Form.Item name="record_type" label="记录类型" rules={[{ required: true }]}>
                  <Select
                    options={TRAINING_MAINTENANCE_TYPES.map((t) => ({ label: t, value: t }))}
                  />
                </Form.Item>
                <Form.Item name="performed_date" label="执行日期" rules={[{ required: true }]}>
                  <DatePicker style={{ width: '100%' }} />
                </Form.Item>
                <Form.Item name="next_due_date" label="下次到期日">
                  <DatePicker style={{ width: '100%' }} />
                </Form.Item>
                <Form.Item name="result" label="结论 / 结果">
                  <Input placeholder="如 合格 / 正常" />
                </Form.Item>
                <Form.Item name="service_provider" label="服务机构 / 执行方">
                  <Input placeholder="如 计量院 / 原厂工程师" />
                </Form.Item>
                <Form.Item name="reference_number" label="证书 / 工单编号">
                  <Input placeholder="校准证书号或维修单号" />
                </Form.Item>
              </div>
              <Form.Item name="notes" label="备注说明" style={{ marginBottom: 10 }}>
                <Input.TextArea rows={2} />
              </Form.Item>
              <Space>
                <Button
                  type="primary"
                  loading={maintSaving}
                  onClick={() => void handleSaveMaintenance()}
                >
                  {maintEditing ? '更新记录' : '提交登记'}
                </Button>
                {maintEditing && (
                  <Button
                    onClick={() => {
                      setMaintEditing(null);
                      maintForm.resetFields();
                      maintForm.setFieldsValue({
                        record_type: '校准',
                        performed_date: dayjs(),
                        result: '合格',
                      });
                    }}
                  >
                    取消编辑
                  </Button>
                )}
              </Space>
            </Form>
          </div>
        )}

        <Table
          rowKey="id"
          size="small"
          loading={maintLoading}
          dataSource={maintRecords}
          pagination={{ pageSize: 8, hideOnSinglePage: true }}
          columns={[
            {
              title: '类型',
              dataIndex: 'record_type',
              width: 75,
              render: (v: string) => <Tag color="blue">{v}</Tag>,
            },
            { title: '执行日期', dataIndex: 'performed_date', width: 105 },
            { title: '下次到期', dataIndex: 'next_due_date', width: 105, render: (v) => v || '—' },
            { title: '结果', dataIndex: 'result', width: 85, render: (v) => v || '—' },
            {
              title: '机构 / 证书号',
              render: (_, r) =>
                [r.service_provider, r.reference_number].filter(Boolean).join(' · ') || '—',
            },
            { title: '备注', dataIndex: 'notes', ellipsis: true, render: (v) => v || '—' },
            ...(caps.canManageInstruments
              ? [
                  {
                    title: '操作',
                    width: 110,
                    render: (_: unknown, r: InstrumentMaintenanceRecord) => (
                      <Space size={2}>
                        <Button
                          type="link"
                          size="small"
                          onClick={() => {
                            setMaintEditing(r);
                            maintForm.setFieldsValue({
                              record_type: r.record_type,
                              performed_date: dayjs(r.performed_date),
                              next_due_date: r.next_due_date ? dayjs(r.next_due_date) : undefined,
                              result: r.result || undefined,
                              service_provider: r.service_provider || undefined,
                              reference_number: r.reference_number || undefined,
                              notes: r.notes || undefined,
                            });
                          }}
                        >
                          编辑
                        </Button>
                        <Popconfirm
                          title="删除该维护记录？"
                          onConfirm={() => void handleDeleteMaintenance(r.id)}
                        >
                          <Button type="link" size="small" danger>
                            删除
                          </Button>
                        </Popconfirm>
                      </Space>
                    ),
                  },
                ]
              : []),
          ]}
        />
      </Drawer>

      {/* ── Duplicate Instruments Detection & Safe Merge Modal ── */}
      <Modal
        title="重复仪器检测与安全合并"
        open={mergeOpen}
        onCancel={() => setMergeOpen(false)}
        width={760}
        footer={[
          <Button key="close" onClick={() => setMergeOpen(false)}>
            关闭
          </Button>,
          <Button
            key="preview"
            loading={mergeBusy}
            disabled={!canonicalId || sourceIds.length === 0}
            onClick={() => void handlePreviewMerge()}
          >
            1. 预演影响范围
          </Button>,
          <Popconfirm
            key="confirm"
            title="确认执行仪器合并？"
            description="被合并仪器的培训、考核、维护与授权记录将统一迁移至主仪器，并删除重复仪器条目，操作不可撤销。"
            disabled={!mergePreview}
            onConfirm={() => void handleConfirmMerge()}
          >
            <Button type="primary" danger loading={mergeBusy} disabled={!mergePreview}>
              2. 确认执行合并
            </Button>
          </Popconfirm>,
        ]}
      >
        <div style={{ marginBottom: 14 }}>
          <div style={{ fontWeight: 600, marginBottom: 8 }}>
            系统检测到的疑似重复仪器分组 ({dupGroups.length})
          </div>
          {dupLoading ? (
            <Alert type="info" message="正在扫描重复仪器..." />
          ) : dupGroups.length === 0 ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description="暂未检测到名称重复的仪器；仍可在下方手动指定主仪器与待合并仪器"
            />
          ) : (
            <Space direction="vertical" style={{ width: '100%' }}>
              {dupGroups.map((g) => (
                <div
                  key={g.group_key}
                  style={{
                    border: '1px solid #E2E8F0',
                    borderRadius: 8,
                    padding: '8px 12px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <div>
                    <strong>{g.display_name}</strong>
                    <div style={{ fontSize: 12, color: '#64748B' }}>
                      {g.instruments
                        .map(
                          (x) =>
                            `#${x.id} ${x.name} (培${x.training_count}/考${x.assessment_count}/授${x.authorization_count})`
                        )
                        .join(' ｜ ')}
                    </div>
                  </div>
                  <Button size="small" onClick={() => applyDupGroup(g)}>
                    带入合并
                  </Button>
                </div>
              ))}
            </Space>
          )}
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 12,
            marginBottom: 12,
          }}
        >
          <div>
            <div style={{ fontSize: 12, color: '#475569', marginBottom: 4 }}>
              保留的主仪器 (Canonical)
            </div>
            <Select
              showSearch
              optionFilterProp="label"
              style={{ width: '100%' }}
              placeholder="选择保留的主仪器"
              value={canonicalId}
              onChange={(v) => {
                setCanonicalId(v);
                setSourceIds((prev) => prev.filter((id) => id !== v));
                const inst = instruments.find((i) => i.id === v);
                if (inst) setCanonicalName(inst.name);
                setMergePreview(null);
              }}
              options={instruments.map((i) => ({
                label: `#${i.id} ${i.name}${i.asset_code ? ` (${i.asset_code})` : ''}`,
                value: i.id,
              }))}
            />
          </div>
          <div>
            <div style={{ fontSize: 12, color: '#475569', marginBottom: 4 }}>
              待合并并删除的重复仪器（可多选）
            </div>
            <Select
              mode="multiple"
              showSearch
              optionFilterProp="label"
              style={{ width: '100%' }}
              placeholder="选择被合并仪器"
              value={sourceIds}
              onChange={(vals) => {
                setSourceIds(vals);
                setMergePreview(null);
              }}
              options={instruments
                .filter((i) => i.id !== canonicalId)
                .map((i) => ({
                  label: `#${i.id} ${i.name}${i.asset_code ? ` (${i.asset_code})` : ''}`,
                  value: i.id,
                }))}
            />
          </div>
        </div>
        <div style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 12, color: '#475569', marginBottom: 4 }}>
            合并后统一仪器名称（可选）
          </div>
          <Input
            value={canonicalName}
            onChange={(e) => setCanonicalName(e.target.value)}
            placeholder="留空则沿用主仪器现用名称"
          />
        </div>

        {mergePreview && (
          <Alert
            type="warning"
            showIcon
            message={`预演结果：将把 [${mergePreview.source_names.join('、')}] 合并至「${mergePreview.canonical_name}」`}
            description={
              <Descriptions size="small" column={3} style={{ marginTop: 8 }}>
                <Descriptions.Item label="迁移培训记录">
                  {mergePreview.training_records_to_move} 条
                </Descriptions.Item>
                <Descriptions.Item label="迁移考核记录">
                  {mergePreview.assessment_records_to_move} 条
                </Descriptions.Item>
                <Descriptions.Item label="迁移维护记录">
                  {mergePreview.maintenance_records_to_move} 条
                </Descriptions.Item>
                <Descriptions.Item label="直接迁移授权">
                  {mergePreview.authorizations_to_move} 条
                </Descriptions.Item>
                <Descriptions.Item label="同人冲突合并授权">
                  {mergePreview.authorizations_to_merge.length} 条
                </Descriptions.Item>
                <Descriptions.Item label="删除重复仪器">
                  {mergePreview.instruments_to_delete.length} 台
                </Descriptions.Item>
              </Descriptions>
            }
          />
        )}
      </Modal>
    </div>
  );
}
