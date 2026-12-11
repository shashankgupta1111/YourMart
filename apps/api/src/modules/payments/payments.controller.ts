import {
  Controller,
  Post,
  Body,
  Headers,
  Req,
  UseGuards,
  RawBodyRequest,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiHeader } from '@nestjs/swagger';
import { Request } from 'express';
import { PaymentsService, RazorpayWebhookPayload } from './payments.service';
import { CreatePaymentOrderDto, VerifyPaymentDto } from './dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Public } from '../auth/decorators/public.decorator';

@ApiTags('Payments & Webhooks')
@Controller('payments')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post('razorpay/order')
  @ApiOperation({ summary: 'Create Razorpay payment order for an order in PENDING status' })
  @ApiResponse({ status: 201, description: 'Razorpay order created with amount in paise' })
  async createPaymentOrder(
    @CurrentUser('sub') userId: string,
    @Body() dto: CreatePaymentOrderDto,
  ) {
    return await this.paymentsService.createOrderPayment(userId, dto.orderId);
  }

  @Post('razorpay/verify')
  @ApiOperation({ summary: 'Cryptographically verify payment signature returned by client SDK' })
  @ApiResponse({ status: 200, description: 'Payment verified and order status updated' })
  @ApiResponse({ status: 401, description: 'Invalid cryptographic signature' })
  async verifyPayment(
    @CurrentUser('sub') userId: string,
    @Body() dto: VerifyPaymentDto,
  ) {
    return await this.paymentsService.verifyOrderPayment(userId, dto);
  }

  @Public()
  @Post('razorpay/webhook')
  @ApiOperation({
    summary: 'Public Razorpay webhook endpoint (HMAC-SHA256 signature verified, idempotent)',
  })
  @ApiHeader({ name: 'x-razorpay-signature', description: 'HMAC SHA-256 webhook signature' })
  @ApiHeader({
    name: 'x-razorpay-event-id',
    required: false,
    description: 'Unique Razorpay webhook event ID for idempotency',
  })
  @ApiResponse({ status: 200, description: 'Webhook processed' })
  @ApiResponse({ status: 400, description: 'Missing webhook event ID' })
  @ApiResponse({ status: 401, description: 'Invalid webhook signature' })
  async handleWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-razorpay-signature') signature: string,
    @Headers('x-razorpay-event-id') eventIdHeader: string | undefined,
    @Body() payload: RazorpayWebhookPayload,
  ) {
    const rawBody = req.rawBody ? req.rawBody.toString('utf8') : JSON.stringify(payload);
    return await this.paymentsService.processWebhook(
      rawBody,
      signature,
      payload,
      eventIdHeader,
    );
  }
}
