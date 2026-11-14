import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsNumber, IsObject, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class CreateVariantDto {
  @ApiProperty({ example: '500g Pack', description: 'Variant name' })
  @IsNotEmpty()
  @IsString()
  @MaxLength(100)
  name!: string;

  @ApiPropertyOptional({ example: 'AMUL-BUTTER-500G', description: 'Unique Stock Keeping Unit (SKU)' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  sku?: string;

  @ApiProperty({ example: 275.0, description: 'Selling price for this specific variant in ₹' })
  @IsNotEmpty()
  @IsNumber()
  @Min(0)
  price!: number;

  @ApiProperty({ example: { size: '500g', packType: 'Carton' }, description: 'Variant attributes dictionary' })
  @IsNotEmpty()
  @IsObject()
  attributes!: Record<string, unknown>;
}
