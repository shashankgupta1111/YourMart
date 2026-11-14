import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsUUID } from 'class-validator';

export class CreatePaymentOrderDto {
  @ApiProperty({ example: 'f0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', description: 'Internal Order ID to generate payment gateway order for' })
  @IsNotEmpty()
  @IsUUID()
  orderId!: string;
}
