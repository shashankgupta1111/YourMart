import {
  Controller,
  Post,
  Body,
  UseGuards,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { UserRole } from '@yourmart/shared-types';
import { CheckoutService } from './checkout.service';
import { OrdersService } from '../orders/orders.service';
import { CheckoutPreviewDto } from './dto/checkout-preview.dto';
import { CreateOrderDto } from '../orders/dto/create-order.dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { ResourceOwnershipGuard } from '../auth/guards/resource-ownership.guard';

@ApiTags('Checkout & Order Placement')
@Controller('checkout')
@UseGuards(JwtAuthGuard, RolesGuard, ResourceOwnershipGuard)
@Roles(UserRole.CUSTOMER)
@ApiBearerAuth()
export class CheckoutController {
  constructor(
    private readonly checkoutService: CheckoutService,
    @Inject(forwardRef(() => OrdersService))
    private readonly ordersService: OrdersService,
  ) {}

  @Post('preview')
  @ApiOperation({ summary: 'Calculate checkout totals, delivery fees, taxes, and verify live stock' })
  @ApiResponse({ status: 200, description: 'Detailed pricing preview' })
  @ApiResponse({ status: 400, description: 'Address outside delivery radius or minimum order not met' })
  @ApiResponse({ status: 409, description: 'Insufficient stock for cart items' })
  async previewCheckout(
    @CurrentUser('sub') userId: string,
    @Body() dto: CheckoutPreviewDto,
  ) {
    return await this.checkoutService.calculatePreview(userId, dto);
  }

  @Post('create-order')
  @ApiOperation({ summary: 'Place order: atomically holds stock, snapshots cart, and clears cart' })
  @ApiResponse({ status: 201, description: 'Order created in PENDING state' })
  @ApiResponse({ status: 409, description: 'Stock reservation failed' })
  async createOrder(
    @CurrentUser('sub') userId: string,
    @Body() dto: CreateOrderDto,
  ) {
    return await this.ordersService.createOrder(userId, dto);
  }
}
