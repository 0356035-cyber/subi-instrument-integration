import {
  CheckSquareOutlined,
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  PlusOutlined,
  ReadOutlined,
  SafetyCertificateOutlined,
  SearchOutlined,
  SwapOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  DatePicker,
  Drawer,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Radio,
  Segmented,
  Select,
  Space,
  Switch,
  Table,
  Tabs,
  Tag,
  message,
} from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useMemo, useState } from 'react';
import {
  batchConvertAssessmentToInstrument,
  batchConvertTrainingToInstrument,
  batchCreateAssessmentRecords,
  batchCreateTrainingRecords,
  createAssessmentRecord,
  createTrainingRecord,
  deleteAssessmentRecord,
  deleteTrainingRecord,
  updateAssessmentRecord,
  updateTrainingRecord,
} from '../../api/trainingClient';
import type {
  AssessmentRecordLite,
  TrainingAssessmentResult,
  TrainingInstrument,
  TrainingRecordItem,
  TrainingSubject,
  TrainingUser,
} from '../../api/types';
import {
  downloadCsvFile,
  groupAssessmentRecordsBySession,
  groupTrainingRecordsBySession,
  isValidEventNumber,
  type TrainingCapabilities,
} from '../../utils/trainingHelpers';
import { StatusPill } from '../StatusPill';

const { RangePicker } = DatePicker;

interface PerPersonScoreRow {
  user_id: number;
  theory_score: number | null;
  practical_score: number | null;
  result: TrainingAssessmentResult;
}

