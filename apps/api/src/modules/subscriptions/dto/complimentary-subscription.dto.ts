import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';

export class ComplimentarySubscriptionDto {
  @ApiProperty({ example: 'c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', description: 'Vendor user ID' })
  @IsNotEmpty()
  @IsUUID()
  vendorId!: string;

  @ApiProperty({ example: 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', description: 'Subscription plan ID' })
  @IsNotEmpty()
  @IsUUID()
  planId!: string;

  @ApiPropertyOptional({ example: 30, default: 30, description: 'Duration in days' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(365)
  durationDays?: number;

  @ApiProperty({ example: 'Promotional onboarding partner grant', description: 'Reason for complimentary access' })
  @IsNotEmpty()
  @IsString()
  reason!: string;
}
