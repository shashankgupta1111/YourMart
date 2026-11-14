import {
  Controller,
  Get,
  Post,
  Param,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { DeliveryService } from './delivery.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '@yourmart/shared-types';

@ApiTags('Admin Delivery Fleet')
@Controller('admin/delivery')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@ApiBearerAuth()
export class AdminDeliveryController {
  constructor(private readonly deliveryService: DeliveryService) {}

  @Get('partners')
  @ApiOperation({ summary: 'Admin: List all delivery fleet drivers and verification status' })
  @ApiResponse({ status: 200, description: 'List of drivers' })
  async listPartners() {
    return await this.deliveryService.listPartners();
  }

  @Post('partners/:id/approve')
  @ApiOperation({ summary: 'Admin: Approve delivery partner KYC verification' })
  @ApiResponse({ status: 200, description: 'Driver approved and activated' })
  async approvePartner(@Param('id') partnerId: string) {
    return await this.deliveryService.approvePartner(partnerId);
  }
}
