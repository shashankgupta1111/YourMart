import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Length, Matches } from 'class-validator';

export class VerifyDeliveryOtpDto {
  @ApiProperty({ example: '482910', description: 'Customer 6-digit one-time PIN provided at doorstep' })
  @IsNotEmpty()
  @IsString()
  @Length(6, 6)
  @Matches(/^[0-9]{6}$/, { message: 'OTP must be exactly 6 digits' })
  otp!: string;
}
