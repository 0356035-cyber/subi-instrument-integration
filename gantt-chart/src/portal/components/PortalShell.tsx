import {
  AppstoreOutlined,
  BellOutlined,
  BookOutlined,
  CalendarOutlined,
  CheckOutlined,
  ExportOutlined,
  FileDoneOutlined,
  FolderOpenOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  SafetyCertificateOutlined,
  ScheduleOutlined,
} from '@ant-design/icons';
import {
  Badge,
  Breadcrumb,
  Button,
  Drawer,
  Dropdown,
  Empty,
  Layout,
  Space,
  Tooltip,
  message,
} from 'antd';
import type { MenuProps } from 'antd';
import { useState, type ReactNode } from 'react';
import type { PortalRoute } from '../api/types';
import { useAuthStore } from '../store/authStore';

const { Sider, Header, Content } = Layout;

const ROLE_LABELS: Record<string, string> = {
  admin: '临床研究部主任',
  schedule_manager: '科室主任',
  system_maintainer: '系统维护员',
  editor: '编辑者',
  viewer: '查看者',
};

const ROUTE_META: Record<PortalRoute, { group: string; label: string }> = {
  dashboard: { group: '总览', label: '一体化驾驶舱' },
  projects: { group: 'Sub-I 临床研究', label: '临床研究项目中心' },
  schedule: { group: 'Sub-I 临床研究', label: '日历与科室周排班' },
  documents: { group: 'Sub-I 临床研究', label: '通用资料库' },
  worklogs: { group: '个人实绩', label: '工作记录与月报' },
  gantt: { group: '检测排程', label: '检测排程甘特图' },
  training: { group: '培训与仪器系统', label: '培训与授权中心' },
};

function getLegacyHostUrl(port: number): string {
  if (typeof window === 'undefined') return `http://127.0.0.1:${port}`;
  return `${window.location.protocol}//${window.location.hostname}:${port}`;
}

