import { Test, type TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { SettingsService } from './settings.service.js';
import { UserSetting } from './user-setting.entity.js';

describe('SettingsService', () => {
  let service: SettingsService;
  const repo = {
    findOne: vi.fn(),
    create: vi.fn((value) => value),
    save: vi.fn((value) => Promise.resolve(value)),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SettingsService,
        { provide: getRepositoryToken(UserSetting), useValue: repo },
      ],
    }).compile();
    service = module.get(SettingsService);
  });

  it('没有记录时返回默认设置', async () => {
    repo.findOne.mockResolvedValue(null);

    await expect(service.get('u1')).resolves.toEqual({
      analysisOnlineMode: 'auto',
      birthdayEnabled: false,
      abilityIconEnabled: false,
      factionAutoGroupEnabled: false,
    });
  });

  it('更新部分字段时保留已有设置', async () => {
    repo.findOne.mockResolvedValue({
      userId: 'u1',
      settings: {
        analysisOnlineMode: 'never',
        birthdayEnabled: false,
      },
    });

    const result = await service.update('u1', {
      analysisOnlineMode: 'always',
      birthdayEnabled: true,
    });

    expect(result).toEqual({
      analysisOnlineMode: 'always',
      birthdayEnabled: true,
      abilityIconEnabled: false,
      factionAutoGroupEnabled: false,
    });
    expect(repo.save).toHaveBeenCalledWith(expect.objectContaining({
      userId: 'u1',
      settings: expect.objectContaining({
        analysisOnlineMode: 'always',
        birthdayEnabled: true,
      }),
    }));
  });

  it('未提供的字段不会被清空', async () => {
    repo.findOne.mockResolvedValue({
      userId: 'u1',
      settings: {
        analysisOnlineMode: 'auto',
        abilityIconEnabled: true,
      },
    });

    const result = await service.update('u1', { birthdayEnabled: true });

    expect(result).toMatchObject({
      analysisOnlineMode: 'auto',
      abilityIconEnabled: true,
      birthdayEnabled: true,
    });
  });
});
