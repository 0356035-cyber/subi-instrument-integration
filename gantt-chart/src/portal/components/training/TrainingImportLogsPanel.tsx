import {
  AuditOutlined,
  CloudUploadOutlined,
  DownloadOutlined,
  FileExcelOutlined,
  ReloadOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  DatePicker,
  Descriptions,
  Input,
  Popconfirm,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Upload,
  message,
} from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useCallback, useEffect, useState } from 'react';
import {
  importHistoricalClassified,
  importHistoricalNumberBackfill,
  importLabExcel,
  listOperationLogs,
  previewLabExcelSheets,
} from '../../api/trainingClient';
import type {
  HistoricalImportResult,
  HistoricalNumberBackfillResult,
  LabExcelImportResult,
  TrainingOperationLog,
  TrainingUser,
} from '../../api/types';
import { downloadCsvFile } from '../../utils/trainingHelpers';

const { RangePicker } = DatePicker;

export function TrainingImportLogsPanel({
  trainingToken,
  users,
  onRefresh,
}: {
  trainingToken: string;
  users: TrainingUser[];
  onRefresh: () => void;
}) {
  /* ── Lab Excel Import state ── */
  const [labFile, setLabFile] = useState<File | null>(null);
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [selectedSheet, setSelectedSheet] = useState<string>('');
  const [sheetLoading, setSheetLoading] = useState(false);
  const [labBusy, setLabBusy] = useState(false);
  const [labResult, setLabResult] = useState<LabExcelImportResult | null>(null);

  /* ── Historical Classified Import state ── */
  const [histFile, setHistFile] = useState<File | null>(null);
  const [histBusy, setHistBusy] = useState(false);
  const [histResult, setHistResult] = useState<HistoricalImportResult | null>(null);

  /* ── Historical Number Backfill state ── */
  const [backfillTrainFile, setBackfillTrainFile] = useState<File | null>(null);
  const [backfillAssessFile, setBackfillAssessFile] = useState<File | null>(null);
  const [backfillBusy, setBackfillBusy] = useState(false);
  const [backfillResult, setBackfillResult] =
    useState<HistoricalNumberBackfillResult | null>(null);

  /* ── Operation Logs state ── */
  const [logs, setLogs] = useState<TrainingOperationLog[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logUserId, setLogUserId] = useState<number | undefined>();
  const [logAction, setLogAction] = useState('');
  const [logTargetType, setLogTargetType] = useState<string | undefined>();
  const [logDateRange, setLogDateRange] = useState<[Dayjs | null, Dayjs | null] | null>(
    null
  );

  const loadLogs = useCallback(async () => {
    setLogsLoading(true);
    try {
      const list = await listOperationLogs(trainingToken, {
        limit: 300,
        user_id: logUserId,
        action: logAction.trim() || undefined,
        target_type: logTargetType,
        created_from: logDateRange?.[0]?.format('YYYY-MM-DD'),
        created_to: logDateRange?.[1]?.format('YYYY-MM-DD'),
      });
      setLogs(list);
    } catch (err) {
      message.error(err instanceof Error ? err.message : '加载操作日志失败');
    } finally {
      setLogsLoading(false);
    }
  }, [trainingToken, logUserId, logAction, logTargetType, logDateRange]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const handleSelectLabFile = async (file: File) => {
    setLabFile(file);
    setLabResult(null);
    setSheetLoading(true);
    try {
      const info = await previewLabExcelSheets(trainingToken, file);
      setSheetNames(info.sheet_names);
      setSelectedSheet(info.default_sheet || info.sheet_names[0] || '');
      message.success(`已读取 ${info.sheet_names.length} 个工作表`);
    } catch (err) {
      message.error(err instanceof Error ? err.message : '读取工作表失败');
      setSheetNames([]);
      setSelectedSheet('');
    } finally {
      setSheetLoading(false);
    }
    return false;
  };

  const handleRunLabImport = async (dryRun: boolean) => {
    if (!labFile || !selectedSheet) {
      message.warning('请先选择 Excel 文件并指定工作表');
      return;
    }
    setLabBusy(true);
    try {
      const res = await importLabExcel(trainingToken, labFile, selectedSheet, dryRun);
      setLabResult(res);
      message.success(
        dryRun
          ? `预演完成：扫描 ${res.rows_scanned} 行，发现 ${res.total_issues} 条提醒`
          : `正式导入完成（批次 #${res.import_batch_id ?? '—'}）`
      );
      if (!dryRun) onRefresh();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '科室 Excel 导入失败');
    } finally {
      setLabBusy(false);
    }
  };

  const handleRunHistoricalImport = async (dryRun: boolean) => {
    if (!histFile) {
      message.warning('请先选择已分类的历史培训考核 Excel 文件');
      return;
    }
    setHistBusy(true);
    try {
      const res = await importHistoricalClassified(trainingToken, histFile, dryRun);
      setHistResult(res);
      message.success(
        dryRun
          ? `历史表预演完成：扫描 ${res.rows_scanned} 行`
          : `历史分类表已正式写入（批次 #${res.import_batch_id ?? '—'}）`
      );
      if (!dryRun) onRefresh();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '历史分类导入失败');
    } finally {
      setHistBusy(false);
    }
  };

  const handleRunBackfill = async (dryRun: boolean) => {
    if (!backfillTrainFile || !backfillAssessFile) {
      message.warning('请同时选择「历年培训记录原表」和「历年考核记录原表」');
      return;
    }
    setBackfillBusy(true);
    try {
      const res = await importHistoricalNumberBackfill(
        trainingToken,
        backfillTrainFile,
        backfillAssessFile,
        dryRun
      );
      setBackfillResult(res);
      message.success(dryRun ? '编号回填预演完成' : '历史编号已正式回填');
      if (!dryRun) onRefresh();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '编号回填失败');
    } finally {
      setBackfillBusy(false);
    }
  };

  return (
    <Tabs
      defaultActiveKey="import"
      items={[
        {
          key: 'import',
          label: (
            <span>
              <FileExcelOutlined /> Excel 批量导入中心
            </span>
          ),
          children: (
            <div>
              <Alert
                type="info"
                showIcon
                style={{ marginBottom: 14 }}
                message="安全两步导入机制：先「预演检查 (Dry-Run)」，确认无异常后再「正式写入数据库」"
                description="所有导入接口均由独立培训系统后端（:8000）执行幂等校验与批次号记录，单文件上限 10MB。"
              />

              <Tabs
                type="card"
                items={[
                  {
                    key: 'lab-excel',
                    label: '1. 科室培训考核授权表导入',
                    children: (
                      <div style={{ paddingTop: 8 }}>
                        <Space wrap align="center" style={{ marginBottom: 14 }}>
                          <Upload
                            accept=".xlsx,.xls"
                            maxCount={1}
                            showUploadList={false}
                            beforeUpload={(file) => {
                              void handleSelectLabFile(file);
                              return false;
                            }}
                          >
                            <Button icon={<CloudUploadOutlined />} loading={sheetLoading}>
                              {labFile ? `已选：${labFile.name}` : '选择科室台账 Excel (.xlsx)'}
                            </Button>
                          </Upload>

                          {sheetNames.length > 0 && (
                            <Select
                              style={{ width: 220 }}
                              value={selectedSheet}
                              onChange={setSelectedSheet}
                              placeholder="选择工作表"
                              options={sheetNames.map((s) => ({ label: s, value: s }))}
                            />
                          )}

                          <Button
                            loading={labBusy}
                            disabled={!labFile || !selectedSheet}
                            onClick={() => void handleRunLabImport(true)}
                          >
                            第一步：预演检查
                          </Button>
                          <Popconfirm
                            title="确认将该工作表数据写入培训系统数据库？"
                            description="建议先点击「预演检查」核对新增与跳过条数。"
                            disabled={!labFile || !selectedSheet}
                            onConfirm={() => void handleRunLabImport(false)}
                          >
                            <Button
                              type="primary"
                              loading={labBusy}
                              disabled={!labFile || !selectedSheet}
                            >
                              第二步：正式导入
                            </Button>
                          </Popconfirm>
                        </Space>

                        {labResult && (
                          <div style={{ marginTop: 10 }}>
                            <Alert
                              type={labResult.dry_run ? 'info' : 'success'}
                              showIcon
                              style={{ marginBottom: 12 }}
                              message={
                                labResult.dry_run
                                  ? `预演结果（未写入数据库）· 工作表：${labResult.sheet_name}`
                                  : `正式导入成功（批次 #${labResult.import_batch_id ?? '—'}）· 工作表：${labResult.sheet_name}`
                              }
                            />
                            <Descriptions bordered size="small" column={4} style={{ marginBottom: 12 }}>
                              <Descriptions.Item label="扫描行数">{labResult.rows_scanned}</Descriptions.Item>
                              <Descriptions.Item label="新增人员">{labResult.counters.users_created}</Descriptions.Item>
                              <Descriptions.Item label="新增仪器">{labResult.counters.instruments_created}</Descriptions.Item>
                              <Descriptions.Item label="异常提醒数">{labResult.total_issues}</Descriptions.Item>
                              <Descriptions.Item label="培训新增 / 跳过">
                                {labResult.counters.training_created} / {labResult.counters.training_skipped}
                              </Descriptions.Item>
                              <Descriptions.Item label="考核新增 / 跳过">
                                {labResult.counters.assessment_created} / {labResult.counters.assessment_skipped}
                              </Descriptions.Item>
                              <Descriptions.Item label="授权新增 / 跳过">
                                {labResult.counters.authorization_created} / {labResult.counters.authorization_skipped}
                              </Descriptions.Item>
                            </Descriptions>
                            {labResult.issues.length > 0 && (
                              <Table
                                rowKey={(_, i) => String(i)}
                                size="small"
                                dataSource={labResult.issues}
                                pagination={{ pageSize: 8, hideOnSinglePage: true }}
                                columns={[
                                  { title: '行号', dataIndex: 'row', width: 85 },
                                  { title: '校验说明', dataIndex: 'message' },
                                ]}
                              />
                            )}
                          </div>
                        )}
                      </div>
                    ),
                  },
                  {
                    key: 'historical',
                    label: '2. 历史分类培训考核表导入',
                    children: (
                      <div style={{ paddingTop: 8 }}>
                        <Space wrap style={{ marginBottom: 14 }}>
                          <Upload
                            accept=".xlsx,.xls"
                            maxCount={1}
                            showUploadList={false}
                            beforeUpload={(file) => {
                              setHistFile(file);
                              setHistResult(null);
                              return false;
                            }}
                          >
                            <Button icon={<CloudUploadOutlined />}>
                              {histFile ? `已选：${histFile.name}` : '选择历史分类导入方案 Excel'}
                            </Button>
                          </Upload>
                          <Button
                            loading={histBusy}
                            disabled={!histFile}
                            onClick={() => void handleRunHistoricalImport(true)}
                          >
                            第一步：预演检查
                          </Button>
                          <Popconfirm
                            title="确认正式导入历史分类培训考核表？"
                            disabled={!histFile}
                            onConfirm={() => void handleRunHistoricalImport(false)}
                          >
                            <Button type="primary" loading={histBusy} disabled={!histFile}>
                              第二步：正式导入
                            </Button>
                          </Popconfirm>
                        </Space>

                        {histResult && (
                          <div>
                            <Alert
                              type={histResult.dry_run ? 'info' : 'success'}
                              showIcon
                              style={{ marginBottom: 12 }}
                              message={
                                histResult.dry_run
                                  ? '历史分类导入预演完成（未写入）'
                                  : `历史分类导入成功（批次 #${histResult.import_batch_id ?? '—'}）`
                              }
                            />
                            <Descriptions bordered size="small" column={4} style={{ marginBottom: 12 }}>
                              <Descriptions.Item label="扫描行数">{histResult.rows_scanned}</Descriptions.Item>
                              <Descriptions.Item label="新增分类 / 科目">
                                {histResult.counters.categories_created} / {histResult.counters.subjects_created}
                              </Descriptions.Item>
                              <Descriptions.Item label="人员新增 / 匹配">
                                {histResult.counters.users_created} / {histResult.counters.users_matched}
                              </Descriptions.Item>
                              <Descriptions.Item label="跳过场次">{histResult.counters.events_skipped}</Descriptions.Item>
                              <Descriptions.Item label="培训新增 / 跳过">
                                {histResult.counters.training_created} / {histResult.counters.training_skipped}
                              </Descriptions.Item>
                              <Descriptions.Item label="考核新增 / 跳过">
                                {histResult.counters.assessment_created} / {histResult.counters.assessment_skipped}
                              </Descriptions.Item>
                              <Descriptions.Item label="问题提醒">{histResult.total_issues}</Descriptions.Item>
                            </Descriptions>
                            {histResult.issues.length > 0 && (
                              <Table
                                rowKey={(_, i) => String(i)}
                                size="small"
                                dataSource={histResult.issues}
                                pagination={{ pageSize: 8, hideOnSinglePage: true }}
                                columns={[
                                  { title: '工作表', dataIndex: 'sheet', width: 120 },
                                  { title: '行号', dataIndex: 'row', width: 80 },
                                  { title: '说明', dataIndex: 'message' },
                                ]}
                              />
                            )}
                          </div>
                        )}
                      </div>
                    ),
                  },
                  {
                    key: 'backfill',
                    label: '3. 历年原始编号回填',
                    children: (
                      <div style={{ paddingTop: 8 }}>
                        <Space wrap style={{ marginBottom: 14 }}>
                          <Upload
                            accept=".xlsx,.xls"
                            maxCount={1}
                            showUploadList={false}
                            beforeUpload={(file) => {
                              setBackfillTrainFile(file);
                              setBackfillResult(null);
                              return false;
                            }}
                          >
                            <Button icon={<CloudUploadOutlined />}>
                              {backfillTrainFile
                                ? `培训原表：${backfillTrainFile.name}`
                                : '选择历年培训记录原表'}
                            </Button>
                          </Upload>
                          <Upload
                            accept=".xlsx,.xls"
                            maxCount={1}
                            showUploadList={false}
                            beforeUpload={(file) => {
                              setBackfillAssessFile(file);
                              setBackfillResult(null);
                              return false;
                            }}
                          >
                            <Button icon={<CloudUploadOutlined />}>
                              {backfillAssessFile
                                ? `考核原表：${backfillAssessFile.name}`
                                : '选择历年考核记录原表'}
                            </Button>
                          </Upload>
                          <Button
                            loading={backfillBusy}
                            disabled={!backfillTrainFile || !backfillAssessFile}
                            onClick={() => void handleRunBackfill(true)}
                          >
                            第一步：预演匹配
                          </Button>
                          <Popconfirm
                            title="确认执行历史编号回填？"
                            description="仅回填当前编号为空的匹配记录，不会覆盖已有编号。"
                            disabled={!backfillTrainFile || !backfillAssessFile}
                            onConfirm={() => void handleRunBackfill(false)}
                          >
                            <Button
                              type="primary"
                              loading={backfillBusy}
                              disabled={!backfillTrainFile || !backfillAssessFile}
                            >
                              第二步：正式回填
                            </Button>
                          </Popconfirm>
                        </Space>

                        {backfillResult && (
                          <div>
                            <Descriptions bordered size="small" column={4} style={{ marginBottom: 12 }}>
                              <Descriptions.Item label="培训扫描 / 匹配">
                                {backfillResult.counters.training_records_scanned} /{' '}
                                {backfillResult.counters.training_records_matched}
                              </Descriptions.Item>
                              <Descriptions.Item label="培训更新 / 跳过">
                                {backfillResult.counters.training_records_updated} /{' '}
                                {backfillResult.counters.training_records_skipped}
                              </Descriptions.Item>
                              <Descriptions.Item label="考核扫描 / 匹配">
                                {backfillResult.counters.assessment_events_scanned} /{' '}
                                {backfillResult.counters.assessment_events_matched}
                              </Descriptions.Item>
                              <Descriptions.Item label="考核更新 / 跳过">
                                {backfillResult.counters.assessment_records_updated} /{' '}
                                {backfillResult.counters.assessment_events_skipped}
                              </Descriptions.Item>
                            </Descriptions>
                            {backfillResult.issues.length > 0 && (
                              <Table
                                rowKey={(_, i) => String(i)}
                                size="small"
                                dataSource={backfillResult.issues}
                                pagination={{ pageSize: 8, hideOnSinglePage: true }}
                                columns={[
                                  { title: '来源', dataIndex: 'source', width: 100 },
                                  { title: '工作表', dataIndex: 'sheet', width: 110, render: (v) => v || '—' },
                                  { title: '行号', dataIndex: 'row', width: 75, render: (v) => v ?? '—' },
                                  { title: '说明', dataIndex: 'message' },
                                ]}
                              />
                            )}
                          </div>
                        )}
                      </div>
                    ),
                  },
                ]}
              />
            </div>
          ),
        },
        {
          key: 'logs',
          label: (
            <span>
              <AuditOutlined /> 操作审计日志 ({logs.length})
            </span>
          ),
          children: (
            <div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 10,
                  marginBottom: 12,
                }}
              >
                <Space wrap>
                  <Select
                    allowClear
                    showSearch
                    optionFilterProp="label"
                    placeholder="按操作人筛选"
                    value={logUserId}
                    onChange={setLogUserId}
                    style={{ width: 165 }}
                    options={users.map((u) => ({
                      label: u.employee_id ? `${u.name} (${u.employee_id})` : u.name,
                      value: u.id,
                    }))}
                  />
                  <Input
                    allowClear
                    prefix={<SearchOutlined style={{ color: '#94A3B8' }} />}
                    placeholder="按操作动作关键词..."
                    value={logAction}
                    onChange={(e) => setLogAction(e.target.value)}
                    style={{ width: 200 }}
                  />
                  <Select
                    allowClear
                    placeholder="目标类型"
                    value={logTargetType}
                    onChange={setLogTargetType}
                    style={{ width: 145 }}
                    options={[
                      'user',
                      'instrument',
                      'instrument_maintenance',
                      'training_record',
                      'assessment_record',
                      'authorization',
                      'import_batch',
                    ].map((t) => ({ label: t, value: t }))}
                  />
                  <RangePicker
                    value={logDateRange}
                    onChange={(vals) => setLogDateRange(vals)}
                    placeholder={['操作日期起', '操作日期止']}
                  />
                  <Button
                    icon={<ReloadOutlined />}
                    loading={logsLoading}
                    onClick={() => void loadLogs()}
                  >
                    查询
                  </Button>
                </Space>
                <Button
                  icon={<DownloadOutlined />}
                  onClick={() =>
                    downloadCsvFile(
                      `培训系统审计日志_${dayjs().format('YYYYMMDD')}`,
                      ['ID', '操作时间', '操作人', '动作', '目标类型', '目标ID'],
                      logs.map((l) => [
                        l.id,
                        l.created_at,
                        l.operator_name || '',
                        l.action,
                        l.target_type || '',
                        l.target_id ?? '',
                      ])
                    )
                  }
                >
                  导出日志 CSV
                </Button>
              </div>

              <Table
                rowKey="id"
                size="middle"
                loading={logsLoading}
                dataSource={logs}
                pagination={{ pageSize: 15, showTotal: (t) => `共 ${t} 条日志` }}
                columns={[
                  {
                    title: '操作时间',
                    dataIndex: 'created_at',
                    width: 175,
                    render: (v: string) => (
                      <span className="tabular-nums">
                        {dayjs(v).isValid() ? dayjs(v).format('YYYY-MM-DD HH:mm:ss') : v}
                      </span>
                    ),
                  },
                  {
                    title: '操作人',
                    dataIndex: 'operator_name',
                    width: 120,
                    render: (v) => <strong>{v || '系统'}</strong>,
                  },
                  {
                    title: '操作详情',
                    dataIndex: 'action',
                    render: (v: string) => <Tag color="blue">{v}</Tag>,
                  },
                  {
                    title: '目标类型',
                    dataIndex: 'target_type',
                    width: 150,
                    render: (v) => v || '—',
                  },
                  {
                    title: '目标 ID',
                    dataIndex: 'target_id',
                    width: 90,
                    render: (v) => (v != null ? `#${v}` : '—'),
                  },
                ]}
              />
            </div>
          ),
        },
      ]}
    />
  );
}
