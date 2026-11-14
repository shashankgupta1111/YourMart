import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsNumber, IsOptional, Min } from 'class-validator';

export class UpdateShopProductDto {
  @ApiPropertyOptional({ example: 56.0, description: 'Selling price in ₹' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  price?: number;

  @ApiPropertyOptional({ example: 60.0, description: 'Maximum Retail Price (MRP) in ₹' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  mrp?: number;

  @ApiPropertyOptional({ example: true, description: 'Availability status' })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
