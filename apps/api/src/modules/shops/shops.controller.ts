import {
  Controller,
  Post,
  Get,
  Put,
  Param,
  Body,
  UseGuards,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { ShopsService } from './shops.service';
import { CreateShopDto } from './dto/create-shop.dto';
import { UpdateShopDto } from './dto/update-shop.dto';
import { UpdateHoursDto } from './dto/update-hours.dto';
import { UpdateDeliverySettingsDto } from './dto/update-delivery-settings.dto';
import { CurrentUser, AuthenticatedUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ResourceOwnershipGuard } from '../auth/guards/resource-ownership.guard';
import { UserRole } from '@yourmart/shared-types';

@ApiTags('Vendor Self-Service — Shops')
@Controller('vendor/shops')
@UseGuards(JwtAuthGuard, RolesGuard, ResourceOwnershipGuard)
@Roles(UserRole.VENDOR)
@ApiBearerAuth()
export class ShopsController {
  constructor(private readonly shopsService: ShopsService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new shop under current vendor (Requires KYC approval & plan quota)' })
  @ApiResponse({ status: 201, description: 'Shop created with default hours and delivery settings' })
  async createShop(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateShopDto,
  ) {
    if (!user.vendorId) {
      throw new UnauthorizedException('No vendor account linked to this user');
    }
    return await this.shopsService.createShop(user.vendorId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List all shops owned by the authenticated vendor' })
  @ApiResponse({ status: 200, description: 'List of vendor shops' })
  async getVendorShops(@CurrentUser() user: AuthenticatedUser) {
    if (!user.vendorId) {
      throw new UnauthorizedException('No vendor account linked to this user');
    }
    return await this.shopsService.getVendorShops(user.vendorId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get full shop details including hours and delivery settings' })
  @ApiResponse({ status: 200, description: 'Shop details' })
  @ApiResponse({ status: 403, description: 'You do not own this shop' })
  @ApiResponse({ status: 404, description: 'Shop not found' })
  async getShopById(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    if (!user.vendorId) {
      throw new UnauthorizedException('No vendor account linked to this user');
    }
    const shop = await this.shopsService.getShopById(id);
    if (shop.vendorId !== user.vendorId) {
      throw new ForbiddenException('You do not own this shop');
    }
    return shop;
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update shop information (address, radius, minimum order)' })
  @ApiResponse({ status: 200, description: 'Shop updated' })
  async updateShop(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateShopDto,
  ) {
    if (!user.vendorId) {
      throw new UnauthorizedException('No vendor account linked to this user');
    }
    return await this.shopsService.updateShop(id, user.vendorId, dto);
  }

  @Put(':id/hours')
  @ApiOperation({ summary: 'Configure 7-day operating hours and holiday schedules' })
  @ApiResponse({ status: 200, description: 'Hours updated' })
  async updateHours(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateHoursDto,
  ) {
    if (!user.vendorId) {
      throw new UnauthorizedException('No vendor account linked to this user');
    }
    return await this.shopsService.updateOperatingHours(id, user.vendorId, dto);
  }

  @Put(':id/delivery-settings')
  @ApiOperation({ summary: 'Update delivery mode (Vendor-managed vs YourMart-managed) and fee pricing' })
  @ApiResponse({ status: 200, description: 'Delivery settings updated' })
  async updateDeliverySettings(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateDeliverySettingsDto,
  ) {
    if (!user.vendorId) {
      throw new UnauthorizedException('No vendor account linked to this user');
    }
    return await this.shopsService.updateDeliverySettings(id, user.vendorId, dto);
  }

  @Put(':id/toggle-open')
  @ApiOperation({ summary: 'Quick toggle shop open/closed status' })
  @ApiResponse({ status: 200, description: 'Shop status toggled' })
  async toggleOpenStatus(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    if (!user.vendorId) {
      throw new UnauthorizedException('No vendor account linked to this user');
    }
    return await this.shopsService.toggleOpenStatus(id, user.vendorId);
  }
}
