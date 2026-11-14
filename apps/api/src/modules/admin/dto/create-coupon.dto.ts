import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class CreateCouponDto {
  @ApiProperty({ example: 'SAVE20', description: 'Unique coupon promo code' })
  @IsNotEmpty()
  @IsString()
  code!: string;

  @ApiProperty({ example: 'PERCENTAGE', enum: ['PERCENTAGE', 'FIXED'] })
  @IsNotEmpty()
  @IsIn(['PERCENTAGE', 'FIXED'])
  discountType!: 'PERCENTAGE' | 'FIXED';

  @ApiProperty({ example: 20, description: 'Discount value (percentage 1-100 or fixed rupees)' })
  @IsNotEmpty()
  @IsNumber()
  @Min(1)
  discountValue!: number;

  @ApiPropertyOptional({ example: 299, default: 0, description: 'Minimum cart subtotal to qualify' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  minOrderValue?: number;

  @ApiPropertyOptional({ example: 100, description: 'Max discount amount in INR for percentage coupons' })
  @IsOptional()
  @IsNumber()
  @Min(1)
  maxDiscount?: number;

  @ApiProperty({ example: '2026-11-01T00:00:00.000Z' })
  @IsNotEmpty()
  @IsDateString()
  validFrom!: string;

  @ApiProperty({ example: '2026-12-31T23:59:59.000Z' })
  @IsNotEmpty()
  @IsDateString()
  validUntil!: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
