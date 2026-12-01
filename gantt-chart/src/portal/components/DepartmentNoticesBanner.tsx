import {
  ArrowRightOutlined,
  CloudUploadOutlined,
  DownloadOutlined,
  EyeOutlined,
  FilePdfOutlined,
  LockOutlined,
  NotificationOutlined,
  PlusOutlined,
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
  Radio,
  Segmented,
  Select,
  Skeleton,
  Space,
  Tag,
  Upload,
  message,
} from 'antd';
import type { UploadFile } from 'antd/es/upload/interface';
import dayjs from 'dayjs';
import { useEffect, useMemo, useState } from 'react';
import {
  downloadDocument,
  fetchDocumentBlobUrl,
  getDocumentPreview,
  uploadDocument,
} from '../api/subiClient';
import type { DocumentItem, DocumentPreview } from '../api/types';
import { useAuthStore } from '../store/authStore';
import {
  NOTICE_TOPIC_META,
  classifyDepartmentNoticeTopics,
  selectDepartmentNotices,
  type DepartmentNoticeTopic,
} from '../utils/departmentNoticeHelpers';
import { StatusPill } from './StatusPill';

const PRESET_NOTICE_TAGS = [
  '项目要求',
  '检测要求',
  '申办方要求',
  '质控规范',
  '报告要求',
];

