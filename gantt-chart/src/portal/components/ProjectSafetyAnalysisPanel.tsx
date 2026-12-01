import {
  AuditOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  DownloadOutlined,
  HistoryOutlined,
  PlayCircleOutlined,
  SafetyCertificateOutlined,
  SendOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Drawer,
  Empty,
  Input,
  InputNumber,
  Select,
  Space,
  Spin,
  Switch,
  Table,
  Tabs,
  Tag,
  Timeline,
  message,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  downloadSafetyAnalysisXlsx,
  getProjectSafetyAnalysis,
  reviewSafetyAnalysis,
  runProjectSafetyAnalysis,
  submitSafetyAnalysisReview,
} from '../api/subiClient';
import type {
  ProjectItem,
  ProjectSafetyAnalysisWorkspace,
  SafetyContinuousRow,
  SafetyPositiveListing,
  SafetyToleranceRow,
} from '../api/types';
import { reviewStatusMeta } from '../utils/projectAnalysisHelpers';
import {
  ContinuousEndpointChangeChart,
  DemographicsBarCard,
  ToleranceStackedGradeChart,
} from './SafetyAnalysisCharts';
import { StatusPill } from './StatusPill';

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ProjectSafetyAnalysisPanel({
  token,
  project,
  onJumpToCollection,
}: {
  token: string;
  project: ProjectItem;
  onJumpToCollection?: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [workspace, setWorkspace] = useState<ProjectSafetyAnalysisWorkspace | null>(null);

  // Run options
  const [baselineVisit, setBaselineVisit] = useState('D0');
  const [alpha, setAlpha] = useState(0.05);
  const [excludeSF, setExcludeSF] = useState(true);
  const [excludeDropouts, setExcludeDropouts] = useState(false);

  const [running, setRunning] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [reviewComment, setReviewComment] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const ws = await getProjectSafetyAnalysis(token, project.id);
      setWorkspace(ws);
      setBaselineVisit(ws.baseline_visit || ws.available_visits[0] || 'D0');
      setAlpha(ws.alpha || 0.05);
      setExcludeSF(ws.exclude_screening_failures);
      setExcludeDropouts(ws.exclude_dropouts);
      setReviewComment(ws.review_comment || '');
    } catch (err) {
      message.error(err instanceof Error ? err.message : '加载安全性统计工作台失败');
    } finally {
      setLoading(false);
    }
  }, [token, project.id]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const handleRun = async () => {
    setRunning(true);
    try {
      const ws = await runProjectSafetyAnalysis(token, project.id, {
        baseline_visit: baselineVisit,
        alpha,
        exclude_screening_failures: excludeSF,
        exclude_dropouts: excludeDropouts,
      });
      setWorkspace(ws);
      setReviewComment('');
      message.success(
        `规则引擎统计已完成（v${ws.analysis_version}，安全人群 N = ${
          ws.result?.disposition.safety_population_count ?? 0
        }）`
      );
    } catch (err) {
      message.error(err instanceof Error ? err.message : '执行规则引擎统计失败');
    } finally {
      setRunning(false);
    }
  };

  const handleExportXlsx = async () => {
    setExporting(true);
    try {
      const { blob, filename } = await downloadSafetyAnalysisXlsx(token, project.id);
      triggerBlobDownload(blob, filename);
      message.success(`已导出标准统计表：${filename}`);
    } catch (err) {
      message.error(err instanceof Error ? err.message : '导出 Analysis.xlsx 失败');
    } finally {
      setExporting(false);
    }
  };

  const handleSubmitReview = async () => {
    setSubmitting(true);
    try {
      const ws = await submitSafetyAnalysisReview(token, project.id, reviewComment);
      setWorkspace(ws);
      message.success('已提交主任审核');
    } catch (err) {
      message.error(err instanceof Error ? err.message : '提交审核失败');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDirectorDecision = async (decision: '已通过' | '已驳回') => {
    if (decision === '已驳回' && !reviewComment.trim()) {
      message.warning('驳回时请填写审核修订意见');
      return;
    }
    setReviewing(true);
    try {
      const ws = await reviewSafetyAnalysis(token, project.id, {
        decision,
        comment: reviewComment.trim(),
      });
      setWorkspace(ws);
      message.success(
        decision === '已通过' ? '已审核通过，可用于后续正式报告引用' : '已驳回，待负责人核查修订'
      );
    } catch (err) {
      message.error(err instanceof Error ? err.message : '审核操作失败');
    } finally {
      setReviewing(false);
    }
  };

  const toleranceColumns: ColumnsType<SafetyToleranceRow> = useMemo(
    () => [
      {
        title: '评估指标',
        dataIndex: 'label',
        fixed: 'left',
        width: 155,
        render: (v: string, r) => (
          <div>
            <div style={{ fontWeight: 650, color: '#0F172A' }}>{v}</div>
            {r.en_label && r.en_label !== v && (
              <div style={{ fontSize: 11, color: '#64748B' }}>{r.en_label}</div>
            )}
          </div>
        ),
      },
      {
        title: '访视',
        dataIndex: 'visit',
        width: 72,
        align: 'center',
        render: (v: string, r) => (
          <Tag color={r.is_baseline ? 'default' : 'cyan'}>{v}</Tag>
        ),
      },
      { title: 'N', dataIndex: 'n', width: 54, align: 'center' },
      ...(['0', '1', '2', '3', '4'] as const).map((g) => ({
        title: `${g} 级`,
        key: `g_${g}`,
        width: 92,
        align: 'center' as const,
        render: (_: unknown, r: SafetyToleranceRow) => {
          const item = r.grades?.[g];
          const cnt = item?.count || 0;
          return (
            <span
              className="tabular-nums"
              style={{
                color: g !== '0' && cnt > 0 ? '#B45309' : '#475569',
                fontWeight: g !== '0' && cnt > 0 ? 700 : 400,
              }}
            >
              {item?.text || '0 (0.0%)'}
            </span>
          );
        },
      })),
      {
        title: 'Mean ± SD',
        dataIndex: 'mean_sd_text',
        width: 110,
        align: 'center',
        render: (v: string) => <span className="tabular-nums">{v}</span>,
      },
      {
        title: 'Median (Min, Max)',
        dataIndex: 'median_range_text',
        width: 130,
        align: 'center',
        render: (v: string) => <span className="tabular-nums">{v}</span>,
      },
      {
        title: 'Mean Change ± SD',
        dataIndex: 'mean_change_sd_text',
        width: 128,
        align: 'center',
        render: (v: string) => <span className="tabular-nums">{v}</span>,
      },
      {
        title: 'Wilcoxon p（双尾）',
        dataIndex: 'p_text',
        width: 138,
        align: 'center',
        render: (v: string, r) =>
          r.all_zero ? (
            <Tag color="default">All zero</Tag>
          ) : (
            <Space size={4} className="tabular-nums">
              <span>{v}</span>
              {r.significance_label && r.significance_label !== '—' && (
                <Tag color={r.significant ? 'orange' : 'default'}>
                  {r.significance_label}
                </Tag>
              )}
            </Space>
          ),
      },
    ],
    []
  );

  const continuousColumns: ColumnsType<SafetyContinuousRow> = useMemo(
    () => [
      {
        title: '指标',
        dataIndex: 'label',
        fixed: 'left',
        width: 165,
        render: (v: string, r) => (
          <div>
            <div style={{ fontWeight: 650, color: '#0F172A' }}>{v}</div>
            {r.en_label && r.en_label !== v && (
              <div style={{ fontSize: 11, color: '#64748B' }}>{r.en_label}</div>
            )}
          </div>
        ),
      },
      {
        title: '对比',
        width: 100,
        align: 'center',
        render: (_, r) => <Tag color="cyan">{r.visit} vs {r.baseline_visit}</Tag>,
      },
      { title: 'N', dataIndex: 'n', width: 54, align: 'center' },
      {
        title: '基线 Mean ± SD',
        dataIndex: 'baseline_mean_sd',
        width: 120,
        align: 'center',
        render: (v: string) => <span className="tabular-nums">{v}</span>,
      },
      {
        title: '访视后 Mean ± SD',
        dataIndex: 'post_mean_sd',
        width: 125,
        align: 'center',
        render: (v: string) => (
          <span className="tabular-nums" style={{ fontWeight: 650, color: '#0D5C75' }}>
            {v}
          </span>
        ),
      },
      {
        title: 'Mean Change ± SD',
        dataIndex: 'mean_change_sd',
        width: 130,
        align: 'center',
        render: (v: string) => <span className="tabular-nums">{v}</span>,
      },
      {
        title: '% Mean Change',
        dataIndex: 'percent_mean_change_text',
        width: 120,
        align: 'center',
        render: (v: string, r) => (
          <Tag
            className="tabular-nums"
            color={
              r.percent_mean_change !== null && r.percent_mean_change < 0
                ? 'green'
                : 'default'
            }
          >
            {v}
          </Tag>
        ),
      },
      {
        title: '改善比例',
        dataIndex: 'improved_text',
        width: 118,
        align: 'center',
        render: (v: string) => <span className="tabular-nums">{v}</span>,
      },
      {
        title: 'Wilcoxon p',
        dataIndex: 'p_text',
        width: 125,
        align: 'center',
        render: (v: string, r) => (
          <Space size={4} className="tabular-nums">
            <span>{v}</span>
            <Tag color={r.significant ? 'green' : 'default'}>
              {r.significance_label}
            </Tag>
          </Space>
        ),
      },
      {
        title: 'Paired t p',
        dataIndex: 'paired_t_p_text',
        width: 96,
        align: 'center',
        render: (v: string) => <span className="tabular-nums">{v}</span>,
      },
    ],
    []
  );

  const positiveColumns: ColumnsType<SafetyPositiveListing> = useMemo(
    () => [
      { title: '受试者编号', dataIndex: 'subject_no', width: 110 },
      { title: '访视', dataIndex: 'visit', width: 85, render: (v: string) => <Tag color="cyan">{v}</Tag> },
      { title: '评估指标', dataIndex: 'label' },
      {
        title: '评分',
        dataIndex: 'score',
        width: 85,
        align: 'center',
        render: (v: number) => <Tag color="orange">{v}</Tag>,
      },
    ],
    []
  );

  if (loading && !workspace) {
    return (
      <div style={{ padding: 48, textAlign: 'center' }}>
        <Spin tip="正在加载安全性规则引擎统计工作台…" />
      </div>
    );
  }

  const res = workspace?.result || null;
  const revMeta = reviewStatusMeta(workspace?.review_status || '未提交');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* 一、规则引擎执行参数与工具栏 */}
      <div className="cr-subtle-panel">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <Space wrap size={12}>
            <span style={{ fontWeight: 700, color: '#0F172A' }}>
              <SafetyCertificateOutlined style={{ color: '#0D5C75', marginRight: 6 }} />
              安全性与联合项目规则引擎（基于「数据采集表」数据实时计算）
            </span>
            {workspace && workspace.analysis_version > 0 && (
              <Tag color="cyan">v{workspace.analysis_version}</Tag>
            )}
            <StatusPill label={revMeta.label} tone={revMeta.tone} dot />
          </Space>

          <Space wrap size={8}>
            {onJumpToCollection && (
              <Button size="small" onClick={onJumpToCollection}>
                ← 返回数据采集表
              </Button>
            )}
            {workspace && workspace.history.length > 0 && (
              <Button
                size="small"
                icon={<HistoryOutlined />}
                onClick={() => setHistoryOpen(true)}
              >
                版本历史 ({workspace.history.length})
              </Button>
            )}
            <Button
              icon={<DownloadOutlined />}
              disabled={!res}
              loading={exporting}
              onClick={() => void handleExportXlsx()}
            >
              导出标准 Analysis.xlsx
            </Button>
            {workspace?.can_execute && (
              <Button
                type="primary"
                icon={<PlayCircleOutlined />}
                loading={running}
                onClick={() => void handleRun()}
              >
                {res ? '重新执行规则统计' : '执行规则引擎统计'}
              </Button>
            )}
          </Space>
        </div>

        <div
          style={{
            marginTop: 12,
            paddingTop: 10,
            borderTop: '1px solid #E2E8F0',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 16,
            fontSize: 12.5,
          }}
        >
          <Space size={6}>
            <span style={{ color: '#475569' }}>基线访视：</span>
            <Select
              size="small"
              style={{ width: 92 }}
              value={baselineVisit}
              onChange={setBaselineVisit}
              options={(workspace?.available_visits || ['D0', 'W2']).map((v) => ({
                label: v,
                value: v,
              }))}
            />
          </Space>
          <Space size={6}>
            <span style={{ color: '#475569' }}>显著性 α：</span>
            <InputNumber
              size="small"
              min={0.001}
              max={0.2}
              step={0.01}
              style={{ width: 78 }}
              value={alpha}
              onChange={(v) => setAlpha(Number(v) || 0.05)}
            />
          </Space>
          <Space size={6}>
            <Switch size="small" checked={excludeSF} onChange={setExcludeSF} />
            <span style={{ color: '#475569' }}>自动排除筛败 (Screening Failure)</span>
          </Space>
          <Space size={6}>
            <Switch size="small" checked={excludeDropouts} onChange={setExcludeDropouts} />
            <span style={{ color: '#475569' }}>排除脱落受试者 (Drop-out)</span>
          </Space>
        </div>
      </div>

      {/* 二、主任审核闭环区 */}
      {res && workspace && (
        <div
          className="cr-section-box"
          style={{
            borderLeft: `4px solid ${
              workspace.review_status === '已通过'
                ? '#0D9488'
                : workspace.review_status === '已驳回'
                ? '#DC2626'
                : '#0D5C75'
            }`,
          }}
        >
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
              <AuditOutlined style={{ color: '#0D5C75', fontSize: 16 }} />
              <strong style={{ color: '#0F172A' }}>统计结果人工审核闭环</strong>
              <StatusPill label={revMeta.label} tone={revMeta.tone} dot />
              {workspace.executed_by && (
                <span style={{ fontSize: 12, color: '#64748B' }}>
                  执行人：{workspace.executed_by} ·{' '}
                  {(workspace.executed_at || '').slice(0, 16).replace('T', ' ')}
                </span>
              )}
              {workspace.reviewed_by && (
                <span style={{ fontSize: 12, color: '#0F766E' }}>
                  审核主任：{workspace.reviewed_by} ·{' '}
                  {(workspace.reviewed_at || '').slice(0, 16).replace('T', ' ')}
                </span>
              )}
            </Space>

            <Space wrap size={8}>
              {workspace.can_execute &&
                (workspace.review_status === '未提交' ||
                  workspace.review_status === '已驳回') && (
                  <Button
                    type="primary"
                    size="small"
                    icon={<SendOutlined />}
                    loading={submitting}
                    onClick={() => void handleSubmitReview()}
                  >
                    提交主任审核
                  </Button>
                )}

              {workspace.can_review && (
                <>
                  <Button
                    type="primary"
                    size="small"
                    icon={<CheckCircleOutlined />}
                    loading={reviewing}
                    onClick={() => void handleDirectorDecision('已通过')}
                  >
                    主任审核通过
                  </Button>
                  <Button
                    danger
                    size="small"
                    icon={<CloseCircleOutlined />}
                    loading={reviewing}
                    onClick={() => void handleDirectorDecision('已驳回')}
                  >
                    驳回修订
                  </Button>
                </>
              )}
            </Space>
          </div>

          {(workspace.can_review || workspace.can_execute || workspace.review_comment) && (
            <div style={{ marginTop: 10 }}>
              <Input
                size="small"
                disabled={!workspace.can_review && !workspace.can_execute}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder={
                  workspace.can_review
                    ? '填写主任审核意见（通过可留空，驳回必填）'
                    : '提交备注 / 主任审核意见'
                }
              />
            </div>
          )}
        </div>
      )}

      {/* 三、主体统计报表展示 */}
      {!res ? (
        <div className="cr-section-box" style={{ padding: 36, textAlign: 'center' }}>
          <Empty
            description={
              <span>
                尚未执行本项目安全性规则引擎统计。请先在 <strong>「数据采集表」</strong>{' '}
                录入或导入 `.xlsx` 数据并保存，然后点击上方 <strong>「执行规则引擎统计」</strong>。
              </span>
            }
          />
        </div>
      ) : (
        <>
          {/* 确定性规则摘要 */}
          <Alert
            type="info"
            showIcon
            message="确定性规则引擎计算摘要（不含 AI 自动定稿）"
            description={
              <ul style={{ margin: '6px 0 0', paddingLeft: 18, lineHeight: 1.75, fontSize: 13 }}>
                {res.rule_summary.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            }
          />

          <div className="cr-section-box" style={{ padding: '10px 16px 18px' }}>
            <Tabs
              items={[
                {
                  key: 'demo',
                  label: `人群与人口学 (N=${res.disposition.safety_population_count})`,
                  children: (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                      <div className="kpi-grid" style={{ marginBottom: 0 }}>
                        <div className="kpi-card">
                          <div className="kpi-label">登记总数</div>
                          <div className="kpi-value">{res.disposition.enrolled_count}</div>
                          <div className="kpi-foot">含筛败 {res.disposition.screening_failure_count} 例</div>
                        </div>
                        <div className="kpi-card">
                          <div className="kpi-label">安全性分析人群 N</div>
                          <div className="kpi-value" style={{ color: '#0D5C75' }}>
                            {res.disposition.safety_population_count}
                          </div>
                          <div className="kpi-foot">
                            人工排除 {res.disposition.manual_excluded_count} · 脱落 {res.disposition.dropout_count}
                          </div>
                        </div>
                        <div className="kpi-card">
                          <div className="kpi-label">年龄 Mean ± SD</div>
                          <div className="kpi-value" style={{ fontSize: 22 }}>
                            {res.demographics.age.mean_sd_text}
                          </div>
                          <div className="kpi-foot">
                            中位值 {res.demographics.age.median_range_text}
                          </div>
                        </div>
                        <div className="kpi-card">
                          <div className="kpi-label">性别分布</div>
                          <div className="kpi-value" style={{ fontSize: 18 }}>
                            {res.demographics.gender
                              .filter((g) => g.count > 0)
                              .map((g) => `${g.category}: ${g.count}`)
                              .join(' / ') || '—'}
                          </div>
                          <div className="kpi-foot">
                            敏感肌{' '}
                            {res.demographics.sensitive_skin.find((s) => s.category === 'Yes')?.text || '0 (0.0%)'}
                          </div>
                        </div>
                      </div>

                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                          gap: 12,
                        }}
                      >
                        <DemographicsBarCard title="肤质分布 (Skin Type)" items={res.demographics.skin_type} />
                        <DemographicsBarCard
                          title="Fitzpatrick 光型分布"
                          items={res.demographics.fitzpatrick}
                        />
                        {res.demographics.has_contact_lens && (
                          <DemographicsBarCard
                            title="隐形眼镜佩戴人群"
                            items={res.demographics.contact_lens}
                          />
                        )}
                      </div>
                    </div>
                  ),
                },
                ...(res.dermal_tolerance.enabled
                  ? [
                      {
                        key: 'dermal',
                        label: (
                          <Space size={4}>
                            <span>皮肤科耐受</span>
                            {res.dermal_tolerance.positive_listings.length > 0 && (
                              <Tag color="orange" style={{ margin: 0 }}>
                                {res.dermal_tolerance.positive_listings.length} 阳性
                              </Tag>
                            )}
                          </Space>
                        ),
                        children: (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                            <ToleranceStackedGradeChart
                              title="皮肤科耐受分级占比（0～4 级堆叠分布）"
                              rows={res.dermal_tolerance.rows}
                            />
                            <Table
                              size="small"
                              rowKey={(r) => `${r.metric_key}-${r.visit}`}
                              scroll={{ x: 'max-content' }}
                              pagination={false}
                              dataSource={res.dermal_tolerance.rows}
                              columns={toleranceColumns}
                            />
                            {res.dermal_tolerance.positive_listings.length > 0 && (
                              <div className="cr-subtle-panel" style={{ padding: 14 }}>
                                <div style={{ fontWeight: 700, color: '#B45309', marginBottom: 8 }}>
                                  <WarningOutlined style={{ marginRight: 6 }} />
                                  皮肤科阳性/非零反应受试者清单（{res.dermal_tolerance.positive_listings.length} 条）
                                </div>
                                <Table
                                  size="small"
                                  rowKey={(_, i) => String(i)}
                                  pagination={{ pageSize: 8, hideOnSinglePage: true }}
                                  dataSource={res.dermal_tolerance.positive_listings}
                                  columns={positiveColumns}
                                />
                              </div>
                            )}
                          </div>
                        ),
                      },
                    ]
                  : []),
                ...(res.acne_comedone.enabled && res.acne_comedone.rows.length > 0
                  ? [
                      {
                        key: 'acne',
                        label: '致粉刺 6 项皮损计数',
                        children: (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                            <ContinuousEndpointChangeChart
                              title="各类型皮损计数基线 vs 访视后对比（含总皮损合计）"
                              rows={res.acne_comedone.rows}
                            />
                            <Table
                              size="small"
                              rowKey={(r) => `${r.metric_key}-${r.visit}`}
                              scroll={{ x: 'max-content' }}
                              pagination={false}
                              dataSource={res.acne_comedone.rows}
                              columns={continuousColumns}
                            />
                          </div>
                        ),
                      },
                    ]
                  : []),
                ...(res.ocular_tolerance.enabled
                  ? [
                      {
                        key: 'ocular',
                        label: (
                          <Space size={4}>
                            <span>眼科评估与视力</span>
                            {res.ocular_tolerance.positive_listings.length > 0 && (
                              <Tag color="orange" style={{ margin: 0 }}>
                                {res.ocular_tolerance.positive_listings.length} 阳性
                              </Tag>
                            )}
                          </Space>
                        ),
                        children: (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                            {res.ocular_tolerance.irritation_rows.length > 0 && (
                              <>
                                <ToleranceStackedGradeChart
                                  title="眼科刺激评分分级占比"
                                  rows={res.ocular_tolerance.irritation_rows}
                                />
                                <Table
                                  size="small"
                                  rowKey={(r) => `${r.metric_key}-${r.visit}`}
                                  scroll={{ x: 'max-content' }}
                                  pagination={false}
                                  dataSource={res.ocular_tolerance.irritation_rows}
                                  columns={toleranceColumns}
                                />
                              </>
                            )}
                            {res.ocular_tolerance.visual_acuity_rows.length > 0 && (
                              <div>
                                <div style={{ fontWeight: 700, marginBottom: 8, color: '#0F172A' }}>
                                  左右眼视力（OD / OS）前后对比
                                </div>
                                <Table
                                  size="small"
                                  rowKey={(r) => `${r.metric_key}-${r.visit}`}
                                  scroll={{ x: 'max-content' }}
                                  pagination={false}
                                  dataSource={res.ocular_tolerance.visual_acuity_rows}
                                  columns={continuousColumns}
                                />
                              </div>
                            )}
                            {res.ocular_tolerance.slit_lamp_summary.length > 0 && (
                              <div className="cr-subtle-panel" style={{ padding: 12 }}>
                                <strong style={{ fontSize: 13 }}>裂隙灯检查汇总：</strong>
                                <Space wrap style={{ marginLeft: 10 }}>
                                  {res.ocular_tolerance.slit_lamp_summary.map((s) => (
                                    <Tag key={s.visit} color={s.abnormal_count > 0 ? 'orange' : 'green'}>
                                      {s.visit}：异常 {s.abnormal_count}/{s.n} ({s.abnormal_pct}%)
                                    </Tag>
                                  ))}
                                </Space>
                              </div>
                            )}
                          </div>
                        ),
                      },
                    ]
                  : []),
                ...(res.subjective_tolerance.enabled || res.product_weighing.enabled
                  ? [
                      {
                        key: 'subj_weigh',
                        label: '主观感受与称量',
                        children: (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                            {res.subjective_tolerance.rows.length > 0 && (
                              <Table
                                size="small"
                                rowKey={(r) => `${r.metric_key}-${r.visit}`}
                                scroll={{ x: 'max-content' }}
                                pagination={false}
                                dataSource={res.subjective_tolerance.rows}
                                columns={toleranceColumns}
                              />
                            )}
                            {res.subjective_tolerance.remote_summary.length > 0 && (
                              <div className="cr-subtle-panel" style={{ padding: 12 }}>
                                <strong style={{ fontSize: 13 }}>远程/电话回访依从性：</strong>
                                <Space wrap style={{ marginLeft: 10 }}>
                                  {res.subjective_tolerance.remote_summary.map((rm) => (
                                    <Tag key={rm.timepoint} color="cyan">
                                      {rm.timepoint}：依从 {rm.compliant_count}/{rm.n} ({rm.compliant_pct}%) · 不适 {rm.discomfort_count} 例
                                    </Tag>
                                  ))}
                                </Space>
                              </div>
                            )}
                            {res.product_weighing.enabled && res.product_weighing.overall && (
                              <div className="cr-subtle-panel" style={{ padding: 14 }}>
                                <div style={{ fontWeight: 700, marginBottom: 8, color: '#0F172A' }}>
                                  试验样品称量核算（g）
                                </div>
                                <Space wrap size={18} className="tabular-nums">
                                  <span>
                                    发放前均值：<strong>{res.product_weighing.overall.initial.mean_sd_text}</strong>
                                  </span>
                                  <span>
                                    回收后均值：<strong>{res.product_weighing.overall.final.mean_sd_text}</strong>
                                  </span>
                                  <span style={{ color: '#0D5C75' }}>
                                    实际用量均值：<strong>{res.product_weighing.overall.used.mean_sd_text} g</strong>（中位 {res.product_weighing.overall.used.median_range_text}）
                                  </span>
                                </Space>
                              </div>
                            )}
                          </div>
                        ),
                      },
                    ]
                  : []),
                ...(res.simple_efficacy.enabled && res.simple_efficacy.rows.length > 0
                  ? [
                      {
                        key: 'efficacy',
                        label: '简单功效终点 (% Mean Change)',
                        children: (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                            <ContinuousEndpointChangeChart
                              title="简单功效终点改善对比（Mean ± SD 与改变率 %）"
                              rows={res.simple_efficacy.rows}
                            />
                            <Table
                              size="small"
                              rowKey={(r) => `${r.metric_key}-${r.visit}`}
                              scroll={{ x: 'max-content' }}
                              pagination={false}
                              dataSource={res.simple_efficacy.rows}
                              columns={continuousColumns}
                            />
                          </div>
                        ),
                      },
                    ]
                  : []),
              ]}
            />
          </div>
        </>
      )}

      {/* 版本与审核留痕历史抽屉 */}
      <Drawer
        title="安全性规则统计版本历史"
        width={440}
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
      >
        <Timeline
          items={(workspace?.history || []).map((h) => {
            const meta = reviewStatusMeta(h.review_status);
            return {
              color: h.review_status === '已通过' ? 'green' : 'blue',
              children: (
                <div>
                  <Space size={6}>
                    <strong>v{h.version}</strong>
                    <StatusPill label={meta.label} tone={meta.tone} />
                  </Space>
                  <div style={{ fontSize: 12, color: '#64748B', marginTop: 4 }}>
                    执行人：{h.executed_by} · {(h.executed_at || '').slice(0, 16).replace('T', ' ')}
                  </div>
                  <div style={{ fontSize: 12.5, color: '#334155', marginTop: 2 }}>
                    N={h.safety_population_count} · 基线 {h.baseline_visit} · α={h.alpha} · 皮肤阳性 {h.dermal_positive_count} · 眼科阳性 {h.ocular_positive_count}
                  </div>
                  {h.review_comment && (
                    <div style={{ fontSize: 12, color: '#0F766E', marginTop: 2 }}>
                      审核意见：{h.review_comment}
                    </div>
                  )}
                </div>
              ),
            };
          })}
        />
      </Drawer>
    </div>
  );
}
