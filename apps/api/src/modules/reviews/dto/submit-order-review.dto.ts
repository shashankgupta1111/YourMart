import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  IsUrl,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class ShopReviewInputDto {
  @ApiProperty({ minimum: 1, maximum: 5, example: 5 })
  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @ApiPropertyOptional({ maxLength: 1000, example: 'Fresh vegetables and quick packing!' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  comment?: string;

  @ApiPropertyOptional({ type: [String], maxItems: 5 })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @IsUrl({}, { each: true })
  photoUrls?: string[];
}

export class ItemReviewInputDto {
  @ApiProperty({ format: 'uuid', description: 'OrderItem ID from the delivered order' })
  @IsUUID()
  orderItemId!: string;

  @ApiProperty({ minimum: 1, maximum: 5, example: 4 })
  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @ApiPropertyOptional({ maxLength: 500, example: 'Very crisp and fresh.' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  comment?: string;
}

export class RiderReviewInputDto {
  @ApiProperty({ minimum: 1, maximum: 5, example: 5 })
  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @ApiPropertyOptional({
    type: [String],
    maxItems: 6,
    example: ['ON_TIME', 'POLITE', 'SAFE_HANDLING'],
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(6)
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  tags?: string[];

  @ApiPropertyOptional({ maxLength: 500, example: 'Delivered right on time and handled with care.' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  comment?: string;
}

export class SubmitOrderReviewDto {
  @ApiPropertyOptional({ type: ShopReviewInputDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ShopReviewInputDto)
  shop?: ShopReviewInputDto;

  @ApiPropertyOptional({ type: [ItemReviewInputDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ItemReviewInputDto)
  items?: ItemReviewInputDto[];

  @ApiPropertyOptional({ type: RiderReviewInputDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => RiderReviewInputDto)
  rider?: RiderReviewInputDto;
}