export function TrainingRecordsPanel({
  trainingToken,
  users,
  instruments,
  subjects,
  trainingRecords,
  assessments,
  caps,
  onRefresh,
  onQuickAuthorize,
}: {
  trainingToken: string;
  users: TrainingUser[];
  instruments: TrainingInstrument[];
  subjects: TrainingSubject[];
  trainingRecords: TrainingRecordItem[];
  assessments: AssessmentRecordLite[];
  caps: TrainingCapabilities;
  onRefresh: () => void;
  onQuickAuthorize: (userId: number, instrumentId: number) => void;
}) {
  /* ── Shared active users & subjects ── */
  const eligibleUsers = useMemo(
    () => users.filter((u) => !u.employment_status || u.employment_status === '在岗'),
    [users]
  );
  const activeSubjects = useMemo(
    () => subjects.filter((s) => s.is_active),
    [subjects]
  );
  const assessableSubjects = useMemo(
    () => subjects.filter((s) => s.is_active && s.requires_assessment),
    [subjects]
  );

  /* ── Training Records Filters & View ── */
  const [tViewMode, setTViewMode] = useState<'list' | 'session'>('list');
  const [tSearch, setTSearch] = useState('');
  const [tTargetFilter, setTTargetFilter] = useState<'all' | 'instrument' | 'subject'>('all');
  const [tDateRange, setTDateRange] = useState<[Dayjs | null, Dayjs | null] | null>(null);

  const [tDrawerOpen, setTDrawerOpen] = useState(false);
  const [editingT, setEditingT] = useState<TrainingRecordItem | null>(null);
  const [tTargetType, setTTargetType] = useState<'instrument' | 'subject'>('instrument');
  const [tBusy, setTBusy] = useState(false);
  const [tForm] = Form.useForm();

  /* ── Assessment Records Filters & View ── */
  const [aViewMode, setAViewMode] = useState<'list' | 'session'>('list');
  const [aSearch, setASearch] = useState('');
  const [aTargetFilter, setATargetFilter] = useState<'all' | 'instrument' | 'subject'>('all');
  const [aResultFilter, setAResultFilter] = useState<string | undefined>();
  const [aDateRange, setADateRange] = useState<[Dayjs | null, Dayjs | null] | null>(null);

  const [aDrawerOpen, setADrawerOpen] = useState(false);
  const [editingA, setEditingA] = useState<AssessmentRecordLite | null>(null);
  const [aTargetType, setATargetType] = useState<'instrument' | 'subject'>('instrument');
  const [usePerPersonScores, setUsePerPersonScores] = useState(false);
  const [perPersonScores, setPerPersonScores] = useState<PerPersonScoreRow[]>([]);
  const [aBusy, setABusy] = useState(false);
  const [aForm] = Form.useForm();
  const selectedAssessUserIds: number[] = Form.useWatch('user_ids', aForm) || [];

  /* ── Batch Convert Subject -> Instrument Modal ── */
  const [convertKind, setConvertKind] = useState<'training' | 'assessment' | null>(null);
  const [convertRecordIds, setConvertRecordIds] = useState<number[]>([]);
  const [convertTitle, setConvertTitle] = useState('');
  const [convertInstrumentIds, setConvertInstrumentIds] = useState<number[]>([]);
  const [convertBusy, setConvertBusy] = useState(false);

  /* ── Filtered Lists ── */
  const filteredTrainings = useMemo(() => {
    const kw = tSearch.trim().toLowerCase();
    const fromStr = tDateRange?.[0]?.format('YYYY-MM-DD');
    const toStr = tDateRange?.[1]?.format('YYYY-MM-DD');
    return trainingRecords.filter((r) => {
      if (tTargetFilter === 'instrument' && !r.instrument_id) return false;
      if (tTargetFilter === 'subject' && !r.subject_id) return false;
      if (fromStr && r.training_date < fromStr) return false;
      if (toStr && r.training_date > toStr) return false;
      if (!kw) return true;
      return [
        r.user_name,
        r.instrument_name,
        r.subject_name,
        r.category_name,
        r.trainer,
        r.content,
        r.original_training_number,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(kw);
    });
  }, [trainingRecords, tSearch, tTargetFilter, tDateRange]);

  const trainingSessions = useMemo(
    () => groupTrainingRecordsBySession(filteredTrainings),
    [filteredTrainings]
  );

  const filteredAssessments = useMemo(() => {
    const kw = aSearch.trim().toLowerCase();
    const fromStr = aDateRange?.[0]?.format('YYYY-MM-DD');
    const toStr = aDateRange?.[1]?.format('YYYY-MM-DD');
    return assessments.filter((r) => {
      if (aTargetFilter === 'instrument' && !r.instrument_id) return false;
      if (aTargetFilter === 'subject' && !r.subject_id) return false;
      if (aResultFilter && r.result !== aResultFilter) return false;
      if (fromStr && r.assessment_date < fromStr) return false;
      if (toStr && r.assessment_date > toStr) return false;
      if (!kw) return true;
      return [
        r.user_name,
        r.instrument_name,
        r.subject_name,
        r.category_name,
        r.assessor,
        r.original_assessment_number,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(kw);
    });
  }, [assessments, aSearch, aTargetFilter, aResultFilter, aDateRange]);

  const assessmentSessions = useMemo(
    () => groupAssessmentRecordsBySession(filteredAssessments),
    [filteredAssessments]
  );

  /* ── Training CRUD Handlers ── */
  const openTrainingDrawer = (rec?: TrainingRecordItem) => {
    setEditingT(rec ?? null);
    if (rec) {
      const targetMode = rec.subject_id && !rec.instrument_id ? 'subject' : 'instrument';
      setTTargetType(targetMode);
      tForm.setFieldsValue({
        user_id: rec.user_id,
        instrument_id: rec.instrument_id ?? undefined,
        subject_id: rec.subject_id ?? undefined,
        training_date: dayjs(rec.training_date),
        trainer: rec.trainer,
        duration_minutes: rec.duration_minutes ?? undefined,
        content: rec.content || undefined,
        original_training_number: rec.original_training_number || undefined,
      });
    } else {
      setTTargetType('instrument');
      tForm.resetFields();
      tForm.setFieldsValue({
        training_date: dayjs(),
        duration_minutes: 60,
      });
    }
    setTDrawerOpen(true);
  };

  const handleSaveTraining = async () => {
    const v = await tForm.validateFields();
    setTBusy(true);
    try {
      const targetFields =
        tTargetType === 'instrument'
          ? { instrument_id: v.instrument_id, subject_id: null }
          : { instrument_id: null, subject_id: v.subject_id };
      const common = {
        ...targetFields,
        training_date: dayjs(v.training_date).format('YYYY-MM-DD'),
        trainer: v.trainer.trim(),
        content: v.content?.trim() || null,
        duration_minutes: v.duration_minutes ? Number(v.duration_minutes) : null,
        original_training_number: v.original_training_number?.trim() || null,
      };
      if (editingT) {
        await updateTrainingRecord(trainingToken, editingT.id, {
          user_id: v.user_id,
          ...common,
        });
        message.success('培训记录已更新');
      } else {
        const ids: number[] = v.user_ids || [];
        if (ids.length === 1) {
          await createTrainingRecord(trainingToken, { user_id: ids[0], ...common });
          message.success('培训记录已登记');
        } else {
          const created = await batchCreateTrainingRecords(trainingToken, {
            user_ids: ids,
            ...common,
          });
          message.success(`已批量登记 ${created.length} 条培训记录`);
        }
      }
      setTDrawerOpen(false);
      onRefresh();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '保存培训记录失败');
    } finally {
      setTBusy(false);
    }
  };

  const handleDeleteTraining = async (id: number) => {
    try {
      await deleteTrainingRecord(trainingToken, id);
      message.success('培训记录已删除');
      onRefresh();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '删除失败');
    }
  };

  /* ── Assessment CRUD Handlers ── */
  const syncPerPersonScores = (userIds: number[]) => {
    setPerPersonScores((prev) => {
      const byId = new Map(prev.map((row) => [row.user_id, row]));
      return userIds.map(
        (uid) =>
          byId.get(uid) || {
            user_id: uid,
            theory_score: 90,
            practical_score: 90,
            result: '通过' as TrainingAssessmentResult,
          }
      );
    });
  };

  const openAssessmentDrawer = (rec?: AssessmentRecordLite) => {
    setEditingA(rec ?? null);
    setUsePerPersonScores(false);
    setPerPersonScores([]);
    if (rec) {
      const targetMode = rec.subject_id && !rec.instrument_id ? 'subject' : 'instrument';
      setATargetType(targetMode);
      aForm.setFieldsValue({
        user_id: rec.user_id,
        instrument_id: rec.instrument_id ?? undefined,
        subject_id: rec.subject_id ?? undefined,
        assessment_date: dayjs(rec.assessment_date),
        assessor: rec.assessor,
        theory_score: rec.theory_score ?? undefined,
        practical_score: rec.practical_score ?? undefined,
        result: rec.result === '不通过' ? '不通过' : '通过',
        original_assessment_number: rec.original_assessment_number || undefined,
      });
    } else {
      setATargetType('instrument');
      aForm.resetFields();
      aForm.setFieldsValue({
        assessment_date: dayjs(),
        result: '通过',
      });
    }
    setADrawerOpen(true);
  };

  const handleSaveAssessment = async () => {
    const v = await aForm.validateFields();
    setABusy(true);
    try {
      const targetFields =
        aTargetType === 'instrument'
          ? { instrument_id: v.instrument_id, subject_id: null }
          : { instrument_id: null, subject_id: v.subject_id };
      const common = {
        ...targetFields,
        assessment_date: dayjs(v.assessment_date).format('YYYY-MM-DD'),
        assessor: v.assessor.trim(),
        original_assessment_number: v.original_assessment_number?.trim() || null,
      };
      if (editingA) {
        await updateAssessmentRecord(trainingToken, editingA.id, {
          user_id: v.user_id,
          ...common,
          theory_score: v.theory_score ?? null,
          practical_score: v.practical_score ?? null,
          result: v.result as TrainingAssessmentResult,
        });
        message.success('考核记录已更新');
      } else {
        const ids: number[] = v.user_ids || [];
        if (ids.length === 1 && !usePerPersonScores) {
          await createAssessmentRecord(trainingToken, {
            user_id: ids[0],
            ...common,
            theory_score: v.theory_score ?? null,
            practical_score: v.practical_score ?? null,
            result: v.result as TrainingAssessmentResult,
          });
          message.success('考核记录已登记');
        } else if (usePerPersonScores) {
          const created = await batchCreateAssessmentRecords(trainingToken, {
            user_ids: ids,
            ...common,
            participant_scores: perPersonScores.filter((row) => ids.includes(row.user_id)),
          });
          message.success(`已逐人批量登记 ${created.length} 条考核记录`);
        } else {
          const created = await batchCreateAssessmentRecords(trainingToken, {
            user_ids: ids,
            ...common,
            theory_score: v.theory_score ?? null,
            practical_score: v.practical_score ?? null,
            result: v.result as TrainingAssessmentResult,
          });
          message.success(`已批量登记 ${created.length} 条考核记录`);
        }
      }
      setADrawerOpen(false);
      onRefresh();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '保存考核记录失败');
    } finally {
      setABusy(false);
    }
  };

  const handleDeleteAssessment = async (id: number) => {
    try {
      await deleteAssessmentRecord(trainingToken, id);
      message.success('考核记录已删除');
      onRefresh();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '删除失败');
    }
  };

  /* ── Convert Subject -> Instrument Modal Handlers ── */
  const openConvertModal = (
    kind: 'training' | 'assessment',
    recordIds: number[],
    title: string
  ) => {
    setConvertKind(kind);
    setConvertRecordIds(recordIds);
    setConvertTitle(title);
    setConvertInstrumentIds([]);
  };

  const handleConfirmConvert = async () => {
    if (!convertKind || convertRecordIds.length === 0 || convertInstrumentIds.length === 0) {
      message.warning('请至少选择 1 台目标仪器');
      return;
    }
    setConvertBusy(true);
    try {
      if (convertKind === 'training') {
        const res = await batchConvertTrainingToInstrument(trainingToken, {
          record_ids: convertRecordIds,
          instrument_ids: convertInstrumentIds,
        });
        message.success(`已成功转换为 ${res.length} 条仪器培训记录`);
      } else {
        const res = await batchConvertAssessmentToInstrument(trainingToken, {
          record_ids: convertRecordIds,
          instrument_ids: convertInstrumentIds,
        });
        message.success(`已成功转换为 ${res.length} 条仪器考核记录`);
      }
      setConvertKind(null);
      onRefresh();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '转换失败');
    } finally {
      setConvertBusy(false);
    }
  };

  const userNameMap = useMemo(
    () => new Map(users.map((u) => [u.id, u.name])),
    [users]
  );

  return (
    <div>
      <Tabs
        defaultActiveKey="training"
        items={[
          {
            key: 'training',
            label: (
              <span>
                <ReadOutlined /> 培训记录 ({trainingRecords.length})
              </span>
            ),
            children: (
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
                  <Space wrap>
                    <Segmented
                      value={tViewMode}
                      onChange={(v) => setTViewMode(v as 'list' | 'session')}
                      options={[
                        { label: '明细列表', value: 'list' },
                        { label: `按场次汇总 (${trainingSessions.length})`, value: 'session' },
                      ]}
                    />
                    <Input
                      allowClear
                      prefix={<SearchOutlined style={{ color: '#94A3B8' }} />}
                      placeholder="搜索人员、仪器/科目、讲师、编号..."
                      value={tSearch}
                      onChange={(e) => setTSearch(e.target.value)}
                      style={{ width: 240 }}
                    />
                    <Select
                      value={tTargetFilter}
                      onChange={setTTargetFilter}
                      style={{ width: 120 }}
                      options={[
                        { label: '全部对象', value: 'all' },
                        { label: '仪器培训', value: 'instrument' },
                        { label: '科目培训', value: 'subject' },
                      ]}
                    />
                    <RangePicker
                      value={tDateRange}
                      onChange={(vals) => setTDateRange(vals)}
                      placeholder={['开始日期', '结束日期']}
                    />
                  </Space>
                  <Space wrap>
                    <Button
                      icon={<DownloadOutlined />}
                      onClick={() =>
                        downloadCsvFile(
                          `培训记录_${dayjs().format('YYYYMMDD')}`,
                          ['ID', '培训日期', '原始编号', '参训人', '类型', '对象名称', '讲师', '时长(分)', '内容'],
                          filteredTrainings.map((r) => [
                            r.id,
                            r.training_date,
                            r.original_training_number || '',
                            r.user_name || '',
                            r.instrument_id ? '仪器' : '科目',
                            r.instrument_name || r.subject_name || '',
                            r.trainer,
                            r.duration_minutes ?? '',
                            r.content || '',
                          ])
                        )
                      }
                    >
                      导出 CSV
                    </Button>
                    {caps.canManageTrainingRecords && (
                      <Button
                        type="primary"
                        icon={<PlusOutlined />}
                        onClick={() => openTrainingDrawer()}
                      >
                        登记培训（支持多人批量）
                      </Button>
                    )}
                  </Space>
                </div>

                {tViewMode === 'list' ? (
                  <Table
                    rowKey="id"
                    size="middle"
                    dataSource={filteredTrainings}
                    pagination={{ pageSize: 12, showTotal: (t) => `共 ${t} 条培训记录` }}
                    scroll={{ x: 980 }}
                    columns={[
                      {
                        title: '培训日期',
                        dataIndex: 'training_date',
                        width: 110,
                        sorter: (a, b) => a.training_date.localeCompare(b.training_date),
                      },
                      {
                        title: '原始编号',
                        dataIndex: 'original_training_number',
                        width: 95,
                        render: (v) =>
                          v ? <Tag color="cyan">{v}</Tag> : <span style={{ color: '#94A3B8' }}>—</span>,
                      },
                      {
                        title: '参训人员',
                        dataIndex: 'user_name',
                        width: 105,
                        render: (v) => <strong>{v || '—'}</strong>,
                      },
                      {
                        title: '培训对象（仪器 / 科目）',
                        width: 220,
                        render: (_, r) => (
                          <Space size={6}>
                            <Tag color={r.instrument_id ? 'blue' : 'purple'}>
                              {r.instrument_id ? '仪器' : '科目'}
                            </Tag>
                            <span>{r.instrument_name || r.subject_name || '—'}</span>
                          </Space>
                        ),
                      },
                      { title: '讲师', dataIndex: 'trainer', width: 95 },
                      {
                        title: '时长',
                        dataIndex: 'duration_minutes',
                        width: 80,
                        render: (v) => (v ? `${v} 分` : '—'),
                      },
                      {
                        title: '培训内容',
                        dataIndex: 'content',
                        ellipsis: true,
                        render: (v) => v || '—',
                      },
                      ...(caps.canManageTrainingRecords
                        ? [
                            {
                              title: '操作',
                              width: 175,
                              fixed: 'right' as const,
                              render: (_: unknown, r: TrainingRecordItem) => (
                                <Space size={2}>
                                  <Button
                                    type="link"
                                    size="small"
                                    icon={<EditOutlined />}
                                    onClick={() => openTrainingDrawer(r)}
                                  >
                                    编辑
                                  </Button>
                                  {r.subject_id && !r.instrument_id && (
                                    <Button
                                      type="link"
                                      size="small"
                                      icon={<SwapOutlined />}
                                      onClick={() =>
                                        openConvertModal(
                                          'training',
                                          [r.id],
                                          `${r.user_name} · ${r.subject_name}`
                                        )
                                      }
                                    >
                                      转仪器
                                    </Button>
                                  )}
                                  <Popconfirm
                                    title="确定删除该培训记录？"
                                    onConfirm={() => void handleDeleteTraining(r.id)}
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
                ) : (
                  <Table
                    rowKey="sessionKey"
                    size="middle"
                    dataSource={trainingSessions}
                    pagination={{ pageSize: 10, showTotal: (t) => `共 ${t} 场培训` }}
                    columns={[
                      { title: '日期', dataIndex: 'trainingDate', width: 110 },
                      {
                        title: '编号',
                        dataIndex: 'originalNumber',
                        width: 95,
                        render: (v) => (v ? <Tag color="cyan">{v}</Tag> : '—'),
                      },
                      {
                        title: '培训对象',
                        render: (_, s) => (
                          <Space size={6}>
                            <Tag color={s.targetType === 'instrument' ? 'blue' : 'purple'}>
                              {s.targetType === 'instrument' ? '仪器' : '科目'}
                            </Tag>
                            <strong>{s.targetName}</strong>
                          </Space>
                        ),
                      },
                      { title: '讲师', dataIndex: 'trainer', width: 100 },
                      {
                        title: '参训人数与名单',
                        render: (_, s) => (
                          <div>
                            <Tag color="geekblue">{s.records.length} 人</Tag>
                            <span style={{ fontSize: 12, color: '#475569' }}>
                              {s.records
                                .map((r) => r.user_name || `#${r.user_id}`)
                                .slice(0, 8)
                                .join('、')}
                              {s.records.length > 8 ? ` 等 ${s.records.length} 人` : ''}
                            </span>
                          </div>
                        ),
                      },
                      ...(caps.canManageTrainingRecords
                        ? [
                            {
                              title: '场次操作',
                              width: 130,
                              render: (_: unknown, s: (typeof trainingSessions)[number]) =>
                                s.targetType === 'subject' ? (
                                  <Button
                                    size="small"
                                    icon={<SwapOutlined />}
                                    onClick={() =>
                                      openConvertModal(
                                        'training',
                                        s.records.map((r) => r.id),
                                        `${s.trainingDate} ${s.targetName}（${s.records.length}人）`
                                      )
                                    }
                                  >
                                    整场转仪器
                                  </Button>
                                ) : (
                                  <span style={{ color: '#94A3B8', fontSize: 12 }}>仪器场次</span>
                                ),
                            },
                          ]
                        : []),
                    ]}
                  />
                )}
              </div>
            ),
          },
          {
            key: 'assessment',
            label: (
              <span>
                <CheckSquareOutlined /> 考核记录 ({assessments.length})
              </span>
            ),
            children: (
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
                  <Space wrap>
                    <Segmented
                      value={aViewMode}
                      onChange={(v) => setAViewMode(v as 'list' | 'session')}
                      options={[
                        { label: '明细列表', value: 'list' },
                        { label: `按场次汇总 (${assessmentSessions.length})`, value: 'session' },
                      ]}
                    />
                    <Input
                      allowClear
                      prefix={<SearchOutlined style={{ color: '#94A3B8' }} />}
                      placeholder="搜索人员、仪器/科目、考核人、编号..."
                      value={aSearch}
                      onChange={(e) => setASearch(e.target.value)}
                      style={{ width: 230 }}
                    />
                    <Select
                      value={aTargetFilter}
                      onChange={setATargetFilter}
                      style={{ width: 115 }}
                      options={[
                        { label: '全部对象', value: 'all' },
                        { label: '仪器考核', value: 'instrument' },
                        { label: '科目考核', value: 'subject' },
                      ]}
                    />
                    <Select
                      allowClear
                      placeholder="结论"
                      value={aResultFilter}
                      onChange={setAResultFilter}
                      style={{ width: 100 }}
                      options={[
                        { label: '通过', value: '通过' },
                        { label: '不通过', value: '不通过' },
                      ]}
                    />
                    <RangePicker
                      value={aDateRange}
                      onChange={(vals) => setADateRange(vals)}
                      placeholder={['开始日期', '结束日期']}
                    />
                  </Space>
                  <Space wrap>
                    <Button
                      icon={<DownloadOutlined />}
                      onClick={() =>
                        downloadCsvFile(
                          `考核记录_${dayjs().format('YYYYMMDD')}`,
                          ['ID', '考核日期', '原始编号', '被考核人', '类型', '对象名称', '考核人', '理论分', '实操分', '结论'],
                          filteredAssessments.map((r) => [
                            r.id,
                            r.assessment_date,
                            r.original_assessment_number || '',
                            r.user_name || '',
                            r.instrument_id ? '仪器' : '科目',
                            r.instrument_name || r.subject_name || '',
                            r.assessor,
                            r.theory_score ?? '',
                            r.practical_score ?? '',
                            r.result,
                          ])
                        )
                      }
                    >
                      导出 CSV
                    </Button>
                    {caps.canManageAssessments && (
                      <Button
                        type="primary"
                        icon={<PlusOutlined />}
                        onClick={() => openAssessmentDrawer()}
                      >
                        登记考核（支持批量与逐人成绩）
                      </Button>
                    )}
                  </Space>
                </div>

                {aViewMode === 'list' ? (
                  <Table
                    rowKey="id"
                    size="middle"
                    dataSource={filteredAssessments}
                    pagination={{ pageSize: 12, showTotal: (t) => `共 ${t} 条考核记录` }}
                    scroll={{ x: 1040 }}
                    columns={[
                      {
                        title: '考核日期',
                        dataIndex: 'assessment_date',
                        width: 110,
                        sorter: (a, b) => a.assessment_date.localeCompare(b.assessment_date),
                      },
                      {
                        title: '原始编号',
                        dataIndex: 'original_assessment_number',
                        width: 95,
                        render: (v) =>
                          v ? <Tag color="cyan">{v}</Tag> : <span style={{ color: '#94A3B8' }}>—</span>,
                      },
                      {
                        title: '被考核人',
                        dataIndex: 'user_name',
                        width: 105,
                        render: (v) => <strong>{v || '—'}</strong>,
                      },
                      {
                        title: '考核对象（仪器 / 科目）',
                        width: 215,
                        render: (_, r) => (
                          <Space size={6}>
                            <Tag color={r.instrument_id ? 'blue' : 'purple'}>
                              {r.instrument_id ? '仪器' : '科目'}
                            </Tag>
                            <span>{r.instrument_name || r.subject_name || '—'}</span>
                          </Space>
                        ),
                      },
                      { title: '考核人', dataIndex: 'assessor', width: 95 },
                      {
                        title: '理论 / 实操',
                        width: 115,
                        render: (_, r) => (
                          <span className="tabular-nums">
                            {r.theory_score ?? '—'} / {r.practical_score ?? '—'}
                          </span>
                        ),
                      },
                      {
                        title: '考核结论',
                        dataIndex: 'result',
                        width: 90,
                        render: (v: string) => (
                          <StatusPill label={v || '—'} tone={v === '通过' ? 'green' : 'red'} dot />
                        ),
                      },
                      {
                        title: '操作',
                        width: 230,
                        fixed: 'right',
                        render: (_, r) => (
                          <Space size={2}>
                            {caps.canManageAuthorizations &&
                              r.result === '通过' &&
                              r.instrument_id && (
                                <Button
                                  type="link"
                                  size="small"
                                  icon={<SafetyCertificateOutlined />}
                                  onClick={() => onQuickAuthorize(r.user_id, r.instrument_id!)}
                                >
                                  转授权
                                </Button>
                              )}
                            {caps.canManageAssessments && (
                              <>
                                <Button
                                  type="link"
                                  size="small"
                                  icon={<EditOutlined />}
                                  onClick={() => openAssessmentDrawer(r)}
                                >
                                  编辑
                                </Button>
                                {r.subject_id && !r.instrument_id && (
                                  <Button
                                    type="link"
                                    size="small"
                                    icon={<SwapOutlined />}
                                    onClick={() =>
                                      openConvertModal(
                                        'assessment',
                                        [r.id],
                                        `${r.user_name} · ${r.subject_name}`
                                      )
                                    }
                                  >
                                    转仪器
                                  </Button>
                                )}
                                <Popconfirm
                                  title="确定删除该考核记录？"
                                  onConfirm={() => void handleDeleteAssessment(r.id)}
                                >
                                  <Button type="link" size="small" danger icon={<DeleteOutlined />} />
                                </Popconfirm>
                              </>
                            )}
                          </Space>
                        ),
                      },
                    ]}
                  />
                ) : (
                  <Table
                    rowKey="sessionKey"
                    size="middle"
                    dataSource={assessmentSessions}
                    pagination={{ pageSize: 10, showTotal: (t) => `共 ${t} 场考核` }}
                    columns={[
                      { title: '日期', dataIndex: 'assessmentDate', width: 110 },
                      {
                        title: '编号',
                        dataIndex: 'originalNumber',
                        width: 95,
                        render: (v) => (v ? <Tag color="cyan">{v}</Tag> : '—'),
                      },
                      {
                        title: '考核对象',
                        render: (_, s) => (
                          <Space size={6}>
                            <Tag color={s.targetType === 'instrument' ? 'blue' : 'purple'}>
                              {s.targetType === 'instrument' ? '仪器' : '科目'}
                            </Tag>
                            <strong>{s.targetName}</strong>
                          </Space>
                        ),
                      },
                      { title: '考核人', dataIndex: 'assessor', width: 100 },
                      {
                        title: '通过 / 不通过',
                        width: 140,
                        render: (_, s) => (
                          <Space size={4}>
                            <Tag color="green">通过 {s.passedCount}</Tag>
                            {s.failedCount > 0 && <Tag color="red">不通过 {s.failedCount}</Tag>}
                          </Space>
                        ),
                      },
                      {
                        title: '参考人员',
                        render: (_, s) => (
                          <span style={{ fontSize: 12, color: '#475569' }}>
                            {s.records
                              .map((r) => r.user_name || `#${r.user_id}`)
                              .slice(0, 8)
                              .join('、')}
                            {s.records.length > 8 ? ` 等 ${s.records.length} 人` : ''}
                          </span>
                        ),
                      },
                      ...(caps.canManageAssessments
                        ? [
                            {
                              title: '场次操作',
                              width: 130,
                              render: (_: unknown, s: (typeof assessmentSessions)[number]) =>
                                s.targetType === 'subject' ? (
                                  <Button
                                    size="small"
                                    icon={<SwapOutlined />}
                                    onClick={() =>
                                      openConvertModal(
                                        'assessment',
                                        s.records.map((r) => r.id),
                                        `${s.assessmentDate} ${s.targetName}（${s.records.length}人）`
                                      )
                                    }
                                  >
                                    整场转仪器
                                  </Button>
                                ) : (
                                  <span style={{ color: '#94A3B8', fontSize: 12 }}>仪器场次</span>
                                ),
                            },
                          ]
                        : []),
                    ]}
                  />
                )}
              </div>
            ),
          },
        ]}
      />

      {/* ── Training Create/Edit Drawer ── */}
      <Drawer
        title={editingT ? `编辑培训记录 #${editingT.id}` : '登记培训记录（支持单人或多人批量）'}
        open={tDrawerOpen}
        onClose={() => setTDrawerOpen(false)}
        width={500}
        extra={
          <Button type="primary" loading={tBusy} onClick={() => void handleSaveTraining()}>
            提交保存
          </Button>
        }
      >
        <Form form={tForm} layout="vertical">
          {editingT ? (
            <Form.Item name="user_id" label="参训人员" rules={[{ required: true }]}>
              <Select
                showSearch
                optionFilterProp="label"
                options={users.map((u) => ({
                  label: u.employee_id ? `${u.name} (${u.employee_id})` : u.name,
                  value: u.id,
                }))}
              />
            </Form.Item>
          ) : (
            <Form.Item
              name="user_ids"
              label="参训人员（可多选，仅限在岗人员）"
              rules={[{ required: true, message: '请选择至少 1 名参训人员' }]}
            >
              <Select
                mode="multiple"
                showSearch
                optionFilterProp="label"
                placeholder="选择 1 名或多名参训人员"
                options={eligibleUsers.map((u) => ({
                  label: u.employee_id ? `${u.name} (${u.employee_id})` : u.name,
                  value: u.id,
                }))}
              />
            </Form.Item>
          )}

          <Form.Item label="培训对象类型">
            <Radio.Group
              value={tTargetType}
              onChange={(e) => setTTargetType(e.target.value)}
              optionType="button"
              buttonStyle="solid"
              options={[
                { label: '仪器设备培训', value: 'instrument' },
                { label: '通用科目培训', value: 'subject' },
              ]}
            />
          </Form.Item>

          {tTargetType === 'instrument' ? (
            <Form.Item
              name="instrument_id"
              label="目标仪器"
              rules={[{ required: true, message: '请选择目标仪器' }]}
            >
              <Select
                showSearch
                optionFilterProp="label"
                options={instruments.map((i) => ({
                  label: i.asset_code ? `${i.name} (${i.asset_code})` : i.name,
                  value: i.id,
                }))}
              />
            </Form.Item>
          ) : (
            <Form.Item
              name="subject_id"
              label="目标培训科目"
              rules={[{ required: true, message: '请选择培训科目' }]}
            >
              <Select
                showSearch
                optionFilterProp="label"
                options={activeSubjects.map((s) => ({
                  label: s.category_name ? `[${s.category_name}] ${s.name}` : s.name,
                  value: s.id,
                }))}
              />
            </Form.Item>
          )}

          <Space style={{ display: 'flex' }} size={12}>
            <Form.Item
              name="training_date"
              label="培训日期"
              rules={[{ required: true }]}
              style={{ flex: 1 }}
            >
              <DatePicker style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="duration_minutes" label="时长（分钟）" style={{ flex: 1 }}>
              <InputNumber min={1} max={1440} style={{ width: '100%' }} />
            </Form.Item>
          </Space>

          <Space style={{ display: 'flex' }} size={12}>
            <Form.Item
              name="trainer"
              label="培训讲师"
              rules={[{ required: true, message: '请输入讲师姓名' }]}
              style={{ flex: 1 }}
            >
              <Input />
            </Form.Item>
            <Form.Item
              name="original_training_number"
              label="原始培训编号（可选）"
              style={{ flex: 1 }}
              rules={[
                {
                  validator: (_, val) =>
                    isValidEventNumber(val)
                      ? Promise.resolve()
                      : Promise.reject(new Error('格式应为 年度-序号，如 2026-07')),
                },
              ]}
            >
              <Input placeholder="如 2026-07" />
            </Form.Item>
          </Space>

          <Form.Item name="content" label="培训内容摘要">
            <Input.TextArea rows={3} placeholder="记录 SOP 版本、操作要点、安全注意事项等" />
          </Form.Item>
        </Form>
      </Drawer>

      {/* ── Assessment Create/Edit Drawer ── */}
      <Drawer
        title={editingA ? `编辑考核记录 #${editingA.id}` : '登记考核记录（支持批量与逐人成绩）'}
        open={aDrawerOpen}
        onClose={() => setADrawerOpen(false)}
        width={580}
        extra={
          <Button type="primary" loading={aBusy} onClick={() => void handleSaveAssessment()}>
            提交保存
          </Button>
        }
      >
        <Form form={aForm} layout="vertical">
          {editingA ? (
            <Form.Item name="user_id" label="被考核人" rules={[{ required: true }]}>
              <Select
                showSearch
                optionFilterProp="label"
                options={users.map((u) => ({
                  label: u.employee_id ? `${u.name} (${u.employee_id})` : u.name,
                  value: u.id,
                }))}
              />
            </Form.Item>
          ) : (
            <Form.Item
              name="user_ids"
              label="被考核人员（可多选，仅限在岗人员）"
              rules={[{ required: true, message: '请选择至少 1 名人员' }]}
            >
              <Select
                mode="multiple"
                showSearch
                optionFilterProp="label"
                placeholder="选择 1 名或多名被考核人"
                onChange={(vals: number[]) => syncPerPersonScores(vals)}
                options={eligibleUsers.map((u) => ({
                  label: u.employee_id ? `${u.name} (${u.employee_id})` : u.name,
                  value: u.id,
                }))}
              />
            </Form.Item>
          )}

          <Form.Item label="考核对象类型">
            <Radio.Group
              value={aTargetType}
              onChange={(e) => setATargetType(e.target.value)}
              optionType="button"
              buttonStyle="solid"
              options={[
                { label: '仪器设备考核', value: 'instrument' },
                { label: '通用科目考核', value: 'subject' },
              ]}
            />
          </Form.Item>

          {aTargetType === 'instrument' ? (
            <Form.Item
              name="instrument_id"
              label="考核仪器"
              rules={[{ required: true, message: '请选择仪器' }]}
            >
              <Select
                showSearch
                optionFilterProp="label"
                options={instruments.map((i) => ({
                  label: i.asset_code ? `${i.name} (${i.asset_code})` : i.name,
                  value: i.id,
                }))}
              />
            </Form.Item>
          ) : (
            <Form.Item
              name="subject_id"
              label="考核科目（仅显示已开启「需要考核」的启用科目）"
              rules={[{ required: true, message: '请选择需考核的科目' }]}
            >
              <Select
                showSearch
                optionFilterProp="label"
                options={assessableSubjects.map((s) => ({
                  label: s.category_name ? `[${s.category_name}] ${s.name}` : s.name,
                  value: s.id,
                }))}
              />
            </Form.Item>
          )}

          <Space style={{ display: 'flex' }} size={12}>
            <Form.Item
              name="assessment_date"
              label="考核日期"
              rules={[{ required: true }]}
              style={{ flex: 1 }}
            >
              <DatePicker style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item
              name="assessor"
              label="考核人"
              rules={[{ required: true, message: '请输入考核人' }]}
              style={{ flex: 1 }}
            >
              <Input />
            </Form.Item>
          </Space>

          <Form.Item
            name="original_assessment_number"
            label="原始考核编号（可选，如 2026-07）"
            rules={[
              {
                validator: (_, val) =>
                  isValidEventNumber(val)
                    ? Promise.resolve()
                    : Promise.reject(new Error('格式应为 年度-序号，如 2026-07')),
              },
            ]}
          >
            <Input placeholder="如 2026-07" />
          </Form.Item>

          {!editingA && selectedAssessUserIds.length > 1 && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 12px',
                background: '#F8FAFC',
                borderRadius: 8,
                marginBottom: 14,
                border: '1px solid #E2E8F0',
              }}
            >
              <div>
                <div style={{ fontWeight: 600, fontSize: 13 }}>逐人录入不同分数与结论</div>
                <div style={{ fontSize: 12, color: '#64748B' }}>
                  开启后可为本次考核的每位人员单独设置理论分、实操分和通过状态
                </div>
              </div>
              <Switch
                checked={usePerPersonScores}
                onChange={(checked) => {
                  setUsePerPersonScores(checked);
                  if (checked) syncPerPersonScores(selectedAssessUserIds);
                }}
              />
            </div>
          )}

          {!usePerPersonScores ? (
            <>
              <Space style={{ display: 'flex' }} size={12}>
                <Form.Item name="theory_score" label="理论分 (0-100)" style={{ flex: 1 }}>
                  <InputNumber min={0} max={100} style={{ width: '100%' }} />
                </Form.Item>
                <Form.Item name="practical_score" label="实操分 (0-100)" style={{ flex: 1 }}>
                  <InputNumber min={0} max={100} style={{ width: '100%' }} />
                </Form.Item>
              </Space>
              <Form.Item name="result" label="考核结论" rules={[{ required: true }]}>
                <Select
                  options={[
                    { label: '通过', value: '通过' },
                    { label: '不通过', value: '不通过' },
                  ]}
                />
              </Form.Item>
            </>
          ) : (
            <div style={{ marginTop: 8 }}>
              <Table
                rowKey="user_id"
                size="small"
                pagination={false}
                dataSource={perPersonScores}
                columns={[
                  {
                    title: '姓名',
                    width: 110,
                    render: (_, row) => (
                      <strong>{userNameMap.get(row.user_id) || `#${row.user_id}`}</strong>
                    ),
                  },
                  {
                    title: '理论分',
                    width: 110,
                    render: (_, row, idx) => (
                      <InputNumber
                        size="small"
                        min={0}
                        max={100}
                        value={row.theory_score}
                        onChange={(v) =>
                          setPerPersonScores((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, theory_score: v } : item
                            )
                          )
                        }
                      />
                    ),
                  },
                  {
                    title: '实操分',
                    width: 110,
                    render: (_, row, idx) => (
                      <InputNumber
                        size="small"
                        min={0}
                        max={100}
                        value={row.practical_score}
                        onChange={(v) =>
                          setPerPersonScores((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, practical_score: v } : item
                            )
                          )
                        }
                      />
                    ),
                  },
                  {
                    title: '结论',
                    width: 120,
                    render: (_, row, idx) => (
                      <Select
                        size="small"
                        style={{ width: '100%' }}
                        value={row.result}
                        onChange={(val: TrainingAssessmentResult) =>
                          setPerPersonScores((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, result: val } : item
                            )
                          )
                        }
                        options={[
                          { label: '通过', value: '通过' },
                          { label: '不通过', value: '不通过' },
                        ]}
                      />
                    ),
                  },
                ]}
              />
            </div>
          )}
        </Form>
      </Drawer>

      {/* ── Convert Subject Record -> Instrument Record Modal ── */}
      <Modal
        title={`科目记录转仪器记录（共 ${convertRecordIds.length} 条）`}
        open={Boolean(convertKind)}
        onCancel={() => setConvertKind(null)}
        onOk={() => void handleConfirmConvert()}
        confirmLoading={convertBusy}
        okText="确认转换"
      >
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 14 }}
          message={convertTitle}
          description="将历史归类在通用科目下的记录拆分/转换为具体仪器设备记录；如选择多台仪器，系统将为每台仪器分别生成对应记录。"
        />
        <div style={{ marginBottom: 6, fontWeight: 500 }}>选择目标仪器（可多选）：</div>
        <Select
          mode="multiple"
          showSearch
          optionFilterProp="label"
          style={{ width: '100%' }}
          placeholder="选择 1 台或多台目标仪器"
          value={convertInstrumentIds}
          onChange={setConvertInstrumentIds}
          options={instruments.map((i) => ({
            label: i.asset_code ? `${i.name} (${i.asset_code})` : i.name,
            value: i.id,
          }))}
        />
      </Modal>
    </div>
  );
}
