import {
  Controller,
  Get,
  Put,
  Param,
  Body,
  Query,
  UseGuards,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { InventoryService } from './inventory.service';
import { UpdateStockDto } from './dto/update-stock.dto';
import { CurrentUser, AuthenticatedUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ResourceOwnershipGuard } from '../auth/guards/resource-ownership.guard';
import { UserRole } from '@yourmart/shared-types';

@ApiTags('Vendor Self-Service — Inventory')
@Controller('vendor/shops/:shopId/inventory')
@UseGuards(JwtAuthGuard, RolesGuard, ResourceOwnershipGuard)
@Roles(UserRole.VENDOR)
@ApiBearerAuth()
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Get()
  @ApiOperation({ summary: 'Get entire shop inventory with real-time available and reserved stock' })
  @ApiResponse({ status: 200, description: 'Shop inventory listings' })
  async getShopInventory(
    @Param('shopId') shopId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    if (!user.vendorId) {
      throw new UnauthorizedException('No vendor account linked to this user');
    }
    return await this.inventoryService.getShopInventory(shopId, user.vendorId);
  }

  @Get('low-stock')
  @ApiOperation({ summary: 'Get items in shop currently at or below the low-stock alert threshold' })
  @ApiQuery({ name: 'threshold', required: false, example: 5 })
  @ApiResponse({ status: 200, description: 'List of low-stock items' })
  async getLowStockItems(
    @Param('shopId') shopId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Query('threshold') threshold?: number,
  ) {
    if (!user.vendorId) {
      throw new UnauthorizedException('No vendor account linked to this user');
    }
    return await this.inventoryService.getLowStockItems(shopId, user.vendorId, threshold ? Number(threshold) : 5);
  }

  @Put(':shopProductId')
  @ApiOperation({ summary: 'Merchant updates physical shelf stock count for a shop product' })
  @ApiResponse({ status: 200, description: 'Stock quantity updated' })
  async updateStock(
    @Param('shopProductId') shopProductId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateStockDto,
  ) {
    if (!user.vendorId) {
      throw new UnauthorizedException('No vendor account linked to this user');
    }
    return await this.inventoryService.updateStock(shopProductId, dto.quantity, user.vendorId);
  }
}
