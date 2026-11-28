import {
  AlertOutlined,
  CalendarOutlined,
  DeleteOutlined,
  EditOutlined,
  LeftOutlined,
  PlusOutlined,
  ReloadOutlined,
  RightOutlined,
  TeamOutlined,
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
  Popconfirm,
  Select,
  Skeleton,
  Space,
  Tabs,
  Tag,
  message,
} from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  batchSaveAvailability,
  createCalendarEvent,
  deleteCalendarEvent,
  getDepartmentRoster,
  getScheduleMeta,
  listCalendarEvents,
  listMyAvailability,
  listScheduleConflicts,
} from '../api/subiClient';
import type {
  AssignmentConflict,
  CalendarEventItem,
  DepartmentRoster,
  PersonalAvailability,
  ProjectItem,
  ScheduleMeta,
} from '../api/types';
import { StatusPill } from '../components/StatusPill';
import { useAuthStore } from '../store/authStore';

const WEEKDAY_NAMES = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];

function mondayOf(d: Dayjs): Dayjs {
  const dow = d.day(); // 0=Sun..6=Sat
  const diff = dow === 0 ? -6 : 1 - dow;
  return d.add(diff, 'day').startOf('day');
}

function classifyRosterSlot(status: string): 'work' | 'available' | 'off' | 'busy' {
  if (/休息|请假|年假|调休|放假|病假|事假/.test(status)) return 'off';
  if (/可用|空闲|在岗|办公室/.test(status)) return 'available';
  if (/出差|外出|会议|培训/.test(status)) return 'busy';
  return 'work';
}