export function DepartmentNoticesBanner({
  generalDocs,
  loading,
  onRefresh,
  onGoDocuments,
}: {
  generalDocs: DocumentItem[];
  loading: boolean;
  onRefresh: () => void;
  onGoDocuments: () => void;
}) {
  const { subiToken, permissions } = useAuthStore();
  const canPublish = Boolean(permissions?.has_full_business_access);

  const [topicFilter, setTopicFilter] = useState<DepartmentNoticeTopic>('all');
  const [expanded, setExpanded] = useState(false);

  // Preview drawer state
  const [activeDoc, setActiveDoc] = useState<DocumentItem | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [preview, setPreview] = useState<DocumentPreview | null>(null);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);

  // Publish drawer state
  const [publishOpen, setPublishOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const [publishForm] = Form.useForm();

  useEffect(() => {
    return () => {
      if (pdfBlobUrl) URL.revokeObjectURL(pdfBlobUrl);
    };
  }, [pdfBlobUrl]);

  const allNotices = useMemo(
    () => selectDepartmentNotices(generalDocs),
    [generalDocs]
  );

  const topicCounts = useMemo(() => {
    const counts: Record<DepartmentNoticeTopic, number> = {
      all: allNotices.length,
      project: 0,
      testing: 0,
      sponsor: 0,
      general: 0,
    };
    for (const doc of allNotices) {
      for (const t of classifyDepartmentNoticeTopics(doc)) {
        counts[t] += 1;
      }
    }
    return counts;
  }, [allNotices]);

  const visibleNotices = useMemo(() => {
    const filtered =
      topicFilter === 'all'
        ? allNotices
        : allNotices.filter((doc) =>
            classifyDepartmentNoticeTopics(doc).includes(topicFilter)
          );
    return expanded ? filtered : filtered.slice(0, 6);
  }, [allNotices, topicFilter, expanded]);

  const totalFilteredCount = useMemo(() => {
    if (topicFilter === 'all') return allNotices.length;
    return allNotices.filter((doc) =>
      classifyDepartmentNoticeTopics(doc).includes(topicFilter)
    ).length;
  }, [allNotices, topicFilter]);

  const openNoticePreview = async (doc: DocumentItem) => {
    if (!subiToken) return;
    setActiveDoc(doc);
    setPreviewLoading(true);
    setPreview(null);
    if (pdfBlobUrl) {
      URL.revokeObjectURL(pdfBlobUrl);
      setPdfBlobUrl(null);
    }
    try {
      const prev = await getDocumentPreview(subiToken, doc.id);
      setPreview(prev);
      if (prev.preview_kind === 'pdf') {
        const url = await fetchDocumentBlobUrl(subiToken, doc.id).catch(() => null);
        if (url) setPdfBlobUrl(url);
      }
    } catch {
      /* fallback to summary view */
    } finally {
      setPreviewLoading(false);
    }
  };

  const handlePublishSubmit = async () => {
    if (!subiToken) return;
    const values = await publishForm.validateFields();
    const title = String(values.title || '').trim();
    const summary = String(values.summary || '').trim();
    const tagsArr: string[] = Array.isArray(values.tags) ? values.tags : [];
    const rawFile = fileList[0]?.originFileObj;

    // 若未上传附件，自动将通告正文打包为 UTF-8 文本附件留存归档
    const effectiveFile: File =
      rawFile ||
      new File(
        [
          `${title}\n发布日期：${
            values.effective_date
              ? dayjs(values.effective_date).format('YYYY-MM-DD')
              : dayjs().format('YYYY-MM-DD')
          }\n分类标签：${tagsArr.join('、') || '部门通告'}\n\n${summary || title}\n`,
        ],
        `${title.replace(/[\\/:*?"<>|]/g, '_').slice(0, 50) || 'notice'}.txt`,
        { type: 'text/plain;charset=utf-8' }
      );

    const fd = new FormData();
    fd.append('title', title);
    fd.append('category', '部门内部要求');
    fd.append('document_type', 'Internal Requirement');
    fd.append('version', String(values.version || 'V1.0').trim() || 'V1.0');
    fd.append(
      'effective_date',
      values.effective_date
        ? dayjs(values.effective_date).format('YYYY-MM-DD')
        : dayjs().format('YYYY-MM-DD')
    );
    fd.append('status', '现行');
    fd.append('tags', tagsArr.join(','));
    fd.append('summary', summary);
    fd.append('audience_scope', values.audience_scope || 'all_staff');
    fd.append('file', effectiveFile);

    setPublishing(true);
    try {
      await uploadDocument(subiToken, fd);
      message.success('部门通告已发布并在首页置顶展示');
      setPublishOpen(false);
      publishForm.resetFields();
      setFileList([]);
      onRefresh();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '发布部门通告失败');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <>
      <section className="dept-notice-spotlight" aria-label="部门最新通告">
        <div className="dept-notice-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <span className="dept-notice-icon">
              <NotificationOutlined />
            </span>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <h2 className="dept-notice-title">部门最新通告</h2>
                <StatusPill
                  label={`${allNotices.length} 条现行`}
                  tone={allNotices.length > 0 ? 'blue' : 'gray'}
                  dot={allNotices.length > 0}
                />
              </div>
              <div className="dept-notice-subtitle">
                集中置顶展示部门发布的项目规范、检测要求、申办方最新标准与内部通告，点击任意条目可直接在线阅读
              </div>
            </div>
          </div>

          <Space wrap size={8}>
            {canPublish && (
              <Button
                type="primary"
                size="small"
                icon={<PlusOutlined />}
                onClick={() => {
                  publishForm.setFieldsValue({
                    tags: ['项目要求'],
                    audience_scope: 'all_staff',
                    version: 'V1.0',
                    effective_date: dayjs(),
                  });
                  setFileList([]);
                  setPublishOpen(true);
                }}
              >
                发布部门通告
              </Button>
            )}
            <Button
              size="small"
              onClick={onGoDocuments}
              icon={<ArrowRightOutlined />}
              iconPosition="end"
            >
              部门要求资料库
            </Button>
          </Space>
        </div>

        <div className="dept-notice-filter-bar">
          <Segmented
            size="small"
            value={topicFilter}
            onChange={(v) => {
              setTopicFilter(v as DepartmentNoticeTopic);
              setExpanded(false);
            }}
            options={[
              { label: `全部 (${topicCounts.all})`, value: 'all' },
              { label: `项目要求 (${topicCounts.project})`, value: 'project' },
              { label: `检测要求 (${topicCounts.testing})`, value: 'testing' },
              { label: `申办方要求 (${topicCounts.sponsor})`, value: 'sponsor' },
              ...(topicCounts.general > 0
                ? [{ label: `综合通告 (${topicCounts.general})`, value: 'general' }]
                : []),
            ]}
          />
          {totalFilteredCount > 6 && (
            <Button
              type="link"
              size="small"
              style={{ padding: 0 }}
              onClick={() => setExpanded((prev) => !prev)}
            >
              {expanded ? '收起至前 6 条' : `展开全部 ${totalFilteredCount} 条`}
            </Button>
          )}
        </div>

        {loading && allNotices.length === 0 ? (
          <div style={{ padding: '12px 18px 18px' }}>
            <Skeleton active paragraph={{ rows: 2 }} />
          </div>
        ) : visibleNotices.length === 0 ? (
          <div style={{ padding: '18px 20px' }}>
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={
                allNotices.length === 0
                  ? '暂未发布部门通告（主任可点击右上角「发布部门通告」，或在通用资料库上传「部门内部要求」类文件）'
                  : '当前分类下暂无通告'
              }
            />
          </div>
        ) : (
          <div className="dept-notice-grid">
            {visibleNotices.map((doc) => {
              const topics = classifyDepartmentNoticeTopics(doc);
              const dateText = (
                doc.effective_date ||
                doc.updated_at ||
                doc.created_at ||
                ''
              ).slice(0, 10);
              const leadsOnly = doc.audience_scope === 'project_leads_only';

              return (
                <div
                  key={doc.id}
                  className="dept-notice-card"
                  onClick={() => void openNoticePreview(doc)}
                >
                  <div className="dept-notice-card-top">
                    <Space size={4} wrap>
                      {topics.slice(0, 2).map((t) => (
                        <Tag
                          key={t}
                          color={NOTICE_TOPIC_META[t].tagColor}
                          style={{ marginInlineEnd: 0, fontSize: 11, fontWeight: 600 }}
                        >
                          {NOTICE_TOPIC_META[t].label}
                        </Tag>
                      ))}
                      {leadsOnly && (
                        <Tag
                          icon={<LockOutlined />}
                          color="purple"
                          style={{ marginInlineEnd: 0, fontSize: 11 }}
                        >
                          仅负责人
                        </Tag>
                      )}
                      {doc.version && (
                        <span className="dept-notice-ver tabular-nums">{doc.version}</span>
                      )}
                    </Space>
                    <span className="dept-notice-date tabular-nums">{dateText || '—'}</span>
                  </div>

                  <div className="dept-notice-card-title">{doc.title}</div>

                  {doc.summary ? (
                    <div className="dept-notice-card-summary">{doc.summary}</div>
                  ) : (
                    <div className="dept-notice-card-summary muted">
                      附件：{doc.file_name || '点击查看通告详情'}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 在线预览抽屉 */}
      <Drawer
        title={activeDoc?.title || '部门通告详情'}
        width={680}
        open={Boolean(activeDoc)}
        onClose={() => setActiveDoc(null)}
        extra={
          activeDoc && subiToken ? (
            <Button
              type="primary"
              size="small"
              icon={<DownloadOutlined />}
              onClick={() =>
                void downloadDocument(
                  subiToken,
                  activeDoc.id,
                  activeDoc.file_name || activeDoc.title
                ).catch((e) =>
                  message.error(e instanceof Error ? e.message : '下载失败')
                )
              }
            >
              下载原件
            </Button>
          ) : null
        }
      >
        {activeDoc && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <Descriptions bordered size="small" column={2}>
              <Descriptions.Item label="资料分类">{activeDoc.category}</Descriptions.Item>
              <Descriptions.Item label="版本号">{activeDoc.version || 'V1.0'}</Descriptions.Item>
              <Descriptions.Item label="生效 / 更新日">
                <span className="tabular-nums">
                  {(activeDoc.effective_date || activeDoc.updated_at || '').slice(0, 10) || '—'}
                </span>
              </Descriptions.Item>
              <Descriptions.Item label="可见范围">
                {activeDoc.audience_scope === 'project_leads_only'
                  ? '仅项目负责人及主任可见'
                  : '部门全员可见'}
              </Descriptions.Item>
              <Descriptions.Item label="标签" span={2}>
                {activeDoc.tags ? (
                  <Space size={4} wrap>
                    {activeDoc.tags
                      .split(/[,，]/)
                      .map((t) => t.trim())
                      .filter(Boolean)
                      .map((t) => (
                        <Tag key={t} color="cyan">
                          {t}
                        </Tag>
                      ))}
                  </Space>
                ) : (
                  '—'
                )}
              </Descriptions.Item>
              {activeDoc.summary && (
                <Descriptions.Item label="通告要点" span={2}>
                  <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.65 }}>
                    {activeDoc.summary}
                  </div>
                </Descriptions.Item>
              )}
            </Descriptions>

            <div className="cr-section-box" style={{ padding: 14 }}>
              <div
                style={{
                  fontWeight: 700,
                  fontSize: 13.5,
                  color: '#0F172A',
                  marginBottom: 10,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                {preview?.preview_kind === 'pdf' ? <FilePdfOutlined /> : <EyeOutlined />}
                <span>附件正文预览（{activeDoc.file_name}）</span>
              </div>

              {previewLoading ? (
                <Skeleton active paragraph={{ rows: 5 }} />
              ) : preview?.preview_kind === 'pdf' && pdfBlobUrl ? (
                <iframe
                  title={activeDoc.title}
                  src={pdfBlobUrl}
                  style={{
                    width: '100%',
                    height: 460,
                    border: '1px solid #E2E8F0',
                    borderRadius: 8,
                  }}
                />
              ) : preview?.text_content || preview?.content ? (
                <pre
                  style={{
                    margin: 0,
                    whiteSpace: 'pre-wrap',
                    fontFamily: 'inherit',
                    fontSize: 13.5,
                    lineHeight: 1.7,
                    color: '#1E293B',
                    maxHeight: 420,
                    overflow: 'auto',
                  }}
                >
                  {preview.text_content || preview.content}
                </pre>
              ) : (
                <Alert
                  type="info"
                  showIcon
                  message={preview?.message || '当前附件格式暂不支持内嵌预览，请点击右上角「下载原件」查看。'}
                />
              )}
            </div>
          </div>
        )}
      </Drawer>

      {/* 快速发布部门通告抽屉（仅主任可见） */}
      <Drawer
        title="发布部门最新通告"
        width={520}
        open={publishOpen}
        onClose={() => setPublishOpen(false)}
        footer={
          <div style={{ textAlign: 'right' }}>
            <Space>
              <Button onClick={() => setPublishOpen(false)}>取消</Button>
              <Button
                type="primary"
                loading={publishing}
                onClick={() => void handlePublishSubmit()}
              >
                立即发布并置顶
              </Button>
            </Space>
          </div>
        }
      >
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message="通告将自动归档至「部门内部要求」并在首页醒目位置展示；可上传 PDF/Word 正式文件，或直接填写文字要点快速发布。"
        />
        <Form layout="vertical" form={publishForm}>
          <Form.Item
            name="title"
            label="通告标题"
            rules={[{ required: true, message: '请输入通告标题' }]}
          >
            <Input placeholder="例如：ELC 安全性项目最新眼科评估与脱敏数据交付要求" />
          </Form.Item>

          <Form.Item
            name="tags"
            label="涉及主题标签（决定首页分类筛选归属）"
            rules={[{ required: true, message: '请至少选择或输入 1 个主题标签' }]}
          >
            <Select
              mode="tags"
              placeholder="选择或输入标签（如：项目要求、检测要求、申办方要求）"
              options={PRESET_NOTICE_TAGS.map((t) => ({ label: t, value: t }))}
            />
          </Form.Item>

          <Form.Item name="audience_scope" label="可见范围">
            <Radio.Group>
              <Radio value="all_staff">部门全员可见</Radio>
              <Radio value="project_leads_only">仅项目负责人及主任可见</Radio>
            </Radio.Group>
          </Form.Item>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Form.Item name="version" label="版本号">
              <Input placeholder="V1.0" />
            </Form.Item>
            <Form.Item name="effective_date" label="生效日期">
              <DatePicker style={{ width: '100%' }} />
            </Form.Item>
          </div>

          <Form.Item
            name="summary"
            label="通告要点 / 要求正文"
            rules={[{ required: true, message: '请填写通告要点或正文内容' }]}
          >
            <Input.TextArea
              rows={5}
              placeholder="简要写明涉及的项目、检测操作或申办方具体要求，将直接摘要显示在首页卡片上…"
            />
          </Form.Item>

          <Form.Item label="附件（可选，支持 PDF / Word / Excel；不上传则自动以正文归档）">
            <Upload
              maxCount={1}
              beforeUpload={() => false}
              fileList={fileList}
              onChange={({ fileList: next }) => setFileList(next)}
            >
              <Button icon={<CloudUploadOutlined />}>选择附件文件</Button>
            </Upload>
          </Form.Item>
        </Form>
      </Drawer>
    </>
  );
}
