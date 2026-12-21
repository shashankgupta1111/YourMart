import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@yourmart/shared-types';
import { CheckoutService } from './checkout.service';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

@ApiTags('Coupons & Offers')
@Controller('coupons')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.CUSTOMER)
@ApiBearerAuth()
export class CouponsController {
  constructor(private readonly checkoutService: CheckoutService) {}

  @Get('available')
  @ApiOperation({ summary: 'List active browseable coupons with eligibility and estimated savings' })
  @ApiQuery({ name: 'shopId', required: false })
  @ApiQuery({ name: 'subtotal', required: false, example: 350 })
  @ApiResponse({ status: 200, description: 'Available coupons for customer' })
  async getAvailableCoupons(
    @CurrentUser('sub') userId: string,
    @Query('shopId') shopId?: string,
    @Query('subtotal') subtotal?: string,
  ) {
    const parsedSubtotal = subtotal !== undefined ? Number(subtotal) : undefined;
    return await this.checkoutService.getAvailableCoupons(
      userId,
      shopId,
      parsedSubtotal !== undefined && Number.isFinite(parsedSubtotal) ? parsedSubtotal : undefined,
    );
  }
}
