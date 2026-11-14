import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsUUID } from 'class-validator';

export class VerifySubscriptionDto {
  @ApiProperty({ example: 'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d', description: 'Internal subscription record ID' })
  @IsNotEmpty()
  @IsUUID()
  subscriptionId!: string;

  @ApiProperty({ example: 'order_rcptid_11', description: 'Razorpay order ID returned during checkout' })
  @IsNotEmpty()
  @IsString()
  razorpayOrderId!: string;

  @ApiProperty({ example: 'pay_29QQoUBi66xm2f', description: 'Razorpay payment ID from client checkout SDK' })
  @IsNotEmpty()
  @IsString()
  razorpayPaymentId!: string;

  @ApiProperty({ example: '9ef4225c406396ff674298284427b648307b4d3ffb70ec408b20679ab2387b55' })
  @IsNotEmpty()
  @IsString()
  razorpaySignature!: string;
}
