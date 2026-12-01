import {
  CloudUploadOutlined,
  DownloadOutlined,
  EyeOutlined,
  FilePdfOutlined,
  FileTextOutlined,
  HistoryOutlined,
  ReloadOutlined,
  SearchOutlined,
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
  Table,
  Tag,
  Timeline,
  Upload,
  message,
} from 'antd';
import type { UploadFile } from 'antd/es/upload/interface';
import dayjs from 'dayjs';
import { useEffect, useMemo, useState } from 'react';
import {
  downloadDocument,
  fetchDocumentBlobUrl,
  getDocumentCatalog,
  getDocumentPreview,
  getDocumentVersions,
  uploadDocument,
} from '../api/subiClient';
import type {
  DocumentCatalog,
  DocumentItem,
  DocumentPreview,
} from '../api/types';
import { StatusPill } from '../components/StatusPill';
import { useAuthStore } from '../store/authStore';

export function DocumentsPage({
  generalDocs,
  loading,
  initialCategory,
  onRefresh,
}: {
  generalDocs: DocumentItem[];
  loading: boolean;
  initialCategory?: string;
  onRefresh: () => Promise<void>;
}) {
  const { subiToken, permissions } = useAuthStore();

  const [catalog, setCatalog] = useState<DocumentCatalog | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>(
    initialCategory || '全部'
  );
  const [statusFilter, setStatusFilter] = useState<'all' | '现行'>('现行');
  const [searchText, setSearchText] = useState('');

  useEffect(() => {
    if (initialCategory) {
      setCategoryFilter(initialCategory);
    }
  }, [initialCategory]);

  const [activeDoc, setActiveDoc] = useState<DocumentItem | null>(null);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [versions, setVersions] = useState<DocumentItem[]>([]);
  const [preview, setPreview] = useState<DocumentPreview | null>(null);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const [uploadForm] = Form.useForm();

  const canUpload = Boolean(
    permissions?.can_upload ||
      permissions?.has_full_business_access ||
      permissions?.is_project_lead
  );

  useEffect(() => {
    if (!subiToken) return;
    void getDocumentCatalog(subiToken).then(setCatalog).catch(() => null);
  }, [subiToken]);

  // 释放 PDF Blob URL 防止内存泄漏
  useEffect(() => {
    return () => {
      if (pdfBlobUrl) URL.revokeObjectURL(pdfBlobUrl);
    };
  }, [pdfBlobUrl]);

  const categories = useMemo(() => {
    const raw = (catalog?.categories || []).filter((c) => c !== '项目资料');
    const extras = Array.from(
      new Set(
        generalDocs
          .map((d) => d.category)
          .filter((c) => c && c !== '项目资料' && !raw.includes(c))
      )
    );
    return ['全部', ...raw, ...extras];
  }, [catalog, generalDocs]);

  const docTypeLabels = catalog?.document_type_labels || {};

  const filteredDocs = useMemo(() => {
    const kw = searchText.trim().toLowerCase();
    return generalDocs
      .filter((doc) => {
        if (categoryFilter !== '全部' && doc.category !== categoryFilter) {
          return false;
        }
        if (statusFilter === '现行' && doc.status && doc.status !== '现行') {
          return false;
        }
        if (!kw) return true;
        return [doc.title, doc.category, doc.document_type, doc.tags, doc.summary, doc.version]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(kw);
      })
      .sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''));
  }, [generalDocs, categoryFilter, statusFilter, searchText]);

  const openDocDrawer = async (doc: DocumentItem) => {
    if (!subiToken) return;
    setActiveDoc(doc);
    setDrawerLoading(true);
    setVersions([]);
    setPreview(null);
    if (pdfBlobUrl) {
      URL.revokeObjectURL(pdfBlobUrl);
      setPdfBlobUrl(null);
    }

    try {
      const [verRes, prevRes] = await Promise.allSettled([
        getDocumentVersions(subiToken, doc.id),
        getDocumentPreview(subiToken, doc.id),
      ]);
      if (verRes.status === 'fulfilled') setVersions(verRes.value);
      if (prevRes.status === 'fulfilled') {
        setPreview(prevRes.value);
        if (prevRes.value.preview_kind === 'pdf') {
          const url = await fetchDocumentBlobUrl(subiToken, doc.id).catch(() => null);
          if (url) setPdfBlobUrl(url);
        }
      }
    } finally {
      setDrawerLoading(false);
    }
  };

  const handleUploadSubmit = async () => {
    if (!subiToken) return;
    const values = await uploadForm.validateFields();
    const rawFile = fileList[0]?.originFileObj;
    if (!rawFile) {
      message.warning('请选择要上传的资料附件');
      return;
    }

    const fd = new FormData();
    fd.append('title', values.title.trim());
    fd.append('category', values.category);
    fd.append('document_type', values.document_type || 'Other');
    fd.append('version', values.version?.trim() || 'V1.0');
    fd.append(
      'effective_date',
      values.effective_date ? dayjs(values.effective_date).format('YYYY-MM-DD') : ''
    );
    const tagsValue = Array.isArray(values.tags)
      ? values.tags.map((t: unknown) => String(t).trim()).filter(Boolean).join(',')
      : String(values.tags || '').trim();
    fd.append('status', values.status || '现行');
    fd.append('tags', tagsValue);
    fd.append('summary', values.summary?.trim() || '');
    if (values.category === '部门内部要求') {
      fd.append('audience_scope', values.audience_scope || 'all_staff');
    }
    fd.append('file', rawFile);

    setUploading(true);
    try {
      await uploadDocument(subiToken, fd);
      message.success('通用资料已上传');
      setUploadOpen(false);
      uploadForm.resetFields();
      setFileList([]);
      await onRefresh();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '上传失败');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div>
      <div className="page-hero">
        <div>
          <div className="page-eyebrow">SUB-I KNOWLEDGE REPOSITORY</div>
          <h1 className="page-title">通用资料库与版本管理</h1>
          <p className="page-subtitle">
            集中检索法规指南、伦理审查、模板下载、培训课件与部门内部要求，点击任意资料在线预览与追溯历史版本。
          </p>
        </div>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={() => void onRefresh()} loading={loading}>
            刷新
          </Button>
          {canUpload && (
            <Button
              type="primary"
              icon={<CloudUploadOutlined />}
              onClick={() => {
                uploadForm.setFieldsValue({
                  category:
                    categoryFilter !== '全部'
                      ? categoryFilter
                      : categories[1] || '法规与指南',
                  document_type: 'Other',
                  version: 'V1.0',
                  status: '现行',
                  audience_scope: 'all_staff',
                  tags: [],
                  effective_date: dayjs(),
                });
                setUploadOpen(true);
              }}
            >
              上传通用资料
            </Button>
          )}
        </Space>
      </div>

      {/* 分类胶囊筛选 + 搜索 */}
      <div className="cr-card" style={{ marginBottom: 18, padding: '14px 18px' }}>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            marginBottom: 12,
          }}
        >
          <Space size={[6, 8]} wrap>
            {categories.map((cat) => {
              const active = categoryFilter === cat;
              const cnt =
                cat === '全部'
                  ? generalDocs.length
                  : generalDocs.filter((d) => d.category === cat).length;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  style={{
                    padding: '5px 12px',
                    borderRadius: 999,
                    border: active ? '1px solid #0D5C75' : '1px solid #E2E8F0',
                    background: active ? '#EAF4F8' : '#FFFFFF',
                    color: active ? '#0D5C75' : '#475569',
                    fontWeight: active ? 650 : 500,
                    fontSize: 13,
                    cursor: 'pointer',
                    transition: 'all 0.14s ease',
                  }}
                >
                  {cat}{' '}
                  <span className="tabular-nums" style={{ opacity: 0.72, fontSize: 12 }}>
                    {cnt}
                  </span>
                </button>
              );
            })}
          </Space>
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <Input
            allowClear
            prefix={<SearchOutlined style={{ color: '#94A3B8' }} />}
            placeholder="搜索标题、标签、版本号、摘要..."
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            style={{ width: 320 }}
          />
          <Segmented
            value={statusFilter}
            onChange={(v) => setStatusFilter(v as 'all' | '现行')}
            options={[
              { label: '仅看现行', value: '现行' },
              { label: '全部状态', value: 'all' },
            ]}
          />
        </div>
      </div>

      {/* 资料列表 */}
      <div className="cr-card" style={{ padding: 0, overflow: 'hidden' }}>
        {loading && generalDocs.length === 0 ? (
          <div style={{ padding: 24 }}>
            <Skeleton active paragraph={{ rows: 6 }} />
          </div>
        ) : filteredDocs.length === 0 ? (
          <div style={{ padding: 36 }}>
            <Empty description="没有符合条件的通用资料" />
          </div>
        ) : (
          <Table
            rowKey="id"
            dataSource={filteredDocs}
            pagination={{ pageSize: 12, showTotal: (t) => `共 ${t} 份资料` }}
            onRow={(doc) => ({
              onClick: () => void openDocDrawer(doc),
              style: { cursor: 'pointer' },
            })}
            columns={[
              {
                title: '资料标题',
                dataIndex: 'title',
                render: (title: string, doc) => (
                  <div>
                    <div style={{ fontWeight: 650, color: '#0F172A' }}>{title}</div>
                    {doc.summary && (
                      <div
                        style={{
                          fontSize: 12,
                          color: '#64748B',
                          marginTop: 2,
                          maxWidth: 460,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {doc.summary}
                      </div>
                    )}
                  </div>
                ),
              },
              {
                title: '分类',
                dataIndex: 'category',
                width: 130,
                render: (cat: string) => <StatusPill label={cat || '未分类'} tone="blue" />,
              },
              {
                title: '文档类型',
                dataIndex: 'document_type',
                width: 130,
                render: (t: string) => (
                  <StatusPill label={docTypeLabels[t] || t || '其他'} tone="teal" />
                ),
              },
              {
                title: '版本 / 状态',
                width: 155,
                render: (_, doc) => (
                  <Space size={6}>
                    <StatusPill label={doc.version || 'V1.0'} tone="gray" />
                    <StatusPill
                      label={doc.status || '现行'}
                      tone={doc.status === '废止' ? 'red' : 'green'}
                      dot
                    />
                  </Space>
                ),
              },
              {
                title: '生效日期',
                dataIndex: 'effective_date',
                width: 115,
                render: (v: string) => (
                  <span className="tabular-nums" style={{ color: '#64748B' }}>
                    {v || '—'}
                  </span>
                ),
              },
              {
                title: '操作',
                width: 165,
                render: (_, doc) => (
                  <Space size={6} onClick={(e) => e.stopPropagation()}>
                    <Button
                      size="small"
                      icon={<EyeOutlined />}
                      onClick={() => void openDocDrawer(doc)}
                    >
                      详情
                    </Button>
                    <Button
                      size="small"
                      icon={<DownloadOutlined />}
                      onClick={async () => {
                        if (!subiToken) return;
                        try {
                          await downloadDocument(
                            subiToken,
                            doc.id,
                            doc.file_name || `${doc.title}`
                          );
                        } catch (err) {
                          message.error(err instanceof Error ? err.message : '下载失败');
                        }
                      }}
                    >
                      下载
                    </Button>
                  </Space>
                ),
              },
            ]}
          />
        )}
      </div>

      {/* 资料详情 + 受控在线预览 + 版本时间线抽屉 */}
      <Drawer
        title={activeDoc ? activeDoc.title : '资料详情'}
        open={activeDoc !== null}
        onClose={() => {
          setActiveDoc(null);
          if (pdfBlobUrl) {
            URL.revokeObjectURL(pdfBlobUrl);
            setPdfBlobUrl(null);
          }
        }}
        width={680}
        extra={
          activeDoc && (
            <Button
              type="primary"
              icon={<DownloadOutlined />}
              onClick={async () => {
                if (!subiToken) return;
                try {
                  await downloadDocument(
                    subiToken,
                    activeDoc.id,
                    activeDoc.file_name || activeDoc.title
                  );
                } catch (err) {
                  message.error(err instanceof Error ? err.message : '下载失败');
                }
              }}
            >
              下载原文件
            </Button>
          )
        }
      >
        {activeDoc && (
          <Space direction="vertical" size={18} style={{ width: '100%' }}>
            <Descriptions
              column={2}
              bordered
              size="small"
              labelStyle={{ background: '#F8FAFC', fontWeight: 600, width: 100 }}
            >
              <Descriptions.Item label="资料分类">
                <StatusPill label={activeDoc.category} tone="blue" />
              </Descriptions.Item>
              <Descriptions.Item label="版本与状态">
                <Space size={6}>
                  <StatusPill label={activeDoc.version || 'V1.0'} tone="gray" />
                  <StatusPill
                    label={activeDoc.status || '现行'}
                    tone={activeDoc.status === '废止' ? 'red' : 'green'}
                    dot
                  />
                </Space>
              </Descriptions.Item>
              <Descriptions.Item label="生效日期">
                <span className="tabular-nums">{activeDoc.effective_date || '—'}</span>
              </Descriptions.Item>
              <Descriptions.Item label="上传者">
                {activeDoc.uploader || '—'}
              </Descriptions.Item>
              <Descriptions.Item label="文件名" span={2}>
                {activeDoc.file_name || '—'}
              </Descriptions.Item>
              {activeDoc.tags && (
                <Descriptions.Item label="标签" span={2}>
                  <Space size={[6, 6]} wrap>
                    {activeDoc.tags
                      .split(',')
                      .map((t) => t.trim())
                      .filter(Boolean)
                      .map((tag) => (
                        <Tag key={tag} color="cyan">
                          {tag}
                        </Tag>
                      ))}
                  </Space>
                </Descriptions.Item>
              )}
              {activeDoc.summary && (
                <Descriptions.Item label="摘要说明" span={2}>
                  {activeDoc.summary}
                </Descriptions.Item>
              )}
            </Descriptions>

            {/* 受控在线预览 */}
            <div>
              <div
                style={{
                  fontWeight: 700,
                  fontSize: 14,
                  color: '#0F172A',
                  marginBottom: 8,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                {preview?.preview_kind === 'pdf' ? <FilePdfOutlined /> : <FileTextOutlined />}
                受控附件预览
              </div>
              {drawerLoading ? (
                <Skeleton active paragraph={{ rows: 5 }} />
              ) : preview?.preview_kind === 'pdf' && pdfBlobUrl ? (
                <iframe
                  title="PDF 预览"
                  src={pdfBlobUrl}
                  style={{
                    width: '100%',
                    height: 460,
                    border: '1px solid #E2E8F0',
                    borderRadius: 12,
                  }}
                />
              ) : preview?.preview_kind === 'text' ? (
                <div className="doc-preview-text">
                  {preview.text_content || preview.content || '（文档正文为空）'}
                </div>
              ) : (
                <Alert
                  type="info"
                  showIcon
                  message="当前格式暂不支持直接预览"
                  description={
                    preview?.message || '请点击右上角「下载原文件」使用本地应用打开查看。'
                  }
                />
              )}
            </div>

            {/* 版本时间线 */}
            <div>
              <div
                style={{
                  fontWeight: 700,
                  fontSize: 14,
                  color: '#0F172A',
                  marginBottom: 10,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <HistoryOutlined />
                版本组时间线（共 {Math.max(versions.length, 1)} 个版本）
              </div>
              {versions.length <= 1 ? (
                <div style={{ fontSize: 13, color: '#94A3B8' }}>暂无历史版本记录。</div>
              ) : (
                <Timeline
                  items={versions.map((ver) => {
                    const isCurrent = ver.id === activeDoc.id;
                    return {
                      color: isCurrent ? '#0D5C75' : '#CBD5E1',
                      children: (
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 10,
                            padding: '8px 12px',
                            borderRadius: 10,
                            background: isCurrent ? '#EAF4F8' : '#F8FAFC',
                            border: isCurrent
                              ? '1px solid #B9DCE8'
                              : '1px solid #EDF2F7',
                          }}
                        >
                          <div>
                            <Space size={6}>
                              <strong>{ver.version || 'V1.0'}</strong>
                              <StatusPill
                                label={ver.status || '现行'}
                                tone={ver.status === '废止' ? 'red' : 'green'}
                              />
                              {isCurrent && <Tag color="processing">当前查看</Tag>}
                            </Space>
                            <div
                              className="tabular-nums"
                              style={{ fontSize: 12, color: '#64748B', marginTop: 3 }}
                            >
                              生效日：{ver.effective_date || '—'} · 文件：{ver.file_name}
                            </div>
                          </div>
                          {!isCurrent && (
                            <Button
                              size="small"
                              onClick={() => void openDocDrawer(ver)}
                            >
                              切换查看
                            </Button>
                          )}
                        </div>
                      ),
                    };
                  })}
                />
              )}
            </div>
          </Space>
        )}
      </Drawer>

      {/* 上传通用资料抽屉 */}
      <Drawer
        title="上传通用资料"
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        width={520}
        extra={
          <Space>
            <Button onClick={() => setUploadOpen(false)}>取消</Button>
            <Button
              type="primary"
              loading={uploading}
              onClick={() => void handleUploadSubmit()}
            >
              确认上传
            </Button>
          </Space>
        }
      >
        <Form form={uploadForm} layout="vertical">
          <Form.Item
            name="title"
            label="资料标题"
            rules={[{ required: true, message: '请输入资料标题' }]}
          >
            <Input placeholder="如：化妆品功效宣称评价规范（2026）" />
          </Form.Item>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Form.Item
              name="category"
              label="资料分类"
              rules={[{ required: true, message: '请选择分类' }]}
            >
              <Select
                options={categories
                  .filter((c) => c !== '全部')
                  .map((c) => ({ label: c, value: c }))}
              />
            </Form.Item>
            <Form.Item name="document_type" label="文档类型">
              <Select
                options={(catalog?.document_types || ['Other']).map((t) => ({
                  label: docTypeLabels[t] || t,
                  value: t,
                }))}
              />
            </Form.Item>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Form.Item name="version" label="版本号">
              <Input placeholder="V1.0" />
            </Form.Item>
            <Form.Item name="effective_date" label="生效日期">
              <DatePicker style={{ width: '100%' }} />
            </Form.Item>
          </div>
          <Form.Item
            noStyle
            shouldUpdate={(prev, cur) => prev.category !== cur.category}
          >
            {({ getFieldValue }) =>
              getFieldValue('category') === '部门内部要求' ? (
                <>
                  <Alert
                    type="info"
                    showIcon
                    style={{ marginBottom: 14 }}
                    message="归类为「部门内部要求」且状态为现行时，将自动同步置顶至首页「部门最新通告」对应主题。"
                  />
                  <Form.Item name="audience_scope" label="可见范围">
                    <Radio.Group>
                      <Radio value="all_staff">部门全员可见</Radio>
                      <Radio value="project_leads_only">仅项目负责人及主任可见</Radio>
                    </Radio.Group>
                  </Form.Item>
                </>
              ) : null
            }
          </Form.Item>
          <Form.Item
            name="tags"
            label="标签（可选快捷主题标签，或自由输入）"
          >
            <Select
              mode="tags"
              tokenSeparators={[',', '，']}
              placeholder="如：项目要求、检测要求、申办方要求、SOP"
              options={[
                { label: '项目要求', value: '项目要求' },
                { label: '检测要求', value: '检测要求' },
                { label: '申办方要求', value: '申办方要求' },
                { label: '质控规范', value: '质控规范' },
                { label: '报告要求', value: '报告要求' },
              ]}
            />
          </Form.Item>
          <Form.Item name="summary" label="摘要说明">
            <Input.TextArea rows={3} placeholder="简要说明文档适用范围或修订要点" />
          </Form.Item>
          <Form.Item label="选择附件 *" required>
            <Upload
              beforeUpload={() => false}
              maxCount={1}
              fileList={fileList}
              onChange={({ fileList: next }) => setFileList(next)}
            >
              <Button icon={<CloudUploadOutlined />}>选择本地文件（PDF / Word / Excel）</Button>
            </Upload>
          </Form.Item>
        </Form>
      </Drawer>
    </div>
  );
}
