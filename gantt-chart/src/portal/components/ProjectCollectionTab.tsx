import {
  CloudUploadOutlined,
  DownloadOutlined,
  FileExcelOutlined,
  FileSearchOutlined,
  LockOutlined,
  ReloadOutlined,
  SaveOutlined,
  SettingOutlined,
  SyncOutlined,
  TableOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  Empty,
  InputNumber,
  Modal,
  Popconfirm,
  Radio,
  Segmented,
  Space,
  Spin,
  Switch,
  Tag,
  Upload,
  message,
} from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  downloadAnonymizedRawData,
  downloadCollectionTemplate,
  extractCollectionHints,
  generateCollectionBlueprint,
  getProjectCollection,
  importCollectionWorkbook,
  saveCollectionBlueprint,
  saveCollectionData,
  syncCollectionSheetToDataset,
} from '../api/subiClient';
import type {
  CollectionBlueprint,
  CollectionProtocolHints,
  CollectionRow,
  ProjectCollectionResponse,
  ProjectItem,
} from '../api/types';
import { generateBatchSubjectRows } from '../utils/collectionGridHelpers';
import { CollectionBlueprintEditor } from './CollectionBlueprintEditor';
import { ExcelStyleDataGrid } from './ExcelStyleDataGrid';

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

export function ProjectCollectionTab({
  token,
  project,
  onDataChanged,
  onJumpToDatasets,
}: {
  token: string;
  project: ProjectItem;
  onDataChanged: () => Promise<void>;
  onJumpToDatasets?: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [collection, setCollection] = useState<ProjectCollectionResponse | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'blueprint'>('grid');
  const [activeSheetKey, setActiveSheetKey] = useState<string>('');
  const [localData, setLocalData] = useState<Record<string, CollectionRow[]>>({});
  const [dirtySheets, setDirtySheets] = useState<Record<string, boolean>>({});

  const [savingData, setSavingData] = useState(false);
  const [savingBlueprint, setSavingBlueprint] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [importing, setImporting] = useState(false);
  const [exportingTpl, setExportingTpl] = useState(false);
  const [syncingDataset, setSyncingDataset] = useState(false);

  // Batch subject generator modal
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [batchCount, setBatchCount] = useState<number>(
    project.study_profile?.target_enrolled || 30
  );
  const [batchStart, setBatchStart] = useState<number>(1);
  const [batchAllSheets, setBatchAllSheets] = useState<boolean>(true);

  // Protocol / CRF hints extraction modal
  const [hintsModalOpen, setHintsModalOpen] = useState(false);
  const [selectedDocIds, setSelectedDocIds] = useState<number[]>([]);
  const [extractingHints, setExtractingHints] = useState(false);
  const [extractedHints, setExtractedHints] = useState<CollectionProtocolHints | null>(null);
  const [selectedHintModules, setSelectedHintModules] = useState<string[]>([]);
  const [applyHintVisits, setApplyHintVisits] = useState(true);

  // Anonymized Raw Data export modal
  const [rawModalOpen, setRawModalOpen] = useState(false);
  const [rawLanguage, setRawLanguage] = useState<'en' | 'bilingual' | 'zh'>('en');
  const [excludeScreeningFailures, setExcludeScreeningFailures] = useState(true);
  const [exportingRaw, setExportingRaw] = useState(false);

  const loadCollection = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await getProjectCollection(token, project.id);
      setCollection(resp);
      setLocalData(resp.data || {});
      setDirtySheets({});
      const enabledSheets = resp.blueprint.sheets.filter((s) => s.enabled);
      setActiveSheetKey((prev) =>
        enabledSheets.some((s) => s.key === prev)
          ? prev
          : enabledSheets[0]?.key || resp.blueprint.sheets[0]?.key || ''
      );
      setSelectedDocIds(
        resp.available_documents
          .filter((d) =>
            /方案|protocol|crf|记录表/i.test(`${d.title} ${d.document_type} ${d.file_name}`)
          )
          .map((d) => d.id)
      );
    } catch (err) {
      message.error(err instanceof Error ? err.message : '加载数据采集工作簿失败');
    } finally {
      setLoading(false);
    }
  }, [token, project.id]);

  useEffect(() => {
    setBatchCount(project.study_profile?.target_enrolled || 30);
    void loadCollection();
  }, [loadCollection, project.study_profile?.target_enrolled]);

  const enabledSheets = useMemo(
    () => (collection?.blueprint.sheets || []).filter((s) => s.enabled),
    [collection]
  );

  const activeSheet = useMemo(
    () =>
      enabledSheets.find((s) => s.key === activeSheetKey) ||
      enabledSheets[0] ||
      null,
    [enabledSheets, activeSheetKey]
  );

  const hasDirty = useMemo(
    () => Object.values(dirtySheets).some(Boolean),
    [dirtySheets]
  );

  const canEdit = Boolean(collection?.can_edit ?? project.can_edit);

  const handleSheetRowsChange = (sheetKey: string, nextRows: CollectionRow[]) => {
    setLocalData((prev) => ({ ...prev, [sheetKey]: nextRows }));
    setDirtySheets((prev) => ({ ...prev, [sheetKey]: true }));
  };

  const handleSaveAllDirty = async () => {
    if (!collection) return;
    setSavingData(true);
    try {
      const resp = await saveCollectionData(token, project.id, {
        sheets: localData,
      });
      setCollection(resp);
      setLocalData(resp.data || {});
      setDirtySheets({});
      message.success(
        `已保存采集工作簿（v${resp.version}；异常 ${resp.validation.total_anomalies}，阳性反应提示 ${resp.validation.total_alerts}）`
      );
    } catch (err) {
      message.error(err instanceof Error ? err.message : '保存采集数据失败');
    } finally {
      setSavingData(false);
    }
  };

  const handleSaveBlueprint = async (nextBlueprint: CollectionBlueprint) => {
    setSavingBlueprint(true);
    try {
      const resp = await saveCollectionBlueprint(token, project.id, nextBlueprint);
      setCollection(resp);
      setLocalData(resp.data || {});
      setDirtySheets({});
      message.success('采集蓝图已保存，表格与导出模板已同步更新');
      setViewMode('grid');
    } catch (err) {
      message.error(err instanceof Error ? err.message : '保存蓝图失败');
    } finally {
      setSavingBlueprint(false);
    }
  };

  const handleRegenerateFromProfile = async () => {
    setRegenerating(true);
    try {
      const resp = await generateCollectionBlueprint(token, project.id, {
        preserve_data: true,
      });
      setCollection(resp);
      setLocalData(resp.data || {});
      setDirtySheets({});
      message.success('已按当前「研究配置与模块」重新生成推荐蓝图（已保留已有录入数据）');
    } catch (err) {
      message.error(err instanceof Error ? err.message : '重新生成蓝图失败');
    } finally {
      setRegenerating(false);
    }
  };

  const handleBatchGenerateSubjects = () => {
    if (!collection) return;
    const targetSheets = batchAllSheets
      ? enabledSheets
      : activeSheet
      ? [activeSheet]
      : [];
    if (targetSheets.length === 0) return;

    const nextData = { ...localData };
    const nextDirty = { ...dirtySheets };
    for (const s of targetSheets) {
      nextData[s.key] = generateBatchSubjectRows(
        nextData[s.key] || [],
        s.columns,
        batchCount,
        batchStart
      );
      nextDirty[s.key] = true;
    }
    setLocalData(nextData);
    setDirtySheets(nextDirty);
    setBatchModalOpen(false);
    message.success(
      `已为 ${targetSheets.length} 个工作表生成受试者行（记得点击「保存数据」）`
    );
  };

  const handleExtractHints = async () => {
    if (!collection) return;
    setExtractingHints(true);
    try {
      const res = await extractCollectionHints(token, project.id, selectedDocIds);
      setExtractedHints(res);
      setSelectedHintModules(res.suggested_modules || []);
      setApplyHintVisits(true);
      if (!res.has_text) {
        message.warning('所选资料未提取到可解析文本（如扫描版 PDF），请手动在蓝图设计器中调整');
      }
    } catch (err) {
      message.error(err instanceof Error ? err.message : '提取方案/CRF 参数失败');
    } finally {
      setExtractingHints(false);
    }
  };

  const handleApplyHints = async () => {
    if (!extractedHints) return;
    setRegenerating(true);
    try {
      const resp = await generateCollectionBlueprint(token, project.id, {
        preserve_data: true,
        visit_codes: applyHintVisits ? extractedHints.visit_codes : undefined,
        source_doc_ids: selectedDocIds,
        protocol_hints: {
          suggested_modules: selectedHintModules,
          include_contact_lens: extractedHints.include_contact_lens,
          dermal_scale: extractedHints.dermal_scale,
          visit_codes: applyHintVisits ? extractedHints.visit_codes : undefined,
        },
      });
      setCollection(resp);
      setLocalData(resp.data || {});
      setDirtySheets({});
      setHintsModalOpen(false);
      message.success('已按所选方案/CRF 识别参数更新采集蓝图，可在「模板蓝图设计」继续微调');
    } catch (err) {
      message.error(err instanceof Error ? err.message : '应用识别参数失败');
    } finally {
      setRegenerating(false);
    }
  };

  const handleDownloadTemplate = async () => {
    setExportingTpl(true);
    try {
      const prefill =
        (localData.demographics || []).length === 0
          ? project.study_profile?.target_enrolled || 30
          : 0;
      const { blob, filename } = await downloadCollectionTemplate(
        token,
        project.id,
        prefill
      );
      triggerBlobDownload(blob, filename);
      message.success(`已导出标准化采集模板：${filename}`);
    } catch (err) {
      message.error(err instanceof Error ? err.message : '导出采集模板失败');
    } finally {
      setExportingTpl(false);
    }
  };

  const handleDownloadRawData = async () => {
    setExportingRaw(true);
    try {
      if (hasDirty && canEdit) {
        await handleSaveAllDirty();
      }
      const { blob, filename, headers } = await downloadAnonymizedRawData(
        token,
        project.id,
        {
          excludeScreeningFailures,
          language: rawLanguage,
        }
      );
      triggerBlobDownload(blob, filename);
      const stripped = headers.get('X-Stripped-PII-Count');
      message.success(
        `已导出脱敏 Raw Data：${filename}` +
          (stripped ? `（已自动剔除 ${stripped} 列隐私字段）` : '')
      );
      setRawModalOpen(false);
    } catch (err) {
      message.error(err instanceof Error ? err.message : '导出脱敏 Raw Data 失败');
    } finally {
      setExportingRaw(false);
    }
  };

  const handleImportXlsx = async (file: File) => {
    setImporting(true);
    try {
      const resp = await importCollectionWorkbook(token, project.id, file, 'replace');
      setCollection(resp);
      setLocalData(resp.data || {});
      setDirtySheets({});
      const matched = resp.import_summary?.matched_sheets || [];
      message.success(
        `导入成功！已回填 ${matched.length} 个工作表（${matched.join('、')}）`
      );
    } catch (err) {
      message.error(err instanceof Error ? err.message : '导入 Excel 失败');
    } finally {
      setImporting(false);
    }
    return false;
  };

  const handleSyncToDataset = async () => {
    if (!activeSheet) return;
    setSyncingDataset(true);
    try {
      if (hasDirty && canEdit) {
        await handleSaveAllDirty();
      }
      const res = await syncCollectionSheetToDataset(token, project.id, {
        sheet_key: activeSheet.key,
        dataset_type:
          activeSheet.module_key === 'simple_efficacy' ||
          activeSheet.module_key === 'instrument_efficacy'
            ? 'Analysis Dataset'
            : 'Safety Data',
      });
      await onDataChanged();
      message.success(
        `已脱敏同步为项目数据集「${res.name}」（${res.row_count} 行，已自动转长表可直接分析）`
      );
    } catch (err) {
      message.error(err instanceof Error ? err.message : '同步至数据集失败');
    } finally {
      setSyncingDataset(false);
    }
  };

  if (loading && !collection) {
    return (
      <div style={{ padding: 48, textAlign: 'center' }}>
        <Spin tip="正在加载数据采集蓝图与工作簿…" />
      </div>
    );
  }

  if (!collection) {
    return <Empty description="未能加载项目数据采集工作簿" />;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* 一、类 Office 顶部功能区 Ribbon */}
      <div className="excel-ribbon">
        <Space wrap size={8}>
          <Segmented
            value={viewMode}
            onChange={(val) => setViewMode(val as 'grid' | 'blueprint')}
            options={[
              {
                label: (
                  <Space size={4}>
                    <TableOutlined />
                    <span>类 Excel 录入表</span>
                  </Space>
                ),
                value: 'grid',
              },
              {
                label: (
                  <Space size={4}>
                    <SettingOutlined />
                    <span>模板蓝图设计</span>
                  </Space>
                ),
                value: 'blueprint',
              },
            ]}
          />

          {canEdit && (
            <>
              <Button
                icon={<FileSearchOutlined />}
                onClick={() => {
                  setExtractedHints(null);
                  setHintsModalOpen(true);
                }}
              >
                对照方案 / CRF 生成
              </Button>

              <Popconfirm
                title="按当前「研究配置与模块」重算推荐蓝图？"
                description="将根据最新启用的模块和访视节点刷新工作表与列结构，并保留已有录入数据。"
                okText="确认重算"
                cancelText="取消"
                onConfirm={() => void handleRegenerateFromProfile()}
              >
                <Button icon={<ReloadOutlined />} loading={regenerating}>
                  按模块重算
                </Button>
              </Popconfirm>
            </>
          )}
        </Space>

        <Space wrap size={8}>
          {canEdit && viewMode === 'grid' && (
            <>
              <Upload
                accept=".xlsx"
                showUploadList={false}
                beforeUpload={(file) => {
                  void handleImportXlsx(file);
                  return false;
                }}
              >
                <Button icon={<CloudUploadOutlined />} loading={importing}>
                  导入 .xlsx 回填
                </Button>
              </Upload>

              <Button
                type="primary"
                icon={<SaveOutlined />}
                loading={savingData}
                onClick={() => void handleSaveAllDirty()}
              >
                {hasDirty ? '保存数据 *' : '保存数据'}
              </Button>
            </>
          )}

          <Button
            icon={<FileExcelOutlined />}
            loading={exportingTpl}
            onClick={() => void handleDownloadTemplate()}
          >
            导出采集模板
          </Button>

          <Button
            icon={<LockOutlined />}
            onClick={() => setRawModalOpen(true)}
          >
            导出脱敏 Raw Data
          </Button>

          {canEdit && activeSheet && viewMode === 'grid' && (
            <Button
              icon={<SyncOutlined />}
              loading={syncingDataset}
              onClick={() => void handleSyncToDataset()}
            >
              同步当前表到数据集
            </Button>
          )}
        </Space>
      </div>

      {/* 简明状态提示条 */}
      <div
        className="cr-subtle-panel"
        style={{
          padding: '10px 14px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
        <Space wrap size={12} className="tabular-nums" style={{ fontSize: 12.5 }}>
          <span>
            当前蓝图：<strong>{enabledSheets.length}</strong> 个工作表 · 访视{' '}
            {collection.blueprint.visit_codes.map((v) => (
              <Tag key={v} color="cyan" style={{ marginInlineEnd: 4 }}>
                {v}
              </Tag>
            ))}
          </span>
          {collection.validation.total_alerts > 0 && (
            <Tag color="gold">
              阳性/非零反应 {collection.validation.total_alerts} 处
            </Tag>
          )}
          {collection.validation.total_anomalies > 0 && (
            <Tag color="red">
              校验异常 {collection.validation.total_anomalies} 处
            </Tag>
          )}
          {hasDirty && <Tag color="orange">有未保存修改</Tag>}
        </Space>

        <Space size={8}>
          {activeSheet?.description && (
            <span style={{ fontSize: 12, color: '#64748B' }}>
              {activeSheet.description}
            </span>
          )}
          {onJumpToDatasets && (
            <Button size="small" type="link" onClick={onJumpToDatasets}>
              前往数据集 →
            </Button>
          )}
        </Space>
      </div>

      {/* 二、主视图：类 Excel 表格 或 蓝图设计器 */}
      {viewMode === 'grid' ? (
        activeSheet ? (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <ExcelStyleDataGrid
              sheet={activeSheet}
              rows={localData[activeSheet.key] || []}
              canEdit={canEdit}
              onChangeRows={(nextRows) =>
                handleSheetRowsChange(activeSheet.key, nextRows)
              }
              onOpenBatchModal={() => setBatchModalOpen(true)}
            />

            {/* 类 Excel 底部工作表标签栏 */}
            <div className="excel-sheet-tabs">
              {enabledSheets.map((s) => {
                const isActive = s.key === activeSheet.key;
                const rowCount = (localData[s.key] || []).length;
                const valInfo = collection.validation.sheets[s.key];
                const issueCount =
                  (valInfo?.anomaly_count || 0) + (valInfo?.alert_count || 0);
                return (
                  <button
                    key={s.key}
                    type="button"
                    className={`excel-sheet-tab${isActive ? ' active' : ''}`}
                    onClick={() => setActiveSheetKey(s.key)}
                  >
                    <span>{s.title}</span>
                    <span className="excel-sheet-tab-count tabular-nums">
                      {rowCount}
                    </span>
                    {dirtySheets[s.key] && (
                      <span
                        title="未保存"
                        style={{ color: '#D97706', fontWeight: 700 }}
                      >
                        •
                      </span>
                    )}
                    {issueCount > 0 && (
                      <Badge
                        count={issueCount}
                        size="small"
                        style={{
                          backgroundColor:
                            (valInfo?.anomaly_count || 0) > 0
                              ? '#DC2626'
                              : '#D97706',
                        }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <Empty description="暂无启用的采集工作表，请在「模板蓝图设计」中启用至少 1 个工作表" />
        )
      ) : (
        <CollectionBlueprintEditor
          blueprint={collection.blueprint}
          canEdit={canEdit}
          saving={savingBlueprint}
          onSaveBlueprint={handleSaveBlueprint}
        />
      )}

      {/* 三、弹窗：批量生成受试者编号 */}
      <Modal
        title={
          <Space>
            <TeamOutlined style={{ color: '#0D5C75' }} />
            <span>批量生成受试者编号行</span>
          </Space>
        }
        open={batchModalOpen}
        onCancel={() => setBatchModalOpen(false)}
        onOk={handleBatchGenerateSubjects}
        okText="生成行"
        cancelText="取消"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, paddingTop: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ width: 110 }}>生成受试者数：</span>
            <InputNumber
              min={1}
              max={300}
              value={batchCount}
              onChange={(v) => setBatchCount(Number(v) || 1)}
            />
            <span style={{ color: '#64748B', fontSize: 12 }}>
              （已存在的编号会自动跳过不覆盖）
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ width: 110 }}>起始编号：</span>
            <InputNumber
              min={1}
              max={999}
              value={batchStart}
              onChange={(v) => setBatchStart(Number(v) || 1)}
            />
            <span style={{ color: '#64748B', fontSize: 12 }}>
              预览：{String(batchStart).padStart(3, '0')} ～{' '}
              {String(batchStart + Math.max(1, batchCount) - 1).padStart(3, '0')}
            </span>
          </div>
          <Checkbox
            checked={batchAllSheets}
            onChange={(e) => setBatchAllSheets(e.target.checked)}
          >
            同时为本项目全部 {enabledSheets.length} 个采集工作表生成一致的受试者编号行
          </Checkbox>
        </div>
      </Modal>

      {/* 四、弹窗：对照方案 / CRF 提取参数 */}
      <Modal
        title={
          <Space>
            <FileSearchOutlined style={{ color: '#0D5C75' }} />
            <span>对照项目方案 / CRF 识别可调采集蓝图</span>
          </Space>
        }
        width={680}
        open={hintsModalOpen}
        onCancel={() => setHintsModalOpen(false)}
        footer={[
          <Button key="close" onClick={() => setHintsModalOpen(false)}>
            关闭
          </Button>,
          <Button
            key="scan"
            loading={extractingHints}
            disabled={collection.available_documents.length === 0}
            onClick={() => void handleExtractHints()}
          >
            扫描所选资料
          </Button>,
          <Button
            key="apply"
            type="primary"
            disabled={!extractedHints}
            loading={regenerating}
            onClick={() => void handleApplyHints()}
          >
            应用勾选项并更新蓝图
          </Button>,
        ]}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <Alert
            type="info"
            showIcon
            message="系统仅做确定性规则扫描并展示原文依据片段，由项目负责人勾选确认后生成可微调蓝图，不自动定稿。"
          />

          {collection.available_documents.length === 0 ? (
            <Empty description="当前项目尚未上传方案或 CRF 文档，请先在「项目资料」中上传 .docx / .pdf 文件" />
          ) : (
            <div>
              <div style={{ fontWeight: 600, marginBottom: 6, fontSize: 13 }}>
                选择要对照扫描的项目资料（推荐勾选方案、CRF、测试记录表）：
              </div>
              <Checkbox.Group
                style={{ display: 'flex', flexDirection: 'column', gap: 6 }}
                value={selectedDocIds}
                onChange={(vals) => setSelectedDocIds(vals as number[])}
              >
                {collection.available_documents.map((d) => (
                  <Checkbox key={d.id} value={d.id}>
                    <Space size={6}>
                      <span>{d.title}</span>
                      {d.document_type && <Tag>{d.document_type}</Tag>}
                      <span style={{ color: '#64748B', fontSize: 12 }}>
                        {d.file_name}
                      </span>
                    </Space>
                  </Checkbox>
                ))}
              </Checkbox.Group>
            </div>
          )}

          {extractedHints && (
            <div className="cr-subtle-panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ fontWeight: 700, color: '#0F172A' }}>
                识别结果预览（周期：{extractedHints.duration_label} · 皮肤量表：
                {extractedHints.dermal_scale}
                {extractedHints.target_enrolled
                  ? ` · 识别样本量约 ${extractedHints.target_enrolled} 例`
                  : ''}
                ）
              </div>

              <Checkbox
                checked={applyHintVisits}
                onChange={(e) => setApplyHintVisits(e.target.checked)}
              >
                采用识别到的访视节点：
                {extractedHints.visit_codes.map((v) => (
                  <Tag key={v} color="cyan" style={{ marginInlineStart: 4 }}>
                    {v}
                  </Tag>
                ))}
              </Checkbox>

              {extractedHints.evidence.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 600, color: '#334155' }}>
                    识别到的模块与参数依据：
                  </div>
                  {extractedHints.evidence.map((ev, idx) => (
                    <div
                      key={`${ev.key}-${idx}`}
                      style={{
                        background: '#FFFFFF',
                        border: '1px solid #E2E8F0',
                        borderRadius: 6,
                        padding: '6px 10px',
                        fontSize: 12,
                      }}
                    >
                      <Space size={6}>
                        {ev.type === 'module' && (
                          <Checkbox
                            checked={selectedHintModules.includes(ev.key)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedHintModules((prev) =>
                                  prev.includes(ev.key) ? prev : [...prev, ev.key]
                                );
                              } else {
                                setSelectedHintModules((prev) =>
                                  prev.filter((m) => m !== ev.key)
                                );
                              }
                            }}
                          />
                        )}
                        <strong style={{ color: '#0D5C75' }}>{ev.label}</strong>
                      </Space>
                      <div style={{ color: '#64748B', marginTop: 3 }}>
                        依据片段：「{ev.snippet}」
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ fontSize: 12.5, color: '#64748B' }}>
                  未匹配到特定扩展模块关键词，将沿用当前项目配置。
                </div>
              )}
            </div>
          )}
        </div>
      </Modal>

      {/* 五、弹窗：导出脱敏 Raw Data.xlsx */}
      <Modal
        title={
          <Space>
            <DownloadOutlined style={{ color: '#0D5C75' }} />
            <span>导出申办方交付版脱敏 Raw Data (.xlsx)</span>
          </Space>
        }
        open={rawModalOpen}
        onCancel={() => setRawModalOpen(false)}
        onOk={() => void handleDownloadRawData()}
        confirmLoading={exportingRaw}
        okText="立即导出脱敏 Excel"
        cancelText="取消"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, paddingTop: 6 }}>
          <Alert
            type="success"
            showIcon
            message={`将自动剔除全部 ${collection.validation.total_pii_columns} 列标注为 PII 的隐私字段（姓名、手机号等），并在 00_Export_Audit 工作表留存完整脱敏清单。`}
          />
          <div>
            <div style={{ fontWeight: 600, marginBottom: 6, fontSize: 13 }}>
              表头语言格式：
            </div>
            <Radio.Group
              value={rawLanguage}
              onChange={(e) => setRawLanguage(e.target.value)}
            >
              <Radio value="en">英文标准表头（推荐交付国际申办方）</Radio>
              <Radio value="bilingual">中英双语表头</Radio>
              <Radio value="zh">中文表头</Radio>
            </Radio.Group>
          </div>
          <Space align="center">
            <Switch
              checked={excludeScreeningFailures}
              onChange={setExcludeScreeningFailures}
            />
            <span>自动排除「受试者与基线筛选」中标记为 Screening Failure（筛败）的受试者行</span>
          </Space>
        </div>
      </Modal>
    </div>
  );
}
