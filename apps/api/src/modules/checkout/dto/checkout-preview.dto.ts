import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator';

export class CheckoutPreviewDto {
  @ApiProperty({ example: 'uuid-address-here', description: 'Selected delivery address ID' })
  @IsNotEmpty()
  @IsUUID()
  addressId!: string;

  @ApiPropertyOptional({ example: 'SAVE50', description: 'Promotional coupon code' })
  @IsOptional()
  @IsString()
  couponCode?: string;
}
