import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsNumber, Min } from 'class-validator';
import { DeliveryMode } from '@yourmart/shared-types';

export class UpdateDeliverySettingsDto {
  @ApiProperty({
    enum: DeliveryMode,
    example: DeliveryMode.VENDOR_MANAGED,
    description: 'VENDOR_MANAGED or YOURMART_MANAGED',
  })
  @IsEnum(DeliveryMode)
  mode!: DeliveryMode;

  @ApiProperty({ example: 30.0, description: 'Base flat delivery charge in ₹' })
  @IsNumber()
  @Min(0)
  baseDeliveryFee!: number;

  @ApiProperty({ example: 499.0, description: 'Order subtotal above which delivery is free in ₹' })
  @IsNumber()
  @Min(0)
  freeDeliveryThreshold!: number;

  @ApiProperty({ example: 5.0, description: 'Additional charge per kilometer beyond base distance in ₹' })
  @IsNumber()
  @Min(0)
  perKmRate!: number;
}
