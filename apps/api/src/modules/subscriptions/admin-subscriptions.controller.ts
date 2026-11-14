import {
  Controller,
  Get,
  Post,
  Put,
  Param,
  Body,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { SubscriptionsService } from './subscriptions.service';
import {
  CreateSubscriptionPlanDto,
  UpdateSubscriptionPlanDto,
  ComplimentarySubscriptionDto,
} from './dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '@yourmart/shared-types';

@ApiTags('Admin Subscriptions')
@Controller('admin/subscriptions')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@ApiBearerAuth()
export class AdminSubscriptionsController {
  constructor(private readonly subscriptionsService: SubscriptionsService) {}

  @Post('plans')
  @ApiOperation({ summary: 'Admin: Create a new subscription plan tier' })
  @ApiResponse({ status: 201, description: 'Plan created' })
  async createPlan(@Body() dto: CreateSubscriptionPlanDto) {
    return await this.subscriptionsService.createPlan(dto);
  }

  @Put('plans/:id')
  @ApiOperation({ summary: 'Admin: Update subscription plan pricing or entitlements' })
  @ApiResponse({ status: 200, description: 'Plan updated' })
  async updatePlan(
    @Param('id') id: string,
    @Body() dto: UpdateSubscriptionPlanDto,
  ) {
    return await this.subscriptionsService.updatePlan(id, dto);
  }

  @Post('complimentary')
  @ApiOperation({ summary: 'Admin: Issue complimentary subscription to vendor with audit log' })
  @ApiResponse({ status: 201, description: 'Complimentary subscription granted' })
  async grantComplimentary(
    @CurrentUser('sub') adminId: string,
    @Body() dto: ComplimentarySubscriptionDto,
  ) {
    return await this.subscriptionsService.grantComplimentary(adminId, dto);
  }

  @Get('vendors/:id')
  @ApiOperation({ summary: 'Admin: View vendor subscription status and limits' })
  @ApiResponse({ status: 200, description: 'Vendor subscription details' })
  async getVendorSubscription(@Param('id') vendorId: string) {
    return await this.subscriptionsService.getCurrentSubscription(vendorId);
  }
}
