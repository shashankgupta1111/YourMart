import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsInt, IsNotEmpty, IsUUID, Min, ValidateNested } from 'class-validator';

export class StockItemDto {
  @ApiProperty({ example: 'uuid-shop-product-here' })
  @IsNotEmpty()
  @IsUUID()
  shopProductId!: string;

  @ApiProperty({ example: 2, description: 'Number of units' })
  @IsInt()
  @Min(1, { message: 'Quantity must be at least 1' })
  quantity!: number;
}

export class BatchStockOperationDto {
  @ApiProperty({ type: [StockItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => StockItemDto)
  items!: StockItemDto[];
}
