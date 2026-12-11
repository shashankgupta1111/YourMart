import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsOptional, IsString, Length, Matches } from 'class-validator';
import { MobileAccountType, UserRole } from '@yourmart/shared-types';
import { ALLOWED_MOBILE_ACCOUNT_TYPES } from './send-otp.dto';

export class VerifyOtpDto {
  @ApiProperty({
    description: '10-digit Indian mobile number',
    example: '9876543210',
  })
  @IsNotEmpty({ message: 'Phone number is required' })
  @IsString()
  @Matches(/^[6-9]\d{9}$/, {
    message: 'Please provide a valid 10-digit Indian mobile number',
  })
  phone!: string;

  @ApiProperty({
    description: '6-digit OTP code',
    example: '123456',
  })
  @IsNotEmpty({ message: 'OTP is required' })
  @IsString()
  @Length(6, 6, { message: 'OTP must be exactly 6 digits' })
  @Matches(/^\d{6}$/, { message: 'OTP must contain numbers only' })
  otp!: string;

  @ApiPropertyOptional({
    description: 'Target account workspace type (ADMIN is disallowed on mobile OTP routes)',
    enum: ALLOWED_MOBILE_ACCOUNT_TYPES,
    default: UserRole.CUSTOMER,
    example: UserRole.CUSTOMER,
  })
  @IsOptional()
  @IsIn(ALLOWED_MOBILE_ACCOUNT_TYPES, {
    message: 'accountType must be one of CUSTOMER, VENDOR, or DELIVERY_PARTNER',
  })
  accountType: MobileAccountType = UserRole.CUSTOMER;

  @ApiPropertyOptional({
    description: 'FCM push notification token for this device',
    example: 'eK8a...f9z',
  })
  @IsOptional()
  @IsString()
  deviceToken?: string;

  @ApiPropertyOptional({
    description: 'Device operating system / platform',
    example: 'android',
    enum: ['ios', 'android', 'web'],
  })
  @IsOptional()
  @IsIn(['ios', 'android', 'web'], {
    message: 'Platform must be one of ios, android, or web',
  })
  platform?: 'ios' | 'android' | 'web';
}
