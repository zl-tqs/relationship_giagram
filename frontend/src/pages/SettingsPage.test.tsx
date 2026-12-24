import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { SettingsPage } from './SettingsPage';

const mocks = vi.hoisted(() => ({
  getSettings: vi.fn(),
  updateSettings: vi.fn(),
  deleteAccount: vi.fn(),
}));

vi.mock('../api/settings', () => ({
  getSettings: mocks.getSettings,
  updateSettings: mocks.updateSettings,
}));

vi.mock('../stores/authStore', () => {
  const state = {
    user: { id: 'u1', nickname: '测试用户', email: 'a@b.com', isAnonymous: false },
    deleteAccount: mocks.deleteAccount,
  };
  return {
    useAuthStore: (selector: (value: typeof state) => unknown) => selector(state),
  };
});

describe('SettingsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSettings.mockResolvedValue({
      analysisOnlineMode: 'never',
      birthdayEnabled: false,
      abilityIconEnabled: false,
      factionAutoGroupEnabled: false,
    });
    mocks.deleteAccount.mockResolvedValue(undefined);
  });

  it('加载并展示用户设置与账号信息', async () => {
    render(
      <MemoryRouter>
        <SettingsPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText(/测试用户/)).toBeInTheDocument();
    expect(screen.getByText('AI 提取')).toBeInTheDocument();
    expect(screen.getByText('高级功能')).toBeInTheDocument();
    expect(screen.getByText('账号')).toBeInTheDocument();
    expect(mocks.getSettings).toHaveBeenCalledTimes(1);
  });

  it('注销账号前提示保存数据，确认后调用注销接口', async () => {
    render(
      <MemoryRouter>
        <SettingsPage />
      </MemoryRouter>,
    );

    await screen.findByText(/测试用户/);
    await userEvent.click(screen.getByRole('button', { name: '注销账号' }));

    expect(await screen.findByText(/立即永久删除云端所有项目/)).toBeInTheDocument();
    expect(screen.getByText(/请先打开需要保留的项目/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '确认注销' }));
    await waitFor(() => expect(mocks.deleteAccount).toHaveBeenCalledTimes(1));
  });
});
