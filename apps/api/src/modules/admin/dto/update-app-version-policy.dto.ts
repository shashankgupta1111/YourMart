import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
} from 'class-validator';

const SEMVER_REGEX = /^\d+\.\d+\.\d+$/;

export class UpdateAppVersionPolicyDto {
  @ApiProperty({
    example: '1.2.0',
    description: 'Latest published mobile app version (SemVer major.minor.patch)',
  })
  @IsString()
  @Matches(SEMVER_REGEX, {
    message: 'latestVersion must follow semantic versioning (e.g. 1.2.0)',
  })
  latestVersion!: string;

  @ApiProperty({
    example: '1.1.0',
    description: 'Minimum supported version below which force update is enforced',
  })
  @IsString()
  @Matches(SEMVER_REGEX, {
    message: 'minSupportedVersion must follow semantic versioning (e.g. 1.1.0)',
  })
  minSupportedVersion!: string;

  @ApiProperty({
    example: true,
    description: 'Prompt users below latestVersion with a dismissible soft update modal',
  })
  @IsBoolean()
  softUpdateEnabled!: boolean;

  @ApiProperty({
    example: false,
    description: 'Block users below minSupportedVersion until they update',
  })
  @IsBoolean()
  forceUpdateEnabled!: boolean;

  @ApiPropertyOptional({
    example: 'https://play.google.com/store/apps/details?id=com.yourmart',
    description: 'Store URL opened when user taps Update Now',
  })
  @IsOptional()
  @IsUrl(
    { protocols: ['https'], require_protocol: true },
    { message: 'storeUrl must be a valid https:// URL' },
  )
  @MaxLength(512)
  storeUrl?: string | null;

  @ApiPropertyOptional({
    example: 'New YourMart Update Available',
    description: 'Custom heading shown in the update prompt',
  })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  updateTitle?: string | null;

  @ApiPropertyOptional({
    example: 'Update now for faster checkout, live tracking improvements, and bug fixes.',
    description: 'Custom body message shown in the update prompt',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  updateMessage?: string | null;
}
