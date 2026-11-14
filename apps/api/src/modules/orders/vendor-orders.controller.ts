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
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { OrderStatus, UserRole } from '@yourmart/shared-types';

@ApiTags('Vendor Orders')
@Controller('vendor/orders')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.VENDOR)
@ApiBearerAuth()
export class VendorOrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get()
  @ApiOperation({ summary: 'List incoming orders for vendor shops with optional status filter' })
  @ApiQuery({ name: 'shopId', required: false })
  @ApiQuery({ name: 'status', required: false, enum: OrderStatus })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiResponse({ status: 200, description: 'Paginated list of vendor orders' })
  async listOrders(
    @CurrentUser('sub') vendorId: string,
    @Query('shopId') shopId?: string,
    @Query('status') status?: OrderStatus,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return await this.ordersService.listVendorOrders(vendorId, {
      shopId,
      status,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get order details by ID for vendor' })
  @ApiResponse({ status: 200, description: 'Order details' })
  @ApiResponse({ status: 404, description: 'Order not found' })
  @ApiResponse({ status: 403, description: 'Not authorized for this shop' })
  async getOrder(
    @Param('id') orderId: string,
    @CurrentUser('sub') vendorId: string,
  ) {
    return await this.ordersService.getOrderById(orderId, vendorId, UserRole.VENDOR);
  }

  @Post(':id/accept')
  @ApiOperation({ summary: 'Vendor accepts incoming order' })
  @ApiResponse({ status: 200, description: 'Order marked as ACCEPTED' })
  async acceptOrder(
    @Param('id') orderId: string,
    @CurrentUser('sub') vendorId: string,
  ) {
    return await this.ordersService.updateStatus(
      orderId,
      OrderStatus.ACCEPTED,
      vendorId,
      'VENDOR',
      'Order accepted by vendor',
    );
  }

  @Post(':id/reject')
  @ApiOperation({ summary: 'Vendor rejects incoming order (releases reserved stock)' })
  @ApiResponse({ status: 200, description: 'Order marked as REJECTED and inventory released' })
  async rejectOrder(
    @Param('id') orderId: string,
    @CurrentUser('sub') vendorId: string,
    @Body('reason') reason?: string,
  ) {
    return await this.ordersService.updateStatus(
      orderId,
      OrderStatus.REJECTED,
      vendorId,
      'VENDOR',
      reason || 'Rejected by vendor',
    );
  }

  @Post(':id/preparing')
  @ApiOperation({ summary: 'Vendor starts preparing order' })
  @ApiResponse({ status: 200, description: 'Order marked as PREPARING' })
  async markPreparing(
    @Param('id') orderId: string,
    @CurrentUser('sub') vendorId: string,
  ) {
    return await this.ordersService.updateStatus(
      orderId,
      OrderStatus.PREPARING,
      vendorId,
      'VENDOR',
      'Vendor started preparing order',
    );
  }

  @Post(':id/ready')
  @ApiOperation({ summary: 'Vendor marks order as packed and ready for delivery pickup' })
  @ApiResponse({ status: 200, description: 'Order marked as READY_FOR_PICKUP' })
  async markReady(
    @Param('id') orderId: string,
    @CurrentUser('sub') vendorId: string,
  ) {
    return await this.ordersService.updateStatus(
      orderId,
      OrderStatus.READY_FOR_PICKUP,
      vendorId,
      'VENDOR',
      'Order packed and ready for pickup',
    );
  }
}
