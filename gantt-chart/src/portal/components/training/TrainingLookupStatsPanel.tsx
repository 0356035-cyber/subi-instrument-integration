import {
  BarChartOutlined,
  DownloadOutlined,
  ExperimentOutlined,
  ProfileOutlined,
  UserOutlined,
} from '@ant-design/icons';
import {
  Button,
  DatePicker,
  Descriptions,
  Empty,
  Segmented,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
} from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useMemo, useState } from 'react';
import {
  TRAINING_DEPARTMENT_OPTIONS,
  type AssessmentRecordLite,
  type TrainingAuthorization,
  type TrainingInstrument,
  type TrainingRecordItem,
  type TrainingUser,
} from '../../api/types';
import {
  computeTrainingStatistics,
  downloadCsvFile,
  type TrainingCapabilities,
} from '../../utils/trainingHelpers';
import { HorizontalBarChart } from '../Charts';
import { StatusPill } from '../StatusPill';

const { RangePicker } = DatePicker;

export function TrainingLookupStatsPanel({
  users,
  instruments,
  trainingRecords,
  assessments,
  authorizations,
  caps,
}: {
  users: TrainingUser[];
  instruments: TrainingInstrument[];
  trainingRecords: TrainingRecordItem[];
  assessments: AssessmentRecordLite[];
  authorizations: TrainingAuthorization[];
  caps: TrainingCapabilities;
}) {
  /* ── Comprehensive 360° Lookup state ── */
  const [lookupMode, setLookupMode] = useState<'person' | 'instrument'>('person');
  const [selectedUserId, setSelectedUserId] = useState<number | undefined>(users[0]?.id);
  const [selectedInstId, setSelectedInstId] = useState<number | undefined>(
    instruments[0]?.id
  );

  /* ── Statistics state ── */
  const [statDateRange, setStatDateRange] = useState<[Dayjs | null, Dayjs | null] | null>(
    null
  );
  const [statDept, setStatDept] = useState<string | undefined>();
  const [statInstId, setStatInstId] = useState<number | undefined>();

  const selectedUser = useMemo(
    () => users.find((u) => u.id === selectedUserId) ?? null,
    [users, selectedUserId]
  );
  const selectedInst = useMemo(
    () => instruments.find((i) => i.id === selectedInstId) ?? null,
    [instruments, selectedInstId]
  );

  const personProfile = useMemo(() => {
    if (!selectedUserId) return null;
    const auths = authorizations.filter((a) => a.user_id === selectedUserId);
    const trainings = trainingRecords.filter((t) => t.user_id === selectedUserId);
    const assess = assessments.filter((a) => a.user_id === selectedUserId);
    return {
      auths,
      activeAuths: auths.filter((a) => a.is_effective),
      trainings,
      assess,
    };
  }, [selectedUserId, authorizations, trainingRecords, assessments]);

  const instrumentProfile = useMemo(() => {
    if (!selectedInstId) return null;
    const auths = authorizations.filter((a) => a.instrument_id === selectedInstId);
    const trainings = trainingRecords.filter((t) => t.instrument_id === selectedInstId);
    const assess = assessments.filter((a) => a.instrument_id === selectedInstId);
    return {
      auths,
      activeAuths: auths.filter((a) => a.is_effective),
      trainings,
      assess,
    };
  }, [selectedInstId, authorizations, trainingRecords, assessments]);

  const stats = useMemo(
    () =>
      computeTrainingStatistics({
        users,
        instruments,
        trainingRecords,
        assessments,
        authorizations,
        dateFrom: statDateRange?.[0]?.format('YYYY-MM-DD') || null,
        dateTo: statDateRange?.[1]?.format('YYYY-MM-DD') || null,
        department: statDept || null,
        instrumentId: statInstId || null,
      }),
    [users, instruments, trainingRecords, assessments, authorizations, statDateRange, statDept, statInstId]
  );

  const deptChartBars = useMemo(() => {
    const maxVal = Math.max(...stats.byDepartment.map((d) => d.activeAuthCount), 1);
    return stats.byDepartment.slice(0, 10).map((d) => ({
      key: d.department,
      label: d.department,
      value: d.activeAuthCount,
      maxValue: maxVal,
      hint: `${d.activeAuthCount} 项有效授权 · ${d.trainingCount} 次培训`,
    }));
  }, [stats.byDepartment]);

  return (
    <Tabs
      defaultActiveKey="lookup"
      items={[
        {
          key: 'lookup',
          label: (
            <span>
              <ProfileOutlined /> 综合资质档案（人员 / 仪器 360°）
            </span>
          ),
          children: (
            <div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 12,
                  padding: 14,
                  borderRadius: 12,
                  background: '#F8FAFC',
                  border: '1px solid #E2E8F0',
                  marginBottom: 16,
                }}
              >
                <Space wrap>
                  <Segmented
                    value={lookupMode}
                    onChange={(v) => setLookupMode(v as 'person' | 'instrument')}
                    options={[
                      {
                        label: (
                          <span>
                            <UserOutlined /> 按人员查全景档案
                          </span>
                        ),
                        value: 'person',
                      },
                      {
                        label: (
                          <span>
                            <ExperimentOutlined /> 按仪器查资质矩阵
                          </span>
                        ),
                        value: 'instrument',
                      },
                    ]}
                  />
                  {lookupMode === 'person' ? (
                    <Select
                      showSearch
                      optionFilterProp="label"
                      placeholder="选择要查看的人员"
                      value={selectedUserId}
                      onChange={setSelectedUserId}
                      style={{ width: 280 }}
                      options={users.map((u) => ({
                        label: `${u.name}${u.employee_id ? ` (${u.employee_id})` : ''}${
                          u.department ? ` · ${u.department}` : ''
                        }`,
                        value: u.id,
                      }))}
                    />
                  ) : (
                    <Select
                      showSearch
                      optionFilterProp="label"
                      placeholder="选择要查看的仪器"
                      value={selectedInstId}
                      onChange={setSelectedInstId}
                      style={{ width: 320 }}
                      options={instruments.map((i) => ({
                        label: i.asset_code ? `${i.name} (${i.asset_code})` : i.name,
                        value: i.id,
                      }))}
                    />
                  )}
                </Space>

                {lookupMode === 'person' && selectedUser && personProfile && (
                  <Button
                    icon={<DownloadOutlined />}
                    onClick={() =>
                      downloadCsvFile(
                        `个人资质档案_${selectedUser.name}_${dayjs().format('YYYYMMDD')}`,
                        ['记录类别', '日期', '对象名称', '经办/讲师/授权人', '成绩/状态', '到期日'],
                        [
                          ...personProfile.auths.map((a) => [
                            '授权',
                            a.authorized_date || '',
                            a.instrument_name || '',
                            a.authorizer_name || '',
                            a.is_effective ? '有效授权' : a.lifecycle_status,
                            a.expiry_date || '长期有效',
                          ]),
                          ...personProfile.trainings.map((t) => [
                            '培训',
                            t.training_date,
                            t.instrument_name || t.subject_name || '',
                            t.trainer,
                            t.duration_minutes ? `${t.duration_minutes}分钟` : '',
                            '',
                          ]),
                          ...personProfile.assess.map((a) => [
                            '考核',
                            a.assessment_date,
                            a.instrument_name || a.subject_name || '',
                            a.assessor,
                            `${a.result} (理${a.theory_score ?? '-'}/实${a.practical_score ?? '-'})`,
                            '',
                          ]),
                        ]
                      )
                    }
                  >
                    导出个人档案 CSV
                  </Button>
                )}

                {lookupMode === 'instrument' && selectedInst && instrumentProfile && (
                  <Button
                    icon={<DownloadOutlined />}
                    onClick={() =>
                      downloadCsvFile(
                        `仪器资质矩阵_${selectedInst.name}_${dayjs().format('YYYYMMDD')}`,
                        ['记录类别', '人员', '日期', '讲师/考核人/授权人', '状态/结果', '到期日'],
                        [
                          ...instrumentProfile.auths.map((a) => [
                            '授权',
                            a.user_name || '',
                            a.authorized_date || '',
                            a.authorizer_name || '',
                            a.is_effective ? '有效授权' : a.lifecycle_status,
                            a.expiry_date || '长期有效',
                          ]),
                          ...instrumentProfile.trainings.map((t) => [
                            '培训',
                            t.user_name || '',
                            t.training_date,
                            t.trainer,
                            t.content || '',
                            '',
                          ]),
                          ...instrumentProfile.assess.map((a) => [
                            '考核',
                            a.user_name || '',
                            a.assessment_date,
                            a.assessor,
                            `${a.result} (理${a.theory_score ?? '-'}/实${a.practical_score ?? '-'})`,
                            '',
                          ]),
                        ]
                      )
                    }
                  >
                    导出仪器矩阵 CSV
                  </Button>
                )}
              </div>

              {lookupMode === 'person' ? (
                !selectedUser || !personProfile ? (
                  <Empty description="请在上方选择人员查看完整培训、考核与授权档案" />
                ) : (
                  <div>
                    <Descriptions
                      bordered
                      size="small"
                      column={4}
                      style={{ marginBottom: 16, background: '#FFFFFF' }}
                    >
                      <Descriptions.Item label="姓名">
                        <strong>{selectedUser.name}</strong>
                      </Descriptions.Item>
                      <Descriptions.Item label="工号">
                        {selectedUser.employee_id || '—'}
                      </Descriptions.Item>
                      <Descriptions.Item label="部门">
                        {selectedUser.department || '—'}
                      </Descriptions.Item>
                      <Descriptions.Item label="角色 / 状态">
                        {selectedUser.role} · {selectedUser.employment_status || '在岗'}
                      </Descriptions.Item>
                      <Descriptions.Item label="有效授权仪器">
                        <Tag color="green">{personProfile.activeAuths.length} 台</Tag>
                      </Descriptions.Item>
                      <Descriptions.Item label="累计授权记录">
                        {personProfile.auths.length} 条
                      </Descriptions.Item>
                      <Descriptions.Item label="累计培训次数">
                        {personProfile.trainings.length} 次
                      </Descriptions.Item>
                      <Descriptions.Item label="累计考核次数">
                        {personProfile.assess.length} 次
                      </Descriptions.Item>
                    </Descriptions>

                    <Tabs
                      type="card"
                      size="small"
                      items={[
                        {
                          key: 'p-auth',
                          label: `仪器授权 (${personProfile.auths.length})`,
                          children: (
                            <Table
                              rowKey="id"
                              size="small"
                              dataSource={personProfile.auths}
                              pagination={{ pageSize: 8, hideOnSinglePage: true }}
                              columns={[
                                { title: '仪器名称', dataIndex: 'instrument_name' },
                                {
                                  title: '状态',
                                  width: 110,
                                  render: (_, r) => (
                                    <StatusPill
                                      label={
                                        r.is_effective
                                          ? '有效授权'
                                          : r.lifecycle_status === 'expired'
                                            ? '已过期'
                                            : '已撤销/替代'
                                      }
                                      tone={
                                        r.is_effective
                                          ? 'green'
                                          : r.lifecycle_status === 'expired'
                                            ? 'amber'
                                            : 'red'
                                      }
                                      dot
                                    />
                                  ),
                                },
                                { title: '授权日', dataIndex: 'authorized_date', width: 115 },
                                {
                                  title: '到期日',
                                  dataIndex: 'expiry_date',
                                  width: 115,
                                  render: (v) => v || '长期有效',
                                },
                                { title: '授权人', dataIndex: 'authorizer_name', width: 100 },
                              ]}
                            />
                          ),
                        },
                        {
                          key: 'p-train',
                          label: `培训记录 (${personProfile.trainings.length})`,
                          children: (
                            <Table
                              rowKey="id"
                              size="small"
                              dataSource={personProfile.trainings}
                              pagination={{ pageSize: 8, hideOnSinglePage: true }}
                              columns={[
                                { title: '培训日期', dataIndex: 'training_date', width: 110 },
                                {
                                  title: '编号',
                                  dataIndex: 'original_training_number',
                                  width: 90,
                                  render: (v) => v || '—',
                                },
                                {
                                  title: '培训对象',
                                  render: (_, r) => r.instrument_name || r.subject_name || '—',
                                },
                                { title: '讲师', dataIndex: 'trainer', width: 95 },
                                { title: '内容', dataIndex: 'content', ellipsis: true },
                              ]}
                            />
                          ),
                        },
                        {
                          key: 'p-assess',
                          label: `考核记录 (${personProfile.assess.length})`,
                          children: (
                            <Table
                              rowKey="id"
                              size="small"
                              dataSource={personProfile.assess}
                              pagination={{ pageSize: 8, hideOnSinglePage: true }}
                              columns={[
                                { title: '考核日期', dataIndex: 'assessment_date', width: 110 },
                                {
                                  title: '考核对象',
                                  render: (_, r) => r.instrument_name || r.subject_name || '—',
                                },
                                { title: '考核人', dataIndex: 'assessor', width: 95 },
                                {
                                  title: '理论 / 实操',
                                  width: 110,
                                  render: (_, r) =>
                                    `${r.theory_score ?? '—'} / ${r.practical_score ?? '—'}`,
                                },
                                {
                                  title: '结论',
                                  dataIndex: 'result',
                                  width: 90,
                                  render: (v) => (
                                    <StatusPill label={v} tone={v === '通过' ? 'green' : 'red'} dot />
                                  ),
                                },
                              ]}
                            />
                          ),
                        },
                      ]}
                    />
                  </div>
                )
              ) : !selectedInst || !instrumentProfile ? (
                <Empty description="请在上方选择仪器查看授权人员与历史培训/考核明细" />
              ) : (
                <div>
                  <Descriptions
                    bordered
                    size="small"
                    column={4}
                    style={{ marginBottom: 16, background: '#FFFFFF' }}
                  >
                    <Descriptions.Item label="仪器名称">
                      <strong>{selectedInst.name}</strong>
                    </Descriptions.Item>
                    <Descriptions.Item label="资产编号">
                      {selectedInst.asset_code || '—'}
                    </Descriptions.Item>
                    <Descriptions.Item label="型号 / 位置">
                      {[selectedInst.model, selectedInst.location].filter(Boolean).join(' · ') ||
                        '—'}
                    </Descriptions.Item>
                    <Descriptions.Item label="负责人 / 状态">
                      {selectedInst.responsible_person_name || '—'} ·{' '}
                      {selectedInst.status || '正常'}
                    </Descriptions.Item>
                    <Descriptions.Item label="当前有效授权人数">
                      <Tag color="green">{instrumentProfile.activeAuths.length} 人</Tag>
                    </Descriptions.Item>
                    <Descriptions.Item label="历史授权记录">
                      {instrumentProfile.auths.length} 条
                    </Descriptions.Item>
                    <Descriptions.Item label="累计培训人次">
                      {instrumentProfile.trainings.length} 人次
                    </Descriptions.Item>
                    <Descriptions.Item label="累计考核人次">
                      {instrumentProfile.assess.length} 人次
                    </Descriptions.Item>
                  </Descriptions>

                  <Tabs
                    type="card"
                    size="small"
                    items={[
                      {
                        key: 'i-auth',
                        label: `授权人员清单 (${instrumentProfile.auths.length})`,
                        children: (
                          <Table
                            rowKey="id"
                            size="small"
                            dataSource={instrumentProfile.auths}
                            pagination={{ pageSize: 8, hideOnSinglePage: true }}
                            columns={[
                              { title: '姓名', dataIndex: 'user_name', width: 130 },
                              {
                                title: '授权状态',
                                width: 110,
                                render: (_, r) => (
                                  <StatusPill
                                    label={
                                      r.is_effective
                                        ? '有效授权'
                                        : r.lifecycle_status === 'expired'
                                          ? '已过期'
                                          : '已撤销/替代'
                                    }
                                    tone={
                                      r.is_effective
                                        ? 'green'
                                        : r.lifecycle_status === 'expired'
                                          ? 'amber'
                                          : 'red'
                                    }
                                    dot
                                  />
                                ),
                              },
                              { title: '授权日', dataIndex: 'authorized_date', width: 115 },
                              {
                                title: '到期日',
                                dataIndex: 'expiry_date',
                                width: 115,
                                render: (v) => v || '长期有效',
                              },
                              { title: '授权人', dataIndex: 'authorizer_name', width: 100 },
                            ]}
                          />
                        ),
                      },
                      {
                        key: 'i-train',
                        label: `培训明细 (${instrumentProfile.trainings.length})`,
                        children: (
                          <Table
                            rowKey="id"
                            size="small"
                            dataSource={instrumentProfile.trainings}
                            pagination={{ pageSize: 8, hideOnSinglePage: true }}
                            columns={[
                              { title: '培训日期', dataIndex: 'training_date', width: 110 },
                              { title: '参训人员', dataIndex: 'user_name', width: 120 },
                              { title: '讲师', dataIndex: 'trainer', width: 100 },
                              { title: '编号', dataIndex: 'original_training_number', width: 95 },
                              { title: '内容', dataIndex: 'content', ellipsis: true },
                            ]}
                          />
                        ),
                      },
                      {
                        key: 'i-assess',
                        label: `考核明细 (${instrumentProfile.assess.length})`,
                        children: (
                          <Table
                            rowKey="id"
                            size="small"
                            dataSource={instrumentProfile.assess}
                            pagination={{ pageSize: 8, hideOnSinglePage: true }}
                            columns={[
                              { title: '考核日期', dataIndex: 'assessment_date', width: 110 },
                              { title: '被考核人', dataIndex: 'user_name', width: 120 },
                              { title: '考核人', dataIndex: 'assessor', width: 100 },
                              {
                                title: '理论 / 实操',
                                width: 115,
                                render: (_, r) =>
                                  `${r.theory_score ?? '—'} / ${r.practical_score ?? '—'}`,
                              },
                              {
                                title: '结论',
                                dataIndex: 'result',
                                width: 90,
                                render: (v) => (
                                  <StatusPill label={v} tone={v === '通过' ? 'green' : 'red'} dot />
                                ),
                              },
                            ]}
                          />
                        ),
                      },
                    ]}
                  />
                </div>
              )}
            </div>
          ),
        },
        ...(caps.canViewStatistics
          ? [
              {
                key: 'stats',
                label: (
                  <span>
                    <BarChartOutlined /> 多维统计报表与导出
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
                        padding: 12,
                        borderRadius: 12,
                        background: '#F8FAFC',
                        border: '1px solid #E2E8F0',
                        marginBottom: 16,
                      }}
                    >
                      <Space wrap>
                        <RangePicker
                          value={statDateRange}
                          onChange={(vals) => setStatDateRange(vals)}
                          placeholder={['统计开始日期', '统计结束日期']}
                        />
                        <Select
                          allowClear
                          placeholder="限定部门"
                          value={statDept}
                          onChange={setStatDept}
                          style={{ width: 165 }}
                          options={TRAINING_DEPARTMENT_OPTIONS.map((d) => ({ label: d, value: d }))}
                        />
                        <Select
                          allowClear
                          showSearch
                          optionFilterProp="label"
                          placeholder="限定仪器"
                          value={statInstId}
                          onChange={setStatInstId}
                          style={{ width: 210 }}
                          options={instruments.map((i) => ({ label: i.name, value: i.id }))}
                        />
                      </Space>
                      <Space>
                        <Button
                          icon={<DownloadOutlined />}
                          onClick={() =>
                            downloadCsvFile(
                              `按部门统计报表_${dayjs().format('YYYYMMDD')}`,
                              ['部门', '在册人数', '培训人次', '考核人次', '考核通过率(%)', '有效授权项'],
                              stats.byDepartment.map((d) => [
                                d.department,
                                d.staffCount,
                                d.trainingCount,
                                d.assessmentCount,
                                d.passRate ?? '',
                                d.activeAuthCount,
                              ])
                            )
                          }
                        >
                          导出部门报表
                        </Button>
                        <Button
                          icon={<DownloadOutlined />}
                          onClick={() =>
                            downloadCsvFile(
                              `按仪器统计报表_${dayjs().format('YYYYMMDD')}`,
                              ['资产编号', '仪器名称', '状态', '培训人次', '考核人次', '通过人次', '通过率(%)', '有效授权人数'],
                              stats.byInstrument.map((i) => [
                                i.assetCode,
                                i.instrumentName,
                                i.status,
                                i.trainingCount,
                                i.assessmentCount,
                                i.passedCount,
                                i.passRate ?? '',
                                i.activeAuthUsers,
                              ])
                            )
                          }
                        >
                          导出仪器报表
                        </Button>
                      </Space>
                    </div>

                    <div className="kpi-grid" style={{ marginBottom: 16 }}>
                      <div className="kpi-card">
                        <div className="kpi-label">筛选期培训人次</div>
                        <div className="kpi-value">{stats.totalTrainings}</div>
                        <div className="kpi-foot">覆盖 {stats.uniqueTrainedUsers} 名不同人员</div>
                      </div>
                      <div className="kpi-card">
                        <div className="kpi-label">考核人次与通过率</div>
                        <div className="kpi-value">
                          {stats.passRate !== null ? `${stats.passRate}%` : '—'}
                        </div>
                        <div className="kpi-foot">
                          通过 {stats.passedAssessments} / 共 {stats.totalAssessments} 人次
                        </div>
                      </div>
                      <div className="kpi-card">
                        <div className="kpi-label">当前有效授权</div>
                        <div className="kpi-value">{stats.activeAuthCount}</div>
                        <div className="kpi-foot">按所选部门与仪器汇总</div>
                      </div>
                      <div className="kpi-card">
                        <div className="kpi-label">临期 / 已过期授权</div>
                        <div className="kpi-value">
                          {stats.expiring30Count} / {stats.expiredAuthCount}
                        </div>
                        <div className="kpi-foot">30 天内临期 / 历史超期</div>
                      </div>
                    </div>

                    <div className="dash-grid-2" style={{ marginBottom: 16 }}>
                      <div className="cr-card" style={{ background: '#FAFBFD' }}>
                        <div className="cr-card-header">
                          <div>
                            <h3 className="cr-card-title">各部门有效授权与培训分布</h3>
                            <div className="cr-card-subtitle">按有效授权项数排序</div>
                          </div>
                        </div>
                        {deptChartBars.length === 0 ? (
                          <Empty description="暂无部门数据" />
                        ) : (
                          <HorizontalBarChart data={deptChartBars} />
                        )}
                      </div>

                      <div className="cr-card" style={{ background: '#FAFBFD' }}>
                        <div className="cr-card-header">
                          <div>
                            <h3 className="cr-card-title">按部门明细汇总表</h3>
                            <div className="cr-card-subtitle">涵盖人员规模、培训、考核与授权</div>
                          </div>
                        </div>
                        <Table
                          rowKey="department"
                          size="small"
                          dataSource={stats.byDepartment}
                          pagination={false}
                          columns={[
                            { title: '部门', dataIndex: 'department' },
                            { title: '人数', dataIndex: 'staffCount', width: 65 },
                            { title: '培训', dataIndex: 'trainingCount', width: 65 },
                            { title: '考核', dataIndex: 'assessmentCount', width: 65 },
                            {
                              title: '通过率',
                              dataIndex: 'passRate',
                              width: 80,
                              render: (v) => (v !== null ? `${v}%` : '—'),
                            },
                            { title: '有效授权', dataIndex: 'activeAuthCount', width: 80 },
                          ]}
                        />
                      </div>
                    </div>

                    <div className="cr-card" style={{ background: '#FAFBFD' }}>
                      <div className="cr-card-header">
                        <div>
                          <h3 className="cr-card-title">按仪器维度的培训 / 考核 / 授权覆盖表</h3>
                          <div className="cr-card-subtitle">
                            快速识别授权人员偏少或暂无培训记录的关键仪器设备
                          </div>
                        </div>
                      </div>
                      <Table
                        rowKey="instrumentId"
                        size="small"
                        dataSource={stats.byInstrument}
                        pagination={{ pageSize: 10, showTotal: (t) => `共 ${t} 台仪器` }}
                        columns={[
                          { title: '资产编号', dataIndex: 'assetCode', width: 115 },
                          { title: '仪器名称', dataIndex: 'instrumentName' },
                          {
                            title: '状态',
                            dataIndex: 'status',
                            width: 85,
                            render: (v) => (
                              <StatusPill
                                label={v}
                                tone={v === '停用' ? 'red' : v !== '正常' ? 'amber' : 'green'}
                                dot
                              />
                            ),
                          },
                          {
                            title: '培训人次',
                            dataIndex: 'trainingCount',
                            width: 90,
                            sorter: (a, b) => a.trainingCount - b.trainingCount,
                          },
                          {
                            title: '考核人次',
                            dataIndex: 'assessmentCount',
                            width: 90,
                            sorter: (a, b) => a.assessmentCount - b.assessmentCount,
                          },
                          {
                            title: '通过率',
                            dataIndex: 'passRate',
                            width: 85,
                            render: (v) => (v !== null ? `${v}%` : '—'),
                          },
                          {
                            title: '有效授权人数',
                            dataIndex: 'activeAuthUsers',
                            width: 115,
                            sorter: (a, b) => a.activeAuthUsers - b.activeAuthUsers,
                            render: (v: number) => (
                              <Tag color={v > 0 ? 'green' : 'default'}>{v} 人</Tag>
                            ),
                          },
                        ]}
                      />
                    </div>
                  </div>
                ),
              },
            ]
          : []),
      ]}
    />
  );
}
