import {
  AlertOutlined,
  BarChartOutlined,
  BookOutlined,
  CheckCircleOutlined,
  ExperimentOutlined,
  ExportOutlined,
  FileExcelOutlined,
  KeyOutlined,
  LockOutlined,
  ReadOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  SearchOutlined,
  TeamOutlined,
  ToolOutlined,
  UserOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Badge,
  Button,
  Empty,
  Form,
  Input,
  Modal,
  Segmented,
  Select,
  Space,
  Switch,
  Table,
  Tabs,
  Tag,
  message,
} from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  queryBffQualificationsByInstrument,
  queryBffQualificationsByPerson,
} from '../api/subiClient';
import {
  changeTrainingPassword,
  listMaintenanceReminders,
  listSubjectCategories,
  listTrainingSubjects,
} from '../api/trainingClient';
import type {
  AssessmentRecordLite,
  ExpiringAuthorization,
  InstrumentMaintenanceReminder,
  TrainingAuthorization,
  TrainingInstrument,
  TrainingRecordItem,
  TrainingSubject,
  TrainingSubjectCategory,
  TrainingUser,
} from '../api/types';
import { HorizontalBarChart } from '../components/Charts';
import { StatusPill } from '../components/StatusPill';
import { TrainingAuthExpiryPanel } from '../components/training/TrainingAuthExpiryPanel';
import { TrainingImportLogsPanel } from '../components/training/TrainingImportLogsPanel';
import { TrainingLookupStatsPanel } from '../components/training/TrainingLookupStatsPanel';
import { TrainingPeopleInstrumentsPanel } from '../components/training/TrainingPeopleInstrumentsPanel';
import { TrainingRecordsPanel } from '../components/training/TrainingRecordsPanel';
import { TrainingSubjectsPanel } from '../components/training/TrainingSubjectsPanel';
import { useAuthStore } from '../store/authStore';
import { getTrainingCapabilities } from '../utils/trainingHelpers';

function getLegacyTrainingUrl(): string {
  if (typeof window === 'undefined') return 'http://127.0.0.1:8501';
  return `${window.location.protocol}//${window.location.hostname}:8501`;
}

