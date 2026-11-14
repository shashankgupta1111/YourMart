import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsUUID } from 'class-validator';

export class VerifyPaymentDto {
  @ApiProperty({ example: 'f0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', description: 'Internal Order ID' })
  @IsNotEmpty()
  @IsUUID()
  orderId!: string;

  @ApiProperty({ example: 'order_EKwxwAgIt4KOzs', description: 'Razorpay Order ID' })
  @IsNotEmpty()
  @IsString()
  razorpayOrderId!: string;

  @ApiProperty({ example: 'pay_29QQoUBi66xm2f', description: 'Razorpay Payment ID returned from client SDK' })
  @IsNotEmpty()
  @IsString()
  razorpayPaymentId!: string;

  @ApiProperty({ example: '9ef4225c406396ff674298284427b648307b4d3ffb70ec408b20679ab2387b55', description: 'HMAC SHA-256 signature' })
  @IsNotEmpty()
  @IsString()
  razorpaySignature!: string;
}