export function SchedulePage({ projects }: { projects: ProjectItem[] }) {
  const { subiToken, permissions, subiUser } = useAuthStore();
  const hasDeptAccess = Boolean(permissions?.has_full_business_access);
  const canEditCalendar = Boolean(
    permissions?.has_full_business_access ||
      permissions?.is_project_lead ||
      permissions?.can_upload
  );

  const [meta, setMeta] = useState<ScheduleMeta | null>(null);

  // 月历状态
  const [monthCursor, setMonthCursor] = useState<Dayjs>(() => dayjs().startOf('month'));
  const [calProjectFilter, setCalProjectFilter] = useState<number | undefined>();
  const [calLoading, setCalLoading] = useState(false);
  const [events, setEvents] = useState<CalendarEventItem[]>([]);
  const [activeEvent, setActiveEvent] = useState<CalendarEventItem | null>(null);
  const [createEventOpen, setCreateEventOpen] = useState(false);
  const [creatingEvent, setCreatingEvent] = useState(false);
  const [eventForm] = Form.useForm();

  // 周排班状态
  const [weekStart, setWeekStart] = useState<Dayjs>(() => mondayOf(dayjs()));
  const [rosterLoading, setRosterLoading] = useState(false);
  const [deptRoster, setDeptRoster] = useState<DepartmentRoster | null>(null);
  const [myRoster, setMyRoster] = useState<PersonalAvailability[]>([]);
  const [conflicts, setConflicts] = useState<AssignmentConflict[]>([]);

  // 填报本人周排班抽屉
  const [editWeekOpen, setEditWeekOpen] = useState(false);
  const [savingWeek, setSavingWeek] = useState(false);
  const [draftSlots, setDraftSlots] = useState<
    Record<string, { status: string; project_id: number | null; notes: string }>
  >({});

  useEffect(() => {
    if (!subiToken) return;
    void getScheduleMeta(subiToken).then(setMeta).catch(() => null);
  }, [subiToken]);

  const loadCalendar = useCallback(async () => {
    if (!subiToken) return;
    setCalLoading(true);
    try {
      const start = monthCursor.startOf('month').subtract(7, 'day').format('YYYY-MM-DD');
      const end = monthCursor.endOf('month').add(7, 'day').format('YYYY-MM-DD');
      const data = await listCalendarEvents(subiToken, {
        start_date: start,
        end_date: end,
        project_id: calProjectFilter,
      });
      setEvents(data);
    } catch (err) {
      message.error(err instanceof Error ? err.message : '加载项目日历失败');
    } finally {
      setCalLoading(false);
    }
  }, [subiToken, monthCursor, calProjectFilter]);

  const loadRoster = useCallback(async () => {
    if (!subiToken) return;
    setRosterLoading(true);
    const startStr = weekStart.format('YYYY-MM-DD');
    const endStr = weekStart.add(6, 'day').format('YYYY-MM-DD');
    try {
      const [mine, conf] = await Promise.all([
        listMyAvailability(subiToken, startStr, endStr).catch(() => []),
        listScheduleConflicts(subiToken, startStr, endStr).catch(() => []),
      ]);
      setMyRoster(mine);
      setConflicts(conf);
      if (hasDeptAccess) {
        const dept = await getDepartmentRoster(subiToken, startStr, endStr).catch(
          () => null
        );
        setDeptRoster(dept);
      } else {
        setDeptRoster(null);
      }
    } finally {
      setRosterLoading(false);
    }
  }, [subiToken, weekStart, hasDeptAccess]);

  useEffect(() => {
    void loadCalendar();
  }, [loadCalendar]);

  useEffect(() => {
    void loadRoster();
  }, [loadRoster]);

  // 构造 42 格月历网格
  const calendarDays = useMemo(() => {
    const first = monthCursor.startOf('month');
    const gridStart = mondayOf(first);
    return Array.from({ length: 42 }, (_, idx) => gridStart.add(idx, 'day'));
  }, [monthCursor]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEventItem[]>();
    for (const ev of events) {
      const key = (ev.event_date || '').slice(0, 10);
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(ev);
    }
    return map;
  }, [events]);

  // 周排班 7 天数组
  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => weekStart.add(i, 'day')),
    [weekStart]
  );

  // 科室矩阵索引: employee_id -> date -> slot -> record
  const rosterMatrixData = useMemo(() => {
    const members = deptRoster?.members?.length
      ? deptRoster.members
      : [
          {
            employee_id: subiUser?.employee_id || '',
            full_name: subiUser?.full_name || '我',
            department: subiUser?.department || '',
          },
        ];
    const records = deptRoster ? deptRoster.records : myRoster;
    const cellMap = new Map<string, PersonalAvailability[]>();
    const dayActiveCounts = new Map<string, Set<string>>();

    for (const rec of records) {
      const k = `${rec.employee_id}|${rec.avail_date}`;
      if (!cellMap.has(k)) cellMap.set(k, []);
      cellMap.get(k)!.push(rec);

      if (classifyRosterSlot(rec.status) !== 'off') {
        if (!dayActiveCounts.has(rec.avail_date)) {
          dayActiveCounts.set(rec.avail_date, new Set());
        }
        dayActiveCounts.get(rec.avail_date)!.add(rec.employee_id);
      }
    }
    return { members, cellMap, dayActiveCounts };
  }, [deptRoster, myRoster, subiUser]);

  const openCreateEvent = (defaultDate?: string) => {
    eventForm.resetFields();
    eventForm.setFieldsValue({
      event_date: defaultDate ? dayjs(defaultDate) : dayjs(),
      time_slot: '上午',
      event_type: 'manual',
    });
    setCreateEventOpen(true);
  };

  const handleCreateEvent = async () => {
    if (!subiToken) return;
    const values = await eventForm.validateFields();
    setCreatingEvent(true);
    try {
      await createCalendarEvent(subiToken, {
        project_id: values.project_id,
        event_date: dayjs(values.event_date).format('YYYY-MM-DD'),
        time_slot: values.time_slot,
        title: values.title.trim(),
        event_type: values.event_type || 'manual',
        notes: values.notes?.trim() || '',
      });
      message.success('日历事项已添加');
      setCreateEventOpen(false);
      await loadCalendar();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '添加失败');
    } finally {
      setCreatingEvent(false);
    }
  };

  const openMyWeekDrawer = () => {
    const defaultStatus = meta?.availability_statuses?.[0] || '可用';
    const next: Record<
      string,
      { status: string; project_id: number | null; notes: string }
    > = {};
    for (const d of weekDays) {
      const ds = d.format('YYYY-MM-DD');
      for (const slot of ['上午', '下午']) {
        const existing = myRoster.find(
          (r) => r.avail_date === ds && r.time_slot === slot
        );
        next[`${ds}|${slot}`] = {
          status: existing?.status || (d.day() === 0 || d.day() === 6 ? '休息' : defaultStatus),
          project_id: existing?.project_id ?? null,
          notes: existing?.notes || '',
        };
      }
    }
    setDraftSlots(next);
    setEditWeekOpen(true);
  };

  const handleSaveMyWeek = async () => {
    if (!subiToken) return;
    setSavingWeek(true);
    try {
      const items = Object.entries(draftSlots).map(([key, val]) => {
        const [avail_date, time_slot] = key.split('|');
        return {
          avail_date,
          time_slot,
          status: val.status,
          project_id: val.project_id,
          notes: val.notes,
        };
      });
      const res = await batchSaveAvailability(subiToken, items);
      message.success(res.message || '本周排班已保存');
      setEditWeekOpen(false);
      await loadRoster();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '保存排班失败');
    } finally {
      setSavingWeek(false);
    }
  };

  const todayStr = dayjs().format('YYYY-MM-DD');

  return (
    <div>
      <div className="page-hero">
        <div>
          <div className="page-eyebrow">PROJECT CALENDAR & WEEKLY ROSTER</div>
          <h1 className="page-title">日历与科室周排班</h1>
          <p className="page-subtitle">
            一屏查看全月项目访视排期网格，以及临床研究部与受试库全员周排班矩阵与冲突预警。
          </p>
        </div>
      </div>

      <div className="cr-card">
        <Tabs
          defaultActiveKey="roster"
          items={[
            {
              key: 'roster',
              label: (
                <span>
                  <TeamOutlined /> 科室周排班与负荷
                </span>
              ),
              children: (
                <div>
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      marginBottom: 16,
                    }}
                  >
                    <Space wrap>
                      <Button
                        icon={<LeftOutlined />}
                        onClick={() => setWeekStart((w) => w.subtract(7, 'day'))}
                      >
                        上一周
                      </Button>
                      <Button onClick={() => setWeekStart(mondayOf(dayjs()))}>本周</Button>
                      <Button
                        icon={<RightOutlined />}
                        iconPosition="end"
                        onClick={() => setWeekStart((w) => w.add(7, 'day'))}
                      >
                        下一周
                      </Button>
                      <span
                        className="tabular-nums"
                        style={{ fontWeight: 700, color: '#0F172A', marginLeft: 6 }}
                      >
                        {weekStart.format('YYYY-MM-DD')} 至{' '}
                        {weekStart.add(6, 'day').format('YYYY-MM-DD')}
                      </span>
                    </Space>

                    <Space>
                      <Button
                        icon={<ReloadOutlined />}
                        onClick={() => void loadRoster()}
                        loading={rosterLoading}
                      >
                        刷新
                      </Button>
                      <Button
                        type="primary"
                        icon={<EditOutlined />}
                        onClick={openMyWeekDrawer}
                      >
                        填报我的本周排班
                      </Button>
                    </Space>
                  </div>

                  {conflicts.length > 0 && (
                    <Alert
                      type="warning"
                      showIcon
                      icon={<AlertOutlined />}
                      style={{ marginBottom: 14 }}
                      message={`本周检测到 ${conflicts.length} 条人员多项目排班冲突`}
                      description={conflicts
                        .slice(0, 4)
                        .map(
                          (c) =>
                            `${c.employee_full_name || c.employee_id}（${c.assignment_date} ${c.time_slot || ''}）：${c.projects.map((p) => p.project_name || `#${p.project_id}`).join(' / ')}`
                        )
                        .join('；')}
                    />
                  )}

                  {/* 7天在岗负荷条 */}
                  <div className="roster-heatmap-strip">
                    {weekDays.map((day, idx) => {
                      const ds = day.format('YYYY-MM-DD');
                      const activeCount =
                        rosterMatrixData.dayActiveCounts.get(ds)?.size || 0;
                      const isToday = ds === todayStr;
                      return (
                        <div
                          key={ds}
                          className="roster-heat-card"
                          style={
                            isToday
                              ? { borderColor: '#0D5C75', background: '#F2F9FC' }
                              : undefined
                          }
                        >
                          <div style={{ fontSize: 12, color: '#64748B', fontWeight: 600 }}>
                            {WEEKDAY_NAMES[idx]} ·{' '}
                            <span className="tabular-nums">{day.format('MM/DD')}</span>
                          </div>
                          <div
                            className="tabular-nums"
                            style={{
                              fontSize: 20,
                              fontWeight: 760,
                              color: activeCount > 0 ? '#0D5C75' : '#94A3B8',
                              marginTop: 4,
                            }}
                          >
                            {activeCount}
                            <span
                              style={{ fontSize: 11, fontWeight: 500, color: '#64748B' }}
                            >
                              {' '}
                              人在岗
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {rosterLoading && rosterMatrixData.members.length === 0 ? (
                    <Skeleton active paragraph={{ rows: 6 }} />
                  ) : (
                    <div className="roster-table-wrap">
                      <table className="roster-matrix">
                        <thead>
                          <tr>
                            <th>
                              人员（{rosterMatrixData.members.length}）
                            </th>
                            {weekDays.map((day, idx) => (
                              <th key={day.format('YYYY-MM-DD')}>
                                <div>{WEEKDAY_NAMES[idx]}</div>
                                <div
                                  className="tabular-nums"
                                  style={{ fontSize: 11, fontWeight: 500, color: '#64748B' }}
                                >
                                  {day.format('MM-DD')}
                                </div>
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {rosterMatrixData.members.map((member) => (
                            <tr key={member.employee_id}>
                              <td>
                                <div style={{ fontWeight: 650, color: '#0F172A' }}>
                                  {member.full_name}
                                </div>
                                <div style={{ fontSize: 11, color: '#94A3B8' }}>
                                  {member.department || member.employee_id}
                                </div>
                              </td>
                              {weekDays.map((day) => {
                                const ds = day.format('YYYY-MM-DD');
                                const recs =
                                  rosterMatrixData.cellMap.get(
                                    `${member.employee_id}|${ds}`
                                  ) || [];
                                return (
                                  <td key={ds}>
                                    {recs.length === 0 ? (
                                      <span style={{ color: '#CBD5E1', fontSize: 11 }}>
                                        —
                                      </span>
                                    ) : (
                                      recs.map((rec) => {
                                        const cls = classifyRosterSlot(rec.status);
                                        return (
                                          <div
                                            key={rec.id}
                                            className={`roster-slot-chip ${cls}`}
                                            title={[
                                              `${rec.time_slot}：${rec.status}`,
                                              rec.project_name,
                                              rec.notes,
                                            ]
                                              .filter(Boolean)
                                              .join(' · ')}
                                          >
                                            <span>
                                              <strong>{rec.time_slot}</strong> {rec.status}
                                            </span>
                                            {(rec.project_name || rec.notes) && (
                                              <span
                                                style={{
                                                  opacity: 0.85,
                                                  overflow: 'hidden',
                                                  textOverflow: 'ellipsis',
                                                  whiteSpace: 'nowrap',
                                                  maxWidth: 135,
                                                }}
                                              >
                                                {rec.project_name || rec.notes}
                                              </span>
                                            )}
                                          </div>
                                        );
                                      })
                                    )}
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ),
            },
            {
              key: 'calendar',
              label: (
                <span>
                  <CalendarOutlined /> 项目访视月历
                </span>
              ),
              children: (
                <div>
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      marginBottom: 16,
                    }}
                  >
                    <Space wrap>
                      <Button
                        icon={<LeftOutlined />}
                        onClick={() => setMonthCursor((m) => m.subtract(1, 'month'))}
                      >
                        上月
                      </Button>
                      <Button onClick={() => setMonthCursor(dayjs().startOf('month'))}>
                        本月
                      </Button>
                      <Button
                        icon={<RightOutlined />}
                        iconPosition="end"
                        onClick={() => setMonthCursor((m) => m.add(1, 'month'))}
                      >
                        下月
                      </Button>
                      <span
                        className="tabular-nums"
                        style={{
                          fontSize: 16,
                          fontWeight: 750,
                          color: '#0F172A',
                          marginLeft: 6,
                        }}
                      >
                        {monthCursor.format('YYYY 年 MM 月')}
                      </span>
                    </Space>

                    <Space wrap>
                      <Select
                        allowClear
                        showSearch
                        optionFilterProp="label"
                        placeholder="按项目筛选日历"
                        value={calProjectFilter}
                        onChange={setCalProjectFilter}
                        style={{ width: 220 }}
                        options={projects.map((p) => ({
                          value: p.id,
                          label: p.project_code ? `${p.project_code} · ${p.name}` : p.name,
                        }))}
                      />
                      <Button
                        icon={<ReloadOutlined />}
                        onClick={() => void loadCalendar()}
                        loading={calLoading}
                      >
                        刷新
                      </Button>
                      {canEditCalendar && (
                        <Button
                          type="primary"
                          icon={<PlusOutlined />}
                          onClick={() => openCreateEvent()}
                        >
                          新增日历事项
                        </Button>
                      )}
                    </Space>
                  </div>

                  <div className="cal-grid-wrap">
                    <div className="cal-weekdays">
                      {WEEKDAY_NAMES.map((w) => (
                        <div key={w} className="cal-weekday">
                          {w}
                        </div>
                      ))}
                    </div>
                    <div className="cal-days">
                      {calendarDays.map((day) => {
                        const ds = day.format('YYYY-MM-DD');
                        const isOther = day.month() !== monthCursor.month();
                        const isToday = ds === todayStr;
                        const dayEvents = eventsByDate.get(ds) || [];
                        return (
                          <div
                            key={ds}
                            className={`cal-cell${isOther ? ' other-month' : ''}${
                              isToday ? ' is-today' : ''
                            }`}
                          >
                            <div className="cal-day-head">
                              <span className="cal-day-num">{day.date()}</span>
                              {canEditCalendar && !isOther && (
                                <Button
                                  type="text"
                                  size="small"
                                  icon={<PlusOutlined style={{ fontSize: 11 }} />}
                                  onClick={() => openCreateEvent(ds)}
                                  style={{ width: 22, height: 22, padding: 0, color: '#94A3B8' }}
                                />
                              )}
                            </div>
                            {dayEvents.slice(0, 4).map((ev) => (
                              <div
                                key={ev.id}
                                className={`cal-event-chip ${
                                  ev.is_auto_generated ? 'visit' : 'manual'
                                }`}
                                onClick={() => setActiveEvent(ev)}
                                title={`${ev.time_slot} ${ev.title}${
                                  ev.project_name ? ` (${ev.project_name})` : ''
                                }`}
                              >
                                <span style={{ opacity: 0.75, marginRight: 4 }}>
                                  {ev.time_slot}
                                </span>
                                {ev.title}
                              </div>
                            ))}
                            {dayEvents.length > 4 && (
                              <div
                                style={{
                                  fontSize: 11,
                                  color: '#0D5C75',
                                  fontWeight: 600,
                                  paddingLeft: 4,
                                }}
                              >
                                +{dayEvents.length - 4} 项更多
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ),
            },
          ]}
        />
      </div>

      {/* 日历事项详情抽屉 */}
      <Drawer
        title={activeEvent?.title || '日历事项详情'}
        open={activeEvent !== null}
        onClose={() => setActiveEvent(null)}
        width={460}
        extra={
          activeEvent &&
          canEditCalendar &&
          activeEvent.project_id && (
            <Popconfirm
              title="确认删除该日历事项？"
              onConfirm={async () => {
                if (!subiToken) return;
                try {
                  await deleteCalendarEvent(subiToken, activeEvent.id);
                  message.success('日历事项已删除');
                  setActiveEvent(null);
                  await loadCalendar();
                } catch (err) {
                  message.error(err instanceof Error ? err.message : '删除失败');
                }
              }}
            >
              <Button danger size="small" icon={<DeleteOutlined />}>
                删除
              </Button>
            </Popconfirm>
          )
        }
      >
        {activeEvent && (
          <Space direction="vertical" size={16} style={{ width: '100%' }}>
            <Descriptions column={1} bordered size="small">
              <Descriptions.Item label="日期与时段">
                <span className="tabular-nums">
                  {activeEvent.event_date} · {activeEvent.time_slot}
                </span>
              </Descriptions.Item>
              <Descriptions.Item label="所属项目">
                {activeEvent.project_name || '—'}
              </Descriptions.Item>
              <Descriptions.Item label="事项来源">
                <StatusPill
                  label={activeEvent.is_auto_generated ? '访视节点自动同步' : '手动维护'}
                  tone={activeEvent.is_auto_generated ? 'blue' : 'green'}
                />
              </Descriptions.Item>
              <Descriptions.Item label="备注">
                {activeEvent.notes || '无备注'}
              </Descriptions.Item>
            </Descriptions>

            <div>
              <div style={{ fontWeight: 700, marginBottom: 8 }}>已指派人员</div>
              {!activeEvent.assignments || activeEvent.assignments.length === 0 ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无岗位指派" />
              ) : (
                <Space wrap>
                  {activeEvent.assignments.map((a) => (
                    <Tag key={a.id} color="cyan">
                      {a.employee_full_name || a.employee_id}
                      {a.role_name ? `（${a.role_name}）` : ''}
                    </Tag>
                  ))}
                </Space>
              )}
            </div>
          </Space>
        )}
      </Drawer>

      {/* 新增日历事项抽屉 */}
      <Drawer
        title="新增项目日历事项"
        open={createEventOpen}
        onClose={() => setCreateEventOpen(false)}
        width={480}
        extra={
          <Space>
            <Button onClick={() => setCreateEventOpen(false)}>取消</Button>
            <Button
              type="primary"
              loading={creatingEvent}
              onClick={() => void handleCreateEvent()}
            >
              保存事项
            </Button>
          </Space>
        }
      >
        <Form form={eventForm} layout="vertical">
          <Form.Item
            name="project_id"
            label="关联项目"
            rules={[{ required: true, message: '请选择关联项目' }]}
          >
            <Select
              showSearch
              optionFilterProp="label"
              placeholder="选择项目"
              options={projects.map((p) => ({
                value: p.id,
                label: p.project_code ? `${p.project_code} · ${p.name}` : p.name,
              }))}
            />
          </Form.Item>
          <Form.Item
            name="title"
            label="事项名称"
            rules={[{ required: true, message: '请输入事项名称' }]}
          >
            <Input placeholder="如：D14 访视检测 / 方案启动会" />
          </Form.Item>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Form.Item
              name="event_date"
              label="日期"
              rules={[{ required: true, message: '请选择日期' }]}
            >
              <DatePicker style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="time_slot" label="时段">
              <Select
                options={(meta?.time_slots || ['上午', '下午', '晚上']).map((s) => ({
                  label: s,
                  value: s,
                }))}
              />
            </Form.Item>
          </div>
          <Form.Item name="notes" label="备注">
            <Input.TextArea rows={3} placeholder="可选备注说明" />
          </Form.Item>
        </Form>
      </Drawer>

      {/* 填报本人本周排班抽屉 */}
      <Drawer
        title={`填报本周排班（${weekStart.format('MM/DD')} - ${weekStart
          .add(6, 'day')
          .format('MM/DD')}）`}
        open={editWeekOpen}
        onClose={() => setEditWeekOpen(false)}
        width={780}
        extra={
          <Space>
            <Button onClick={() => setEditWeekOpen(false)}>取消</Button>
            <Button
              type="primary"
              loading={savingWeek}
              onClick={() => void handleSaveMyWeek()}
            >
              提交本周排班
            </Button>
          </Space>
        }
      >
        <Space direction="vertical" size={10} style={{ width: '100%' }}>
          {weekDays.map((day, idx) => {
            const ds = day.format('YYYY-MM-DD');
            return (
              <div
                key={ds}
                style={{
                  border: '1px solid #E2E8F0',
                  borderRadius: 12,
                  padding: '10px 14px',
                  background: '#FAFBFD',
                }}
              >
                <div
                  className="tabular-nums"
                  style={{ fontWeight: 700, color: '#0F172A', marginBottom: 8 }}
                >
                  {WEEKDAY_NAMES[idx]} · {ds}
                </div>
                {(['上午', '下午'] as const).map((slot) => {
                  const key = `${ds}|${slot}`;
                  const cell = draftSlots[key] || {
                    status: '可用',
                    project_id: null,
                    notes: '',
                  };
                  return (
                    <div
                      key={slot}
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '52px 135px 210px 1fr',
                        gap: 8,
                        alignItems: 'center',
                        marginBottom: slot === '上午' ? 8 : 0,
                      }}
                    >
                      <StatusPill label={slot} tone={slot === '上午' ? 'blue' : 'teal'} />
                      <Select
                        size="small"
                        value={cell.status}
                        options={(
                          meta?.availability_statuses || [
                            '可用',
                            '项目执行',
                            '休息',
                            '出差',
                            '请假',
                          ]
                        ).map((s) => ({ label: s, value: s }))}
                        onChange={(v) =>
                          setDraftSlots((prev) => ({
                            ...prev,
                            [key]: { ...cell, status: v },
                          }))
                        }
                      />
                      <Select
                        size="small"
                        allowClear
                        showSearch
                        optionFilterProp="label"
                        placeholder="关联项目（可选）"
                        value={cell.project_id ?? undefined}
                        options={projects.map((p) => ({
                          value: p.id,
                          label: p.project_code ? `${p.project_code} · ${p.name}` : p.name,
                        }))}
                        onChange={(v) =>
                          setDraftSlots((prev) => ({
                            ...prev,
                            [key]: { ...cell, project_id: v ?? null },
                          }))
                        }
                      />
                      <Input
                        size="small"
                        placeholder="工作内容 / 备注"
                        value={cell.notes}
                        onChange={(e) =>
                          setDraftSlots((prev) => ({
                            ...prev,
                            [key]: { ...cell, notes: e.target.value },
                          }))
                        }
                      />
                    </div>
                  );
                })}
              </div>
            );
          })}
        </Space>
      </Drawer>
    </div>
  );
}
