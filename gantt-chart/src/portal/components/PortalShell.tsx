import {
  AppstoreOutlined,
  BellOutlined,
  BookOutlined,
  CalendarOutlined,
  CheckOutlined,
  ExportOutlined,
  FileDoneOutlined,
  FolderOpenOutlined,
  KeyOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  SafetyCertificateOutlined,
  ScheduleOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import {
  Badge,
  Breadcrumb,
  Button,
  Drawer,
  Dropdown,
  Empty,
  Form,
  Input,
  Layout,
  Modal,
  Space,
  Tag,
  Tooltip,
  message,
} from 'antd';
import type { MenuProps } from 'antd';
import { useMemo, useState, type ReactNode } from 'react';
import type { PortalRoute } from '../api/types';
import { useAuthStore } from '../store/authStore';

const { Sider, Header, Content } = Layout;

const ROUTE_META: Record<PortalRoute, { group: string; label: string }> = {
  dashboard: { group: '工作台', label: '一体化驾驶舱' },
  projects: { group: '临床研究', label: '临床研究项目中心' },
  schedule: { group: '临床研究', label: '日历与科室周排班' },
  documents: { group: '公共与资料', label: '通用资料库' },
  worklogs: { group: '个人实绩', label: '工作记录与月报' },
  gantt: { group: '临床研究', label: '检测排程甘特图' },
  training: { group: '仪器与培训授权', label: '培训与授权中心' },
  org_admin: { group: '平台管理', label: '组织与权限管理' },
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
  const [pwdModalOpen, setPwdModalOpen] = useState(false);
  const [pwdSaving, setPwdSaving] = useState(false);
  const [pwdForm] = Form.useForm();

  const {
    portalProfile,
    visibleModules,
    pendingChanges,
    changePassword,
    dismissPendingChanges,
    logoutAll,
  } = useAuthStore();

  const totalNotifs = pendingChanges.length;
  const userName = portalProfile?.full_name || portalProfile?.employee_id || '用户';
  const deptLabel =
    portalProfile?.departments.map((d) => d.name).join(' / ') || '本科室在岗';
  const posLabel =
    portalProfile?.positions.map((p) => p.name).join(' · ') || '在岗人员';
  const avatarChar = userName.slice(-2);

  const visibleSet = useMemo(() => new Set(visibleModules), [visibleModules]);

  const handleChangeOwnPassword = async () => {
    const v = await pwdForm.validateFields();
    if (v.newPassword !== v.confirmPassword) {
      message.error('两次输入的新密码不一致');
      return;
    }
    setPwdSaving(true);
    try {
      await changePassword(v.oldPassword, v.newPassword);
      message.success('平台登录密码修改成功');
      setPwdModalOpen(false);
      pwdForm.resetFields();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '修改密码失败');
    } finally {
      setPwdSaving(false);
    }
  };

  const userMenuItems: MenuProps['items'] = [
    {
      key: 'info',
      disabled: true,
      label: (
        <div style={{ padding: '4px 0', maxWidth: 260 }}>
          <div style={{ fontWeight: 700, color: '#0F172A' }}>
            {userName}（{portalProfile?.employee_id}）
          </div>
          <div style={{ fontSize: 12, color: '#2563EB', marginTop: 2 }}>{deptLabel}</div>
          <div style={{ marginTop: 6 }}>
            <Space size={[4, 4]} wrap>
              {(portalProfile?.positions || []).map((p) => (
                <Tag key={p.code} color="geekblue" style={{ marginInlineEnd: 0, fontSize: 11 }}>
                  {p.name}
                </Tag>
              ))}
            </Space>
          </div>
        </div>
      ),
    },
    { type: 'divider' },
    {
      key: 'change-pwd',
      icon: <KeyOutlined />,
      label: '修改平台登录密码',
      onClick: () => setPwdModalOpen(true),
    },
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

  const allNavGroups: Array<{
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
      label: '工作台与公共板块',
      items: [
        { key: 'dashboard', label: '一体化驾驶舱', icon: <AppstoreOutlined /> },
        {
          key: 'documents',
          label: '通用资料库',
          icon: <BookOutlined />,
          badge: docCount,
        },
        {
          key: 'worklogs',
          label: '工作记录与月报',
          icon: <FileDoneOutlined />,
        },
      ],
    },
    {
      label: '临床研究板块',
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
        { key: 'gantt', label: '检测排程甘特图', icon: <CalendarOutlined /> },
      ],
    },
    {
      label: '仪器与培训授权',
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
    {
      label: '平台管理',
      items: [
        {
          key: 'org_admin',
          label: '组织与权限管理',
          icon: <TeamOutlined />,
        },
      ],
    },
  ];

  const navGroups = allNavGroups
    .map((g) => ({
      ...g,
      items: g.items.filter(
        (item) => visibleSet.size === 0 || visibleSet.has(item.key)
      ),
    }))
    .filter((g) => g.items.length > 0);

  const currentMeta = ROUTE_META[activeRoute] || ROUTE_META.dashboard;
  const scopeLabel =
    portalProfile?.training_capabilities.scope === 'all'
      ? '全科室视角'
      : portalProfile?.training_capabilities.scope === 'dept'
      ? '本部门视角'
      : '本人视角';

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
                <div className="portal-brand-name">科室一体化工作台</div>
                <div className="portal-brand-sub">{deptLabel}</div>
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
                <div className="portal-legacy-title">旧版系统直达（独立登录）</div>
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
            <Tooltip title={`独立认证会话已连通（培训与授权权限范围：${scopeLabel}）`}>
              <span className="portal-sys-status">
                <span className="portal-status-dot online" />
                独立认证 · {deptLabel}
                <span style={{ color: '#CBD5E1' }}>|</span>
                <span>{scopeLabel}</span>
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
                  <div
                    className="portal-user-chip-role"
                    style={{
                      maxWidth: 180,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {posLabel}
                  </div>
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

      <Modal
        title="修改一体化平台登录密码"
        open={pwdModalOpen}
        onCancel={() => setPwdModalOpen(false)}
        onOk={() => void handleChangeOwnPassword()}
        confirmLoading={pwdSaving}
      >
        <Form form={pwdForm} layout="vertical">
          <Form.Item
            name="oldPassword"
            label="当前密码"
            rules={[{ required: true, message: '请输入当前密码' }]}
          >
            <Input.Password autoComplete="current-password" />
          </Form.Item>
          <Form.Item
            name="newPassword"
            label="新密码（至少 6 位）"
            rules={[
              { required: true, message: '请输入新密码' },
              { min: 6, message: '新密码不少于 6 位' },
            ]}
          >
            <Input.Password autoComplete="new-password" />
          </Form.Item>
          <Form.Item
            name="confirmPassword"
            label="确认新密码"
            rules={[{ required: true, message: '请再次输入新密码' }]}
          >
            <Input.Password autoComplete="new-password" />
          </Form.Item>
        </Form>
      </Modal>
    </Layout>
  );
}
