import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  MaxLength,
  IsBoolean,
  IsObject,
} from 'class-validator';
import { SubscriptionTier } from '@yourmart/shared-types';

export class CreateSubscriptionPlanDto {
  @ApiProperty({ enum: SubscriptionTier, example: SubscriptionTier.GROWTH })
  @IsNotEmpty()
  @IsEnum(SubscriptionTier)
  tier!: SubscriptionTier;

  @ApiProperty({ example: 'Growth Plan', description: 'Display name for the plan' })
  @IsNotEmpty()
  @IsString()
  @MaxLength(100)
  name!: string;

  @ApiPropertyOptional({ example: 'Perfect for established single-shop grocers looking to expand.' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: 599.0, description: 'Monthly price in INR' })
  @IsNotEmpty()
  @IsNumber()
  @Min(0)
  monthlyPrice!: number;

  @ApiProperty({ example: 5990.0, description: 'Annual price in INR (e.g. 10 months for 12 months)' })
  @IsNotEmpty()
  @IsNumber()
  @Min(0)
  annualPrice!: number;

  @ApiPropertyOptional({ example: 1, default: 1, description: 'Max shops vendor can open' })
  @IsOptional()
  @IsNumber()
  @Min(1)
  maxShops?: number;

  @ApiPropertyOptional({ example: 500, default: 100, description: 'Max products per shop' })
  @IsOptional()
  @IsNumber()
  @Min(1)
  maxProductsPerShop?: number;

  @ApiProperty({
    example: {
      deliveryModes: ['VENDOR_MANAGED', 'YOURMART_FLEET'],
      analytics: 'ENHANCED',
      offers: true,
      prioritySupport: false,
    },
    description: 'Feature matrix flags for this plan tier',
  })
  @IsNotEmpty()
  @IsObject()
  features!: Record<string, unknown>;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
