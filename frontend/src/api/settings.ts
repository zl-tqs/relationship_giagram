import { api } from './client.js';
import type { OnlineLookupMode } from '../core/analysis/types.js';

export interface UserSettings {
  analysisOnlineMode: OnlineLookupMode;
  birthdayEnabled: boolean;
  abilityIconEnabled: boolean;
  factionAutoGroupEnabled: boolean;
}

export async function getSettings() {
  const { data } = await api.get<UserSettings>('/settings');
  return data;
}

export async function updateSettings(patch: Partial<UserSettings>) {
  const { data } = await api.put<UserSettings>('/settings', patch);
  return data;
}
