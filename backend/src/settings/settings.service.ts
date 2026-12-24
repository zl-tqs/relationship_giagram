import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UpdateSettingsDto } from './dto/update-settings.dto.js';
import { UserSetting } from './user-setting.entity.js';

export type AnalysisOnlineMode = 'auto' | 'always' | 'never';

export interface UserSettings {
  analysisOnlineMode: AnalysisOnlineMode;
  birthdayEnabled: boolean;
  abilityIconEnabled: boolean;
  factionAutoGroupEnabled: boolean;
}

export const DEFAULT_USER_SETTINGS: UserSettings = {
  analysisOnlineMode: 'auto',
  birthdayEnabled: false,
  abilityIconEnabled: false,
  factionAutoGroupEnabled: false,
};

function patchOf(dto: UpdateSettingsDto) {
  return Object.fromEntries(
    Object.entries(dto).filter(([, value]) => value !== undefined),
  );
}

@Injectable()
export class SettingsService {
  constructor(
    @InjectRepository(UserSetting) private readonly settings: Repository<UserSetting>,
  ) {}

  async get(userId: string): Promise<UserSettings> {
    const row = await this.settings.findOne({ where: { userId } });
    return { ...DEFAULT_USER_SETTINGS, ...(row?.settings ?? {}) } as UserSettings;
  }

  async update(userId: string, dto: UpdateSettingsDto): Promise<UserSettings> {
    const row = await this.settings.findOne({ where: { userId } });
    const merged = { ...(row?.settings ?? {}), ...patchOf(dto) };
    await this.settings.save(this.settings.create({ userId, settings: merged }));
    return { ...DEFAULT_USER_SETTINGS, ...merged } as UserSettings;
  }
}
