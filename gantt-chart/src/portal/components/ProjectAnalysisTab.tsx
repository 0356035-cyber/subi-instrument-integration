import {
  AuditOutlined,
  BarChartOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  DeleteOutlined,
  PlayCircleOutlined,
  PlusOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  SendOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Collapse,
  Drawer,
  Empty,
  Form,
  Input,
  InputNumber,
  Popconfirm,
  Segmented,
  Select,
  Space,
  Switch,
  Table,
  Tabs,
  Tag,
  message,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useEffect, useMemo, useState } from 'react';
import {
  createAnalysisTask,
  deleteAnalysisTask,
  executeAnalysisTask,
  getDatasetAnalysisOptions,
  reviewAnalysisTask,
  runAutoPairedAnalysis,
  runAutoQuestionnaireAnalysis,
  submitAllAnalysisReviews,
  submitAnalysisReview,
} from '../api/subiClient';
import type {
  AnalysisAutoRunResult,
  AnalysisMeta,
  AnalysisTaskItem,
  DatasetAnalysisOptions,
  ProjectItem,
} from '../api/types';
import {
  ANALYSIS_TYPE_LABELS,
  buildAutoPairedSummaryRows,
  buildAutoQuestionnaireSummaryRows,
  formatPValue,
  reviewStatusMeta,
  taskStatusTone,
  type AutoPairedSummaryRow,
  type AutoQuestionnaireSummaryRow,
} from '../utils/projectAnalysisHelpers';
import { AnalysisResultCharts } from './AnalysisResultCharts';
import { ProjectSafetyAnalysisPanel } from './ProjectSafetyAnalysisPanel';
import { StatusPill } from './StatusPill';

function ResultDataTable({ result }: { result: Record<string, unknown> }) {
  const table = (result.table || {}) as {
    columns?: string[];
    rows?: unknown[][];
  };
  const columns = table.columns || [];
  const rows = table.rows || [];

  if (columns.length === 0 || rows.length === 0) {
    return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无结果表数据" />;
  }

  const dataSource = rows.map((row, idx) => {
    const obj: Record<string, unknown> = { __key: idx };
    columns.forEach((_, cIdx) => {
      obj[`c_${cIdx}`] = row[cIdx];
    });
    return obj;
  });

  return (
    <Table
      size="small"
      rowKey="__key"
      scroll={{ x: 'max-content' }}
      pagination={{ pageSize: 15, hideOnSinglePage: true }}
      dataSource={dataSource}
      columns={columns.map((col, cIdx) => ({
        title: col,
        dataIndex: `c_${cIdx}`,
        render: (val: unknown) => {
          if (String(col).includes('P值')) {
            return (
              <span className="tabular-nums" style={{ fontWeight: 650 }}>
                {formatPValue(val)}
              </span>
            );
          }
          if (String(col).includes('是否显著')) {
            const yes = String(val) === '是';
            return <StatusPill label={String(val ?? '-')} tone={yes ? 'teal' : 'gray'} />;
          }
          return (
            <span className="tabular-nums">
              {val === null || val === undefined || val === '' ? '-' : String(val)}
            </span>
          );
        },
      }))}
    />
  );
}

