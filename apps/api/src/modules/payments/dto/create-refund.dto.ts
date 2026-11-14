import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsNumber, IsOptional, IsString, IsUUID, Min } from 'class-validator';

export class CreateRefundDto {
  @ApiProperty({ example: 'f0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', description: 'Internal Payment ID to issue refund for' })
  @IsNotEmpty()
  @IsUUID()
  paymentId!: string;

  @ApiPropertyOptional({ example: 150.0, description: 'Amount in INR to refund (omit for full refund)' })
  @IsOptional()
  @IsNumber()
  @Min(1)
  amount?: number;

  @ApiProperty({ example: 'Customer returned damaged product', description: 'Auditable refund justification' })
  @IsNotEmpty()
  @IsString()
  reason!: string;
}
