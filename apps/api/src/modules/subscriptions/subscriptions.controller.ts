import {
  Controller,
  Get,
  Post,
  Body,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { SubscriptionsService } from './subscriptions.service';
import {
  CheckoutSubscriptionDto,
  VerifySubscriptionDto,
} from './dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { UserRole } from '@yourmart/shared-types';

@ApiTags('Vendor Subscriptions')
@Controller('subscriptions')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class SubscriptionsController {
  constructor(private readonly subscriptionsService: SubscriptionsService) {}

  @Public()
  @Get('plans')
  @ApiOperation({ summary: 'List all active subscription plans (Starter, Growth, Business)' })
  @ApiResponse({ status: 200, description: 'List of subscription plans with pricing and features' })
  async listPlans() {
    return await this.subscriptionsService.listPlans(true);
  }

  @Roles(UserRole.VENDOR)
  @Get('current')
  @ApiOperation({ summary: 'Get current vendor subscription status, active plan, and limits' })
  @ApiResponse({ status: 200, description: 'Current subscription details' })
  async getCurrentSubscription(@CurrentUser('sub') vendorId: string) {
    return await this.subscriptionsService.getCurrentSubscription(vendorId);
  }

  @Roles(UserRole.VENDOR)
  @Get('entitlements')
  @ApiOperation({ summary: 'Check remaining shop and product creation limits' })
  @ApiResponse({ status: 200, description: 'Entitlement status' })
  async getEntitlements(@CurrentUser('sub') vendorId: string) {
    return await this.subscriptionsService.checkVendorEntitlement(vendorId);
  }

  @Roles(UserRole.VENDOR)
  @Post('checkout')
  @ApiOperation({ summary: 'Initiate subscription purchase, generates Razorpay order' })
  @ApiResponse({ status: 201, description: 'Razorpay checkout parameters' })
  async checkout(
    @CurrentUser('sub') vendorId: string,
    @Body() dto: CheckoutSubscriptionDto,
  ) {
    return await this.subscriptionsService.checkoutSubscription(vendorId, dto);
  }

  @Roles(UserRole.VENDOR)
  @Post('verify')
  @ApiOperation({ summary: 'Verify Razorpay payment signature and activate subscription' })
  @ApiResponse({ status: 200, description: 'Subscription activated' })
  @ApiResponse({ status: 401, description: 'Cryptographic signature verification failed' })
  async verify(
    @CurrentUser('sub') vendorId: string,
    @Body() dto: VerifySubscriptionDto,
  ) {
    return await this.subscriptionsService.verifySubscription(vendorId, dto);
  }

  @Roles(UserRole.VENDOR)
  @Post('cancel')
  @ApiOperation({ summary: 'Cancel subscription renewal' })
  @ApiResponse({ status: 200, description: 'Subscription cancelled' })
  async cancel(@CurrentUser('sub') vendorId: string) {
    return await this.subscriptionsService.cancelSubscription(vendorId);
  }

  @Roles(UserRole.VENDOR)
  @Get('invoices')
  @ApiOperation({ summary: 'List vendor historical subscription invoices' })
  @ApiResponse({ status: 200, description: 'List of invoice records' })
  async listInvoices(@CurrentUser('sub') vendorId: string) {
    return await this.subscriptionsService.listInvoices(vendorId);
  }
}
