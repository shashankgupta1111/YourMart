import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { OrderStatus } from '@yourmart/shared-types';

export class UpdateOrderStatusDto {
  @ApiProperty({
    enum: OrderStatus,
    example: OrderStatus.ACCEPTED,
    description: 'Target order status state transition',
  })
  @IsNotEmpty()
  @IsEnum(OrderStatus)
  status!: OrderStatus;

  @ApiPropertyOptional({ example: 'Item out of stock on physical shelf', description: 'Reason for rejection or cancellation' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  reason?: string;
}
