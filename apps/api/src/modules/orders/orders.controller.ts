import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { OrdersService } from './orders.service';
import { CurrentUser, AuthenticatedUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ResourceOwnershipGuard } from '../auth/guards/resource-ownership.guard';
import { OrderStatus, UserRole } from '@yourmart/shared-types';

@ApiTags('Customer Orders')
@Controller('orders')
@UseGuards(JwtAuthGuard, ResourceOwnershipGuard)
@ApiBearerAuth()
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get()
  @ApiOperation({ summary: 'List customer order history with pagination' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiResponse({ status: 200, description: 'List of historical orders' })
  async listOrders(
    @CurrentUser('sub') userId: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return await this.ordersService.listCustomerOrders(
      userId,
      page ? Number(page) : 1,
      limit ? Number(limit) : 20,
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get order details, status history, and delivery assignment' })
  @ApiResponse({ status: 200, description: 'Order details' })
  @ApiResponse({ status: 403, description: 'Not authorized to view this order' })
  @ApiResponse({ status: 404, description: 'Order not found' })
  async getOrderById(
    @Param('id') orderId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const actorId = user.role === UserRole.VENDOR ? (user.vendorId ?? '') : user.sub;
    return await this.ordersService.getOrderById(orderId, actorId, user.role);
  }

  @Post(':id/cancel')
  @ApiOperation({ summary: 'Customer cancels order (Allowed while PENDING or ACCEPTED, releases stock)' })
  @ApiResponse({ status: 200, description: 'Order cancelled and stock released' })
  async cancelOrder(
    @Param('id') orderId: string,
    @CurrentUser('sub') userId: string,
    @Body('reason') reason?: string,
  ) {
    return await this.ordersService.updateStatus(
      orderId,
      OrderStatus.CANCELLED,
      userId,
      'CUSTOMER',
      reason || 'Cancelled by customer',
    );
  }
}
