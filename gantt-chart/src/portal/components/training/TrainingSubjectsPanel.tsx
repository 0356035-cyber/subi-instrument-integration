import {
  BookOutlined,
  DeleteOutlined,
  EditOutlined,
  FolderOutlined,
  PlusOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Drawer,
  Form,
  Input,
  InputNumber,
  Popconfirm,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  message,
} from 'antd';
import { useMemo, useState } from 'react';
import {
  createSubjectCategory,
  createTrainingSubject,
  deleteSubjectCategory,
  deleteTrainingSubject,
  updateSubjectCategory,
  updateTrainingSubject,
} from '../../api/trainingClient';
import type { TrainingSubject, TrainingSubjectCategory } from '../../api/types';
import type { TrainingCapabilities } from '../../utils/trainingHelpers';
import { StatusPill } from '../StatusPill';

export function TrainingSubjectsPanel({
  trainingToken,
  categories,
  subjects,
  caps,
  onReloadSubjects,
}: {
  trainingToken: string;
  categories: TrainingSubjectCategory[];
  subjects: TrainingSubject[];
  caps: TrainingCapabilities;
  onReloadSubjects: () => void;
}) {
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | undefined>();
  const [search, setSearch] = useState('');

  const [catDrawerOpen, setCatDrawerOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<TrainingSubjectCategory | null>(null);
  const [catBusy, setCatBusy] = useState(false);
  const [catForm] = Form.useForm();

  const [subjDrawerOpen, setSubjDrawerOpen] = useState(false);
  const [editingSubj, setEditingSubj] = useState<TrainingSubject | null>(null);
  const [subjBusy, setSubjBusy] = useState(false);
  const [subjForm] = Form.useForm();

  const filteredSubjects = useMemo(() => {
    const kw = search.trim().toLowerCase();
    return subjects.filter((s) => {
      if (selectedCategoryId && s.category_id !== selectedCategoryId) return false;
      if (!kw) return true;
      return [s.name, s.code, s.category_name, s.description]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(kw);
    });
  }, [subjects, selectedCategoryId, search]);

  const openCatDrawer = (cat?: TrainingSubjectCategory) => {
    setEditingCat(cat ?? null);
    if (cat) {
      catForm.setFieldsValue({
        name: cat.name,
        sort_order: cat.sort_order,
        is_active: cat.is_active,
      });
    } else {
      catForm.resetFields();
      catForm.setFieldsValue({ sort_order: 0, is_active: true });
    }
    setCatDrawerOpen(true);
  };

  const handleSaveCategory = async () => {
    const v = await catForm.validateFields();
    setCatBusy(true);
    try {
      const payload = {
        name: v.name.trim(),
        sort_order: Number(v.sort_order ?? 0),
        is_active: Boolean(v.is_active),
      };
      if (editingCat) {
        await updateSubjectCategory(trainingToken, editingCat.id, payload);
        message.success('科目分类已更新');
      } else {
        await createSubjectCategory(trainingToken, payload);
        message.success('科目分类已新增');
      }
      setCatDrawerOpen(false);
      onReloadSubjects();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '保存分类失败');
    } finally {
      setCatBusy(false);
    }
  };

  const handleDeleteCategory = async (categoryId: number) => {
    try {
      await deleteSubjectCategory(trainingToken, categoryId);
      message.success('分类已删除');
      if (selectedCategoryId === categoryId) setSelectedCategoryId(undefined);
      onReloadSubjects();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '删除分类失败');
    }
  };

  const openSubjDrawer = (subj?: TrainingSubject) => {
    setEditingSubj(subj ?? null);
    if (subj) {
      subjForm.setFieldsValue({
        category_id: subj.category_id,
        code: subj.code || undefined,
        name: subj.name,
        description: subj.description || undefined,
        requires_assessment: subj.requires_assessment,
        is_active: subj.is_active,
        sort_order: subj.sort_order,
      });
    } else {
      subjForm.resetFields();
      subjForm.setFieldsValue({
        category_id: selectedCategoryId || categories.find((c) => c.is_active)?.id,
        requires_assessment: false,
        is_active: true,
        sort_order: 0,
      });
    }
    setSubjDrawerOpen(true);
  };

  const handleSaveSubject = async () => {
    const v = await subjForm.validateFields();
    setSubjBusy(true);
    try {
      const payload = {
        category_id: v.category_id,
        code: v.code?.trim() || null,
        name: v.name.trim(),
        description: v.description?.trim() || null,
        requires_assessment: Boolean(v.requires_assessment),
        is_active: Boolean(v.is_active),
        sort_order: Number(v.sort_order ?? 0),
      };
      if (editingSubj) {
        await updateTrainingSubject(trainingToken, editingSubj.id, payload);
        message.success('培训科目已更新');
      } else {
        await createTrainingSubject(trainingToken, payload);
        message.success('培训科目已新增');
      }
      setSubjDrawerOpen(false);
      onReloadSubjects();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '保存科目失败');
    } finally {
      setSubjBusy(false);
    }
  };

  const handleDeleteSubject = async (subjectId: number) => {
    try {
      await deleteTrainingSubject(trainingToken, subjectId);
      message.success('培训科目已删除');
      onReloadSubjects();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '删除科目失败');
    }
  };

  return (
    <div>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 14 }}
        message="非仪器通用培训科目目录（SOP / GCP 法规 / 安全规范 / 技能课程）"
        description="开启「需要考核」的科目可在考核管理中登记考核成绩；已有历史培训/考核记录的科目建议改为「停用」而非物理删除。"
      />

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(260px, 320px) 1fr',
          gap: 16,
          alignItems: 'start',
        }}
      >
        {/* Left: Categories */}
        <div
          style={{
            background: '#FAFBFD',
            border: '1px solid #E2E8F0',
            borderRadius: 12,
            padding: 14,
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 10,
            }}
          >
            <span style={{ fontWeight: 650, color: '#0F172A' }}>
              <FolderOutlined /> 科目分类 ({categories.length})
            </span>
            {caps.canManageSubjects && (
              <Button
                size="small"
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => openCatDrawer()}
              >
                新建分类
              </Button>
            )}
          </div>

          <div
            onClick={() => setSelectedCategoryId(undefined)}
            style={{
              padding: '8px 10px',
              borderRadius: 8,
              cursor: 'pointer',
              marginBottom: 6,
              background: !selectedCategoryId ? '#E0F2FE' : 'transparent',
              color: !selectedCategoryId ? '#0369A1' : '#334155',
              fontWeight: !selectedCategoryId ? 600 : 400,
              display: 'flex',
              justifyContent: 'space-between',
            }}
          >
            <span>全部分类</span>
            <span>{subjects.length}</span>
          </div>

          {categories.map((cat) => {
            const active = selectedCategoryId === cat.id;
            const count =
              cat.subject_count ??
              subjects.filter((s) => s.category_id === cat.id).length;
            return (
              <div
                key={cat.id}
                onClick={() => setSelectedCategoryId(cat.id)}
                style={{
                  padding: '8px 10px',
                  borderRadius: 8,
                  cursor: 'pointer',
                  marginBottom: 4,
                  background: active ? '#E0F2FE' : '#FFFFFF',
                  border: active ? '1px solid #7DD3FC' : '1px solid #EEF2F6',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontWeight: active ? 600 : 500,
                      color: cat.is_active ? '#0F172A' : '#94A3B8',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {cat.name}
                    {!cat.is_active && (
                      <Tag style={{ marginLeft: 6 }} color="default">
                        停用
                      </Tag>
                    )}
                  </div>
                </div>
                <Space size={2} onClick={(e) => e.stopPropagation()}>
                  <Tag>{count}</Tag>
                  {caps.canManageSubjects && (
                    <>
                      <Button
                        type="text"
                        size="small"
                        icon={<EditOutlined />}
                        onClick={() => openCatDrawer(cat)}
                      />
                      <Popconfirm
                        title={`删除分类「${cat.name}」？`}
                        onConfirm={() => void handleDeleteCategory(cat.id)}
                      >
                        <Button type="text" size="small" danger icon={<DeleteOutlined />} />
                      </Popconfirm>
                    </>
                  )}
                </Space>
              </div>
            );
          })}
        </div>

        {/* Right: Subjects Table */}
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
            <Input
              allowClear
              prefix={<SearchOutlined style={{ color: '#94A3B8' }} />}
              placeholder="搜索科目名称、编码、说明..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ width: 280 }}
            />
            {caps.canManageSubjects && (
              <Button
                type="primary"
                icon={<PlusOutlined />}
                disabled={categories.length === 0}
                onClick={() => openSubjDrawer()}
              >
                新增培训科目
              </Button>
            )}
          </div>

          <Table
            rowKey="id"
            size="middle"
            dataSource={filteredSubjects}
            pagination={{ pageSize: 12, showTotal: (t) => `共 ${t} 项科目` }}
            columns={[
              {
                title: '编码',
                dataIndex: 'code',
                width: 110,
                render: (v: string) => (
                  <span className="tabular-nums" style={{ color: '#0D5C75', fontWeight: 600 }}>
                    {v || '—'}
                  </span>
                ),
              },
              {
                title: '科目名称',
                dataIndex: 'name',
                render: (v: string, r) => (
                  <div>
                    <BookOutlined style={{ color: '#0284C7', marginRight: 6 }} />
                    <strong>{v}</strong>
                    {r.description && (
                      <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>
                        {r.description}
                      </div>
                    )}
                  </div>
                ),
              },
              {
                title: '所属分类',
                dataIndex: 'category_name',
                width: 130,
                render: (v: string, r) =>
                  v || categories.find((c) => c.id === r.category_id)?.name || '—',
              },
              {
                title: '需考核',
                dataIndex: 'requires_assessment',
                width: 90,
                render: (v: boolean) => (
                  <Tag color={v ? 'purple' : 'default'}>{v ? '需要考核' : '仅培训'}</Tag>
                ),
              },
              {
                title: '状态',
                dataIndex: 'is_active',
                width: 85,
                render: (v: boolean) => (
                  <StatusPill label={v ? '启用' : '停用'} tone={v ? 'green' : 'gray'} dot />
                ),
              },
              ...(caps.canManageSubjects
                ? [
                    {
                      title: '操作',
                      width: 120,
                      render: (_: unknown, r: TrainingSubject) => (
                        <Space size={2}>
                          <Button
                            type="link"
                            size="small"
                            icon={<EditOutlined />}
                            onClick={() => openSubjDrawer(r)}
                          >
                            编辑
                          </Button>
                          <Popconfirm
                            title={`删除科目「${r.name}」？`}
                            onConfirm={() => void handleDeleteSubject(r.id)}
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
      </div>

      {/* Category Drawer */}
      <Drawer
        title={editingCat ? `编辑科目分类 · ${editingCat.name}` : '新增科目分类'}
        open={catDrawerOpen}
        onClose={() => setCatDrawerOpen(false)}
        width={400}
        extra={
          <Button type="primary" loading={catBusy} onClick={() => void handleSaveCategory()}>
            保存
          </Button>
        }
      >
        <Form form={catForm} layout="vertical">
          <Form.Item name="name" label="分类名称" rules={[{ required: true, message: '请输入名称' }]}>
            <Input placeholder="如：SOP 规程 / GCP 与伦理 / 实验室安全" />
          </Form.Item>
          <Form.Item name="sort_order" label="排序值（越小越靠前）">
            <InputNumber style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="is_active" label="启用状态" valuePropName="checked">
            <Switch checkedChildren="启用" unCheckedChildren="停用" />
          </Form.Item>
        </Form>
      </Drawer>

      {/* Subject Drawer */}
      <Drawer
        title={editingSubj ? `编辑培训科目 · ${editingSubj.name}` : '新增培训科目'}
        open={subjDrawerOpen}
        onClose={() => setSubjDrawerOpen(false)}
        width={460}
        extra={
          <Button type="primary" loading={subjBusy} onClick={() => void handleSaveSubject()}>
            保存
          </Button>
        }
      >
        <Form form={subjForm} layout="vertical">
          <Form.Item
            name="category_id"
            label="所属分类"
            rules={[{ required: true, message: '请选择分类' }]}
          >
            <Select
              options={categories.map((c) => ({
                label: c.is_active ? c.name : `${c.name}（已停用）`,
                value: c.id,
              }))}
            />
          </Form.Item>
          <Space style={{ display: 'flex' }} size={12}>
            <Form.Item name="code" label="科目编码（可选）" style={{ flex: 1 }}>
              <Input placeholder="如 SOP-001" />
            </Form.Item>
            <Form.Item name="sort_order" label="排序值" style={{ flex: 1 }}>
              <InputNumber style={{ width: '100%' }} />
            </Form.Item>
          </Space>
          <Form.Item name="name" label="科目名称" rules={[{ required: true, message: '请输入科目名称' }]}>
            <Input />
          </Form.Item>
          <Form.Item name="description" label="科目说明">
            <Input.TextArea rows={3} />
          </Form.Item>
          <Space size={24}>
            <Form.Item name="requires_assessment" label="是否需要考核" valuePropName="checked">
              <Switch checkedChildren="需要" unCheckedChildren="仅培训" />
            </Form.Item>
            <Form.Item name="is_active" label="启用状态" valuePropName="checked">
              <Switch checkedChildren="启用" unCheckedChildren="停用" />
            </Form.Item>
          </Space>
        </Form>
      </Drawer>
    </div>
  );
}
