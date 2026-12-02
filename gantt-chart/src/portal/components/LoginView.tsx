import { LockOutlined, UserOutlined } from '@ant-design/icons';
import { Alert, Button, Form, Input, Typography } from 'antd';
import { useState } from 'react';
import { useAuthStore } from '../store/authStore';

const { Title, Text } = Typography;

export function LoginView() {
  const loginPortalAccount = useAuthStore((s) => s.loginPortalAccount);
  const sessionNotice = useAuthStore((s) => s.sessionNotice);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (values: { employeeId: string; password: string }) => {
    setLoading(true);
    setError(null);
    try {
      await loginPortalAccount(values.employeeId, values.password);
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
              DEPARTMENT INTEGRATED WORKSPACE · INDEPENDENT AUTH
            </div>
            <Title level={2} style={{ color: '#fff', margin: '0 0 12px', fontWeight: 750 }}>
              科室临床研究与培训一体化工作台
            </Title>
            <Text style={{ color: 'rgba(255,255,255,0.82)', fontSize: 14, lineHeight: 1.7 }}>
              面向皮肤与化妆品研究室在岗人员，按所属部门与标准职务统一开放临床研究项目、通用资料库、个人月报、仪器培训授权与检测排程甘特图。
            </Text>
          </div>

          <div className="login-feature-grid">
            <div className="login-feature-item">
              <div className="login-feature-title">本科室在岗准入</div>
              <div className="login-feature-desc">
                采用独立平台认证体系，仅本科室在岗人员可登录，离职、退休与外部人员自动拦截。
              </div>
            </div>
            <div className="login-feature-item">
              <div className="login-feature-title">按部门开放板块</div>
              <div className="login-feature-desc">
                公共板块（通用资料库、个人月报、本人培训档案）全员开放，专业板块按所属部门按需呈现。
              </div>
            </div>
            <div className="login-feature-item">
              <div className="login-feature-title">一人多职务精准授权</div>
              <div className="login-feature-desc">
                支持一人兼任多项标准职务，系统自动按职务并集核算编辑与审批边界。
              </div>
            </div>
            <div className="login-feature-item">
              <div className="login-feature-title">一次登录全局畅通</div>
              <div className="login-feature-desc">
                无需重复验证旧版培训或 Sub-I 密码，底层业务库持续共享并留痕操作审计。
              </div>
            </div>
          </div>

          <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.68)' }}>
            皮肤与化妆品研究室 · 本地化部署 · 独立登录认证
          </div>
        </div>

        <div className="login-form-pane">
          <div style={{ marginBottom: 26 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
              <div className="portal-brand-logo">SI</div>
              <div>
                <div style={{ fontSize: 16, fontWeight: 750, color: '#0F172A' }}>
                  一体化平台登录
                </div>
                <div style={{ fontSize: 12.5, color: '#64748B' }}>
                  仅本科室在岗人员凭工号与独立平台密码登录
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
                placeholder="请输入科室工号"
                autoComplete="username"
              />
            </Form.Item>
            <Form.Item
              name="password"
              label="平台密码"
              rules={[{ required: true, message: '请输入密码' }]}
            >
              <Input.Password
                prefix={<LockOutlined style={{ color: '#94A3B8' }} />}
                placeholder="首次登录请输入初始密码"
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
            本平台登录密码完全独立于旧版 Sub-I (:8510) 与旧版培训系统 (:8501)。首次登录或忘记密码请联系人员档案管理员或系统开发负责人重置。
          </div>
        </div>
      </div>
    </div>
  );
}
