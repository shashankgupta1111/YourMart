import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsOptional, IsString, Matches } from 'class-validator';
import { MobileAccountType, UserRole } from '@yourmart/shared-types';

export const ALLOWED_MOBILE_ACCOUNT_TYPES: readonly MobileAccountType[] = [
  UserRole.CUSTOMER,
  UserRole.VENDOR,
  UserRole.DELIVERY_PARTNER,
] as const;

export class SendOtpDto {
  @ApiProperty({
    description: '10-digit Indian mobile number without country code',
    example: '9876543210',
  })
  @IsNotEmpty({ message: 'Phone number is required' })
  @IsString()
  @Matches(/^[6-9]\d{9}$/, {
    message: 'Please provide a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9',
  })
  phone!: string;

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
}
