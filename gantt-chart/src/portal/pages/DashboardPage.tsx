import {
  AlertOutlined,
  ArrowRightOutlined,
  CalendarOutlined,
  CheckCircleOutlined,
  FileTextOutlined,
  FolderOpenOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
} from '@ant-design/icons';
import { Button, Empty, Skeleton, Space } from 'antd';
import dayjs from 'dayjs';
import { useMemo } from 'react';
import type {
  DocumentItem,
  ExpiringAuthorization,
  PortalRoute,
  ProjectItem,
  TrainingAuthorization,
  TrainingInstrument,
} from '../api/types';
import { DonutChart, HorizontalBarChart } from '../components/Charts';
import {
  StatusPill,
  projectStatusTone,
  reportProgressTone,
} from '../components/StatusPill';
import { useAuthStore } from '../store/authStore';

export interface DashboardData {
  loading: boolean;
  projects: ProjectItem[];
  generalDocs: DocumentItem[];
  trainingInstruments: TrainingInstrument[];
  trainingAuthorizations: TrainingAuthorization[];
  expiringAuths: ExpiringAuthorization[];
  onRefresh: () => void;
  onNavigate: (route: PortalRoute) => void;
  onOpenProject: (projectId: number) => void;
}

export function DashboardPage({
  loading,
  projects,
  generalDocs,
  trainingInstruments,
  trainingAuthorizations,
  expiringAuths,
  onRefresh,
  onNavigate,
  onOpenProject,
}: DashboardData) {
  const { subiUser, trainingUser } = useAuthStore();

  const stats = useMemo(() => {
    const inProgress = projects.filter((p) => p.status === '进行中').length;
    const preparing = projects.filter((p) => p.status === '筹备中').length;
    const completed = projects.filter((p) => p.status === '已完成').length;
    const paused = projects.filter((p) => p.status === '暂停').length;

    const reportFinal = projects.filter(
      (p) => p.report_progress === '已完成正式报告'
    ).length;
    const reportReview = projects.filter(
      (p) => p.report_progress === '已发申办方审核'
    ).length;
    const reportDraft = projects.filter(
      (p) => p.report_progress === '已完成草稿'
    ).length;
    const reportNotStarted = Math.max(
      projects.length - reportFinal - reportReview - reportDraft,
      0
    );

    const activeAuthUsers = new Set(
      trainingAuthorizations
        .filter((a) => a.is_effective || (a.is_authorized && !a.is_expired))
        .map((a) => a.user_id)
    ).size;

    const urgentExpiring = expiringAuths.filter(
      (e) => (e.days_until_expiry ?? 99) <= 7
    ).length;

    return {
      inProgress,
      preparing,
      completed,
      paused,
      reportFinal,
      reportReview,
      reportDraft,
      reportNotStarted,
      activeAuthUsers,
      urgentExpiring,
    };
  }, [projects, trainingAuthorizations, expiringAuths]);

  const announcements = useMemo(() => {
    return generalDocs
      .filter((d) => d.category === '最新通告')
      .sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''))
      .slice(0, 5);
  }, [generalDocs]);

  const recentProjects = useMemo(() => {
    return [...projects]
      .sort((a, b) => {
        const aRank = a.status === '进行中' ? 1 : 0;
        const bRank = b.status === '进行中' ? 1 : 0;
        if (aRank !== bRank) return bRank - aRank;
        return (b.updated_at || '').localeCompare(a.updated_at || '');
      })
      .slice(0, 6);
  }, [projects]);

  const statusDonutData = [
    { key: '进行中', label: '进行中', value: stats.inProgress, color: '#0D8A6A' },
    { key: '筹备中', label: '筹备中', value: stats.preparing, color: '#D9822B' },
    { key: '已完成', label: '已完成', value: stats.completed, color: '#64748B' },
    { key: '暂停', label: '暂停', value: stats.paused, color: '#C93B3B' },
  ];

  const reportBarData = [
    {
      key: 'final',
      label: '已完成正式报告',
      value: stats.reportFinal,
      maxValue: Math.max(projects.length, 1),
      color: 'linear-gradient(90deg, #0D8A6A 0%, #10B981 100%)',
    },
    {
      key: 'review',
      label: '已发申办方审核',
      value: stats.reportReview,
      maxValue: Math.max(projects.length, 1),
      color: 'linear-gradient(90deg, #0D5C75 0%, #2B8CB0 100%)',
    },
    {
      key: 'draft',
      label: '已完成草稿',
      value: stats.reportDraft,
      maxValue: Math.max(projects.length, 1),
      color: 'linear-gradient(90deg, #0F8B8D 0%, #22B8B8 100%)',
    },
    {
      key: 'none',
      label: '未启动报告',
      value: stats.reportNotStarted,
      maxValue: Math.max(projects.length, 1),
      color: '#CBD5E1',
    },
  ];

  return (
    <div>
      <div className="page-hero">
        <div>
          <div className="page-eyebrow">
            UNIFIED CLINICAL COCKPIT · {dayjs().format('YYYY年MM月DD日')}
          </div>
          <h1 className="page-title">
            欢迎回来，{subiUser?.full_name || subiUser?.employee_id}
          </h1>
          <p className="page-subtitle">
            一屏统筹 Sub-I 临床研究项目进展、资料更新与仪器培训授权预警。
          </p>
        </div>
        <Space wrap>
          <Button icon={<ReloadOutlined />} onClick={onRefresh} loading={loading}>
            刷新数据
          </Button>
          <Button icon={<CalendarOutlined />} onClick={() => onNavigate('gantt')}>
            检测排程甘特图
          </Button>
          <Button
            type="primary"
            icon={<FolderOpenOutlined />}
            onClick={() => onNavigate('projects')}
          >
            进入项目中心
          </Button>
        </Space>
      </div>

      {/* KPI 行 */}
      <div className="kpi-grid">
        <div className="kpi-card" onClick={() => onNavigate('projects')} style={{ cursor: 'pointer' }}>
          <div className="kpi-card-top">
            <span className="kpi-label">临床研究项目</span>
            <span className="kpi-icon-badge blue">
              <FolderOpenOutlined />
            </span>
          </div>
          <div className="kpi-value">{projects.length}</div>
          <div className="kpi-foot">
            <span>进行中 {stats.inProgress} · 筹备中 {stats.preparing}</span>
            <ArrowRightOutlined style={{ fontSize: 11 }} />
          </div>
        </div>

        <div className="kpi-card" onClick={() => onNavigate('projects')} style={{ cursor: 'pointer' }}>
          <div className="kpi-card-top">
            <span className="kpi-label">正式报告交付</span>
            <span className="kpi-icon-badge green">
              <CheckCircleOutlined />
            </span>
          </div>
          <div className="kpi-value">{stats.reportFinal}</div>
          <div className="kpi-foot">
            <span>草稿/审核中 {stats.reportDraft + stats.reportReview} 个</span>
            <span className="tabular-nums">
              {projects.length > 0
                ? `${Math.round((stats.reportFinal / projects.length) * 100)}%`
                : '0%'}
            </span>
          </div>
        </div>

        <div className="kpi-card" onClick={() => onNavigate('training')} style={{ cursor: 'pointer' }}>
          <div className="kpi-card-top">
            <span className="kpi-label">仪器授权概览</span>
            <span className="kpi-icon-badge teal">
              <SafetyCertificateOutlined />
            </span>
          </div>
          <div className="kpi-value">
            {trainingUser ? stats.activeAuthUsers : trainingInstruments.length}
          </div>
          <div className="kpi-foot">
            <span>
              {trainingUser
                ? `有效授权人数 · 仪器 ${trainingInstruments.length} 台`
                : `在册仪器数（点击连通培训详情）`}
            </span>
            <ArrowRightOutlined style={{ fontSize: 11 }} />
          </div>
        </div>

        <div className="kpi-card" onClick={() => onNavigate('training')} style={{ cursor: 'pointer' }}>
          <div className="kpi-card-top">
            <span className="kpi-label">30 天到期授权预警</span>
            <span
              className={`kpi-icon-badge ${
                expiringAuths.length > 0 ? 'amber' : 'green'
              }`}
            >
              <AlertOutlined />
            </span>
          </div>
          <div className="kpi-value">
            {trainingUser ? expiringAuths.length : '—'}
          </div>
          <div className="kpi-foot">
            <span>
              {!trainingUser
                ? '前往培训中心登录查看'
                : expiringAuths.length === 0
                  ? '暂无临期授权，状态良好'
                  : `其中 ${stats.urgentExpiring} 条 7 天内到期`}
            </span>
            <ArrowRightOutlined style={{ fontSize: 11 }} />
          </div>
        </div>
      </div>

      {/* 可视化图表行 */}
      <div className="dash-grid-2">
        <div className="cr-card">
          <div className="cr-card-header">
            <div>
              <h3 className="cr-card-title">项目状态分布</h3>
              <div className="cr-card-subtitle">鼠标悬停查看各阶段项目占比</div>
            </div>
            <StatusPill label={`共 ${projects.length} 项`} tone="blue" />
          </div>
          {loading && projects.length === 0 ? (
            <Skeleton active paragraph={{ rows: 4 }} />
          ) : (
            <DonutChart data={statusDonutData} centerLabel="项目总数" />
          )}
        </div>

        <div className="cr-card">
          <div className="cr-card-header">
            <div>
              <h3 className="cr-card-title">报告交付进度分布</h3>
              <div className="cr-card-subtitle">实时聚合各项目人工维护的报告进展状态</div>
            </div>
            <Button
              type="link"
              size="small"
              onClick={() => onNavigate('projects')}
              style={{ padding: 0 }}
            >
              管理项目 <ArrowRightOutlined />
            </Button>
          </div>
          {loading && projects.length === 0 ? (
            <Skeleton active paragraph={{ rows: 4 }} />
          ) : (
            <HorizontalBarChart data={reportBarData} />
          )}
        </div>
      </div>

      {/* 业务动态行 */}
      <div className="dash-grid-wide">
        <div className="cr-card">
          <div className="cr-card-header">
            <div>
              <h3 className="cr-card-title">重点与进行中项目</h3>
              <div className="cr-card-subtitle">点击任意项目直接进入工作台详情</div>
            </div>
            <Button
              size="small"
              onClick={() => onNavigate('projects')}
              icon={<ArrowRightOutlined />}
              iconPosition="end"
            >
              全部项目
            </Button>
          </div>
          {loading && recentProjects.length === 0 ? (
            <Skeleton active paragraph={{ rows: 5 }} />
          ) : recentProjects.length === 0 ? (
            <Empty description="暂无可见临床研究项目" />
          ) : (
            <div>
              {recentProjects.map((proj) => (
                <div
                  key={proj.id}
                  className="clean-list-row clickable"
                  onClick={() => onOpenProject(proj.id)}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div
                      style={{
                        fontWeight: 650,
                        fontSize: 14,
                        color: '#0F172A',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {proj.name}
                    </div>
                    <div
                      style={{
                        marginTop: 4,
                        display: 'flex',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 8,
                        fontSize: 12,
                        color: '#64748B',
                      }}
                    >
                      <span className="tabular-nums">
                        {proj.project_code || '未编号'}
                      </span>
                      <span>·</span>
                      <span>{proj.sponsor || '未填申办方'}</span>
                      <span>·</span>
                      <span className="tabular-nums">
                        资料 {proj.document_count} 份
                      </span>
                    </div>
                  </div>
                  <Space size={6}>
                    <StatusPill
                      label={proj.status || '未填'}
                      tone={projectStatusTone(proj.status)}
                      dot
                    />
                    <StatusPill
                      label={proj.report_progress || '未启动'}
                      tone={reportProgressTone(proj.report_progress)}
                    />
                  </Space>
                </div>
              ))}
            </div>
          )}
        </div>

        <Space direction="vertical" size={18} style={{ width: '100%' }}>
          {/* 30天即将到期授权 */}
          <div className="cr-card">
            <div className="cr-card-header">
              <div>
                <h3 className="cr-card-title">即将到期仪器授权</h3>
                <div className="cr-card-subtitle">来自培训授权系统（未来 30 天）</div>
              </div>
              <Button
                type="link"
                size="small"
                onClick={() => onNavigate('training')}
                style={{ padding: 0 }}
              >
                培训中心 <ArrowRightOutlined />
              </Button>
            </div>
            {!trainingUser ? (
              <div style={{ padding: '10px 4px', color: '#64748B', fontSize: 13 }}>
                当前培训系统会话未连通，可点击右上角进入「培训与授权中心」单独登录查看完整预警清单。
              </div>
            ) : expiringAuths.length === 0 ? (
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: 10,
                  background: '#F4FCF9',
                  border: '1px solid #BAE8D7',
                  color: '#0B6E53',
                  fontSize: 13,
                  fontWeight: 500,
                }}
              >
                未来 30 天内暂无即将到期的仪器授权。
              </div>
            ) : (
              <div>
                {expiringAuths.slice(0, 5).map((item) => {
                  const days = item.days_until_expiry ?? 0;
                  const tone = days <= 0 ? 'red' : days <= 7 ? 'red' : 'amber';
                  const badgeText =
                    days <= 0 ? '已过期' : `剩 ${days} 天`;
                  return (
                    <div key={item.id} className="clean-list-row">
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: 13.5, color: '#0F172A' }}>
                          {item.user_name || '—'} · {item.instrument_name || '—'}
                        </div>
                        <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>
                          有效期至 {item.expiry_date || '—'}
                        </div>
                      </div>
                      <StatusPill label={badgeText} tone={tone} />
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 科室最新通告 */}
          <div className="cr-card">
            <div className="cr-card-header">
              <div>
                <h3 className="cr-card-title">科室最新通告</h3>
                <div className="cr-card-subtitle">Sub-I 通用资料库置顶通知</div>
              </div>
              <FileTextOutlined style={{ color: '#94A3B8' }} />
            </div>
            {announcements.length === 0 ? (
              <div style={{ fontSize: 13, color: '#94A3B8', padding: '8px 0' }}>
                暂无最新通告。
              </div>
            ) : (
              <div>
                {announcements.map((doc) => (
                  <div key={doc.id} className="clean-list-row">
                    <span
                      style={{
                        fontSize: 13.5,
                        fontWeight: 550,
                        color: '#0F172A',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {doc.title}
                    </span>
                    <span
                      className="tabular-nums"
                      style={{ fontSize: 12, color: '#94A3B8', flexShrink: 0 }}
                    >
                      {(doc.updated_at || doc.created_at || '').slice(0, 10)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Space>
      </div>
    </div>
  );
}