export function PortalShell({
  activeRoute,
  onNavigate,
  projectCount,
  docCount,
  expiringCount,
  children,
}: {
  activeRoute: PortalRoute;
  onNavigate: (route: PortalRoute) => void;
  projectCount?: number;
  docCount?: number;
  expiringCount?: number;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const {
    subiUser,
    trainingUser,
    pendingChanges,
    dismissPendingChanges,
    logoutAll,
  } = useAuthStore();

  const totalNotifs = pendingChanges.length;
  const userName = subiUser?.full_name || subiUser?.employee_id || '用户';
  const roleLabel = ROLE_LABELS[subiUser?.role || ''] || subiUser?.role || '成员';
  const avatarChar = userName.slice(-2);

  const userMenuItems: MenuProps['items'] = [
    {
      key: 'info',
      disabled: true,
      label: (
        <div style={{ padding: '2px 0' }}>
          <div style={{ fontWeight: 700, color: '#0F172A' }}>
            {userName}（{subiUser?.employee_id}）
          </div>
          <div style={{ fontSize: 12, color: '#64748B' }}>
            {roleLabel}
            {subiUser?.job_title ? ` · ${subiUser.job_title}` : ''}
          </div>
        </div>
      ),
    },
    { type: 'divider' },
    {
      key: 'legacy-subi',
      icon: <ExportOutlined />,
      label: '打开旧版 Sub-I (:8510)',
      onClick: () => window.open(getLegacyHostUrl(8510), '_blank', 'noopener'),
    },
    {
      key: 'legacy-training',
      icon: <ExportOutlined />,
      label: '打开旧版培训系统 (:8501)',
      onClick: () => window.open(getLegacyHostUrl(8501), '_blank', 'noopener'),
    },
    { type: 'divider' },
    {
      key: 'logout',
      danger: true,
      icon: <LogoutOutlined />,
      label: '退出登录',
      onClick: () => {
        logoutAll();
        message.success('已退出一体化工作台');
      },
    },
  ];

  const navGroups: Array<{
    label: string;
    items: Array<{
      key: PortalRoute;
      label: string;
      icon: ReactNode;
      badge?: number;
      badgeWarn?: boolean;
    }>;
  }> = [
    {
      label: '工作台',
      items: [
        { key: 'dashboard', label: '一体化驾驶舱', icon: <AppstoreOutlined /> },
      ],
    },
    {
      label: 'Sub-I 临床研究',
      items: [
        {
          key: 'projects',
          label: '项目中心',
          icon: <FolderOpenOutlined />,
          badge: projectCount,
        },
        {
          key: 'schedule',
          label: '日历与周排班',
          icon: <ScheduleOutlined />,
        },
        {
          key: 'documents',
          label: '通用资料库',
          icon: <BookOutlined />,
          badge: docCount,
        },
        { key: 'gantt', label: '检测排程甘特图', icon: <CalendarOutlined /> },
      ],
    },
    {
      label: '个人实绩',
      items: [
        {
          key: 'worklogs',
          label: '工作记录与月报',
          icon: <FileDoneOutlined />,
        },
      ],
    },
    {
      label: '培训与仪器授权',
      items: [
        {
          key: 'training',
          label: '培训与授权中心',
          icon: <SafetyCertificateOutlined />,
          badge: expiringCount && expiringCount > 0 ? expiringCount : undefined,
          badgeWarn: Boolean(expiringCount && expiringCount > 0),
        },
      ],
    },
  ];

  const currentMeta = ROUTE_META[activeRoute];

  return (
    <Layout className="portal-shell">
      <Sider
        width={244}
        collapsedWidth={72}
        collapsed={collapsed}
        className="portal-sider"
        theme="light"
      >
        <div className="portal-sider-inner">
          <div className="portal-brand" onClick={() => onNavigate('dashboard')}>
            <div className="portal-brand-logo">SI</div>
            {!collapsed && (
              <div className="portal-brand-text">
                <div className="portal-brand-name">Sub-I 工作台</div>
                <div className="portal-brand-sub">临床研究 · 培训授权</div>
              </div>
            )}
          </div>

          <div className="portal-nav-scroll">
            {navGroups.map((group) => (
              <div key={group.label}>
                {!collapsed && (
                  <div className="portal-nav-group-label">{group.label}</div>
                )}
                {group.items.map((item) => {
                  const active = activeRoute === item.key;
                  const button = (
                    <button
                      key={item.key}
                      type="button"
                      className={`portal-nav-item${active ? ' active' : ''}`}
                      onClick={() => onNavigate(item.key)}
                      style={
                        collapsed
                          ? { justifyContent: 'center', padding: '10px 0' }
                          : undefined
                      }
                    >
                      <span className="portal-nav-item-left">
                        <span className="portal-nav-icon">{item.icon}</span>
                        {!collapsed && <span>{item.label}</span>}
                      </span>
                      {!collapsed && item.badge !== undefined && (
                        <span
                          className={`portal-nav-badge${item.badgeWarn ? ' warn' : ''}`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                  return collapsed ? (
                    <Tooltip key={item.key} title={item.label} placement="right">
                      {button}
                    </Tooltip>
                  ) : (
                    button
                  );
                })}
              </div>
            ))}
          </div>

          {!collapsed && (
            <div className="portal-sider-footer">
              <div className="portal-legacy-box">
                <div className="portal-legacy-title">旧版功能直达（平滑过渡）</div>
                <div className="portal-legacy-links">
                  <a
                    className="portal-legacy-link"
                    href={getLegacyHostUrl(8510)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Sub-I <ExportOutlined style={{ fontSize: 10 }} />
                  </a>
                  <a
                    className="portal-legacy-link"
                    href={getLegacyHostUrl(8501)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    培训 <ExportOutlined style={{ fontSize: 10 }} />
                  </a>
                </div>
              </div>
            </div>
          )}
        </div>
      </Sider>

      <Layout style={{ background: 'transparent', minWidth: 0 }}>
        <Header className="portal-header">
          <div className="portal-header-left">
            <Button
              type="text"
              icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
              onClick={() => setCollapsed((v) => !v)}
              style={{ color: '#475569' }}
            />
            <Breadcrumb
              items={[
                { title: currentMeta.group },
                {
                  title: (
                    <strong style={{ color: '#0F172A' }}>{currentMeta.label}</strong>
                  ),
                },
              ]}
            />
          </div>

          <div className="portal-header-right">
            <Tooltip title="Sub-I 临床研究后端 (:8001) 与 培训授权后端 (:8000) 独立运行状态">
              <span className="portal-sys-status">
                <span className="portal-status-dot online" />
                Sub-I 已连接
                <span style={{ color: '#CBD5E1' }}>|</span>
                <span
                  className={`portal-status-dot ${trainingUser ? 'online' : 'warn'}`}
                />
                {trainingUser ? '培训系统已连通' : '培训待登录'}
              </span>
            </Tooltip>

            <Badge count={totalNotifs} size="small" offset={[-2, 2]}>
              <Button
                type="text"
                shape="circle"
                icon={<BellOutlined style={{ fontSize: 16, color: '#475569' }} />}
                onClick={() => setNotifOpen(true)}
              />
            </Badge>

            <Dropdown
              menu={{ items: userMenuItems }}
              trigger={['click']}
              placement="bottomRight"
            >
              <div className="portal-user-chip">
                <div className="portal-user-avatar">{avatarChar}</div>
                <div>
                  <div className="portal-user-chip-name">{userName}</div>
                  <div className="portal-user-chip-role">{roleLabel}</div>
                </div>
              </div>
            </Dropdown>
          </div>
        </Header>

        <Content
          className={`portal-content${activeRoute === 'gantt' ? ' full-bleed' : ''}`}
        >
          {children}
        </Content>
      </Layout>

      <Drawer
        title={`待处理变更提醒（${pendingChanges.length}）`}
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        width={420}
        extra={
          pendingChanges.length > 0 && (
            <Button
              size="small"
              type="primary"
              icon={<CheckOutlined />}
              onClick={async () => {
                await dismissPendingChanges();
                message.success('已全部标为已读');
              }}
            >
              全部已读
            </Button>
          )
        }
      >
        {pendingChanges.length === 0 ? (
          <Empty description="暂无待处理项目变更提醒" />
        ) : (
          <Space direction="vertical" size={10} style={{ width: '100%' }}>
            {pendingChanges.map((item) => (
              <div
                key={item.id}
                className="cr-card"
                style={{ padding: '12px 14px', borderRadius: 12 }}
              >
                <div style={{ fontWeight: 650, color: '#0F172A', marginBottom: 4 }}>
                  {item.project_name || `项目 #${item.project_id}`}
                </div>
                <div style={{ fontSize: 13, color: '#334155', marginBottom: 6 }}>
                  {item.summary || item.action}
                </div>
                <div style={{ fontSize: 12, color: '#94A3B8' }}>
                  操作人：{item.actor_name || item.actor_employee_id} ·{' '}
                  {(item.created_at || '').slice(0, 16).replace('T', ' ')}
                </div>
              </div>
            ))}
          </Space>
        )}
      </Drawer>
    </Layout>
  );
}
