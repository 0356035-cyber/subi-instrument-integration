import { KeyOutlined, LockOutlined, LogoutOutlined } from '@ant-design/icons';
import { Alert, Button, Form, Input, Space, Tag, Typography, message } from 'antd';
import { useState } from 'react';
import { useAuthStore } from '../store/authStore';

const { Title, Text } = Typography;

export function ForceChangePasswordView() {
  const portalProfile = useAuthStore((s) => s.portalProfile);
  const changePassword = useAuthStore((s) => s.changePassword);
  const logoutAll = useAuthStore((s) => s.logoutAll);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFinish = async (values: {
    oldPassword: string;
    newPassword: string;
    confirmPassword: string;
  }) => {
    if (values.newPassword !== values.confirmPassword) {
      setError('两次输入的新密码不一致');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await changePassword(values.oldPassword, values.newPassword);
      message.success('个人密码设置成功，欢迎进入一体化工作台');
    } catch (err) {
      setError(err instanceof Error ? err.message : '修改密码失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-screen">
      <div
        style={{
          width: '100%',
          maxWidth: 480,
          background: '#fff',
          borderRadius: 18,
          padding: '36px 34px',
          boxShadow: '0 24px 60px rgba(15, 23, 42, 0.14)',
          border: '1px solid #E2E8F0',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
          <div className="portal-brand-logo">
            <KeyOutlined />
          </div>
          <div>
            <Title level={4} style={{ margin: 0 }}>
              首次登录请修改个人密码
            </Title>
            <Text type="secondary" style={{ fontSize: 12.5 }}>
              {portalProfile?.full_name}（{portalProfile?.employee_id}）
            </Text>
          </div>
        </div>

        <div style={{ marginBottom: 16 }}>
          <Space size={[4, 6]} wrap>
            {(portalProfile?.departments || []).map((d) => (
              <Tag key={d.code} color="blue">
                {d.name}
              </Tag>
            ))}
            {(portalProfile?.positions || []).map((p) => (
              <Tag key={p.code} color="geekblue">
                {p.name}
              </Tag>
            ))}
          </Space>
        </div>

        <Alert
          type="info"
          showIcon
          message="安全要求"
          description="为保护科室与个人工作记录，首次登录或管理员重置密码后，必须先修改为个人专属密码（至少 6 位，独立于旧版系统密码）方可进入工作台。"
          style={{ marginBottom: 20, borderRadius: 10 }}
        />

        {error && (
          <Alert
            type="error"
            showIcon
            message={error}
            style={{ marginBottom: 16, borderRadius: 10 }}
          />
        )}

        <Form layout="vertical" size="large" onFinish={(v) => void handleFinish(v)}>
          <Form.Item
            name="oldPassword"
            label="当前初始密码 / 临时密码"
            rules={[{ required: true, message: '请输入当前密码' }]}
          >
            <Input.Password
              prefix={<LockOutlined style={{ color: '#94A3B8' }} />}
              placeholder="请输入初始密码或临时密码"
              autoComplete="current-password"
            />
          </Form.Item>
          <Form.Item
            name="newPassword"
            label="新个人密码"
            rules={[
              { required: true, message: '请输入新密码' },
              { min: 6, message: '新密码长度不能少于 6 位' },
            ]}
          >
            <Input.Password
              prefix={<LockOutlined style={{ color: '#94A3B8' }} />}
              placeholder="至少 6 位字符"
              autoComplete="new-password"
            />
          </Form.Item>
          <Form.Item
            name="confirmPassword"
            label="确认新密码"
            rules={[{ required: true, message: '请再次输入新密码' }]}
          >
            <Input.Password
              prefix={<LockOutlined style={{ color: '#94A3B8' }} />}
              placeholder="请再次输入新密码"
              autoComplete="new-password"
            />
          </Form.Item>

          <Form.Item style={{ marginTop: 22, marginBottom: 10 }}>
            <Button type="primary" htmlType="submit" block loading={loading}>
              确认修改并进入工作台
            </Button>
          </Form.Item>
          <Button
            type="text"
            block
            icon={<LogoutOutlined />}
            onClick={() => logoutAll()}
          >
            返回登录页
          </Button>
        </Form>
      </div>
    </div>
  );
}
