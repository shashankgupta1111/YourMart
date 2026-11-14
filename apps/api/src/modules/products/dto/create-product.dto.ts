import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class CreateProductDto {
  @ApiProperty({ example: 'uuid-product-category-here' })
  @IsNotEmpty()
  @IsUUID()
  categoryId!: string;

  @ApiProperty({ example: 'Amul Taaza Homogenised Toned Milk', description: 'Universal product name' })
  @IsNotEmpty()
  @IsString()
  @MinLength(3)
  @MaxLength(255)
  name!: string;

  @ApiPropertyOptional({ example: 'Amul' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  brand?: string;

  @ApiPropertyOptional({ example: 'Long life UHT treated toned milk with 3.0% fat' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiPropertyOptional({ example: 'https://cdn.yourmart.com/products/amul-taaza-1l.webp' })
  @IsOptional()
  @IsString()
  baseImage?: string;
}
