import { IsBoolean, IsIn, IsOptional } from 'class-validator';

export class UpdateSettingsDto {
  @IsOptional()
  @IsIn(['auto', 'always', 'never'])
  analysisOnlineMode?: 'auto' | 'always' | 'never';

  @IsOptional()
  @IsBoolean()
  birthdayEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  abilityIconEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  factionAutoGroupEnabled?: boolean;
}
