import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsNotEmpty, IsOptional, IsUUID, Max, Min } from 'class-validator';

export class AddCartItemDto {
  @ApiProperty({ example: 'uuid-shop-product-here', description: 'Listing ID of the shop product' })
  @IsNotEmpty()
  @IsUUID()
  shopProductId!: string;

  @ApiPropertyOptional({
    example: 'uuid-product-variant-here',
    description: 'Optional product variant ID (e.g. 500g, 1kg, Large)',
  })
  @IsOptional()
  @IsUUID()
  variantId?: string;

  @ApiPropertyOptional({ example: 1, default: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(99)
  quantity?: number = 1;

  @ApiPropertyOptional({
    example: false,
    default: false,
    description: 'If true, clears existing cart from a different shop before adding this item',
  })
  @IsOptional()
  @IsBoolean()
  replaceExisting?: boolean = false;
}
