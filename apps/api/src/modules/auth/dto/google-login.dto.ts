import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { UserRole } from '@yourmart/shared-types';

export class GoogleLoginDto {
  @ApiProperty({
    description: 'Google OAuth ID token obtained from Google Sign-In SDK',
    example: 'eyJhbGciOiJSUzI1NiIsImtpZCI6...',
  })
  @IsString()
  @IsNotEmpty()
  idToken!: string;

  @ApiPropertyOptional({
    description: 'Target mobile workspace role',
    enum: [UserRole.CUSTOMER, UserRole.VENDOR, UserRole.DELIVERY_PARTNER],
    default: UserRole.CUSTOMER,
  })
  @IsOptional()
  @IsEnum(UserRole)
  accountType?: UserRole;

  @ApiPropertyOptional({
    description: 'Client platform',
    enum: ['ios', 'android', 'web'],
  })
  @IsOptional()
  @IsIn(['ios', 'android', 'web'])
  platform?: 'ios' | 'android' | 'web';
}

export class AdminGoogleLoginDto {
  @ApiProperty({
    description: 'Google OAuth ID token from Google Identity Services',
    example: 'eyJhbGciOiJSUzI1NiIsImtpZCI6...',
  })
  @IsString()
  @IsNotEmpty()
  idToken!: string;
}
