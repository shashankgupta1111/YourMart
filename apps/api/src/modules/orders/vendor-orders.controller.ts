import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  Query,
  UseGuards,
  ForbiddenException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { OrdersService } from './orders.service';
import { PrismaService } from '../../core/database/prisma.service';
import { CurrentUser, AuthenticatedUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ResourceOwnershipGuard } from '../auth/guards/resource-ownership.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { OrderStatus, UserRole } from '@yourmart/shared-types';

@ApiTags('Vendor Orders')
@Controller('vendor/orders')
@UseGuards(JwtAuthGuard, RolesGuard, ResourceOwnershipGuard)
@Roles(UserRole.VENDOR)
@ApiBearerAuth()
export class VendorOrdersController {
  constructor(
    private readonly ordersService: OrdersService,
    private readonly prisma: PrismaService,
  ) {}

  private async resolveVendorId(user: AuthenticatedUser): Promise<string> {
    if (user.vendorId) {
      return user.vendorId;
    }

    const vendor = await this.prisma.vendor.findUnique({
      where: { userId: user.sub },
      select: { id: true },
    });

    if (!vendor) {
      throw new ForbiddenException('No registered vendor profile found for this user account.');
    }

    return vendor.id;
  }

  @Get()
  @ApiOperation({ summary: 'List incoming orders for vendor shops with optional status filter' })
  @ApiQuery({ name: 'shopId', required: false })
  @ApiQuery({ name: 'status', required: false, enum: OrderStatus })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiResponse({ status: 200, description: 'Paginated list of vendor orders' })
  @ApiResponse({ status: 403, description: 'User does not have a registered vendor profile' })
  async listOrders(
    @CurrentUser() user: AuthenticatedUser,
    @Query('shopId') shopId?: string,
    @Query('status') status?: OrderStatus,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    const vendorId = await this.resolveVendorId(user);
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
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const vendorId = await this.resolveVendorId(user);
    return await this.ordersService.getOrderById(orderId, vendorId, UserRole.VENDOR);
  }

  @Post(':id/accept')
  @ApiOperation({ summary: 'Vendor accepts incoming order' })
  @ApiResponse({ status: 200, description: 'Order marked as ACCEPTED' })
  @ApiResponse({ status: 403, description: 'Not authorized for this shop' })
  async acceptOrder(
    @Param('id') orderId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const vendorId = await this.resolveVendorId(user);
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
  @ApiResponse({ status: 403, description: 'Not authorized for this shop' })
  async rejectOrder(
    @Param('id') orderId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body('reason') reason?: string,
  ) {
    const vendorId = await this.resolveVendorId(user);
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
  @ApiResponse({ status: 403, description: 'Not authorized for this shop' })
  async markPreparing(
    @Param('id') orderId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const vendorId = await this.resolveVendorId(user);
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
  @ApiResponse({ status: 403, description: 'Not authorized for this shop' })
  async markReady(
    @Param('id') orderId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const vendorId = await this.resolveVendorId(user);
    return await this.ordersService.updateStatus(
      orderId,
      OrderStatus.READY_FOR_PICKUP,
      vendorId,
      'VENDOR',
      'Order packed and ready for pickup',
    );
  }
}
