import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class UpdateFeatureFlagDto {
  @ApiProperty({
    description: 'Whether this feature flag is enabled',
    example: true,
  })
  @IsBoolean()
  enabled!: boolean;
}
