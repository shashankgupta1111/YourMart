import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, ValidateNested } from 'class-validator';
import { CreateShopProductDto } from './create-shop-product.dto';

export class BulkImportProductsDto {
  @ApiProperty({ type: [CreateShopProductDto], description: 'Batch of products to import into shop' })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateShopProductDto)
  products!: CreateShopProductDto[];
}
