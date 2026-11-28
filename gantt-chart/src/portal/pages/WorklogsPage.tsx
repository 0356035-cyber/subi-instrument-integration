import {
  CloudDownloadOutlined,
  DeleteOutlined,
  EditOutlined,
  FileDoneOutlined,
  PlusOutlined,
  ReloadOutlined,
  SaveOutlined,
  SyncOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  DatePicker,
  Drawer,
  Empty,
  Form,
  Input,
  Popconfirm,
  Select,
  Skeleton,
  Space,
  Table,
  Tabs,
  message,
} from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useCallback, useEffect, useState } from 'react';
import {
  createDailyWorkLog,
  deleteDailyWorkLog,
  generateMonthlyWorkReport,
  getMonthlyWorkReport,
  importNextMonthPlan,
  listDailyWorkLogs,
  pullDailyWorkLogs,
  updateDailyWorkLog,
  updateMonthlyWorkReport,
} from '../api/subiClient';
import type {
  DailyWorkLog,
  MonthlyWorkReport,
  ProjectItem,
} from '../api/types';
import { StatusPill } from '../components/StatusPill';
import { useAuthStore } from '../store/authStore';

export function WorklogsPage({ projects }: { projects: ProjectItem[] }) {
  const { subiToken, subiUser } = useAuthStore();

  // 每日工作记录状态
  const [dateRange, setDateRange] = useState<[Dayjs, Dayjs]>(() => [
    dayjs().startOf('month'),
    dayjs().endOf('month'),
  ]);
  const [dailyLoading, setDailyLoading] = useState(false);
  const [pulling, setPulling] = useState(false);
  const [logs, setLogs] = useState<DailyWorkLog[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);

  const [logDrawerOpen, setLogDrawerOpen] = useState(false);
  const [editingLog, setEditingLog] = useState<DailyWorkLog | null>(null);
  const [savingLog, setSavingLog] = useState(false);
  const [logForm] = Form.useForm();

  // 个人月报状态
  const [monthCursor, setMonthCursor] = useState<Dayjs>(() => dayjs().startOf('month'));
  const [monthlyLoading, setMonthlyLoading] = useState(false);
  const [monthlyBusy, setMonthlyBusy] = useState(false);
  const [report, setReport] = useState<MonthlyWorkReport | null>(null);

  const loadDailyLogs = useCallback(async () => {
    if (!subiToken) return;
    setDailyLoading(true);
    try {
      const res = await listDailyWorkLogs(
        subiToken,
        dateRange[0].format('YYYY-MM-DD'),
        dateRange[1].format('YYYY-MM-DD')
      );
      setLogs(res.items || []);
      setWarnings(res.warnings || []);
    } catch (err) {
      message.error(err instanceof Error ? err.message : '加载每日记录失败');
    } finally {
      setDailyLoading(false);
    }
  }, [subiToken, dateRange]);

  const loadMonthly = useCallback(async () => {
    if (!subiToken) return;
    setMonthlyLoading(true);
    try {
      const ym = monthCursor.format('YYYY-MM');
      const data = await getMonthlyWorkReport(subiToken, ym);
      setReport(data);
    } catch (err) {
      message.error(err instanceof Error ? err.message : '加载个人月报失败');
    } finally {
      setMonthlyLoading(false);
    }
  }, [subiToken, monthCursor]);

  useEffect(() => {
    void loadDailyLogs();
  }, [loadDailyLogs]);

  useEffect(() => {
    void loadMonthly();
  }, [loadMonthly]);

  const handlePullFromRoster = async () => {
    if (!subiToken) return;
    setPulling(true);
    try {
      const res = await pullDailyWorkLogs(
        subiToken,
        dateRange[0].format('YYYY-MM-DD'),
        dateRange[1].format('YYYY-MM-DD')
      );
      message.success(
        `已拉取周排班：新增 ${res.created_count} 条，更新 ${res.updated_count} 条，跳过非工作状态 ${res.skipped_count} 条`
      );
      await loadDailyLogs();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '拉取排班失败');
    } finally {
      setPulling(false);
    }
  };

  const openLogDrawer = (record: DailyWorkLog | null) => {
    setEditingLog(record);
    if (record) {
      logForm.setFieldsValue({
        work_date: dayjs(record.work_date),
        time_slot: record.time_slot || '上午',
        project_id: record.project_id ?? undefined,
        work_content: record.work_content,
        quantity_text: record.quantity_text,
        notes: record.notes,
      });
    } else {
      logForm.resetFields();
      logForm.setFieldsValue({
        work_date: dayjs(),
        time_slot: '上午',
      });
    }
    setLogDrawerOpen(true);
  };

  const handleSaveLog = async () => {
    if (!subiToken) return;
    const values = await logForm.validateFields();
    setSavingLog(true);
    try {
      const payload = {
        work_date: dayjs(values.work_date).format('YYYY-MM-DD'),
        time_slot: values.time_slot || '',
        project_id: values.project_id ?? null,
        work_content: values.work_content.trim(),
        quantity_text: values.quantity_text?.trim() || '',
        notes: values.notes?.trim() || '',
      };
      if (editingLog) {
        await updateDailyWorkLog(subiToken, editingLog.id, payload);
        message.success('工作记录已更新');
      } else {
        await createDailyWorkLog(subiToken, payload);
        message.success('工作记录已新增');
      }
      setLogDrawerOpen(false);
      await loadDailyLogs();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSavingLog(false);
    }
  };

  const handleGenerateMonthly = async () => {
    if (!subiToken) return;
    setMonthlyBusy(true);
    try {
      const ym = monthCursor.format('YYYY-MM');
      const next = await generateMonthlyWorkReport(subiToken, ym);
      setReport(next);
      message.success(`已根据 ${ym} 每日实绩重新合并本月总结`);
    } catch (err) {
      message.error(err instanceof Error ? err.message : '合并月报失败');
    } finally {
      setMonthlyBusy(false);
    }
  };

  const handleImportNextPlan = async () => {
    if (!subiToken) return;
    setMonthlyBusy(true);
    try {
      const ym = monthCursor.format('YYYY-MM');
      const res = await importNextMonthPlan(subiToken, ym);
      setReport(res.report);
      message.success(
        `已从 ${res.next_year_month} 排班导入 ${res.imported_count} 条计划（去重 ${res.duplicate_count} 条）`
      );
    } catch (err) {
      message.error(err instanceof Error ? err.message : '导入下月计划失败');
    } finally {
      setMonthlyBusy(false);
    }
  };

  const handleSaveMonthly = async () => {
    if (!subiToken || !report) return;
    setMonthlyBusy(true);
    try {
      const ym = monthCursor.format('YYYY-MM');
      const saved = await updateMonthlyWorkReport(subiToken, ym, {
        summary_items: report.summary_items.map((item, i) => ({ ...item, seq: i + 1 })),
        plan_items: report.plan_items.map((item, i) => ({ ...item, seq: i + 1 })),
        issues: report.issues.map((item, i) => ({ ...item, seq: i + 1 })),
        overtime_items: report.overtime_items,
      });
      setReport(saved);
      message.success(`${ym} 个人月报已保存`);
    } catch (err) {
      message.error(err instanceof Error ? err.message : '保存月报失败');
    } finally {
      setMonthlyBusy(false);
    }
  };

  return (
    <div>
      <div className="page-hero">
        <div>
          <div className="page-eyebrow">PERSONAL WORKLOGS & MONTHLY REPORT</div>
          <h1 className="page-title">每日工作记录与个人月报</h1>
          <p className="page-subtitle">
            从周排班一键拉取实绩，补充工作量后按项目/内容自动合并为个人月报（仅本人可见与维护）。
          </p>
        </div>
      </div>

      <div className="cr-card">
        <Tabs
          defaultActiveKey="daily"
          items={[
            {
              key: 'daily',
              label: '每日工作实绩',
              children: (
                <div>
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      marginBottom: 16,
                    }}
                  >
                    <Space wrap>
                      <DatePicker.RangePicker
                        value={dateRange}
                        allowClear={false}
                        onChange={(vals) => {
                          if (vals && vals[0] && vals[1]) {
                            setDateRange([vals[0], vals[1]]);
                          }
                        }}
                      />
                      <Button
                        size="small"
                        onClick={() =>
                          setDateRange([dayjs().startOf('month'), dayjs().endOf('month')])
                        }
                      >
                        本月
                      </Button>
                      <Button
                        icon={<ReloadOutlined />}
                        onClick={() => void loadDailyLogs()}
                        loading={dailyLoading}
                      >
                        刷新
                      </Button>
                    </Space>

                    <Space wrap>
                      <Button
                        icon={<CloudDownloadOutlined />}
                        loading={pulling}
                        onClick={() => void handlePullFromRoster()}
                      >
                        从周排班拉取实绩
                      </Button>
                      <Button
                        type="primary"
                        icon={<PlusOutlined />}
                        onClick={() => openLogDrawer(null)}
                      >
                        手动补记
                      </Button>
                    </Space>
                  </div>

                  {warnings.length > 0 && (
                    <Alert
                      type="warning"
                      showIcon
                      style={{ marginBottom: 14 }}
                      message="检测到部分周排班计划有变更"
                      description={warnings.join('；')}
                    />
                  )}

                  {dailyLoading && logs.length === 0 ? (
                    <Skeleton active paragraph={{ rows: 5 }} />
                  ) : logs.length === 0 ? (
                    <Empty description="当前日期范围内暂无工作记录，可点击「从周排班拉取实绩」或「手动补记」" />
                  ) : (
                    <Table
                      rowKey="id"
                      size="middle"
                      dataSource={logs}
                      pagination={{ pageSize: 12, hideOnSinglePage: true }}
                      columns={[
                        {
                          title: '日期 / 时段',
                          width: 155,
                          render: (_, r) => (
                            <Space size={6}>
                              <span className="tabular-nums" style={{ fontWeight: 600 }}>
                                {r.work_date}
                              </span>
                              {r.time_slot && (
                                <StatusPill label={r.time_slot} tone="blue" />
                              )}
                            </Space>
                          ),
                        },
                        {
                          title: '关联项目',
                          width: 190,
                          ellipsis: true,
                          render: (_, r) =>
                            r.project_name ? (
                              <StatusPill
                                label={
                                  r.project_code
                                    ? `${r.project_code} · ${r.project_name}`
                                    : r.project_name
                                }
                                tone="teal"
                              />
                            ) : (
                              <span style={{ color: '#94A3B8' }}>通用事务</span>
                            ),
                        },
                        {
                          title: '工作内容',
                          dataIndex: 'work_content',
                          render: (v: string, r) => (
                            <div>
                              <span style={{ fontWeight: 600, color: '#0F172A' }}>{v}</span>
                              {r.plan_changed && (
                                <span style={{ marginLeft: 8 }}>
                                  <StatusPill label="排班已变" tone="amber" />
                                </span>
                              )}
                            </div>
                          ),
                        },
                        {
                          title: '完成数量 / 情况',
                          dataIndex: 'quantity_text',
                          width: 170,
                          render: (v: string) => v || <span style={{ color: '#94A3B8' }}>待补充</span>,
                        },
                        {
                          title: '备注',
                          dataIndex: 'notes',
                          ellipsis: true,
                          render: (v: string) => v || '—',
                        },
                        {
                          title: '操作',
                          width: 120,
                          render: (_, r) => (
                            <Space size={4}>
                              <Button
                                size="small"
                                icon={<EditOutlined />}
                                onClick={() => openLogDrawer(r)}
                              />
                              <Popconfirm
                                title="确认删除这条记录？"
                                onConfirm={async () => {
                                  if (!subiToken) return;
                                  await deleteDailyWorkLog(subiToken, r.id);
                                  message.success('已删除');
                                  await loadDailyLogs();
                                }}
                              >
                                <Button size="small" danger icon={<DeleteOutlined />} />
                              </Popconfirm>
                            </Space>
                          ),
                        },
                      ]}
                    />
                  )}
                </div>
              ),
            },
            {
              key: 'monthly',
              label: (
                <span>
                  <FileDoneOutlined /> 个人月报
                </span>
              ),
              children: (
                <div>
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      marginBottom: 18,
                    }}
                  >
                    <Space wrap>
                      <DatePicker
                        picker="month"
                        allowClear={false}
                        value={monthCursor}
                        onChange={(v) => v && setMonthCursor(v.startOf('month'))}
                      />
                      {report?.generated_at && (
                        <span style={{ fontSize: 12, color: '#64748B' }}>
                          最近合并：{report.generated_at.slice(0, 16).replace('T', ' ')}
                        </span>
                      )}
                    </Space>

                    <Space wrap>
                      <Button
                        icon={<SyncOutlined />}
                        loading={monthlyBusy}
                        onClick={() => void handleGenerateMonthly()}
                      >
                        按每日记录合并本月总结
                      </Button>
                      <Button
                        loading={monthlyBusy}
                        onClick={() => void handleImportNextPlan()}
                      >
                        导入下月排班计划
                      </Button>
                      <Button
                        type="primary"
                        icon={<SaveOutlined />}
                        loading={monthlyBusy}
                        onClick={() => void handleSaveMonthly()}
                      >
                        保存月报
                      </Button>
                    </Space>
                  </div>

                  {monthlyLoading || !report ? (
                    <Skeleton active paragraph={{ rows: 6 }} />
                  ) : (
                    <Space direction="vertical" size={18} style={{ width: '100%' }}>
                      {/* 1. 本月工作总结 */}
                      <div className="cr-card" style={{ background: '#FAFBFD' }}>
                        <div className="cr-card-header">
                          <div>
                            <h3 className="cr-card-title">
                              一、本月工作总结（{report.summary_items.length} 项）
                            </h3>
                            <div className="cr-card-subtitle">
                              可先点击上方「按每日记录合并本月总结」，再逐行微调文字与完成量
                            </div>
                          </div>
                          <Button
                            size="small"
                            icon={<PlusOutlined />}
                            onClick={() =>
                              setReport({
                                ...report,
                                summary_items: [
                                  ...report.summary_items,
                                  {
                                    seq: report.summary_items.length + 1,
                                    work_content: '',
                                    quantity_text: '',
                                    completed_on: '',
                                    notes: '',
                                  },
                                ],
                              })
                            }
                          >
                            新增行
                          </Button>
                        </div>
                        {report.summary_items.length === 0 ? (
                          <Empty description="暂无总结条目" image={Empty.PRESENTED_IMAGE_SIMPLE} />
                        ) : (
                          <Space direction="vertical" size={8} style={{ width: '100%' }}>
                            {report.summary_items.map((item, idx) => (
                              <div
                                key={idx}
                                style={{
                                  display: 'grid',
                                  gridTemplateColumns: '2fr 1.2fr 1fr 1fr 32px',
                                  gap: 8,
                                }}
                              >
                                <Input
                                  placeholder="工作内容"
                                  value={item.work_content}
                                  onChange={(e) => {
                                    const next = [...report.summary_items];
                                    next[idx] = { ...item, work_content: e.target.value };
                                    setReport({ ...report, summary_items: next });
                                  }}
                                />
                                <Input
                                  placeholder="完成数量/情况"
                                  value={item.quantity_text}
                                  onChange={(e) => {
                                    const next = [...report.summary_items];
                                    next[idx] = { ...item, quantity_text: e.target.value };
                                    setReport({ ...report, summary_items: next });
                                  }}
                                />
                                <Input
                                  placeholder="完成日期"
                                  value={item.completed_on}
                                  onChange={(e) => {
                                    const next = [...report.summary_items];
                                    next[idx] = { ...item, completed_on: e.target.value };
                                    setReport({ ...report, summary_items: next });
                                  }}
                                />
                                <Input
                                  placeholder="备注"
                                  value={item.notes}
                                  onChange={(e) => {
                                    const next = [...report.summary_items];
                                    next[idx] = { ...item, notes: e.target.value };
                                    setReport({ ...report, summary_items: next });
                                  }}
                                />
                                <Button
                                  danger
                                  size="small"
                                  icon={<DeleteOutlined />}
                                  onClick={() =>
                                    setReport({
                                      ...report,
                                      summary_items: report.summary_items.filter(
                                        (_, i) => i !== idx
                                      ),
                                    })
                                  }
                                />
                              </div>
                            ))}
                          </Space>
                        )}
                      </div>

                      {/* 2. 下月计划 & 问题措施 */}
                      <div className="dash-grid-2">
                        <div className="cr-card" style={{ background: '#FAFBFD' }}>
                          <div className="cr-card-header">
                            <h3 className="cr-card-title">
                              二、下月工作计划（{report.plan_items.length}）
                            </h3>
                            <Button
                              size="small"
                              icon={<PlusOutlined />}
                              onClick={() =>
                                setReport({
                                  ...report,
                                  plan_items: [
                                    ...report.plan_items,
                                    { seq: report.plan_items.length + 1, work_content: '' },
                                  ],
                                })
                              }
                            >
                              新增
                            </Button>
                          </div>
                          {report.plan_items.length === 0 ? (
                            <Empty description="暂无计划" image={Empty.PRESENTED_IMAGE_SIMPLE} />
                          ) : (
                            <Space direction="vertical" size={8} style={{ width: '100%' }}>
                              {report.plan_items.map((item, idx) => (
                                <div
                                  key={idx}
                                  style={{ display: 'flex', gap: 8, alignItems: 'center' }}
                                >
                                  <Input
                                    placeholder={`计划 ${idx + 1}`}
                                    value={item.work_content}
                                    onChange={(e) => {
                                      const next = [...report.plan_items];
                                      next[idx] = { ...item, work_content: e.target.value };
                                      setReport({ ...report, plan_items: next });
                                    }}
                                  />
                                  <Button
                                    danger
                                    size="small"
                                    icon={<DeleteOutlined />}
                                    onClick={() =>
                                      setReport({
                                        ...report,
                                        plan_items: report.plan_items.filter(
                                          (_, i) => i !== idx
                                        ),
                                      })
                                    }
                                  />
                                </div>
                              ))}
                            </Space>
                          )}
                        </div>

                        <div className="cr-card" style={{ background: '#FAFBFD' }}>
                          <div className="cr-card-header">
                            <h3 className="cr-card-title">
                              三、存在问题与解决措施（{report.issues.length}）
                            </h3>
                            <Button
                              size="small"
                              icon={<PlusOutlined />}
                              onClick={() =>
                                setReport({
                                  ...report,
                                  issues: [
                                    ...report.issues,
                                    {
                                      seq: report.issues.length + 1,
                                      problem: '',
                                      solution: '',
                                    },
                                  ],
                                })
                              }
                            >
                              新增
                            </Button>
                          </div>
                          {report.issues.length === 0 ? (
                            <Empty description="暂无问题记录" image={Empty.PRESENTED_IMAGE_SIMPLE} />
                          ) : (
                            <Space direction="vertical" size={8} style={{ width: '100%' }}>
                              {report.issues.map((item, idx) => (
                                <div
                                  key={idx}
                                  style={{
                                    display: 'grid',
                                    gridTemplateColumns: '1fr 1fr 32px',
                                    gap: 8,
                                  }}
                                >
                                  <Input
                                    placeholder="存在问题"
                                    value={item.problem}
                                    onChange={(e) => {
                                      const next = [...report.issues];
                                      next[idx] = { ...item, problem: e.target.value };
                                      setReport({ ...report, issues: next });
                                    }}
                                  />
                                  <Input
                                    placeholder="解决措施"
                                    value={item.solution}
                                    onChange={(e) => {
                                      const next = [...report.issues];
                                      next[idx] = { ...item, solution: e.target.value };
                                      setReport({ ...report, issues: next });
                                    }}
                                  />
                                  <Button
                                    danger
                                    size="small"
                                    icon={<DeleteOutlined />}
                                    onClick={() =>
                                      setReport({
                                        ...report,
                                        issues: report.issues.filter((_, i) => i !== idx),
                                      })
                                    }
                                  />
                                </div>
                              ))}
                            </Space>
                          )}
                        </div>
                      </div>

                      {/* 4. 周末加班 */}
                      <div className="cr-card" style={{ background: '#FAFBFD' }}>
                        <div className="cr-card-header">
                          <div>
                            <h3 className="cr-card-title">
                              四、周末加班记录（{report.overtime_items.length}）
                            </h3>
                            <div className="cr-card-subtitle">加班记录由本人手动填报</div>
                          </div>
                          <Button
                            size="small"
                            icon={<PlusOutlined />}
                            onClick={() =>
                              setReport({
                                ...report,
                                overtime_items: [
                                  ...report.overtime_items,
                                  {
                                    employee_name: subiUser?.full_name || '',
                                    project_label: '',
                                    content: '',
                                    date_and_duration: '',
                                  },
                                ],
                              })
                            }
                          >
                            新增加班
                          </Button>
                        </div>
                        {report.overtime_items.length === 0 ? (
                          <Empty description="暂无加班记录" image={Empty.PRESENTED_IMAGE_SIMPLE} />
                        ) : (
                          <Space direction="vertical" size={8} style={{ width: '100%' }}>
                            {report.overtime_items.map((item, idx) => (
                              <div
                                key={idx}
                                style={{
                                  display: 'grid',
                                  gridTemplateColumns: '1fr 1.6fr 1.2fr 32px',
                                  gap: 8,
                                }}
                              >
                                <Input
                                  placeholder="项目编号/名称"
                                  value={item.project_label}
                                  onChange={(e) => {
                                    const next = [...report.overtime_items];
                                    next[idx] = { ...item, project_label: e.target.value };
                                    setReport({ ...report, overtime_items: next });
                                  }}
                                />
                                <Input
                                  placeholder="加班内容"
                                  value={item.content}
                                  onChange={(e) => {
                                    const next = [...report.overtime_items];
                                    next[idx] = { ...item, content: e.target.value };
                                    setReport({ ...report, overtime_items: next });
                                  }}
                                />
                                <Input
                                  placeholder="日期与时长（如 11/15 半天）"
                                  value={item.date_and_duration}
                                  onChange={(e) => {
                                    const next = [...report.overtime_items];
                                    next[idx] = {
                                      ...item,
                                      date_and_duration: e.target.value,
                                    };
                                    setReport({ ...report, overtime_items: next });
                                  }}
                                />
                                <Button
                                  danger
                                  size="small"
                                  icon={<DeleteOutlined />}
                                  onClick={() =>
                                    setReport({
                                      ...report,
                                      overtime_items: report.overtime_items.filter(
                                        (_, i) => i !== idx
                                      ),
                                    })
                                  }
                                />
                              </div>
                            ))}
                          </Space>
                        )}
                      </div>
                    </Space>
                  )}
                </div>
              ),
            },
          ]}
        />
      </div>

      {/* 新增/编辑每日工作记录抽屉 */}
      <Drawer
        title={editingLog ? '编辑工作记录' : '手动补记工作实绩'}
        open={logDrawerOpen}
        onClose={() => setLogDrawerOpen(false)}
        width={480}
        extra={
          <Space>
            <Button onClick={() => setLogDrawerOpen(false)}>取消</Button>
            <Button
              type="primary"
              loading={savingLog}
              onClick={() => void handleSaveLog()}
            >
              保存
            </Button>
          </Space>
        }
      >
        <Form form={logForm} layout="vertical">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Form.Item
              name="work_date"
              label="日期"
              rules={[{ required: true, message: '请选择日期' }]}
            >
              <DatePicker style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="time_slot" label="时段">
              <Select
                options={['上午', '下午', '晚上'].map((s) => ({ label: s, value: s }))}
              />
            </Form.Item>
          </div>
          <Form.Item name="project_id" label="关联项目（可选）">
            <Select
              allowClear
              showSearch
              optionFilterProp="label"
              placeholder="不选则为通用工作事务"
              options={projects.map((p) => ({
                value: p.id,
                label: p.project_code ? `${p.project_code} · ${p.name}` : p.name,
              }))}
            />
          </Form.Item>
          <Form.Item
            name="work_content"
            label="工作内容"
            rules={[{ required: true, message: '请输入工作内容' }]}
          >
            <Input placeholder="如：D28 受试者 VISIA 拍摄与水分检测" />
          </Form.Item>
          <Form.Item name="quantity_text" label="完成数量 / 情况">
            <Input placeholder="如：完成 32 例受试者检测" />
          </Form.Item>
          <Form.Item name="notes" label="备注">
            <Input.TextArea rows={3} placeholder="可选备注" />
          </Form.Item>
        </Form>
      </Drawer>
    </div>
  );
}
