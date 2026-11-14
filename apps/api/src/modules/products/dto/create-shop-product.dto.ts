import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';
import { CreateVariantDto } from './create-variant.dto';

export class CreateShopProductDto {
  @ApiPropertyOptional({
    example: 'uuid-product-here',
    description: 'Existing master product UUID from central catalogue (if linking existing)',
  })
  @IsOptional()
  @IsUUID()
  productId?: string;

  // If productId is not provided, allow inline creation of new master product
  @ApiPropertyOptional({ example: 'Amul Butter' })
  @IsOptional()
  @IsString()
  newProductName?: string;

  @ApiPropertyOptional({ example: 'uuid-category-here' })
  @IsOptional()
  @IsUUID()
  newProductCategoryId?: string;

  @ApiPropertyOptional({ example: 'Amul' })
  @IsOptional()
  @IsString()
  brand?: string;

  @ApiPropertyOptional({ example: 'Pasteurized butter' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ example: 'https://cdn.yourmart.com/products/amul-butter.jpg' })
  @IsOptional()
  @IsString()
  baseImage?: string;

  // Shop listing pricing and stock
  @ApiProperty({ example: 58.0, description: 'Selling price in ₹' })
  @IsNotEmpty()
  @IsNumber()
  @Min(0)
  price!: number;

  @ApiPropertyOptional({ example: 60.0, description: 'Maximum Retail Price (MRP) in ₹' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  mrp?: number;

  @ApiPropertyOptional({ example: 50, default: 0, description: 'Initial shelf stock count' })
  @IsOptional()
  @IsInt()
  @Min(0)
  initialStock?: number;

  @ApiPropertyOptional({ example: true, default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ type: [CreateVariantDto], description: 'Optional product variants (sizes, flavours)' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateVariantDto)
  variants?: CreateVariantDto[];
}
