import {
  Alert, Button, Card, Modal, Select, Space, Spin, Tag, Typography, message,
} from 'antd';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toApiError } from '../api/client';
import { getSettings, updateSettings, type UserSettings } from '../api/settings';
import type { OnlineLookupMode } from '../core/analysis/types';
import { useAuthStore } from '../stores/authStore';

const ONLINE_MODE_STORAGE_KEY = 'analysisOnlineMode';

const ONLINE_MODE_OPTIONS = [
  { value: 'auto', label: '自动（推荐）' },
  { value: 'always', label: '始终查询' },
  { value: 'never', label: '不查询' },
] as const;

export function SettingsPage() {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const deleteAccount = useAuthStore((state) => state.deleteAccount);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    void getSettings()
      .then((value) => {
        if (cancelled) return;
        setSettings(value);
        localStorage.setItem(ONLINE_MODE_STORAGE_KEY, value.analysisOnlineMode);
      })
      .catch((loadError) => {
        if (!cancelled) setError(toApiError(loadError).message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const changeOnlineMode = async (mode: OnlineLookupMode) => {
    setSaving(true);
    try {
      const next = await updateSettings({ analysisOnlineMode: mode });
      setSettings(next);
      localStorage.setItem(ONLINE_MODE_STORAGE_KEY, next.analysisOnlineMode);
      message.success('设置已保存');
    } catch (saveError) {
      message.error(toApiError(saveError).message);
    } finally {
      setSaving(false);
    }
  };

  const confirmDeleteAccount = () => {
    Modal.confirm({
      title: '注销账号',
      width: 520,
      content: (
        <Space direction="vertical" size="small">
          <Typography.Text>
            注销后将立即永久删除云端所有项目、画布、快照、AI 分析结果和账号信息，无法恢复。
          </Typography.Text>
          <Typography.Text strong>
            请先打开需要保留的项目，使用“导出 JSON”或本地备份保存数据。
          </Typography.Text>
          <Typography.Text type="secondary">
            浏览器本地草稿、已下载文件、自定义性别等本地信息不会被删除；注销后无法再通过当前账号访问云端数据。
          </Typography.Text>
        </Space>
      ),
      okText: '确认注销',
      cancelText: '先去保存',
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await deleteAccount();
          message.success('账号已注销，云端数据已删除');
          navigate('/login', { replace: true });
        } catch (deleteError) {
          message.error(toApiError(deleteError).message);
          throw deleteError;
        }
      },
    });
  };

  return (
    <div style={{ maxWidth: 860, margin: '0 auto', padding: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography.Title level={4} style={{ margin: 0 }}>设置</Typography.Title>
        <Button onClick={() => navigate('/')}>返回主界面</Button>
      </div>

      {error && (
        <Alert
          type="error"
          showIcon
          message="加载设置失败"
          description={error}
          style={{ marginTop: 16 }}
        />
      )}

      {loading ? (
        <div style={{ textAlign: 'center', padding: 48 }}><Spin /></div>
      ) : (
        <Space direction="vertical" size="middle" style={{ width: '100%', marginTop: 16 }}>
          <Card title="AI 提取">
            <Space wrap align="center">
              <Typography.Text>默认联网增强模式</Typography.Text>
              <Select
                value={settings?.analysisOnlineMode ?? 'auto'}
                options={[...ONLINE_MODE_OPTIONS]}
                loading={saving}
                style={{ width: 180 }}
                onChange={(value) => void changeOnlineMode(value)}
              />
            </Space>
            <Typography.Paragraph type="secondary" style={{ marginTop: 12, marginBottom: 0 }}>
              控制 AI 提取页默认是否向模型知识库查询作品人物；自动模式仅在置信度足够时补充别名和候选。
            </Typography.Paragraph>
          </Card>

          <Card title="高级功能">
            <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
              生日属性、能力图标、势力/阵营自动分组等默认关闭的高级功能将在第二版、第三版逐步开放，开关会统一出现在此区域。
            </Typography.Paragraph>
          </Card>

          <Card title="账号">
            <Space direction="vertical" size="small" style={{ width: '100%' }}>
              <Space>
                <Typography.Text>当前账号：{user?.nickname ?? '访客'}</Typography.Text>
                <Tag color={user?.isAnonymous ? 'default' : 'blue'}>
                  {user?.isAnonymous ? '访客账号' : '注册账号'}
                </Tag>
              </Space>
              <Typography.Text type="secondary">
                注销账号会立即删除云端全部数据，请先保存需要保留的项目和导出文件。
              </Typography.Text>
              <Button danger onClick={confirmDeleteAccount}>注销账号</Button>
            </Space>
          </Card>
        </Space>
      )}
    </div>
  );
}
