import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { PaymentMethod } from '@yourmart/shared-types';

export class CreateOrderDto {
  @ApiProperty({ example: 'uuid-address-here', description: 'Destination delivery address' })
  @IsNotEmpty()
  @IsUUID()
  addressId!: string;

  @ApiProperty({
    enum: PaymentMethod,
    example: PaymentMethod.ONLINE_RAZORPAY,
    description: 'ONLINE_RAZORPAY or CASH_ON_DELIVERY',
  })
  @IsNotEmpty()
  @IsEnum(PaymentMethod)
  paymentMethod!: PaymentMethod;

  @ApiPropertyOptional({ example: 'Please leave at the door and ring bell' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  customerNotes?: string;

  @ApiPropertyOptional({ example: 'SAVE50' })
  @IsOptional()
  @IsString()
  couponCode?: string;
}
