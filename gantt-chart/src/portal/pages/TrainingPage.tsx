import {
  AlertOutlined,
  CheckCircleOutlined,
  ExperimentOutlined,
  ExportOutlined,
  LockOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  SearchOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Empty,
  Form,
  Input,
  Segmented,
  Select,
  Space,
  Switch,
  Table,
  Tabs,
  message,
} from 'antd';
import { useMemo, useState } from 'react';
import {
  queryBffQualificationsByInstrument,
  queryBffQualificationsByPerson,
} from '../api/subiClient';
import type {
  AssessmentRecordLite,
  ExpiringAuthorization,
  TrainingAuthorization,
  TrainingInstrument,
  TrainingRecordItem,
  TrainingUser,
} from '../api/types';
import { HorizontalBarChart } from '../components/Charts';
import { StatusPill } from '../components/StatusPill';
import {
  TrainingDirectoryPanel,
  TrainingRecordsCenter,
} from '../components/TrainingManagementPanel';
import { useAuthStore } from '../store/authStore';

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

  const canManageTraining = Boolean(
    trainingUser &&
      ['admin', 'administrator', 'manager', 'trainer', 'authorizer', '管理员', '培训管理员', '授权人'].includes(
        (trainingUser.role || '').trim().toLowerCase()
      )
  );

  const [loginBusy, setLoginBusy] = useState(false);
  const [instrumentSearch, setInstrumentSearch] = useState('');

  // 联邦资质速查状态（走 Sub-I BFF，无需重复登录培训系统）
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

    // 各仪器有效授权人数分布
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
      passRate,
      coverageBars,
    };
  }, [authorizations, assessments, activeInstruments, users.length]);

  const filteredInstruments = useMemo(() => {
    const kw = instrumentSearch.trim().toLowerCase();
    if (!kw) return activeInstruments;
    return activeInstruments.filter((inst) =>
      [inst.name, inst.asset_code, inst.category, inst.location, inst.model]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(kw)
    );
  }, [activeInstruments, instrumentSearch]);

  const handleTrainingLogin = async (values: {
    employeeId: string;
    password: string;
  }) => {
    setLoginBusy(true);
    try {
      await loginTrainingOnly(values.employeeId, values.password);
      message.success('已成功连通仪器培训与授权系统');
      onRefresh();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '培训系统登录失败');
    } finally {
      setLoginBusy(false);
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
            联邦对接独立培训后端（:8000）与 Sub-I 资质 BFF，统一查看人员授权覆盖率、到期提醒与单人/单机资质核验。
          </p>
        </div>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={onRefresh} loading={loading}>
            刷新数据
          </Button>
          <Button
            icon={<ExportOutlined />}
            onClick={() => window.open(getLegacyTrainingUrl(), '_blank', 'noopener')}
          >
            打开完整管理后台 (:8501)
          </Button>
        </Space>
      </div>

      <div className="cr-card">
        <Tabs
          defaultActiveKey={trainingUser ? 'overview' : 'inquiry'}
          items={[
            {
              key: 'overview',
              label: '培训授权全景看板',
              children: !trainingUser ? (
                <div style={{ maxWidth: 460, margin: '20px auto', padding: '10px 0' }}>
                  <Alert
                    type="info"
                    showIcon
                    message="需要单独验证培训系统账号"
                    description={
                      trainingNotice ||
                      '两个系统的登录密码或登录白名单相互独立。请使用已开通培训系统登录权限的工号与密码连通全景看板（不影响「联邦资质速查」使用）。'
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
                  <div className="kpi-grid">
                    <div className="kpi-card">
                      <div className="kpi-card-top">
                        <span className="kpi-label">在册人员</span>
                        <span className="kpi-icon-badge blue">
                          <TeamOutlined />
                        </span>
                      </div>
                      <div className="kpi-value">{users.length || '—'}</div>
                      <div className="kpi-foot">培训系统人员主数据</div>
                    </div>

                    <div className="kpi-card">
                      <div className="kpi-card-top">
                        <span className="kpi-label">受控仪器设备</span>
                        <span className="kpi-icon-badge teal">
                          <ExperimentOutlined />
                        </span>
                      </div>
                      <div className="kpi-value">{activeInstruments.length}</div>
                      <div className="kpi-foot">含资产编号与维护台账</div>
                    </div>

                    <div className="kpi-card">
                      <div className="kpi-card-top">
                        <span className="kpi-label">有效授权人数</span>
                        <span className="kpi-icon-badge green">
                          <SafetyCertificateOutlined />
                        </span>
                      </div>
                      <div className="kpi-value">{metrics.authorizedUsersCount}</div>
                      <div className="kpi-foot">考核通过率 {metrics.passRate}</div>
                    </div>

                    <div className="kpi-card">
                      <div className="kpi-card-top">
                        <span className="kpi-label">30 天内到期提醒</span>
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
                        {expiringAuths.length === 0 ? '全部处于有效期内' : '请及时安排复训续期'}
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
                          <h3 className="cr-card-title">即将到期授权倒计时</h3>
                          <div className="cr-card-subtitle">优先处理 7 天内临期与已过期记录</div>
                        </div>
                      </div>
                      {expiringAuths.length === 0 ? (
                        <Empty description="未来 30 天暂无即将到期授权" />
                      ) : (
                        <div>
                          {expiringAuths.slice(0, 8).map((item) => {
                            const days = item.days_until_expiry ?? 0;
                            const tone = days <= 7 ? 'red' : 'amber';
                            return (
                              <div key={item.id} className="clean-list-row">
                                <div>
                                  <div style={{ fontWeight: 650, color: '#0F172A' }}>
                                    {item.user_name || '—'} · {item.instrument_name || '—'}
                                  </div>
                                  <div style={{ fontSize: 12, color: '#64748B' }}>
                                    到期日：{item.expiry_date || '—'}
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

                  <div style={{ marginTop: 18 }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        marginBottom: 12,
                        gap: 12,
                        flexWrap: 'wrap',
                      }}
                    >
                      <h3 className="cr-card-title">仪器设备主数据台账</h3>
                      <Input
                        allowClear
                        prefix={<SearchOutlined style={{ color: '#94A3B8' }} />}
                        placeholder="搜索仪器名称、资产编号、型号、位置..."
                        value={instrumentSearch}
                        onChange={(e) => setInstrumentSearch(e.target.value)}
                        style={{ width: 280 }}
                      />
                    </div>
                    <Table
                      rowKey="id"
                      size="middle"
                      dataSource={filteredInstruments}
                      pagination={{ pageSize: 8, hideOnSinglePage: true }}
                      columns={[
                        {
                          title: '资产编号',
                          dataIndex: 'asset_code',
                          width: 130,
                          render: (v: string) => (
                            <span className="tabular-nums" style={{ fontWeight: 600, color: '#0D5C75' }}>
                              {v || '—'}
                            </span>
                          ),
                        },
                        {
                          title: '仪器名称',
                          dataIndex: 'name',
                          render: (v: string) => <strong>{v}</strong>,
                        },
                        {
                          title: '分类',
                          dataIndex: 'category',
                          width: 130,
                          render: (v: string) => v || '—',
                        },
                        {
                          title: '型号 / 位置',
                          render: (_, r) =>
                            [r.model, r.location].filter(Boolean).join(' · ') || '—',
                        },
                        {
                          title: '负责人',
                          dataIndex: 'responsible_person_name',
                          width: 110,
                          render: (v: string) => v || '—',
                        },
                        {
                          title: '设备状态',
                          dataIndex: 'status',
                          width: 100,
                          render: (v: string) => (
                            <StatusPill
                              label={v || '正常'}
                              tone={v === '停用' ? 'red' : v && v !== '正常' ? 'amber' : 'green'}
                              dot
                            />
                          ),
                        },
                      ]}
                    />
                  </div>
                </div>
              ),
            },
            ...(trainingUser && trainingToken
              ? [
                  {
                    key: 'records',
                    label: `培训 / 考核 / 授权记录 (${authorizations.length})`,
                    children: (
                      <TrainingRecordsCenter
                        trainingToken={trainingToken}
                        users={users}
                        instruments={activeInstruments}
                        authorizations={authorizations}
                        trainingRecords={trainingRecords}
                        assessments={assessments}
                        canManage={canManageTraining}
                        onRefresh={onRefresh}
                      />
                    ),
                  },
                  {
                    key: 'directory',
                    label: `人员与仪器台账 (${activeInstruments.length})`,
                    children: (
                      <TrainingDirectoryPanel
                        trainingToken={trainingToken}
                        users={users}
                        instruments={activeInstruments}
                        canManage={canManageTraining}
                        onRefresh={onRefresh}
                      />
                    ),
                  },
                ]
              : []),
            {
              key: 'inquiry',
              label: '联邦资质速查（BFF）',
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
    </div>
  );
}