export function TrainingPage({
  loading,
  users,
  instruments,
  bffInstruments,
  authorizations,
  expiringAuths,
  trainingRecords = [],
  assessments,
  onRefresh,
}: {
  loading: boolean;
  users: TrainingUser[];
  instruments: TrainingInstrument[];
  bffInstruments: TrainingInstrument[];
  authorizations: TrainingAuthorization[];
  expiringAuths: ExpiringAuthorization[];
  trainingRecords?: TrainingRecordItem[];
  assessments: AssessmentRecordLite[];
  onRefresh: () => void;
}) {
  const {
    subiToken,
    subiUser,
    trainingToken,
    trainingUser,
    trainingNotice,
    loginTrainingOnly,
  } = useAuthStore();

  const caps = useMemo(() => getTrainingCapabilities(trainingUser), [trainingUser]);

  const [activeTab, setActiveTab] = useState<string>(trainingUser ? 'overview' : 'inquiry');
  const [loginBusy, setLoginBusy] = useState(false);

  /* Extra data loaded on-demand inside TrainingPage (subjects & maintenance reminders) */
  const [categories, setCategories] = useState<TrainingSubjectCategory[]>([]);
  const [subjects, setSubjects] = useState<TrainingSubject[]>([]);
  const [maintenanceReminders, setMaintenanceReminders] = useState<
    InstrumentMaintenanceReminder[]
  >([]);
  const [extraLoading, setExtraLoading] = useState(false);

  /* 1-click "通过转授权" bridge between Assessment tab and Authorization tab */
  const [prefillAuth, setPrefillAuth] = useState<{
    userId: number;
    instrumentId: number;
  } | null>(null);

  /* Change Training Password modal */
  const [pwdOpen, setPwdOpen] = useState(false);
  const [pwdBusy, setPwdBusy] = useState(false);
  const [pwdForm] = Form.useForm();

  /* Sub-I BFF quick inquiry state */
  const [queryMode, setQueryMode] = useState<'person' | 'instrument'>('person');
  const [personInput, setPersonInput] = useState(subiUser?.employee_id || '');
  const [personKeyType, setPersonKeyType] = useState<'employee_id' | 'user_name'>(
    'employee_id'
  );
  const [selectedInstrumentId, setSelectedInstrumentId] = useState<number | undefined>();
  const [onlyValid, setOnlyValid] = useState(true);
  const [queryBusy, setQueryBusy] = useState(false);
  const [queryResult, setQueryResult] = useState<Record<string, unknown> | null>(null);

  const activeInstruments = instruments.length > 0 ? instruments : bffInstruments;

  const loadExtraTrainingData = useCallback(async () => {
    if (!trainingToken) {
      setCategories([]);
      setSubjects([]);
      setMaintenanceReminders([]);
      return;
    }
    setExtraLoading(true);
    try {
      const [catRes, subjRes, remRes] = await Promise.allSettled([
        listSubjectCategories(trainingToken),
        listTrainingSubjects(trainingToken),
        caps.canViewMaintenance
          ? listMaintenanceReminders(trainingToken, 30)
          : Promise.resolve([]),
      ]);
      if (catRes.status === 'fulfilled') setCategories(catRes.value);
      if (subjRes.status === 'fulfilled') setSubjects(subjRes.value);
      if (remRes.status === 'fulfilled') setMaintenanceReminders(remRes.value);
    } finally {
      setExtraLoading(false);
    }
  }, [trainingToken, caps.canViewMaintenance]);

  useEffect(() => {
    void loadExtraTrainingData();
  }, [loadExtraTrainingData]);

  const handleRefreshAll = useCallback(() => {
    onRefresh();
    void loadExtraTrainingData();
  }, [onRefresh, loadExtraTrainingData]);

  const metrics = useMemo(() => {
    const effectiveAuths = authorizations.filter(
      (a) => a.is_effective || (a.is_authorized && !a.is_expired)
    );
    const authorizedUsersCount = new Set(effectiveAuths.map((a) => a.user_id)).size;

    const passedCount = assessments.filter((a) => a.result === '通过').length;
    const passRate =
      assessments.length > 0
        ? `${((passedCount / assessments.length) * 100).toFixed(1)}%`
        : '—';

    const mapByInst = new Map<number, Set<number>>();
    for (const auth of effectiveAuths) {
      if (!mapByInst.has(auth.instrument_id)) {
        mapByInst.set(auth.instrument_id, new Set());
      }
      mapByInst.get(auth.instrument_id)!.add(auth.user_id);
    }

    const totalUsers = Math.max(users.length, authorizedUsersCount, 1);
    const coverageBars = activeInstruments
      .map((inst) => {
        const count = mapByInst.get(inst.id)?.size ?? 0;
        return {
          key: String(inst.id),
          label: inst.name,
          value: count,
          maxValue: totalUsers,
          hint: `${count} 人已授权`,
        };
      })
      .sort((a, b) => b.value - a.value)
      .slice(0, 10);

    return {
      authorizedUsersCount,
      effectiveAuthCount: effectiveAuths.length,
      passRate,
      coverageBars,
    };
  }, [authorizations, assessments, activeInstruments, users.length]);

  const handleTrainingLogin = async (values: {
    employeeId: string;
    password: string;
  }) => {
    setLoginBusy(true);
    try {
      await loginTrainingOnly(values.employeeId, values.password);
      message.success('已成功连通仪器培训与授权系统');
      setActiveTab('overview');
      onRefresh();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '培训系统登录失败');
    } finally {
      setLoginBusy(false);
    }
  };

  const handleChangePwd = async () => {
    if (!trainingToken) return;
    const v = await pwdForm.validateFields();
    if (v.new_password !== v.confirm_password) {
      message.error('两次输入的新密码不一致');
      return;
    }
    setPwdBusy(true);
    try {
      await changeTrainingPassword(trainingToken, v.old_password, v.new_password);
      message.success('培训系统密码修改成功');
      setPwdOpen(false);
      pwdForm.resetFields();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '修改密码失败');
    } finally {
      setPwdBusy(false);
    }
  };

  const handleQualificationQuery = async () => {
    if (!subiToken) return;
    setQueryBusy(true);
    try {
      if (queryMode === 'person') {
        if (!personInput.trim()) {
          message.warning('请输入工号或姓名');
          return;
        }
        const res = await queryBffQualificationsByPerson(
          subiToken,
          personKeyType === 'employee_id'
            ? { employee_id: personInput, instrument_id: selectedInstrumentId }
            : { user_name: personInput, instrument_id: selectedInstrumentId }
        );
        setQueryResult(res);
      } else {
        if (!selectedInstrumentId) {
          message.warning('请选择要查询的仪器');
          return;
        }
        const res = await queryBffQualificationsByInstrument(
          subiToken,
          selectedInstrumentId,
          onlyValid
        );
        setQueryResult(res);
      }
    } catch (err) {
      message.error(err instanceof Error ? err.message : '查询失败');
      setQueryResult(null);
    } finally {
      setQueryBusy(false);
    }
  };

  const bffRows: Array<Record<string, unknown>> = useMemo(() => {
    if (!queryResult) return [];
    const list =
      (queryResult.qualifications as Array<Record<string, unknown>> | undefined) ||
      (queryResult.records as Array<Record<string, unknown>> | undefined) ||
      (queryResult.items as Array<Record<string, unknown>> | undefined) ||
      (queryResult.personnel as Array<Record<string, unknown>> | undefined) ||
      [];
    return Array.isArray(list) ? list : [];
  }, [queryResult]);

  return (
    <div>
      <div className="page-hero">
        <div>
          <div className="page-eyebrow">INSTRUMENT TRAINING & AUTHORIZATION</div>
          <h1 className="page-title">仪器培训与授权中心</h1>
          <p className="page-subtitle">
            全功能直连独立培训系统后端（:8000）与 Sub-I 联邦 BFF：覆盖人员/仪器/维护校准/科目管理、批量培训与考核、授权到期预警、360° 综合档案、多维统计报表、Excel 批量导入及审计日志。
          </p>
        </div>
        <Space wrap>
          {trainingUser && (
            <Tag color="blue" style={{ padding: '4px 10px', fontSize: 12 }}>
              培训账号：{trainingUser.name}（{trainingUser.role}）
            </Tag>
          )}
          {trainingUser && (
            <Button icon={<KeyOutlined />} onClick={() => setPwdOpen(true)}>
              修改培训密码
            </Button>
          )}
          <Button
            icon={<ReloadOutlined />}
            onClick={handleRefreshAll}
            loading={loading || extraLoading}
          >
            刷新数据
          </Button>
          <Button
            icon={<ExportOutlined />}
            onClick={() => window.open(getLegacyTrainingUrl(), '_blank', 'noopener')}
          >
            经典后台 (:8501)
          </Button>
        </Space>
      </div>

      <div className="cr-card">
        <Tabs
          activeKey={activeTab}
          onChange={setActiveTab}
          items={[
            {
              key: 'overview',
              label: '全景看板',
              children: !trainingUser ? (
                <div style={{ maxWidth: 460, margin: '20px auto', padding: '10px 0' }}>
                  <Alert
                    type="info"
                    showIcon
                    message="需要单独验证培训系统账号"
                    description={
                      trainingNotice ||
                      '两个系统的登录密码与角色相互独立。使用已开通培训系统登录权限的工号与密码连通后，即可在本站使用全部 11 项培训、考核、授权与导入功能（不影响「联邦速查」使用）。'
                    }
                    style={{ marginBottom: 18 }}
                  />
                  <Form
                    layout="vertical"
                    initialValues={{ employeeId: subiUser?.employee_id || '' }}
                    onFinish={(v) => void handleTrainingLogin(v)}
                  >
                    <Form.Item
                      name="employeeId"
                      label="培训系统工号"
                      rules={[{ required: true, message: '请输入工号' }]}
                    >
                      <Input prefix={<UserOutlined />} placeholder="请输入工号" />
                    </Form.Item>
                    <Form.Item
                      name="password"
                      label="培训系统密码"
                      rules={[{ required: true, message: '请输入密码' }]}
                    >
                      <Input.Password prefix={<LockOutlined />} placeholder="请输入密码" />
                    </Form.Item>
                    <Button type="primary" htmlType="submit" block loading={loginBusy}>
                      连通仪器培训系统
                    </Button>
                  </Form>
                </div>
              ) : (
                <div>
                  {trainingUser.must_change_password && (
                    <Alert
                      type="warning"
                      showIcon
                      style={{ marginBottom: 14 }}
                      message="安全提示：您的培训系统账号仍在使用初始密码"
                      action={
                        <Button size="small" type="primary" onClick={() => setPwdOpen(true)}>
                          立即修改密码
                        </Button>
                      }
                    />
                  )}

                  <div className="kpi-grid">
                    <div
                      className="kpi-card"
                      style={{ cursor: 'pointer' }}
                      onClick={() => setActiveTab('people-instruments')}
                    >
                      <div className="kpi-card-top">
                        <span className="kpi-label">在册人员 / 受控仪器</span>
                        <span className="kpi-icon-badge blue">
                          <TeamOutlined />
                        </span>
                      </div>
                      <div className="kpi-value">
                        {users.length} / {activeInstruments.length}
                      </div>
                      <div className="kpi-foot">
                        科目目录 {subjects.length} 项 · 维护提醒 {maintenanceReminders.length} 条
                      </div>
                    </div>

                    <div
                      className="kpi-card"
                      style={{ cursor: 'pointer' }}
                      onClick={() => setActiveTab('records')}
                    >
                      <div className="kpi-card-top">
                        <span className="kpi-label">培训 / 考核记录</span>
                        <span className="kpi-icon-badge teal">
                          <ReadOutlined />
                        </span>
                      </div>
                      <div className="kpi-value">
                        {trainingRecords.length} / {assessments.length}
                      </div>
                      <div className="kpi-foot">考核综合通过率 {metrics.passRate}</div>
                    </div>

                    <div
                      className="kpi-card"
                      style={{ cursor: 'pointer' }}
                      onClick={() => setActiveTab('auth-expiry')}
                    >
                      <div className="kpi-card-top">
                        <span className="kpi-label">有效授权项 / 覆盖人数</span>
                        <span className="kpi-icon-badge green">
                          <SafetyCertificateOutlined />
                        </span>
                      </div>
                      <div className="kpi-value">
                        {metrics.effectiveAuthCount} / {metrics.authorizedUsersCount}
                      </div>
                      <div className="kpi-foot">全周期授权台账共 {authorizations.length} 条</div>
                    </div>

                    <div
                      className="kpi-card"
                      style={{ cursor: 'pointer' }}
                      onClick={() => setActiveTab('auth-expiry')}
                    >
                      <div className="kpi-card-top">
                        <span className="kpi-label">30 天内到期预警</span>
                        <span
                          className={`kpi-icon-badge ${
                            expiringAuths.length > 0 ? 'amber' : 'green'
                          }`}
                        >
                          {expiringAuths.length > 0 ? (
                            <AlertOutlined />
                          ) : (
                            <CheckCircleOutlined />
                          )}
                        </span>
                      </div>
                      <div className="kpi-value">{expiringAuths.length}</div>
                      <div className="kpi-foot">
                        {expiringAuths.length === 0 ? '全部授权处于有效期内' : '点击进入到期预警处置'}
                      </div>
                    </div>
                  </div>

                  <div className="dash-grid-2">
                    <div className="cr-card" style={{ background: '#FAFBFD' }}>
                      <div className="cr-card-header">
                        <div>
                          <h3 className="cr-card-title">各仪器有效授权覆盖（Top 10）</h3>
                          <div className="cr-card-subtitle">按当前有效授权去重人数排序</div>
                        </div>
                        <Button size="small" onClick={() => setActiveTab('lookup-stats')}>
                          多维报表
                        </Button>
                      </div>
                      {metrics.coverageBars.length === 0 ? (
                        <Empty description="暂无授权分布数据" />
                      ) : (
                        <HorizontalBarChart data={metrics.coverageBars} />
                      )}
                    </div>

                    <div className="cr-card" style={{ background: '#FAFBFD' }}>
                      <div className="cr-card-header">
                        <div>
                          <h3 className="cr-card-title">到期提醒（授权 + 仪器校准维护）</h3>
                          <div className="cr-card-subtitle">优先关注 7 天内临期与已逾期条目</div>
                        </div>
                        <Button size="small" onClick={() => setActiveTab('auth-expiry')}>
                          全部预警
                        </Button>
                      </div>
                      {expiringAuths.length === 0 && maintenanceReminders.length === 0 ? (
                        <Empty description="未来 30 天暂无授权到期或校准维护提醒" />
                      ) : (
                        <div>
                          {maintenanceReminders.slice(0, 3).map((m) => (
                            <div key={`m-${m.id}`} className="clean-list-row">
                              <div>
                                <div style={{ fontWeight: 650, color: '#0F172A' }}>
                                  <ToolOutlined style={{ color: '#0284C7', marginRight: 6 }} />
                                  {m.instrument_name} · {m.record_type}
                                </div>
                                <div style={{ fontSize: 12, color: '#64748B' }}>
                                  下次到期日：{m.next_due_date || '—'}
                                </div>
                              </div>
                              <StatusPill
                                label={
                                  m.days_until_due <= 0
                                    ? `逾期 ${Math.abs(m.days_until_due)} 天`
                                    : `剩 ${m.days_until_due} 天`
                                }
                                tone={m.days_until_due <= 7 ? 'red' : 'amber'}
                              />
                            </div>
                          ))}
                          {expiringAuths.slice(0, 6).map((item) => {
                            const days = item.days_until_expiry ?? 0;
                            const tone = days <= 7 ? 'red' : 'amber';
                            return (
                              <div key={`a-${item.id}`} className="clean-list-row">
                                <div>
                                  <div style={{ fontWeight: 650, color: '#0F172A' }}>
                                    {item.user_name || '—'} · {item.instrument_name || '—'}
                                  </div>
                                  <div style={{ fontSize: 12, color: '#64748B' }}>
                                    授权到期日：{item.expiry_date || '—'}
                                    {item.authorizer_name
                                      ? ` · 授权人：${item.authorizer_name}`
                                      : ''}
                                  </div>
                                </div>
                                <StatusPill
                                  label={days <= 0 ? '已过期' : `剩 ${days} 天`}
                                  tone={tone}
                                />
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ),
            },
            ...(trainingUser && trainingToken
              ? [
                  {
                    key: 'people-instruments',
                    label: (
                      <span>
                        <ExperimentOutlined /> 人员与仪器
                        {maintenanceReminders.length > 0 && (
                          <Badge
                            count={maintenanceReminders.length}
                            size="small"
                            style={{ marginLeft: 6 }}
                          />
                        )}
                      </span>
                    ),
                    children: (
                      <TrainingPeopleInstrumentsPanel
                        trainingToken={trainingToken}
                        users={users}
                        instruments={activeInstruments}
                        maintenanceReminders={maintenanceReminders}
                        caps={caps}
                        onRefresh={handleRefreshAll}
                      />
                    ),
                  },
                  {
                    key: 'subjects',
                    label: (
                      <span>
                        <BookOutlined /> 培训科目 ({subjects.length})
                      </span>
                    ),
                    children: (
                      <TrainingSubjectsPanel
                        trainingToken={trainingToken}
                        categories={categories}
                        subjects={subjects}
                        caps={caps}
                        onReloadSubjects={() => void loadExtraTrainingData()}
                      />
                    ),
                  },
                  {
                    key: 'records',
                    label: (
                      <span>
                        <ReadOutlined /> 培训与考核
                      </span>
                    ),
                    children: (
                      <TrainingRecordsPanel
                        trainingToken={trainingToken}
                        users={users}
                        instruments={activeInstruments}
                        subjects={subjects}
                        trainingRecords={trainingRecords}
                        assessments={assessments}
                        caps={caps}
                        onRefresh={handleRefreshAll}
                        onQuickAuthorize={(userId, instrumentId) => {
                          setPrefillAuth({ userId, instrumentId });
                          setActiveTab('auth-expiry');
                        }}
                      />
                    ),
                  },
                  {
                    key: 'auth-expiry',
                    label: (
                      <span>
                        <SafetyCertificateOutlined /> 授权与到期预警
                        {expiringAuths.length > 0 && (
                          <Badge
                            count={expiringAuths.length}
                            size="small"
                            style={{ marginLeft: 6 }}
                          />
                        )}
                      </span>
                    ),
                    children: (
                      <TrainingAuthExpiryPanel
                        trainingToken={trainingToken}
                        currentUser={trainingUser}
                        users={users}
                        instruments={activeInstruments}
                        authorizations={authorizations}
                        initialExpiringAuths={expiringAuths}
                        caps={caps}
                        prefillAuth={prefillAuth}
                        onClearPrefill={() => setPrefillAuth(null)}
                        onRefresh={handleRefreshAll}
                      />
                    ),
                  },
                  {
                    key: 'lookup-stats',
                    label: (
                      <span>
                        <BarChartOutlined /> 综合档案与报表
                      </span>
                    ),
                    children: (
                      <TrainingLookupStatsPanel
                        users={users}
                        instruments={activeInstruments}
                        trainingRecords={trainingRecords}
                        assessments={assessments}
                        authorizations={authorizations}
                        caps={caps}
                      />
                    ),
                  },
                  ...(caps.canImportAndLogs
                    ? [
                        {
                          key: 'import-logs',
                          label: (
                            <span>
                              <FileExcelOutlined /> Excel 导入与日志
                            </span>
                          ),
                          children: (
                            <TrainingImportLogsPanel
                              trainingToken={trainingToken}
                              users={users}
                              onRefresh={handleRefreshAll}
                            />
                          ),
                        },
                      ]
                    : []),
                ]
              : []),
            {
              key: 'inquiry',
              label: '联邦速查 (BFF)',
              children: (
                <div>
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      gap: 12,
                      marginBottom: 16,
                      padding: 14,
                      borderRadius: 12,
                      background: '#F8FAFC',
                      border: '1px solid #E2E8F0',
                    }}
                  >
                    <Segmented
                      value={queryMode}
                      onChange={(v) => {
                        setQueryMode(v as 'person' | 'instrument');
                        setQueryResult(null);
                      }}
                      options={[
                        { label: '按人员查资质', value: 'person' },
                        { label: '按仪器查已授权人员', value: 'instrument' },
                      ]}
                    />

                    {queryMode === 'person' ? (
                      <>
                        <Select
                          value={personKeyType}
                          onChange={setPersonKeyType}
                          style={{ width: 100 }}
                          options={[
                            { label: '按工号', value: 'employee_id' },
                            { label: '按姓名', value: 'user_name' },
                          ]}
                        />
                        <Input
                          value={personInput}
                          onChange={(e) => setPersonInput(e.target.value)}
                          placeholder={
                            personKeyType === 'employee_id' ? '输入工号，如 3267' : '输入精确姓名'
                          }
                          style={{ width: 190 }}
                          onPressEnter={() => void handleQualificationQuery()}
                        />
                        <Select
                          allowClear
                          showSearch
                          optionFilterProp="label"
                          placeholder="可选：限定仪器"
                          value={selectedInstrumentId}
                          onChange={setSelectedInstrumentId}
                          style={{ width: 220 }}
                          options={activeInstruments.map((i) => ({
                            label: i.name,
                            value: i.id,
                          }))}
                        />
                      </>
                    ) : (
                      <>
                        <Select
                          showSearch
                          optionFilterProp="label"
                          placeholder="选择目标仪器"
                          value={selectedInstrumentId}
                          onChange={setSelectedInstrumentId}
                          style={{ width: 260 }}
                          options={activeInstruments.map((i) => ({
                            label: i.asset_code ? `${i.name}（${i.asset_code}）` : i.name,
                            value: i.id,
                          }))}
                        />
                        <Space size={6}>
                          <Switch checked={onlyValid} onChange={setOnlyValid} size="small" />
                          <span style={{ fontSize: 13, color: '#475569' }}>仅看有效资质</span>
                        </Space>
                      </>
                    )}

                    <Button
                      type="primary"
                      icon={<SearchOutlined />}
                      loading={queryBusy}
                      onClick={() => void handleQualificationQuery()}
                    >
                      立即核验
                    </Button>
                  </div>

                  {!queryResult ? (
                    <Empty description="选择人员或仪器后点击「立即核验」，通过 Sub-I 联邦接口实时查询培训、考核与授权状态" />
                  ) : bffRows.length === 0 ? (
                    <Empty description="未查询到匹配的资质记录" />
                  ) : (
                    <Table
                      rowKey={(_, idx) => String(idx)}
                      size="middle"
                      dataSource={bffRows}
                      pagination={{ pageSize: 12, hideOnSinglePage: true }}
                      columns={[
                        {
                          title: queryMode === 'person' ? '仪器名称' : '人员',
                          render: (_, r) => (
                            <strong>
                              {String(
                                queryMode === 'person'
                                  ? r.instrument_name ?? r.name ?? '—'
                                  : r.user_name ?? r.full_name ?? r.name ?? '—'
                              )}
                            </strong>
                          ),
                        },
                        {
                          title: '工号 / 部门',
                          render: (_, r) =>
                            [r.employee_id, r.department].filter(Boolean).join(' · ') || '—',
                        },
                        {
                          title: '综合资质状态',
                          render: (_, r) => {
                            const valid = Boolean(
                              r.is_qualified ?? r.is_effective ?? r.is_authorized
                            );
                            const label = String(
                              r.qualification_status ??
                                r.status_label ??
                                (valid ? '资质有效' : '未授权 / 失效')
                            );
                            return (
                              <StatusPill
                                label={label}
                                tone={valid ? 'green' : 'amber'}
                                dot
                              />
                            );
                          },
                        },
                        {
                          title: '授权到期日',
                          render: (_, r) => (
                            <span className="tabular-nums">
                              {String(r.expiry_date ?? r.authorization_expiry_date ?? '—')}
                            </span>
                          ),
                        },
                      ]}
                    />
                  )}
                </div>
              ),
            },
          ]}
        />
      </div>

      {/* ── Change Training Password Modal ── */}
      <Modal
        title="修改培训系统账号密码"
        open={pwdOpen}
        onCancel={() => setPwdOpen(false)}
        onOk={() => void handleChangePwd()}
        confirmLoading={pwdBusy}
        okText="确认修改"
      >
        <Form form={pwdForm} layout="vertical">
          <Form.Item
            name="old_password"
            label="原密码"
            rules={[{ required: true, message: '请输入原密码' }]}
          >
            <Input.Password />
          </Form.Item>
          <Form.Item
            name="new_password"
            label="新密码（至少 6 位）"
            rules={[
              { required: true, message: '请输入新密码' },
              { min: 6, message: '新密码至少 6 位' },
            ]}
          >
            <Input.Password />
          </Form.Item>
          <Form.Item
            name="confirm_password"
            label="确认新密码"
            rules={[{ required: true, message: '请再次输入新密码' }]}
          >
            <Input.Password />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