export function ProjectAnalysisTab({
  token,
  project,
  analysisMeta,
  tasks,
  loading,
  canEdit,
  onDataChanged,
  onJumpToDatasets,
  onJumpToCollection,
}: {
  token: string;
  project: ProjectItem;
  analysisMeta: AnalysisMeta | null;
  tasks: AnalysisTaskItem[];
  loading: boolean;
  canEdit: boolean;
  onDataChanged: () => Promise<void>;
  onJumpToDatasets?: () => void;
  onJumpToCollection?: () => void;
}) {
  const defaultIsSafety =
    project.project_category === 'safety' ||
    project.project_category === 'safety_simple_efficacy';
  const [analysisMode, setAnalysisMode] = useState<'safety' | 'dataset'>(
    defaultIsSafety ? 'safety' : 'dataset'
  );

  useEffect(() => {
    setAnalysisMode(
      project.project_category === 'safety' ||
        project.project_category === 'safety_simple_efficacy'
        ? 'safety'
        : 'dataset'
    );
  }, [project.id, project.project_category]);
  const confirmedDatasets = analysisMeta?.confirmed_datasets || [];
  const datasetNameMap = useMemo(
    () => new Map(confirmedDatasets.map((d) => [d.id, d.name])),
    [confirmedDatasets]
  );

  const [reviewFilter, setReviewFilter] = useState<string>('全部');
  const [selectedTaskId, setSelectedTaskId] = useState<number | null>(null);

  // 自动分析状态
  const [rerunExisting, setRerunExisting] = useState(true);
  const [runningAutoPaired, setRunningAutoPaired] = useState(false);
  const [runningAutoQ, setRunningAutoQ] = useState(false);
  const [autoFeedback, setAutoFeedback] = useState<{
    title: string;
    result: AnalysisAutoRunResult;
  } | null>(null);

  // 任务执行 & 审核操作状态
  const [executingId, setExecutingId] = useState<number | null>(null);
  const [submittingAll, setSubmittingAll] = useState(false);
  const [submittingOne, setSubmittingOne] = useState(false);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewing, setReviewing] = useState(false);

  // 手动新建任务抽屉
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [dsOptions, setDsOptions] = useState<DatasetAnalysisOptions | null>(null);
  const [loadingDsOptions, setLoadingDsOptions] = useState(false);
  const [createForm] = Form.useForm();

  const watchedDatasetId = Form.useWatch('dataset_id', createForm) as number | undefined;
  const watchedAnalysisType =
    (Form.useWatch('analysis_type', createForm) as string | undefined) ||
    'paired_comparison';
  const watchedBatchMode = Boolean(Form.useWatch('batch_mode', createForm));
  const watchedDataKind =
    (Form.useWatch('data_kind', createForm) as string | undefined) || 'continuous';

  useEffect(() => {
    setSelectedTaskId(null);
    setAutoFeedback(null);
    setReviewComment('');
  }, [project.id]);

  // 自动选中任务
  useEffect(() => {
    if (tasks.length === 0) {
      setSelectedTaskId(null);
      return;
    }
    if (!selectedTaskId || !tasks.some((t) => t.id === selectedTaskId)) {
      setSelectedTaskId(tasks[0].id);
    }
  }, [tasks, selectedTaskId]);

  // 打开新建抽屉或切换数据集时加载访视/指标选项
  useEffect(() => {
    if (!createOpen || !watchedDatasetId) {
      setDsOptions(null);
      return;
    }
    let cancelled = false;
    setLoadingDsOptions(true);
    void getDatasetAnalysisOptions(token, project.id, watchedDatasetId)
      .then((opt) => {
        if (!cancelled) setDsOptions(opt);
      })
      .catch((err) => {
        if (!cancelled) {
          message.error(err instanceof Error ? err.message : '加载数据集列选项失败');
          setDsOptions(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingDsOptions(false);
      });
    return () => {
      cancelled = true;
    };
  }, [createOpen, watchedDatasetId, token, project.id]);

  const selectedTask = useMemo(
    () => tasks.find((t) => t.id === selectedTaskId) || null,
    [tasks, selectedTaskId]
  );

  useEffect(() => {
    setReviewComment('');
  }, [selectedTaskId]);

  const filteredTasks = useMemo(() => {
    if (reviewFilter === '全部') return tasks;
    return tasks.filter((t) => (t.review_status || '未提交') === reviewFilter);
  }, [tasks, reviewFilter]);

  const submittableTasks = useMemo(
    () =>
      tasks.filter(
        (t) =>
          t.can_submit_review &&
          t.status === '已执行' &&
          (t.review_status || '未提交') === '未提交'
      ),
    [tasks]
  );

  const autoPairedSummary = useMemo(
    () => buildAutoPairedSummaryRows(tasks, confirmedDatasets),
    [tasks, confirmedDatasets]
  );
  const autoQSummary = useMemo(
    () => buildAutoQuestionnaireSummaryRows(tasks, confirmedDatasets),
    [tasks, confirmedDatasets]
  );

  const handleRunAutoPaired = async () => {
    setRunningAutoPaired(true);
    try {
      const res = await runAutoPairedAnalysis(token, project.id, rerunExisting);
      setAutoFeedback({ title: '自动前后配对分析执行结果', result: res });
      if (res.tasks.length > 0) {
        message.success(`已自动执行 ${res.tasks.length} 项前后配对分析任务`);
      } else {
        message.info('未生成新的前后配对分析任务');
      }
      await onDataChanged();
      if (res.tasks[0]) setSelectedTaskId(res.tasks[0].id);
    } catch (err) {
      message.error(err instanceof Error ? err.message : '自动前后配对分析失败');
    } finally {
      setRunningAutoPaired(false);
    }
  };

  const handleRunAutoQuestionnaire = async () => {
    setRunningAutoQ(true);
    try {
      const res = await runAutoQuestionnaireAnalysis(token, project.id, rerunExisting);
      setAutoFeedback({ title: '受试者人口学与自评问卷自动分析结果', result: res });
      if (res.tasks.length > 0) {
        message.success(`已自动执行 ${res.tasks.length} 项人口学/问卷分析任务`);
      } else {
        message.info('未识别到新的人口学或自评问卷分析任务');
      }
      await onDataChanged();
      if (res.tasks[0]) setSelectedTaskId(res.tasks[0].id);
    } catch (err) {
      message.error(err instanceof Error ? err.message : '自动问卷分析失败');
    } finally {
      setRunningAutoQ(false);
    }
  };

  const handleExecuteTask = async (taskId: number) => {
    setExecutingId(taskId);
    try {
      await executeAnalysisTask(token, project.id, taskId);
      message.success('规则引擎分析已执行完成');
      await onDataChanged();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '执行分析失败');
    } finally {
      setExecutingId(null);
    }
  };

  const handleSubmitOneReview = async (taskId: number) => {
    setSubmittingOne(true);
    try {
      await submitAnalysisReview(token, project.id, taskId);
      message.success('已提交至科室/部门主任审核');
      await onDataChanged();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '提交审核失败');
    } finally {
      setSubmittingOne(false);
    }
  };

  const handleSubmitAllReviews = async () => {
    setSubmittingAll(true);
    try {
      const res = await submitAllAnalysisReviews(token, project.id);
      message.success(`已批量提交 ${res.submitted.length} 项分析任务审核`);
      await onDataChanged();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '批量提交审核失败');
    } finally {
      setSubmittingAll(false);
    }
  };

  const handleReviewTask = async (action: 'approve' | 'reject') => {
    if (!selectedTask) return;
    if (action === 'reject' && !reviewComment.trim()) {
      message.warning('驳回时请填写审核意见，便于负责人修正重跑');
      return;
    }
    setReviewing(true);
    try {
      await reviewAnalysisTask(token, project.id, selectedTask.id, {
        action,
        comment: reviewComment.trim(),
      });
      message.success(action === 'approve' ? '已通过审核并记录留痕' : '已驳回该分析任务');
      setReviewComment('');
      await onDataChanged();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '审核提交失败');
    } finally {
      setReviewing(false);
    }
  };

  const handleDeleteTask = async (taskId: number) => {
    try {
      await deleteAnalysisTask(token, project.id, taskId);
      message.success('分析任务已删除');
      setSelectedTaskId(null);
      await onDataChanged();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '删除分析任务失败');
    }
  };

  const openCreateDrawer = () => {
    createForm.resetFields();
    createForm.setFieldsValue({
      dataset_id: confirmedDatasets[0]?.id,
      analysis_type: 'paired_comparison',
      batch_mode: false,
      data_kind: 'continuous',
      wilcoxon_p_value_method: 'asymptotic',
      statistical_decimal_places: 2,
      threshold: 4,
      success_rule: 'gte',
      null_proportion: 0.67,
    });
    setCreateOpen(true);
  };

  const handleCreateTask = async (executeImmediately: boolean) => {
    const values = await createForm.validateFields();
    const analysisType = String(values.analysis_type);
    const batchMode =
      Boolean(values.batch_mode) &&
      (analysisType === 'paired_comparison' || analysisType === 'proportion');

    let variableColumn = '';
    let selectedVars: string[] = [];
    if (analysisType === 'demographic_summary') {
      variableColumn = 'age';
      selectedVars = ['age'];
    } else if (batchMode) {
      selectedVars = Array.isArray(values.variable_columns)
        ? values.variable_columns
        : [];
      variableColumn = selectedVars[0] || '';
    } else {
      variableColumn = String(values.variable_column || '');
      selectedVars = variableColumn ? [variableColumn] : [];
    }

    if (selectedVars.length === 0) {
      message.warning('请至少选择一个指标列');
      return;
    }

    const params: Record<string, unknown> = {};
    if (analysisType === 'paired_comparison') {
      params.data_kind = values.data_kind || 'continuous';
      params.wilcoxon_p_value_method = values.wilcoxon_p_value_method || 'asymptotic';
      params.statistical_decimal_places =
        values.data_kind === 'ordinal'
          ? 2
          : values.statistical_decimal_places === 'raw'
            ? null
            : values.statistical_decimal_places ?? 2;
    } else if (analysisType === 'change_rate') {
      params.data_kind = 'continuous';
    } else if (analysisType === 'proportion') {
      params.threshold = Number(values.threshold ?? 4);
      params.success_rule = values.success_rule || 'gte';
      params.null_proportion = Number(values.null_proportion ?? 0.67);
      params.test_method = 'exact_binomial';
    }
    if (batchMode) {
      params.variable_columns = selectedVars;
    }

    setCreating(true);
    try {
      const created = await createAnalysisTask(token, project.id, {
        dataset_id: values.dataset_id,
        name: String(values.name || '').trim(),
        analysis_type: analysisType,
        variable_column: variableColumn,
        baseline_visit: values.baseline_visit || '',
        comparison_visit: values.comparison_visit || '',
        alpha: 0.05,
        population: String(values.population || '').trim(),
        endpoint: String(values.endpoint || '').trim(),
        parameters_json: params,
      });
      if (executeImmediately) {
        await executeAnalysisTask(token, project.id, created.id);
        message.success(`任务「${created.name}」已创建并执行完成`);
      } else {
        message.success(`分析任务「${created.name}」已创建为草稿`);
      }
      setCreateOpen(false);
      await onDataChanged();
      setSelectedTaskId(created.id);
    } catch (err) {
      message.error(err instanceof Error ? err.message : '创建分析任务失败');
    } finally {
      setCreating(false);
    }
  };

  const taskColumns: ColumnsType<AnalysisTaskItem> = [
    {
      title: '分析任务',
      render: (_, t) => (
        <div>
          <strong style={{ color: '#0F172A' }}>{t.name}</strong>
          <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>
            {t.analysis_type_label || ANALYSIS_TYPE_LABELS[t.analysis_type] || t.analysis_type} ·{' '}
            {datasetNameMap.get(t.dataset_id) || `数据集 #${t.dataset_id}`}
          </div>
        </div>
      ),
    },
    {
      title: '版本',
      dataIndex: 'analysis_version',
      width: 74,
      render: (v: number) => (
        <Tag className="tabular-nums" style={{ marginInlineEnd: 0 }}>
          v{v || 0}
        </Tag>
      ),
    },
    {
      title: '执行状态',
      dataIndex: 'status',
      width: 96,
      render: (s: string) => <StatusPill label={s || '草稿'} tone={taskStatusTone(s)} dot />,
    },
    {
      title: '审核状态',
      dataIndex: 'review_status',
      width: 112,
      render: (s: string) => {
        const m = reviewStatusMeta(s);
        return <StatusPill label={m.label} tone={m.tone} />;
      },
    },
  ];

  const pairedSummaryColumns: ColumnsType<AutoPairedSummaryRow> = [
    { title: '数据集', dataIndex: 'datasetName', width: 160, ellipsis: true },
    { title: '指标', dataIndex: 'variable', width: 140, render: (v) => <strong>{v}</strong> },
    { title: '基线', dataIndex: 'baselineVisit', width: 68 },
    { title: '对比访视', dataIndex: 'comparisonVisit', width: 88 },
    { title: 'N', dataIndex: 'n', width: 54 },
    { title: 'BL 描述统计', dataIndex: 'baselineStats', width: 135 },
    { title: '对比访视描述统计', dataIndex: 'comparisonStats', width: 145 },
    { title: '差值 Mean±SD', dataIndex: 'diffDisplay', width: 120 },
    { title: '改变率 Mean±SD (%)', dataIndex: 'changeRateDisplay', width: 145 },
    { title: '统计方法', dataIndex: 'method', width: 115 },
    {
      title: 'P值(双尾)',
      dataIndex: 'pValue',
      width: 92,
      render: (v) => <strong className="tabular-nums">{v}</strong>,
    },
    {
      title: '显著',
      dataIndex: 'significant',
      width: 72,
      render: (v) => <StatusPill label={v} tone={v === '是' ? 'teal' : 'gray'} />,
    },
  ];

  const qSummaryColumns: ColumnsType<AutoQuestionnaireSummaryRow> = [
    { title: '数据集', dataIndex: 'datasetName', width: 160, ellipsis: true },
    { title: '题目 / 指标', dataIndex: 'variable', width: 200, ellipsis: true },
    { title: '访视', dataIndex: 'visit', width: 80 },
    { title: 'N', dataIndex: 'n', width: 56 },
    { title: '有效数', dataIndex: 'successCount', width: 72 },
    {
      title: '有效率%',
      dataIndex: 'ratePct',
      width: 92,
      render: (v) => <strong className="tabular-nums">{v}%</strong>,
    },
    { title: '95% CI', dataIndex: 'ci95', width: 150 },
    {
      title: 'P值(双尾)',
      dataIndex: 'pValue',
      width: 92,
      render: (v) => <strong className="tabular-nums">{v}</strong>,
    },
  ];

  const selectedResult = (selectedTask?.result_json || {}) as Record<string, unknown>;
  const selectedReviewMeta = reviewStatusMeta(selectedTask?.review_status);
  const canEditSelected = Boolean(canEdit && (selectedTask?.can_edit ?? canEdit));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* M3 安全性规则统计 vs 仪器/问卷数据集配对分析切换 */}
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
          value={analysisMode}
          onChange={(v) => setAnalysisMode(v as 'safety' | 'dataset')}
          options={[
            {
              label: '安全性与联合规则统计（Analysis.xlsx）',
              value: 'safety',
            },
            {
              label: `仪器 / 问卷数据集分析（${tasks.length}）`,
              value: 'dataset',
            },
          ]}
        />
        <span style={{ fontSize: 12, color: '#64748B' }}>
          {analysisMode === 'safety'
            ? '直接读取「数据采集表」执行 0～4 级频数、All zero、双尾 Wilcoxon 与简单功效改变率统计'
            : '针对已上传并确认映射的仪器/问卷独立数据集执行配对与二项检验'}
        </span>
      </div>

      {analysisMode === 'safety' ? (
        <ProjectSafetyAnalysisPanel
          token={token}
          project={project}
          onJumpToCollection={onJumpToCollection}
        />
      ) : (
        <>
          {/* 合规边界提示 */}
          <Alert
            type="info"
            showIcon
            icon={<SafetyCertificateOutlined />}
            message="统计分析严格遵循「规则引擎计算 + 人工审核定稿」原则（固定 α=0.05、双尾检验、完整版本留痕）"
          />

      {/* 无已确认数据集引导 */}
      {confirmedDatasets.length === 0 && (
        <Alert
          type="warning"
          showIcon
          message="当前项目尚无「已确认」数据集，无法创建或自动执行统计分析"
          action={
            onJumpToDatasets && (
              <Button size="small" type="primary" onClick={onJumpToDatasets}>
                去「数据集」确认映射 →
              </Button>
            )
          }
        />
      )}

      {/* 一、快捷自动分析与新建操作区 */}
      {canEdit && confirmedDatasets.length > 0 && (
        <div className="cr-section-box">
          <div className="cr-section-box-head" style={{ marginBottom: 10 }}>
            <div>
              <h3 className="cr-section-box-title">
                <ThunderboltOutlined style={{ color: '#0D5C75', marginRight: 6 }} />
                一键自动分析与任务创建
              </h3>
              <p className="cr-section-box-sub">
                自动配对固定以 BL 为基线（临床评估/乳酸刺痛按等级资料，其余按连续型资料）；自评问卷按 4-5 分有效与理论比例 0.67 做双尾精确二项检验。
              </p>
            </div>
            <Space wrap>
              <Space size={6}>
                <Switch size="small" checked={rerunExisting} onChange={setRerunExisting} />
                <span style={{ fontSize: 12.5, color: '#475569' }}>重跑已有自动分析</span>
              </Space>
              <Button
                type="primary"
                icon={<BarChartOutlined />}
                loading={runningAutoPaired}
                onClick={() => void handleRunAutoPaired()}
              >
                自动前后配对分析
              </Button>
              <Button
                icon={<PlayCircleOutlined />}
                loading={runningAutoQ}
                onClick={() => void handleRunAutoQuestionnaire()}
              >
                自动人口学 / 问卷分析
              </Button>
              <Button icon={<PlusOutlined />} onClick={openCreateDrawer}>
                新建手动任务
              </Button>
            </Space>
          </div>

          {autoFeedback && (
            <Alert
              type={autoFeedback.result.failures.length > 0 ? 'warning' : 'success'}
              showIcon
              closable
              onClose={() => setAutoFeedback(null)}
              message={`${autoFeedback.title}：执行成功 ${autoFeedback.result.tasks.length} 项，跳过 ${autoFeedback.result.skipped.length} 项，失败 ${autoFeedback.result.failures.length} 项`}
              description={
                autoFeedback.result.failures.length > 0 ? (
                  <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
                    {autoFeedback.result.failures.map((f, idx) => (
                      <li key={idx}>
                        {f.name || '任务'}：{f.message}
                      </li>
                    ))}
                  </ul>
                ) : undefined
              }
            />
          )}
        </div>
      )}

      {/* 二、跨任务自动汇总视图 */}
      {(autoPairedSummary.length > 0 || autoQSummary.length > 0) && (
        <div className="cr-section-box" style={{ paddingTop: 10 }}>
          <Tabs
            size="small"
            items={[
              ...(autoPairedSummary.length > 0
                ? [
                    {
                      key: 'auto_paired',
                      label: `自动前后配对汇总（${autoPairedSummary.length} 行）`,
                      children: (
                        <Table
                          size="small"
                          rowKey="key"
                          scroll={{ x: 'max-content' }}
                          pagination={{ pageSize: 10, hideOnSinglePage: true }}
                          dataSource={autoPairedSummary}
                          columns={pairedSummaryColumns}
                          onRow={(row) => ({
                            onClick: () => setSelectedTaskId(row.taskId),
                            style: { cursor: 'pointer' },
                          })}
                        />
                      ),
                    },
                  ]
                : []),
              ...(autoQSummary.length > 0
                ? [
                    {
                      key: 'auto_q',
                      label: `自动自评问卷汇总（${autoQSummary.length} 行）`,
                      children: (
                        <Table
                          size="small"
                          rowKey="key"
                          scroll={{ x: 'max-content' }}
                          pagination={{ pageSize: 10, hideOnSinglePage: true }}
                          dataSource={autoQSummary}
                          columns={qSummaryColumns}
                          onRow={(row) => ({
                            onClick: () => setSelectedTaskId(row.taskId),
                            style: { cursor: 'pointer' },
                          })}
                        />
                      ),
                    },
                  ]
                : []),
            ]}
          />
        </div>
      )}

      {/* 三、任务列表与选中任务深度分析区 */}
      {tasks.length === 0 ? (
        <div className="cr-section-box">
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="该项目暂无统计分析任务，可先确认数据集映射后点击上方一键自动分析或新建手动任务"
          />
        </div>
      ) : (
        <>
          <div className="cr-section-box">
            <div className="cr-section-box-head" style={{ marginBottom: 12 }}>
              <Space wrap size={10}>
                <h3 className="cr-section-box-title">
                  分析任务列表（{filteredTasks.length}）
                </h3>
                <Segmented
                  size="small"
                  value={reviewFilter}
                  onChange={(v) => setReviewFilter(String(v))}
                  options={[
                    { label: '全部', value: '全部' },
                    { label: '未提交', value: '未提交' },
                    { label: '待审核', value: '待审核' },
                    { label: '已通过', value: '已通过' },
                    { label: '已驳回', value: '已驳回' },
                  ]}
                />
              </Space>

              <Space wrap>
                {submittableTasks.length > 0 && (
                  <Popconfirm
                    title={`批量提交 ${submittableTasks.length} 项分析任务审核？`}
                    description="提交后将进入待审核状态，等待科室/部门主任审核通过或驳回。"
                    okText="确认提交"
                    cancelText="取消"
                    onConfirm={() => void handleSubmitAllReviews()}
                  >
                    <Button
                      type="primary"
                      icon={<SendOutlined />}
                      loading={submittingAll}
                    >
                      一键提交审核（{submittableTasks.length} 项）
                    </Button>
                  </Popconfirm>
                )}
                <Button icon={<ReloadOutlined />} onClick={() => void onDataChanged()}>
                  刷新
                </Button>
              </Space>
            </div>

            <Table
              size="small"
              rowKey="id"
              loading={loading}
              dataSource={filteredTasks}
              columns={taskColumns}
              pagination={{ pageSize: 8, hideOnSinglePage: true }}
              rowClassName={(row) =>
                row.id === selectedTaskId ? 'analysis-row-selected' : ''
              }
              onRow={(row) => ({
                onClick: () => setSelectedTaskId(row.id),
                style: { cursor: 'pointer' },
              })}
            />
          </div>

          {/* 选中任务深度详情 + 交互图表 + 审核闭环 */}
          {selectedTask && (
            <div className="cr-section-box" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="cr-section-box-head" style={{ marginBottom: 0 }}>
                <div>
                  <Space size={8} wrap>
                    <h3 className="cr-section-box-title">{selectedTask.name}</h3>
                    <StatusPill
                      label={selectedTask.status}
                      tone={taskStatusTone(selectedTask.status)}
                      dot
                    />
                    <StatusPill
                      label={selectedReviewMeta.label}
                      tone={selectedReviewMeta.tone}
                    />
                    <Tag className="tabular-nums">v{selectedTask.analysis_version || 0}</Tag>
                  </Space>
                  <div
                    className="tabular-nums"
                    style={{ fontSize: 12.5, color: '#64748B', marginTop: 6 }}
                  >
                    类型：{selectedTask.analysis_type_label || selectedTask.analysis_type} ·
                    数据集：{datasetNameMap.get(selectedTask.dataset_id) || `#${selectedTask.dataset_id}`} ·
                    创建人：{selectedTask.created_by}
                    {selectedTask.executed_by ? ` · 执行人：${selectedTask.executed_by}` : ''}
                    {selectedTask.reviewed_by ? ` · 审核人：${selectedTask.reviewed_by}` : ''}
                  </div>
                </div>

                <Space wrap>
                  {canEditSelected &&
                    (selectedTask.status === '草稿' || selectedTask.status === '已执行') &&
                    selectedTask.review_status !== '待审核' && (
                      <Button
                        type="primary"
                        icon={<PlayCircleOutlined />}
                        loading={executingId === selectedTask.id}
                        onClick={() => void handleExecuteTask(selectedTask.id)}
                      >
                        {selectedTask.status === '草稿' ? '执行分析' : '重跑分析'}
                      </Button>
                    )}

                  {selectedTask.can_submit_review &&
                    selectedTask.status === '已执行' &&
                    (selectedTask.review_status || '未提交') === '未提交' && (
                      <Button
                        icon={<SendOutlined />}
                        loading={submittingOne}
                        onClick={() => void handleSubmitOneReview(selectedTask.id)}
                      >
                        提交审核
                      </Button>
                    )}

                  {canEditSelected &&
                    (selectedTask.status === '草稿' || selectedTask.status === '已执行') &&
                    !['待审核', '已通过'].includes(selectedTask.review_status || '') && (
                      <Popconfirm
                        title="确认删除该分析任务？"
                        okText="确认删除"
                        cancelText="取消"
                        onConfirm={() => void handleDeleteTask(selectedTask.id)}
                      >
                        <Button danger icon={<DeleteOutlined />}>
                          删除
                        </Button>
                      </Popconfirm>
                    )}
                </Space>
              </div>

              {/* 已有审核留痕 */}
              {(selectedTask.reviewed_by || selectedTask.review_comment) && (
                <Alert
                  type={selectedTask.review_status === '已通过' ? 'success' : 'warning'}
                  showIcon
                  message={`审核记录：${selectedReviewMeta.label} · 审核人 ${selectedTask.reviewed_by || '-'}`}
                  description={
                    selectedTask.review_comment
                      ? `审核意见：${selectedTask.review_comment}`
                      : '无附加审核意见'
                  }
                />
              )}

              {/* 主任审核操作区 */}
              {selectedTask.can_review &&
                selectedTask.status === '已执行' &&
                selectedTask.review_status === '待审核' && (
                  <div className="analysis-review-panel">
                    <div style={{ fontWeight: 700, color: '#0F172A', marginBottom: 8 }}>
                      <AuditOutlined style={{ color: '#0D5C75', marginRight: 6 }} />
                      主任人工审核（通过后可供 Report 模块正式引用）
                    </div>
                    <Input.TextArea
                      rows={2}
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      placeholder="填写审核意见（驳回时必填；通过时可选）"
                      style={{ marginBottom: 10 }}
                    />
                    <Space>
                      <Button
                        type="primary"
                        icon={<CheckCircleOutlined />}
                        loading={reviewing}
                        onClick={() => void handleReviewTask('approve')}
                      >
                        通过审核
                      </Button>
                      <Button
                        danger
                        icon={<CloseCircleOutlined />}
                        loading={reviewing}
                        onClick={() => void handleReviewTask('reject')}
                      >
                        驳回重审
                      </Button>
                    </Space>
                  </div>
                )}

              {/* 结果可视化图表 + 统计结果表 */}
              {Object.keys(selectedResult).length === 0 ? (
                <Alert
                  type="info"
                  showIcon
                  message="该任务当前为草稿状态，点击右上角「执行分析」运行规则引擎计算。"
                />
              ) : (
                <>
                  <AnalysisResultCharts task={selectedTask} />

                  <div>
                    <div style={{ fontWeight: 700, color: '#0F172A', marginBottom: 8, fontSize: 14 }}>
                      规则引擎标准化结果表
                    </div>
                    <ResultDataTable result={selectedResult} />
                  </div>

                  {/* 方法选择与正态性明细 */}
                  {selectedTask.analysis_type === 'paired_comparison' && (
                    <div style={{ fontSize: 12.5, color: '#475569' }}>
                      {selectedResult.batch ? (
                        <span>
                          说明：批量结果按指标独立计算，未进行多重比较校正，不自动合并为临床结论。
                        </span>
                      ) : (
                        (() => {
                          const stats = (selectedResult.statistics || {}) as Record<
                            string,
                            unknown
                          >;
                          const norm = (stats.normality || {}) as Record<string, unknown>;
                          const normText =
                            norm.test === 'shapiro'
                              ? `正态性(Shapiro) P=${formatPValue(norm.p_value)}`
                              : String(norm.note || '');
                          return (
                            <span>
                              资料类型：{String(stats.data_kind || '-')} · 方法：
                              <strong>{String(stats.method_label || '-')}</strong> · 选择理由：
                              {String(stats.method_reason || '-')} · P=
                              {formatPValue(stats.p_value)}
                              {normText ? ` · ${normText}` : ''}
                            </span>
                          );
                        })()
                      )}
                    </div>
                  )}

                  {/* 执行留痕与历史版本 */}
                  <Collapse
                    size="small"
                    items={[
                      ...(selectedTask.execution_history_json?.length
                        ? [
                            {
                              key: 'history',
                              label: `历史执行版本记录（${selectedTask.execution_history_json.length} 个历史版本）`,
                              children: (
                                <pre className="json-audit-box">
                                  {JSON.stringify(
                                    selectedTask.execution_history_json,
                                    null,
                                    2
                                  )}
                                </pre>
                              ),
                            },
                          ]
                        : []),
                      {
                        key: 'log',
                        label: '查看规则引擎执行留痕（log_json）',
                        children: (
                          <pre className="json-audit-box">
                            {JSON.stringify(selectedTask.log_json || {}, null, 2)}
                          </pre>
                        ),
                      },
                    ]}
                  />
                </>
              )}
            </div>
          )}
        </>
      )}

      {/* 新建手动分析任务抽屉 */}
      <Drawer
        title="新建手动统计分析任务"
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        width={540}
        extra={
          <Space>
            <Button onClick={() => setCreateOpen(false)}>取消</Button>
            <Button loading={creating} onClick={() => void handleCreateTask(false)}>
              保存草稿
            </Button>
            <Button
              type="primary"
              loading={creating}
              onClick={() => void handleCreateTask(true)}
            >
              创建并执行
            </Button>
          </Space>
        }
      >
        <Form form={createForm} layout="vertical">
          <Form.Item
            name="name"
            label="任务名称"
            rules={[{ required: true, message: '请输入分析任务名称' }]}
          >
            <Input placeholder="例如：TEWL D28 vs BL 使用前后配对比较" />
          </Form.Item>

          <Form.Item
            name="dataset_id"
            label="已确认数据集"
            rules={[{ required: true, message: '请选择已确认的数据集' }]}
          >
            <Select
              options={confirmedDatasets.map((d) => ({
                value: d.id,
                label: `${d.name}（${d.variable_columns.length} 指标）`,
              }))}
            />
          </Form.Item>

          <Form.Item
            name="analysis_type"
            label="分析类型"
            rules={[{ required: true, message: '请选择分析类型' }]}
          >
            <Select
              options={(
                analysisMeta?.analysis_types ||
                Object.entries(ANALYSIS_TYPE_LABELS).map(([id, label]) => ({
                  id,
                  label,
                }))
              ).map((t) => ({ value: t.id, label: t.label }))}
            />
          </Form.Item>

          {(watchedAnalysisType === 'paired_comparison' ||
            watchedAnalysisType === 'proportion') && (
            <Form.Item
              name="batch_mode"
              label="批量多指标分析"
              valuePropName="checked"
            >
              <Switch checkedChildren="多指标批量" unCheckedChildren="单指标" />
            </Form.Item>
          )}

          {watchedAnalysisType !== 'demographic_summary' &&
            (watchedBatchMode ? (
              <Form.Item
                name="variable_columns"
                label="指标列（可多选）"
                rules={[{ required: true, message: '请至少选择一个指标列' }]}
              >
                <Select
                  mode="multiple"
                  loading={loadingDsOptions}
                  placeholder="选择多个分析指标"
                  options={(dsOptions?.variable_columns || []).map((v) => ({
                    label: v,
                    value: v,
                  }))}
                />
              </Form.Item>
            ) : (
              <Form.Item
                name="variable_column"
                label="指标列"
                rules={[{ required: true, message: '请选择指标列' }]}
              >
                <Select
                  loading={loadingDsOptions}
                  placeholder="选择分析指标"
                  options={(dsOptions?.variable_columns || []).map((v) => ({
                    label: v,
                    value: v,
                  }))}
                />
              </Form.Item>
            ))}

          {watchedAnalysisType === 'paired_comparison' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <Form.Item name="data_kind" label="资料类型">
                <Select
                  options={[
                    { value: 'continuous', label: '连续型计量资料' },
                    { value: 'ordinal', label: '等级资料' },
                  ]}
                />
              </Form.Item>
              <Form.Item name="wilcoxon_p_value_method" label="Wilcoxon P 值方法">
                <Select
                  options={[
                    { value: 'asymptotic', label: '渐近 P 值（默认）' },
                    { value: 'exact', label: '精确 P 值' },
                  ]}
                />
              </Form.Item>
            </div>
          )}

          {watchedAnalysisType === 'paired_comparison' &&
            watchedDataKind === 'continuous' && (
              <Form.Item name="statistical_decimal_places" label="统计计算小数位">
                <Select
                  options={[
                    { value: 0, label: '保留 0 位小数' },
                    { value: 1, label: '保留 1 位小数' },
                    { value: 2, label: '保留 2 位小数（默认）' },
                    { value: 3, label: '保留 3 位小数' },
                    { value: 4, label: '保留 4 位小数' },
                    { value: 'raw', label: '原始精度' },
                  ]}
                />
              </Form.Item>
            )}

          {watchedAnalysisType === 'proportion' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
              <Form.Item name="threshold" label="有效阈值">
                <InputNumber style={{ width: '100%' }} />
              </Form.Item>
              <Form.Item name="success_rule" label="判定规则">
                <Select
                  options={[
                    { value: 'gte', label: '≥ 阈值' },
                    { value: 'gt', label: '> 阈值' },
                    { value: 'eq', label: '= 阈值' },
                  ]}
                />
              </Form.Item>
              <Form.Item name="null_proportion" label="理论比例">
                <InputNumber
                  style={{ width: '100%' }}
                  min={0.01}
                  max={0.99}
                  step={0.01}
                />
              </Form.Item>
            </div>
          )}

          {watchedAnalysisType !== 'demographic_summary' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <Form.Item name="baseline_visit" label="基线访视">
                <Select
                  allowClear
                  loading={loadingDsOptions}
                  placeholder="选择基线访视（如 BL）"
                  options={(dsOptions?.visit_values || []).map((v) => ({
                    label: v,
                    value: v,
                  }))}
                />
              </Form.Item>
              <Form.Item name="comparison_visit" label="对比访视 / 访视">
                <Select
                  allowClear
                  loading={loadingDsOptions}
                  placeholder="选择对比访视"
                  options={(dsOptions?.visit_values || []).map((v) => ({
                    label: v,
                    value: v,
                  }))}
                />
              </Form.Item>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Form.Item name="population" label="分析人群（可选）">
              <Input placeholder="如 FAS / PPS" />
            </Form.Item>
            <Form.Item name="endpoint" label="终点说明（可选）">
              <Input placeholder="如 主要终点 / 次要终点" />
            </Form.Item>
          </div>
        </Form>
      </Drawer>
        </>
      )}
    </div>
  );
}
