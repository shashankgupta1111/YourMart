import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateFeatureFlagDto {
  @ApiProperty({
    description: 'Whether this feature flag is enabled',
    example: true,
  })
  @IsBoolean()
  enabled!: boolean;

  @ApiPropertyOptional({
    description: 'Optional configuration value for parameterized feature flags (e.g. radius in km)',
    example: '15',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  value?: string;
}
