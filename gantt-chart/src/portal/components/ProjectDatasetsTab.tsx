import {
  CheckCircleOutlined,
  CloudUploadOutlined,
  DatabaseOutlined,
  DeleteOutlined,
  EyeOutlined,
  InboxOutlined,
  LinkOutlined,
  ReloadOutlined,
  SaveOutlined,
  SwapOutlined,
  TeamOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Collapse,
  Drawer,
  Empty,
  Form,
  Input,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Upload,
  message,
} from 'antd';
import type { UploadFile } from 'antd/es/upload/interface';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  deleteProjectDataset,
  previewProjectDataset,
  replaceProjectDatasetFile,
  updateAnalysisPopulation,
  updateProjectDataset,
  uploadProjectDataset,
} from '../api/subiClient';
import type {
  AnalysisPopulation,
  DatasetItem,
  DatasetMeta,
  DatasetPreview,
  DatasetProcessingSummary,
  ProjectItem,
} from '../api/types';
import {
  DATASET_TYPE_LABELS,
  classifyProjectDatasets,
  datasetTypeLabel,
  isInstrumentSourceArchive,
  parseSubjectIdList,
} from '../utils/projectAnalysisHelpers';
import { StatusPill } from './StatusPill';

export function ProjectDatasetsTab({
  token,
  project,
  datasets,
  datasetMeta,
  population,
  loading,
  canEdit,
  onDataChanged,
  onJumpToAnalysis,
}: {
  token: string;
  project: ProjectItem;
  datasets: DatasetItem[];
  datasetMeta: DatasetMeta | null;
  population: AnalysisPopulation | null;
  loading: boolean;
  canEdit: boolean;
  onDataChanged: () => Promise<void>;
  onJumpToAnalysis?: () => void;
}) {
  const grouped = useMemo(() => classifyProjectDatasets(datasets), [datasets]);

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selectedSheet, setSelectedSheet] = useState<string>('');
  const [preview, setPreview] = useState<DatasetPreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  // 列映射表单状态
  const [sampleCol, setSampleCol] = useState<string | undefined>();
  const [visitCol, setVisitCol] = useState<string | undefined>();
  const [varCols, setVarCols] = useState<string[]>([]);
  const [notesText, setNotesText] = useState('');
  const [savingMapping, setSavingMapping] = useState(false);

  // 分析人群人工排除
  const [excludedRaw, setExcludedRaw] = useState('');
  const [savingPop, setSavingPop] = useState(false);

  // 上传与替换抽屉
  const [uploadDrawerOpen, setUploadDrawerOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadFileList, setUploadFileList] = useState<UploadFile[]>([]);
  const [uploadForm] = Form.useForm();
  const [lastProcessing, setLastProcessing] = useState<DatasetProcessingSummary | null>(null);

  const [replaceFileList, setReplaceFileList] = useState<UploadFile[]>([]);
  const [replacingFile, setReplacingFile] = useState(false);

  useEffect(() => {
    setExcludedRaw((population?.excluded_subject_ids || []).join(', '));
  }, [project.id, population]);

  useEffect(() => {
    setLastProcessing(null);
    setPreview(null);
    setSelectedId(null);
  }, [project.id]);

  // 自动选中首个可用数据集
  useEffect(() => {
    if (datasets.length === 0) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !datasets.some((d) => d.id === selectedId)) {
      const preferred =
        grouped.analysisDatasets[0] ||
        grouped.otherDatasets[0] ||
        grouped.sourceArchives[0] ||
        datasets[0];
      setSelectedId(preferred.id);
    }
  }, [datasets, grouped, selectedId]);

  const selectedDataset = useMemo(
    () => datasets.find((d) => d.id === selectedId) || null,
    [datasets, selectedId]
  );

  const loadPreview = useCallback(
    async (ds: DatasetItem, sheetName: string) => {
      if (!sheetName) return;
      setPreviewLoading(true);
      try {
        const data = await previewProjectDataset(token, project.id, ds.id, sheetName);
        setPreview(data);
        const visitMap = ds.visit_mapping_json || {};
        const varMap = ds.variable_mapping_json || {};
        const suggested = data.suggested_mapping;
        setSampleCol(
          (visitMap.sample_id_column as string | undefined) ||
            suggested.sample_id_column ||
            undefined
        );
        setVisitCol(
          (visitMap.visit_column as string | undefined) ||
            suggested.visit_column ||
            undefined
        );
        const cols = data.columns || [];
        const existingVars = Array.isArray(varMap.variable_columns)
          ? varMap.variable_columns
          : [];
        const initialVars =
          existingVars.length > 0 ? existingVars : suggested.variable_columns || [];
        setVarCols(initialVars.filter((c) => cols.includes(c)));
      } catch (err) {
        message.error(err instanceof Error ? err.message : '加载工作表预览失败');
        setPreview(null);
      } finally {
        setPreviewLoading(false);
      }
    },
    [token, project.id]
  );

  // 切换选中数据集时初始化表单并自动加载预览
  useEffect(() => {
    if (!selectedDataset) {
      setPreview(null);
      setSelectedSheet('');
      return;
    }
    const sheets = selectedDataset.sheet_names || [];
    const defaultSheet =
      selectedDataset.sheet_name && sheets.includes(selectedDataset.sheet_name)
        ? selectedDataset.sheet_name
        : sheets[0] || '';
    setSelectedSheet(defaultSheet);
    setNotesText(selectedDataset.notes || '');
    setReplaceFileList([]);

    const cols = selectedDataset.detected_columns_json || [];
    const visitMap = selectedDataset.visit_mapping_json || {};
    const varMap = selectedDataset.variable_mapping_json || {};
    setSampleCol((visitMap.sample_id_column as string | undefined) || undefined);
    setVisitCol((visitMap.visit_column as string | undefined) || undefined);
    setVarCols(
      Array.isArray(varMap.variable_columns)
        ? varMap.variable_columns.filter((c) => cols.length === 0 || cols.includes(c))
        : []
    );

    if (defaultSheet && !isInstrumentSourceArchive(selectedDataset)) {
      void loadPreview(selectedDataset, defaultSheet);
    } else {
      setPreview(null);
    }
  }, [selectedDataset, loadPreview]);

  const handleSavePopulation = async () => {
    setSavingPop(true);
    try {
      const ids = parseSubjectIdList(excludedRaw);
      await updateAnalysisPopulation(token, project.id, ids);
      message.success('分析人群设置已保存，重新执行分析时将自动应用排除清单');
      await onDataChanged();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '保存分析人群失败');
    } finally {
      setSavingPop(false);
    }
  };

  const handleUploadSubmit = async () => {
    const values = await uploadForm.validateFields();
    const rawFile = uploadFileList[0]?.originFileObj;
    if (!rawFile) {
      message.warning('请选择要上传的 .xlsx 或受控仪器 .xml 文件');
      return;
    }
    setUploading(true);
    try {
      const res = await uploadProjectDataset(token, project.id, {
        name: String(values.name || '').trim(),
        datasetType: values.dataset_type || 'Raw Data',
        file: rawFile,
      });
      const summary = res.processing_summary || null;
      setLastProcessing(summary);
      message.success(summary?.message || `数据集「${res.name}」已上传`);
      setUploadDrawerOpen(false);
      uploadForm.resetFields();
      setUploadFileList([]);
      const preferredIds = [
        ...(summary?.updated_dataset_ids || []),
        ...(summary?.generated_dataset_ids || []),
      ];
      await onDataChanged();
      setSelectedId(preferredIds[0] || res.id);
    } catch (err) {
      message.error(err instanceof Error ? err.message : '上传数据集失败');
    } finally {
      setUploading(false);
    }
  };

  const handleReplaceFile = async () => {
    if (!selectedDataset) return;
    const rawFile = replaceFileList[0]?.originFileObj;
    if (!rawFile) {
      message.warning('请先选择用于替换的新数据文件');
      return;
    }
    setReplacingFile(true);
    try {
      const res = await replaceProjectDatasetFile(
        token,
        project.id,
        selectedDataset.id,
        rawFile
      );
      const summary = res.processing_summary || null;
      setLastProcessing(summary);
      message.success(summary?.message || '数据文件已替换');
      setReplaceFileList([]);
      const preferredIds = [
        ...(summary?.updated_dataset_ids || []),
        ...(summary?.generated_dataset_ids || []),
      ];
      await onDataChanged();
      if (preferredIds[0]) {
        setSelectedId(preferredIds[0]);
      }
    } catch (err) {
      message.error(err instanceof Error ? err.message : '替换文件失败');
    } finally {
      setReplacingFile(false);
    }
  };

  const handleSaveMapping = async (targetStatus: '草稿' | '已确认') => {
    if (!selectedDataset) return;
    const columns =
      preview?.columns || selectedDataset.detected_columns_json || [];
    setSavingMapping(true);
    try {
      await updateProjectDataset(token, project.id, selectedDataset.id, {
        sheet_name: selectedSheet || selectedDataset.sheet_name || undefined,
        visit_mapping_json: {
          sample_id_column: sampleCol || null,
          visit_column: visitCol || null,
        },
        variable_mapping_json: {
          variable_columns: varCols,
        },
        detected_columns_json: columns,
        status: targetStatus,
        notes: notesText,
      });
      message.success(
        targetStatus === '已确认'
          ? '列映射已确认，该数据集现可用于统计分析'
          : '列映射草稿已保存'
      );
      await onDataChanged();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '保存映射失败');
    } finally {
      setSavingMapping(false);
    }
  };

  const handleDeleteDataset = async (dsId: number) => {
    try {
      await deleteProjectDataset(token, project.id, dsId);
      message.success('数据集已删除');
      setSelectedId(null);
      setPreview(null);
      await onDataChanged();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '删除数据集失败');
    }
  };

  const renderDatasetRow = (ds: DatasetItem) => {
    const active = ds.id === selectedId;
    const isArchive = isInstrumentSourceArchive(ds);
    return (
      <div
        key={ds.id}
        className={`dataset-list-item${active ? ' active' : ''}`}
        onClick={() => setSelectedId(ds.id)}
      >
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontWeight: 650, color: '#0F172A', fontSize: 13.5 }}>
            {ds.name}
          </div>
          <div style={{ fontSize: 12, color: '#64748B', marginTop: 3 }}>
            {datasetTypeLabel(ds.dataset_type)} · {ds.original_filename}
            {ds.source_dataset_id ? ` · 来源 #${ds.source_dataset_id}` : ''}
          </div>
        </div>
        <Space size={6}>
          {isArchive ? (
            <StatusPill label="原始档案" tone="gray" />
          ) : (
            <StatusPill
              label={ds.status || '草稿'}
              tone={ds.status === '已确认' ? 'green' : 'amber'}
              dot
            />
          )}
        </Space>
      </div>
    );
  };

  const availableColumns =
    preview?.columns || selectedDataset?.detected_columns_json || [];
  const processingLog = (selectedDataset?.processing_log_json || {}) as Record<
    string,
    unknown
  >;
  const processingExceptions = Array.isArray(processingLog.exceptions)
    ? (processingLog.exceptions as Array<Record<string, unknown>>)
    : [];

  const effectiveCanEdit = canEdit && Boolean(selectedDataset?.can_edit ?? canEdit);
  const confirmedCount = datasets.filter((d) => d.status === '已确认').length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* 一、分析人群与上传工具条 */}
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
          <Space size={16} wrap className="tabular-nums">
            <span style={{ fontWeight: 700, color: '#0F172A' }}>
              <TeamOutlined style={{ color: '#0D5C75', marginRight: 6 }} />
              项目分析人群：
            </span>
            <span>
              正式试验编号{' '}
              <strong style={{ color: '#0D5C75' }}>
                {population?.candidate_count ?? 0}
              </strong>{' '}
              人
            </span>
            <span>
              人工排除{' '}
              <strong style={{ color: '#B45309' }}>
                {population?.excluded_subject_ids?.length ?? 0}
              </strong>{' '}
              人
            </span>
            <span>
              最终分析人群{' '}
              <strong style={{ color: '#0F766E' }}>
                {population?.final_count ?? 0}
              </strong>{' '}
              人
            </span>
            <span>
              已确认数据集{' '}
              <strong style={{ color: '#0F766E' }}>{confirmedCount}</strong> /{' '}
              {datasets.length} 个
            </span>
          </Space>

          <Space wrap>
            {onJumpToAnalysis && confirmedCount > 0 && (
              <Button onClick={onJumpToAnalysis}>前往统计分析 →</Button>
            )}
            {canEdit && (
              <Button
                type="primary"
                icon={<CloudUploadOutlined />}
                onClick={() => {
                  uploadForm.setFieldsValue({ dataset_type: 'Raw Data' });
                  setUploadDrawerOpen(true);
                }}
              >
                上传新数据集
              </Button>
            )}
          </Space>
        </div>

        {canEdit && (
          <div style={{ marginTop: 12, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <Input
              style={{ flex: '1 1 320px' }}
              value={excludedRaw}
              onChange={(e) => setExcludedRaw(e.target.value)}
              placeholder="人工排除研究号（逗号、空格或分号分隔，如：7, 12, 28；不删除原始数据）"
            />
            <Button
              icon={<SaveOutlined />}
              loading={savingPop}
              onClick={() => void handleSavePopulation()}
            >
              保存排除清单
            </Button>
          </div>
        )}
      </div>

      {/* 最近一次上传 / 自动整理反馈 */}
      {lastProcessing && (
        <Alert
          type={lastProcessing.exception_count > 0 ? 'warning' : 'success'}
          showIcon
          closable
          onClose={() => setLastProcessing(null)}
          message={lastProcessing.message}
          description={
            <Space wrap size={12} style={{ fontSize: 12.5 }}>
              {lastProcessing.template && <span>识别模板：{lastProcessing.template}</span>}
              {lastProcessing.exception_count > 0 && (
                <span>发现 {lastProcessing.exception_count} 项自动整理异常，请核对下方异常清单</span>
              )}
              {lastProcessing.replaced_existing && (
                <span>已原地刷新对应档案及派生分析数据集，无需删除重建</span>
              )}
            </Space>
          }
        />
      )}

      {/* 二、数据集列表与详情工作区 */}
      {datasets.length === 0 ? (
        <div className="cr-section-box">
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="该项目尚无数据集，负责人可上传 .xlsx 或受控仪器 .xml 开始受控整理与字段映射"
          />
        </div>
      ) : (
        <div className="dataset-split-layout">
          {/* 左侧：分类数据集列表 */}
          <div className="cr-section-box" style={{ padding: 14 }}>
            <div style={{ fontWeight: 700, color: '#0F172A', marginBottom: 10, fontSize: 14 }}>
              <DatabaseOutlined style={{ color: '#0D5C75', marginRight: 6 }} />
              分析数据集（{grouped.analysisDatasets.length}）
            </div>
            {grouped.analysisDatasets.length === 0 ? (
              <div style={{ fontSize: 12.5, color: '#94A3B8', marginBottom: 12 }}>
                暂无自动生成的分析数据集
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
                {grouped.analysisDatasets.map(renderDatasetRow)}
              </div>
            )}

            {(grouped.otherDatasets.length > 0 || grouped.sourceArchives.length > 0) && (
              <Collapse
                ghost
                size="small"
                defaultActiveKey={grouped.analysisDatasets.length === 0 ? ['other', 'archives'] : []}
                items={[
                  ...(grouped.otherDatasets.length > 0
                    ? [
                        {
                          key: 'other',
                          label: `其他数据集（${grouped.otherDatasets.length}）`,
                          children: (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                              {grouped.otherDatasets.map(renderDatasetRow)}
                            </div>
                          ),
                        },
                      ]
                    : []),
                  ...(grouped.sourceArchives.length > 0
                    ? [
                        {
                          key: 'archives',
                          label: `原始仪器档案（${grouped.sourceArchives.length} · 不参与统计）`,
                          children: (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                              {grouped.sourceArchives.map(renderDatasetRow)}
                            </div>
                          ),
                        },
                      ]
                    : []),
                ]}
              />
            )}
          </div>

          {/* 右侧：选中数据集详情、预览与列映射 */}
          <div className="cr-section-box" style={{ minWidth: 0 }}>
            {!selectedDataset ? (
              <Empty description="请在左侧选择一个数据集" />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className="cr-section-box-head" style={{ marginBottom: 0 }}>
                  <div>
                    <Space size={8} wrap>
                      <h3 className="cr-section-box-title">{selectedDataset.name}</h3>
                      {isInstrumentSourceArchive(selectedDataset) ? (
                        <StatusPill label="原始仪器档案 · 不参与统计" tone="gray" />
                      ) : (
                        <StatusPill
                          label={selectedDataset.status || '草稿'}
                          tone={selectedDataset.status === '已确认' ? 'green' : 'amber'}
                          dot
                        />
                      )}
                      <Tag>{datasetTypeLabel(selectedDataset.dataset_type)}</Tag>
                    </Space>
                    <div
                      className="tabular-nums"
                      style={{ fontSize: 12.5, color: '#64748B', marginTop: 6 }}
                    >
                      文件：{selectedDataset.original_filename} · 上传人：
                      {selectedDataset.uploaded_by} · 数据集 #{selectedDataset.id}
                      {selectedDataset.source_dataset_id && (
                        <>
                          {' '}
                          ·{' '}
                          <Button
                            size="small"
                            type="link"
                            icon={<LinkOutlined />}
                            style={{ padding: 0, height: 'auto' }}
                            onClick={() =>
                              setSelectedId(selectedDataset.source_dataset_id || null)
                            }
                          >
                            查看来源档案 #{selectedDataset.source_dataset_id}
                          </Button>
                        </>
                      )}
                    </div>
                  </div>

                  {effectiveCanEdit && (
                    <Popconfirm
                      title="确认删除该数据集？"
                      description="若该原始数据集已派生分析数据集，需先删除派生数据集。"
                      okText="确认删除"
                      cancelText="取消"
                      onConfirm={() => void handleDeleteDataset(selectedDataset.id)}
                    >
                      <Button danger size="small" icon={<DeleteOutlined />}>
                        删除数据集
                      </Button>
                    </Popconfirm>
                  )}
                </div>

                {/* 受控处理日志与异常 */}
                {Boolean(processingLog.template) && (
                  <Alert
                    type={processingExceptions.length > 0 ? 'warning' : 'info'}
                    showIcon
                    icon={
                      processingExceptions.length > 0 ? (
                        <WarningOutlined />
                      ) : (
                        <CheckCircleOutlined />
                      )
                    }
                    message={`受控整理模板：${String(processingLog.template)}（来源工作表：${String(
                      processingLog.source_sheet || '—'
                    )}；输入 ${String(processingLog.input_row_count ?? 0)} 行 → 输出 ${String(
                      processingLog.output_row_count ?? 0
                    )} 行）`}
                    description={
                      processingExceptions.length > 0 ? (
                        <Collapse
                          ghost
                          size="small"
                          style={{ marginTop: 6 }}
                          items={[
                            {
                              key: 'exc',
                              label: `查看自动整理异常明细（${processingExceptions.length} 项）`,
                              children: (
                                <Table
                                  size="small"
                                  rowKey={(_, idx) => String(idx)}
                                  pagination={{ pageSize: 6, hideOnSinglePage: true }}
                                  scroll={{ x: 'max-content' }}
                                  dataSource={processingExceptions}
                                  columns={Object.keys(processingExceptions[0] || {}).map(
                                    (k) => ({
                                      title: k,
                                      dataIndex: k,
                                      render: (v: unknown) =>
                                        v === null || v === undefined ? '—' : String(v),
                                    })
                                  )}
                                />
                              ),
                            },
                          ]}
                        />
                      ) : undefined
                    }
                  />
                )}

                {/* 原始档案说明或替换文件 */}
                {isInstrumentSourceArchive(selectedDataset) && (
                  <Alert
                    type="info"
                    showIcon
                    message="原始仪器档案仅用于保存来源与处理追溯，不直接参与统计分析；请在左侧「分析数据集」查看自动整理后的结果。"
                  />
                )}

                {effectiveCanEdit && !selectedDataset.source_dataset_id && (
                  <Collapse
                    size="small"
                    items={[
                      {
                        key: 'replace',
                        label: (
                          <span>
                            <SwapOutlined style={{ marginRight: 6 }} />
                            替换数据文件（原地刷新并保留已有分析引用）
                          </span>
                        ),
                        children: (
                          <Space wrap align="center">
                            <Upload
                              accept=".xlsx,.xml"
                              maxCount={1}
                              beforeUpload={() => false}
                              fileList={replaceFileList}
                              onChange={({ fileList }) => setReplaceFileList(fileList)}
                            >
                              <Button icon={<CloudUploadOutlined />}>选择新文件</Button>
                            </Upload>
                            <Button
                              type="primary"
                              loading={replacingFile}
                              disabled={replaceFileList.length === 0}
                              onClick={() => void handleReplaceFile()}
                            >
                              确认替换文件
                            </Button>
                          </Space>
                        ),
                      },
                    ]}
                  />
                )}

                {/* 工作表预览 */}
                {(selectedDataset.sheet_names || []).length > 0 && (
                  <div>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 10,
                        marginBottom: 10,
                      }}
                    >
                      <Space wrap>
                        <span style={{ fontWeight: 650, color: '#334155', fontSize: 13 }}>
                          工作表：
                        </span>
                        <Select
                          style={{ minWidth: 200 }}
                          value={selectedSheet}
                          onChange={(sheet) => {
                            setSelectedSheet(sheet);
                            void loadPreview(selectedDataset, sheet);
                          }}
                          options={(selectedDataset.sheet_names || []).map((s) => ({
                            label: s,
                            value: s,
                          }))}
                        />
                        <Button
                          icon={<EyeOutlined />}
                          loading={previewLoading}
                          onClick={() => void loadPreview(selectedDataset, selectedSheet)}
                        >
                          加载预览
                        </Button>
                      </Space>
                      {preview && (
                        <span className="tabular-nums" style={{ fontSize: 12.5, color: '#64748B' }}>
                          共约 {preview.row_count} 行 · {preview.columns.length} 列（展示前 20 行）
                        </span>
                      )}
                    </div>

                    {preview && preview.rows.length > 0 && (
                      <Table
                        size="small"
                        loading={previewLoading || loading}
                        rowKey={(_, idx) => String(idx)}
                        pagination={false}
                        scroll={{ x: 'max-content', y: 260 }}
                        dataSource={preview.rows}
                        columns={preview.columns.map((col) => ({
                          title: col,
                          dataIndex: col,
                          ellipsis: true,
                          width: 130,
                          render: (val: unknown) =>
                            val === null || val === undefined || val === ''
                              ? '—'
                              : String(val),
                        }))}
                      />
                    )}
                  </div>
                )}

                {/* 列映射确认（非原始仪器档案） */}
                {!isInstrumentSourceArchive(selectedDataset) && (
                  <div className="cr-subtle-panel">
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: 12,
                        flexWrap: 'wrap',
                        gap: 8,
                      }}
                    >
                      <span style={{ fontWeight: 700, color: '#0F172A', fontSize: 14 }}>
                        列映射与人工确认
                      </span>
                      {preview?.suggested_mapping && (
                        <span style={{ fontSize: 12, color: '#64748B' }}>
                          自动建议：样品={preview.suggested_mapping.sample_id_column || '—'} ·
                          访视={preview.suggested_mapping.visit_column || '—'} · 指标{' '}
                          {preview.suggested_mapping.variable_columns?.length || 0} 列
                        </span>
                      )}
                    </div>

                    {availableColumns.length === 0 ? (
                      <div style={{ fontSize: 13, color: '#64748B' }}>
                        请先选择工作表并点击「加载预览」以识别列名。
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        <div
                          style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                            gap: 12,
                          }}
                        >
                          <div>
                            <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 4 }}>
                              样品编号列 *
                            </div>
                            <Select
                              allowClear
                              style={{ width: '100%' }}
                              disabled={!effectiveCanEdit}
                              placeholder="选择样品/受试者编号列"
                              value={sampleCol}
                              onChange={setSampleCol}
                              options={availableColumns.map((c) => ({ label: c, value: c }))}
                            />
                          </div>
                          <div>
                            <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 4 }}>
                              访视列（可选）
                            </div>
                            <Select
                              allowClear
                              style={{ width: '100%' }}
                              disabled={!effectiveCanEdit}
                              placeholder="选择访视节点列"
                              value={visitCol}
                              onChange={setVisitCol}
                              options={availableColumns.map((c) => ({ label: c, value: c }))}
                            />
                          </div>
                        </div>

                        <div>
                          <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 4 }}>
                            指标列（可多选）*
                          </div>
                          <Select
                            mode="multiple"
                            style={{ width: '100%' }}
                            disabled={!effectiveCanEdit}
                            placeholder="选择纳入统计分析的指标列"
                            value={varCols}
                            onChange={setVarCols}
                            options={availableColumns.map((c) => ({ label: c, value: c }))}
                          />
                        </div>

                        <div>
                          <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 4 }}>
                            备注
                          </div>
                          <Input.TextArea
                            rows={2}
                            disabled={!effectiveCanEdit}
                            value={notesText}
                            onChange={(e) => setNotesText(e.target.value)}
                            placeholder="可选：数据整理说明或人工核对记录"
                          />
                        </div>

                        {effectiveCanEdit && (
                          <Space wrap>
                            <Button
                              icon={<SaveOutlined />}
                              loading={savingMapping}
                              onClick={() => void handleSaveMapping('草稿')}
                            >
                              保存草稿
                            </Button>
                            <Button
                              type="primary"
                              icon={<CheckCircleOutlined />}
                              loading={savingMapping}
                              onClick={() => void handleSaveMapping('已确认')}
                            >
                              确认映射（进入分析）
                            </Button>
                            <Button
                              icon={<ReloadOutlined />}
                              onClick={() => void onDataChanged()}
                            >
                              刷新
                            </Button>
                          </Space>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 上传新数据集抽屉 */}
      <Drawer
        title="上传项目数据集"
        open={uploadDrawerOpen}
        onClose={() => setUploadDrawerOpen(false)}
        width={500}
        extra={
          <Space>
            <Button onClick={() => setUploadDrawerOpen(false)}>取消</Button>
            <Button
              type="primary"
              loading={uploading}
              onClick={() => void handleUploadSubmit()}
            >
              上传并解析
            </Button>
          </Space>
        }
      >
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message="受控模板自动识别说明"
          description="系统会自动识别受控仪器（TEWL/Corneo/VISIA/VC20）、受试者信息与自评问卷文件并生成分析数据集；如与已有档案同名或同模板，将原地更新并刷新派生分析数据集。"
        />
        <Form form={uploadForm} layout="vertical">
          <Form.Item
            name="name"
            label="数据集名称"
            rules={[{ required: true, message: '请输入数据集名称' }]}
          >
            <Input placeholder="例如：TEWL 仪器原始数据 / 受试者自评问卷" />
          </Form.Item>
          <Form.Item name="dataset_type" label="数据类型">
            <Select
              options={(
                datasetMeta?.dataset_types || Object.keys(DATASET_TYPE_LABELS)
              ).map((t) => ({
                value: t,
                label: datasetTypeLabel(t),
              }))}
            />
          </Form.Item>
          <Form.Item label="选择数据文件（.xlsx 或受控仪器 .xml）" required>
            <Upload.Dragger
              accept=".xlsx,.xml"
              maxCount={1}
              beforeUpload={() => false}
              fileList={uploadFileList}
              onChange={({ fileList }) => {
                setUploadFileList(fileList);
                const firstName = fileList[0]?.name;
                if (firstName && !uploadForm.getFieldValue('name')) {
                  uploadForm.setFieldValue(
                    'name',
                    firstName.replace(/\.(xlsx|xml)$/i, '')
                  );
                }
              }}
            >
              <p className="ant-upload-drag-icon">
                <InboxOutlined style={{ color: '#0D5C75' }} />
              </p>
              <p className="ant-upload-text">点击或拖拽文件到此区域上传</p>
              <p className="ant-upload-hint">支持 .xlsx 工作簿及受控仪器 .xml 导出文件</p>
            </Upload.Dragger>
          </Form.Item>
        </Form>
      </Drawer>
    </div>
  );
}
