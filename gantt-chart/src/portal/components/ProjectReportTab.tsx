import {
  AuditOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  CloudUploadOutlined,
  DownloadOutlined,
  FileWordOutlined,
  SaveOutlined,
  SendOutlined,
  SyncOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Empty,
  Input,
  Modal,
  Popconfirm,
  Segmented,
  Space,
  Spin,
  Switch,
  Tag,
  message,
} from 'antd';
import { useCallback, useEffect, useState } from 'react';
import {
  archiveSafetyReportToDocuments,
  downloadSafetyReportDocx,
  getProjectSafetyReport,
  reviewProjectSafetyReport,
  saveProjectSafetyReport,
  submitSafetyReportReview,
  syncProjectSafetyReport,
} from '../api/subiClient';
import type {
  ProjectItem,
  ProjectSafetyReportWorkspace,
  ReportDeliverableKey,
  SafetyReportEmbeddedTable,
  SafetyReportSection,
} from '../api/types';
import { reviewStatusMeta } from '../utils/projectAnalysisHelpers';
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

function PublicationTableView({
  table,
  isZh,
}: {
  table: SafetyReportEmbeddedTable;
  isZh: boolean;
}) {
  return (
    <div className="word-table-wrap">
      <div className="word-table-caption">
        {isZh ? table.zh_title : table.title}
        <Tag color="cyan" style={{ marginInlineStart: 8, fontSize: 10.5 }}>
          M3 规则引擎实时嵌入（只读防误改）
        </Tag>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table className="word-clinical-table tabular-nums">
          <thead>
            <tr>
              {table.headers.map((h, i) => (
                <th key={i} style={{ textAlign: i === 0 ? 'left' : 'center' }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row, rIdx) => (
              <tr key={rIdx}>
                {row.map((cell, cIdx) => (
                  <td
                    key={cIdx}
                    style={{
                      textAlign: cIdx === 0 ? 'left' : 'center',
                      fontWeight: cIdx === 0 ? 600 : 400,
                    }}
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function ProjectReportTab({
  token,
  project,
  onDataChanged,
  onJumpToAnalysis,
  onJumpToDocs,
}: {
  token: string;
  project: ProjectItem;
  onDataChanged: () => Promise<void>;
  onJumpToAnalysis?: () => void;
  onJumpToDocs?: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [workspace, setWorkspace] = useState<ProjectSafetyReportWorkspace | null>(null);
  const [deliverable, setDeliverable] = useState<ReportDeliverableKey>('main_report');

  // Local editable draft state
  const [title, setTitle] = useState('');
  const [reportNumber, setReportNumber] = useState('');
  const [reportLanguage, setReportLanguage] = useState<'en' | 'zh'>('en');
  const [sections, setSections] = useState<SafetyReportSection[]>([]);
  const [letters, setLetters] = useState<ProjectSafetyReportWorkspace['letters'] | null>(null);
  const [dirty, setDirty] = useState(false);

  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [reviewComment, setReviewComment] = useState('');

  // Archive modal
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiveVersion, setArchiveVersion] = useState('V1.0');
  const [archiveSummary, setArchiveSummary] = useState('');
  const [archiving, setArchiving] = useState(false);

  const applyWorkspace = (ws: ProjectSafetyReportWorkspace) => {
    setWorkspace(ws);
    setTitle(ws.title);
    setReportNumber(ws.report_number);
    setReportLanguage(ws.report_language === 'zh' ? 'zh' : 'en');
    setSections(ws.sections || []);
    setLetters(ws.letters);
    setReviewComment(ws.review_comment || '');
    setArchiveVersion(`V${Math.max(1, ws.version)}.0`);
    setDirty(false);
    if (deliverable === 'ocular_letter' && !ws.ocular_enabled) {
      setDeliverable('main_report');
    }
  };

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const ws = await getProjectSafetyReport(token, project.id);
      applyWorkspace(ws);
    } catch (err) {
      message.error(err instanceof Error ? err.message : '加载报告工作台失败');
    } finally {
      setLoading(false);
    }
  }, [token, project.id]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const canEdit = Boolean(workspace?.can_edit);
  const isZh = reportLanguage === 'zh';

  const handleSave = async (): Promise<boolean> => {
    if (!letters) return false;
    setSaving(true);
    try {
      const ws = await saveProjectSafetyReport(token, project.id, {
        title,
        report_number: reportNumber,
        report_language: reportLanguage,
        sections,
        letters,
      });
      applyWorkspace(ws);
      message.success(`报告草稿已保存（v${ws.version}）`);
      return true;
    } catch (err) {
      message.error(err instanceof Error ? err.message : '保存报告草稿失败');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleSyncFromM3 = async (nextLang?: 'en' | 'zh') => {
    setSyncing(true);
    try {
      const ws = await syncProjectSafetyReport(token, project.id, {
        preserve_manual_text: true,
        report_language: nextLang || reportLanguage,
      });
      applyWorkspace(ws);
      message.success(
        `已按最新模块配置与 M3 统计 v${ws.source_analysis_version} 刷新报告草稿（已保留人工结论与签字人）`
      );
    } catch (err) {
      message.error(err instanceof Error ? err.message : '同步报告数据失败');
    } finally {
      setSyncing(false);
    }
  };

  const handleExportDocx = async () => {
    setExporting(true);
    try {
      if (dirty && canEdit) {
        const ok = await handleSave();
        if (!ok) return;
      }
      const { blob, filename } = await downloadSafetyReportDocx(
        token,
        project.id,
        deliverable
      );
      triggerBlobDownload(blob, filename);
      message.success(`已导出 Word 文档：${filename}`);
    } catch (err) {
      message.error(err instanceof Error ? err.message : '导出 .docx 失败');
    } finally {
      setExporting(false);
    }
  };

  const handleArchive = async () => {
    setArchiving(true);
    try {
      if (dirty && canEdit) {
        const ok = await handleSave();
        if (!ok) return;
      }
      const res = await archiveSafetyReportToDocuments(token, project.id, {
        deliverable,
        version_label: archiveVersion.trim() || 'V1.0',
        summary: archiveSummary.trim() || undefined,
      });
      message.success(`已归档为项目资料「${res.title}」`);
      setArchiveOpen(false);
      setArchiveSummary('');
      await Promise.all([loadWorkspace(), onDataChanged()]);
    } catch (err) {
      message.error(err instanceof Error ? err.message : '归档失败');
    } finally {
      setArchiving(false);
    }
  };

  const handleSubmitReview = async () => {
    if (dirty && canEdit) {
      const ok = await handleSave();
      if (!ok) return;
    }
    setSubmitting(true);
    try {
      const ws = await submitSafetyReportReview(token, project.id, reviewComment);
      applyWorkspace(ws);
      message.success('已提交报告草稿至主任审核');
    } catch (err) {
      message.error(err instanceof Error ? err.message : '提交审核失败');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDirectorDecision = async (decision: '已通过' | '已驳回') => {
    if (decision === '已驳回' && !reviewComment.trim()) {
      message.warning('驳回时请填写修订意见');
      return;
    }
    setReviewing(true);
    try {
      const ws = await reviewProjectSafetyReport(token, project.id, {
        decision,
        comment: reviewComment.trim(),
      });
      applyWorkspace(ws);
      message.success(
        decision === '已通过' ? '报告已审核通过，可导出签发或归档' : '已驳回，待负责人修订'
      );
    } catch (err) {
      message.error(err instanceof Error ? err.message : '审核失败');
    } finally {
      setReviewing(false);
    }
  };

  const updateSection = (key: string, patch: Partial<SafetyReportSection>) => {
    setSections((prev) =>
      prev.map((s) => (s.key === key ? { ...s, ...patch } : s))
    );
    setDirty(true);
  };

  const updateLetter = (
    key: 'derm_letter' | 'ocular_letter' | 'topline',
    patch: Partial<ProjectSafetyReportWorkspace['letters']['derm_letter']>
  ) => {
    setLetters((prev) => (prev ? { ...prev, [key]: { ...prev[key], ...patch } } : prev));
    setDirty(true);
  };

  if (loading && !workspace) {
    return (
      <div style={{ padding: 48, textAlign: 'center' }}>
        <Spin tip="正在加载类 Word 可视化报告工作台…" />
      </div>
    );
  }

  if (!workspace || !letters) {
    return <Empty description="未能加载报告工作台" />;
  }

  const revMeta = reviewStatusMeta(workspace.review_status);
  const analysisRevMeta = reviewStatusMeta(workspace.source_analysis_review_status);
  const embedded = workspace.embedded_tables || {};

  const deliverableOptions: Array<{ label: string; value: ReportDeliverableKey }> = [
    { label: '主临床报告 (Main Report)', value: 'main_report' },
    { label: '皮肤科医生函 (Derm Letter)', value: 'derm_letter' },
    ...(workspace.ocular_enabled
      ? [{ label: '眼科医生函 (Ocular Letter)', value: 'ocular_letter' as const }]
      : []),
    { label: 'Topline 快报', value: 'topline' },
  ];

  const activeLetter =
    deliverable !== 'main_report' ? letters[deliverable] : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* 一、类 Word 顶部功能区 Ribbon */}
      <div className="word-ribbon">
        <Space wrap size={8}>
          <Segmented
            value={deliverable}
            onChange={(v) => setDeliverable(v as ReportDeliverableKey)}
            options={deliverableOptions}
          />
          <Segmented
            size="small"
            value={reportLanguage}
            onChange={(v) => {
              const lang = v as 'en' | 'zh';
              setReportLanguage(lang);
              if (canEdit) void handleSyncFromM3(lang);
            }}
            options={[
              { label: '英文 / 国际标准', value: 'en' },
              { label: '中文报告', value: 'zh' },
            ]}
          />
        </Space>

        <Space wrap size={8}>
          {canEdit && (
            <>
              <Popconfirm
                title="同步最新 M3 统计数据与模块章节？"
                description="将根据最新研究模块和 M3 规则引擎统计刷新各章节与内嵌表格（保留您手动修订的结论段落）。"
                okText="确认同步"
                cancelText="取消"
                onConfirm={() => void handleSyncFromM3()}
              >
                <Button icon={<SyncOutlined />} loading={syncing}>
                  同步 M3 统计
                </Button>
              </Popconfirm>
              <Button
                type="primary"
                icon={<SaveOutlined />}
                loading={saving}
                onClick={() => void handleSave()}
              >
                {dirty ? '保存草稿 *' : '保存草稿'}
              </Button>
            </>
          )}

          <Button
            icon={<FileWordOutlined />}
            loading={exporting}
            onClick={() => void handleExportDocx()}
          >
            导出 .docx
          </Button>

          {canEdit && (
            <Button
              icon={<CloudUploadOutlined />}
              onClick={() => setArchiveOpen(true)}
            >
              归档至项目资料
            </Button>
          )}
        </Space>
      </div>

      {/* 二、来源 M3 统计状态 & 报告主任审核条 */}
      <div className="cr-subtle-panel" style={{ padding: '10px 14px' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <Space wrap size={10} style={{ fontSize: 12.5 }}>
            <AuditOutlined style={{ color: '#0D5C75' }} />
            <span>
              报告版本 <strong>v{workspace.version || 1}</strong>
            </span>
            <StatusPill label={`报告审核：${revMeta.label}`} tone={revMeta.tone} dot />
            <Tag color={workspace.source_analysis_version > 0 ? 'cyan' : 'orange'}>
              来源 M3 统计：
              {workspace.source_analysis_version > 0
                ? `v${workspace.source_analysis_version}（${analysisRevMeta.label}）`
                : '尚未执行'}
            </Tag>
            {workspace.source_analysis_version === 0 && onJumpToAnalysis && (
              <Button size="small" type="link" onClick={onJumpToAnalysis} style={{ padding: 0 }}>
                去执行 M3 统计 →
              </Button>
            )}
            {dirty && <Tag color="orange">有未保存文字修改</Tag>}
          </Space>

          <Space wrap size={8}>
            {canEdit &&
              (workspace.review_status === '未提交' ||
                workspace.review_status === '已驳回') && (
                <Button
                  size="small"
                  type="primary"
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
                  size="small"
                  type="primary"
                  icon={<CheckCircleOutlined />}
                  loading={reviewing}
                  onClick={() => void handleDirectorDecision('已通过')}
                >
                  主任审核通过
                </Button>
                <Button
                  size="small"
                  danger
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

        {(workspace.can_review || workspace.can_edit || workspace.review_comment) && (
          <div style={{ marginTop: 8 }}>
            <Input
              size="small"
              disabled={!workspace.can_review && !workspace.can_edit}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder={
                workspace.can_review
                  ? '填写主任审核意见（通过可留空，驳回必填）'
                  : '提交说明 / 主任审核意见'
              }
            />
          </div>
        )}
      </div>

      {/* 三、类 Word 左右分栏：左侧大纲导航 + 中间仿真 A4 纸张所见即所得 */}
      <div className="word-workspace">
        {/* 左侧 Word 文档导航大纲 */}
        <aside className="word-outline-pane">
          <div className="word-outline-title">
            {deliverable === 'main_report' ? '文档章节大纲' : '配套函件与快报'}
          </div>

          {deliverable === 'main_report' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {sections.map((sec) => (
                <div
                  key={sec.key}
                  className={`word-outline-item${sec.enabled ? '' : ' disabled'}`}
                >
                  <a
                    href={`#report-sec-${sec.key}`}
                    onClick={(e) => {
                      e.preventDefault();
                      document
                        .getElementById(`report-sec-${sec.key}`)
                        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                    style={{
                      flex: 1,
                      color: sec.enabled ? '#0F172A' : '#94A3B8',
                      textDecoration: 'none',
                      fontSize: 12.5,
                      fontWeight: sec.requires_human_review ? 700 : 500,
                    }}
                  >
                    {isZh ? sec.title : sec.en_title}
                    {sec.requires_human_review && (
                      <WarningOutlined style={{ color: '#D97706', marginLeft: 5 }} />
                    )}
                  </a>
                  {canEdit && (
                    <Switch
                      size="small"
                      checked={sec.enabled}
                      onChange={(checked) => updateSection(sec.key, { enabled: checked })}
                    />
                  )}
                </div>
              ))}
            </div>
          ) : (
            <Alert
              type="info"
              showIcon
              message="当前正在编辑配套函件/快报"
              description="右侧 A4 纸张中的正文、日期与签字医师信息可直接修改，导出 .docx 时将自动附带对应统计表与医院信头。"
            />
          )}

          {/* 已归档版本记录 */}
          <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid #E2E8F0' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 8,
              }}
            >
              <strong style={{ fontSize: 12.5, color: '#334155' }}>
                已归档项目资料（{workspace.archived_documents.length}）
              </strong>
              {onJumpToDocs && (
                <Button size="small" type="link" style={{ padding: 0 }} onClick={onJumpToDocs}>
                  去资料页
                </Button>
              )}
            </div>
            {workspace.archived_documents.length === 0 ? (
              <div style={{ fontSize: 12, color: '#94A3B8' }}>
                尚未归档，可点击上方「归档至项目资料」生成正式版本。
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {workspace.archived_documents.slice(0, 6).map((d) => (
                  <div
                    key={d.id}
                    style={{
                      fontSize: 12,
                      padding: '6px 8px',
                      background: '#F8FAFC',
                      border: '1px solid #E2E8F0',
                      borderRadius: 6,
                    }}
                  >
                    <div style={{ fontWeight: 600, color: '#0F172A' }}>{d.title}</div>
                    <div className="tabular-nums" style={{ color: '#64748B', marginTop: 2 }}>
                      {d.version} · {(d.created_at || '').slice(0, 10)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>

        {/* 中间仿真 A4 纸张所见即所得编辑画布 */}
        <div className="word-canvas">
          <div className="word-a4-sheet">
            {/* 仿真页眉 */}
            <div className="word-a4-header tabular-nums">
              <span>{project.project_code || `PRJ-${project.id}`}</span>
              <span>
                {reportNumber} · v{workspace.version || 1} ·{' '}
                {workspace.review_status === '已通过' ? 'APPROVED' : `DRAFT (${workspace.review_status})`}
              </span>
            </div>

            {deliverable === 'main_report' ? (
              <>
                {/* 封面标题与元数据 */}
                <div className="word-a4-cover">
                  <Input
                    disabled={!canEdit}
                    bordered={false}
                    className="word-a4-title-input"
                    value={title}
                    onChange={(e) => {
                      setTitle(e.target.value);
                      setDirty(true);
                    }}
                  />
                  <div className="word-a4-subtitle">
                    {isZh ? '临床研究报告（所见即所得草稿）' : 'CLINICAL STUDY REPORT (WYSIWYG DRAFT)'}
                  </div>

                  <table className="word-meta-table">
                    <tbody>
                      <tr>
                        <th>项目编号 / Site Code</th>
                        <td className="tabular-nums">{project.project_code || `PRJ-${project.id}`}</td>
                        <th>报告编号 / Report No.</th>
                        <td>
                          <Input
                            size="small"
                            disabled={!canEdit}
                            bordered={false}
                            value={reportNumber}
                            onChange={(e) => {
                              setReportNumber(e.target.value);
                              setDirty(true);
                            }}
                          />
                        </td>
                      </tr>
                      <tr>
                        <th>申办方 / Sponsor</th>
                        <td>{project.sponsor || '—'}</td>
                        <th>审核状态 / Review</th>
                        <td>
                          <StatusPill label={revMeta.label} tone={revMeta.tone} dot />
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* 动态章节与内嵌三线表 */}
                {sections
                  .filter((s) => s.enabled)
                  .map((sec) => (
                    <div
                      key={sec.key}
                      id={`report-sec-${sec.key}`}
                      className="word-section-block"
                    >
                      <div className="word-section-heading">
                        <span>{isZh ? sec.title : sec.en_title}</span>
                        {sec.requires_human_review && (
                          <Tag color="gold" style={{ marginInlineStart: 8, fontSize: 11 }}>
                            须人工核对定稿
                          </Tag>
                        )}
                      </div>

                      <Input.TextArea
                        autoSize={{ minRows: 2, maxRows: 18 }}
                        disabled={!canEdit}
                        className="word-inline-prose"
                        value={sec.content}
                        onChange={(e) =>
                          updateSection(sec.key, { content: e.target.value })
                        }
                      />

                      {sec.table_key && embedded[sec.table_key] && (
                        <PublicationTableView
                          table={embedded[sec.table_key]}
                          isZh={isZh}
                        />
                      )}
                      {sec.secondary_table_key && embedded[sec.secondary_table_key] && (
                        <PublicationTableView
                          table={embedded[sec.secondary_table_key]}
                          isZh={isZh}
                        />
                      )}
                    </div>
                  ))}

                {/* 签字确认块 */}
                <div className="word-signature-block">
                  <div className="word-section-heading">
                    {isZh ? '签字与主任审核确认' : 'Signatures & Approval'}
                  </div>
                  <table className="word-meta-table">
                    <tbody>
                      <tr>
                        <th>主要研究者 / 项目负责人</th>
                        <td>{project.owner_employee_id || '____________'}</td>
                        <th>日期</th>
                        <td>____________</td>
                      </tr>
                      <tr>
                        <th>部门 / 科室主任审核</th>
                        <td>{workspace.reviewed_by || '待审核签发'}</td>
                        <th>审核状态</th>
                        <td>{workspace.review_status}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </>
            ) : activeLetter ? (
              /* 医生函 / Topline A4 视图 */
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className="word-letterhead">
                  <div className="word-letterhead-org">SHANGHAI SKIN DISEASE HOSPITAL</div>
                  <div className="word-letterhead-dept">
                    Department of Skin &amp; Cosmetic Clinical Research
                  </div>
                  <div className="word-letterhead-title">{activeLetter.title}</div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 12.5, color: '#475569' }}>Date:</span>
                  <Input
                    size="small"
                    disabled={!canEdit}
                    style={{ width: 130 }}
                    value={activeLetter.date}
                    onChange={(e) => updateLetter(deliverable, { date: e.target.value })}
                  />
                </div>

                <Input.TextArea
                  autoSize={{ minRows: 8, maxRows: 24 }}
                  disabled={!canEdit}
                  className="word-inline-prose"
                  value={activeLetter.body}
                  onChange={(e) => updateLetter(deliverable, { body: e.target.value })}
                />

                {deliverable === 'derm_letter' && embedded.dermal_tolerance && (
                  <PublicationTableView table={embedded.dermal_tolerance} isZh={isZh} />
                )}
                {deliverable === 'ocular_letter' && (
                  <>
                    {embedded.ocular_tolerance && (
                      <PublicationTableView table={embedded.ocular_tolerance} isZh={isZh} />
                    )}
                    {embedded.ocular_va && (
                      <PublicationTableView table={embedded.ocular_va} isZh={isZh} />
                    )}
                  </>
                )}
                {deliverable === 'topline' && (
                  <>
                    {embedded.demographics && (
                      <PublicationTableView table={embedded.demographics} isZh={isZh} />
                    )}
                    {embedded.simple_efficacy ? (
                      <PublicationTableView table={embedded.simple_efficacy} isZh={isZh} />
                    ) : embedded.dermal_tolerance ? (
                      <PublicationTableView table={embedded.dermal_tolerance} isZh={isZh} />
                    ) : null}
                  </>
                )}

                <div className="word-signature-block">
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <div>
                      <div style={{ fontSize: 12, color: '#64748B', marginBottom: 4 }}>
                        签字人姓名 / Signer Name
                      </div>
                      <Input
                        disabled={!canEdit}
                        value={activeLetter.signer_name}
                        onChange={(e) =>
                          updateLetter(deliverable, { signer_name: e.target.value })
                        }
                      />
                    </div>
                    <div>
                      <div style={{ fontSize: 12, color: '#64748B', marginBottom: 4 }}>
                        职务 / Title
                      </div>
                      <Input
                        disabled={!canEdit}
                        value={activeLetter.signer_title}
                        onChange={(e) =>
                          updateLetter(deliverable, { signer_title: e.target.value })
                        }
                      />
                    </div>
                  </div>
                </div>
              </div>
            ) : null}

            {/* 仿真页脚 */}
            <div className="word-a4-footer">
              Shanghai Skin Disease Hospital · Clinical Research Unit · 所见即所得预览（与导出的 Word .docx 保持结构一致）
            </div>
          </div>
        </div>
      </div>

      {/* 归档至项目资料弹窗 */}
      <Modal
        title={
          <Space>
            <DownloadOutlined style={{ color: '#0D5C75' }} />
            <span>归档当前交付物至项目资料</span>
          </Space>
        }
        open={archiveOpen}
        onCancel={() => setArchiveOpen(false)}
        onOk={() => void handleArchive()}
        confirmLoading={archiving}
        okText="生成 .docx 并归档"
        cancelText="取消"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, paddingTop: 8 }}>
          <Alert
            type="info"
            showIcon
            message={`将把当前选中的「${
              deliverableOptions.find((o) => o.value === deliverable)?.label || deliverable
            }」渲染为 Word .docx 并写入本项目「项目资料」列表。`}
          />
          <div>
            <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 4 }}>版本号：</div>
            <Input
              value={archiveVersion}
              onChange={(e) => setArchiveVersion(e.target.value)}
              placeholder="如 V1.0 / V1.1"
            />
          </div>
          <div>
            <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 4 }}>归档说明（可选）：</div>
            <Input.TextArea
              rows={3}
              value={archiveSummary}
              onChange={(e) => setArchiveSummary(e.target.value)}
              placeholder="例如：主任已审阅通过，准备发申办方审核"
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}
