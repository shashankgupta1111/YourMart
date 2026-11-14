import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateAttributeDto {
  @ApiProperty({ example: 'weight', description: 'Internal identifier key' })
  @IsNotEmpty()
  @IsString()
  @MaxLength(100)
  key!: string;

  @ApiProperty({ example: 'Net Weight', description: 'Human readable display label' })
  @IsNotEmpty()
  @IsString()
  @MaxLength(100)
  label!: string;

  @ApiProperty({ example: 'string', enum: ['string', 'number', 'select', 'boolean'] })
  @IsNotEmpty()
  @IsIn(['string', 'number', 'select', 'boolean'])
  type!: 'string' | 'number' | 'select' | 'boolean';

  @ApiPropertyOptional({ example: false, default: false })
  @IsOptional()
  @IsBoolean()
  isRequired?: boolean;

  @ApiPropertyOptional({ example: ['500g', '1kg', '5kg'], description: 'Allowed options if type is select' })
  @IsOptional()
  @IsArray()
  options?: string[];
}
