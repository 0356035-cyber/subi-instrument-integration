import { LockOutlined, UserOutlined } from '@ant-design/icons';
import { Alert, Button, Form, Input, Typography } from 'antd';
import { useState } from 'react';
import { useAuthStore } from '../store/authStore';

const { Title, Text } = Typography;

export function LoginView() {
  const loginBoth = useAuthStore((s) => s.loginBoth);
  const sessionNotice = useAuthStore((s) => s.sessionNotice);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (values: { employeeId: string; password: string }) => {
    setLoading(true);
    setError(null);
    try {
      await loginBoth(values.employeeId, values.password);
    } catch (err) {
      setError(err instanceof Error ? err.message : '登录失败，请检查工号与密码');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-screen">
      <div className="login-shell">
        <div className="login-hero-pane">
          <div>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '5px 12px',
                borderRadius: 999,
                background: 'rgba(255,255,255,0.12)',
                border: '1px solid rgba(255,255,255,0.18)',
                fontSize: 11.5,
                fontWeight: 700,
                letterSpacing: '0.07em',
                marginBottom: 20,
              }}
            >
              CLINICAL RESEARCH OS · UNIFIED WORKSPACE
            </div>
            <Title level={2} style={{ color: '#fff', margin: '0 0 12px', fontWeight: 750 }}>
              Sub-I 临床研究与培训一体化工作台
            </Title>
            <Text style={{ color: 'rgba(255,255,255,0.82)', fontSize: 14, lineHeight: 1.7 }}>
              面向皮肤与化妆品研究室，统一串联临床研究项目管理、资料版本控制、仪器培训与人员授权核验以及检测排程甘特图。
            </Text>
          </div>

          <div className="login-feature-grid">
            <div className="login-feature-item">
              <div className="login-feature-title">项目全周期驾驶舱</div>
              <div className="login-feature-desc">
                项目状态、资料归档、数据集与报告交付进度一屏呈现。
              </div>
            </div>
            <div className="login-feature-item">
              <div className="login-feature-title">培训授权实时联邦</div>
              <div className="login-feature-desc">
                双后端独立存储、前端统一呈现仪器覆盖率与 30 天到期预警。
              </div>
            </div>
            <div className="login-feature-item">
              <div className="login-feature-title">检测排程甘特图</div>
              <div className="login-feature-desc">
                受试者访视流程编排、资源冲突检测与云端一键同步。
              </div>
            </div>
            <div className="login-feature-item">
              <div className="login-feature-title">安全合规边界</div>
              <div className="login-feature-desc">
                严格区分系统角色与项目负责人权限，保留全链路人工审核。
              </div>
            </div>
          </div>

          <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.68)' }}>
            皮肤与化妆品研究室 · 本地化部署 · 双系统独立存储
          </div>
        </div>

        <div className="login-form-pane">
          <div style={{ marginBottom: 26 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
              <div className="portal-brand-logo">SI</div>
              <div>
                <div style={{ fontSize: 16, fontWeight: 750, color: '#0F172A' }}>账号登录</div>
                <div style={{ fontSize: 12.5, color: '#64748B' }}>
                  使用科室分配的工号与密码进入一体化工作台
                </div>
              </div>
            </div>
          </div>

          {sessionNotice && !error && (
            <Alert
              type="warning"
              showIcon
              message={sessionNotice}
              style={{ marginBottom: 18, borderRadius: 10 }}
            />
          )}

          {error && (
            <Alert
              type="error"
              showIcon
              message={error}
              style={{ marginBottom: 18, borderRadius: 10 }}
            />
          )}

          <Form layout="vertical" size="large" onFinish={(v) => void handleSubmit(v)}>
            <Form.Item
              name="employeeId"
              label="工号"
              rules={[{ required: true, message: '请输入工号' }]}
            >
              <Input
                prefix={<UserOutlined style={{ color: '#94A3B8' }} />}
                placeholder="请输入工号"
                autoComplete="username"
              />
            </Form.Item>
            <Form.Item
              name="password"
              label="密码"
              rules={[{ required: true, message: '请输入密码' }]}
            >
              <Input.Password
                prefix={<LockOutlined style={{ color: '#94A3B8' }} />}
                placeholder="请输入密码"
                autoComplete="current-password"
              />
            </Form.Item>
            <Form.Item style={{ marginTop: 22, marginBottom: 12 }}>
              <Button type="primary" htmlType="submit" block loading={loading}>
                登录一体化工作台
              </Button>
            </Form.Item>
          </Form>

          <div style={{ fontSize: 12, color: '#94A3B8', marginTop: 8, lineHeight: 1.6 }}>
            登录后将自动同步 Sub-I 与甘特图云端会话，并尝试连通仪器培训系统。如需访问旧版页面，可在登录后通过侧栏直达。
          </div>
        </div>
      </div>
    </div>
  );
}
