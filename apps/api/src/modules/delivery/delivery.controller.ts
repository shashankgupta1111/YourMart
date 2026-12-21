import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { DeliveryService } from './delivery.service';
import { DeliveryDispatchService } from './delivery-dispatch.service';
import {
  UpdateAvailabilityDto,
  UpdateLocationDto,
  VerifyDeliveryOtpDto,
  RegisterPartnerDto,
} from './dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '@yourmart/shared-types';

@ApiTags('Delivery Partner Fleet')
@Controller('delivery')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.DELIVERY_PARTNER)
@ApiBearerAuth()
export class DeliveryController {
  constructor(
    private readonly deliveryService: DeliveryService,
    private readonly dispatchService: DeliveryDispatchService,
  ) {}

  @Post('register')
  @ApiOperation({ summary: 'Register delivery partner vehicle profile' })
  @ApiResponse({ status: 201, description: 'Profile created' })
  async register(
    @CurrentUser('sub') userId: string,
    @Body() dto: RegisterPartnerDto,
  ) {
    return await this.deliveryService.getOrCreatePartner(userId, dto);
  }

  @Post('availability')
  @ApiOperation({ summary: 'Update driver online status and current location' })
  @ApiResponse({ status: 200, description: 'Availability updated' })
  async updateAvailability(
    @CurrentUser('sub') userId: string,
    @Body() dto: UpdateAvailabilityDto,
  ) {
    return await this.deliveryService.updateAvailability(userId, dto);
  }

  @Get('jobs')
  @ApiOperation({ summary: 'List available nearby delivery jobs (customer PII sanitized)' })
  @ApiResponse({ status: 200, description: 'List of unassigned delivery jobs' })
  async getJobs(@CurrentUser('sub') userId: string) {
    return await this.deliveryService.getAvailableJobs(userId);
  }

  @Get('offers')
  @ApiOperation({ summary: 'List active timed auto-dispatch offers for the current rider' })
  @ApiResponse({ status: 200, description: 'List of pending timed delivery offers' })
  async getPendingOffers(@CurrentUser('sub') userId: string) {
    return await this.dispatchService.getPendingOffers(userId);
  }

  @Post('jobs/:id/reject')
  @ApiOperation({ summary: 'Decline a timed delivery offer and immediately cascade to next rider' })
  @ApiResponse({ status: 200, description: 'Offer rejected and cascaded' })
  async rejectOffer(
    @Param('id') deliveryId: string,
    @CurrentUser('sub') userId: string,
    @Body('reason') reason?: string,
  ) {
    return await this.dispatchService.rejectOffer(userId, deliveryId, reason);
  }

  @Get('active')
  @ApiOperation({ summary: 'Get currently active assigned delivery' })
  @ApiResponse({ status: 200, description: 'Active delivery job with customer navigation details' })
  async getActiveDelivery(@CurrentUser('sub') userId: string) {
    return await this.deliveryService.getActiveDelivery(userId);
  }

  @Post('jobs/:id/accept')
  @ApiOperation({ summary: 'Atomic claim: Driver accepts unassigned delivery job' })
  @ApiResponse({ status: 200, description: 'Job accepted, customer details unlocked' })
  @ApiResponse({ status: 409, description: 'Job already accepted by another driver' })
  async acceptJob(
    @Param('id') deliveryId: string,
    @CurrentUser('sub') userId: string,
  ) {
    return await this.deliveryService.acceptJob(userId, deliveryId);
  }

  @Post('jobs/:id/picked-up')
  @ApiOperation({ summary: 'Driver confirms package collected from shop' })
  @ApiResponse({ status: 200, description: 'Marked OUT_FOR_DELIVERY' })
  async markPickedUp(
    @Param('id') deliveryId: string,
    @CurrentUser('sub') userId: string,
  ) {
    return await this.deliveryService.markPickedUp(userId, deliveryId);
  }

  @Post('jobs/:id/delivered')
  @ApiOperation({ summary: 'Driver completes delivery verified by customer 6-digit OTP PIN' })
  @ApiResponse({ status: 200, description: 'Order delivered and verified' })
  @ApiResponse({ status: 400, description: 'Invalid delivery OTP' })
  async markDelivered(
    @Param('id') deliveryId: string,
    @CurrentUser('sub') userId: string,
    @Body() dto: VerifyDeliveryOtpDto,
  ) {
    return await this.deliveryService.markDelivered(userId, deliveryId, dto);
  }

  @Post('jobs/:id/location')
  @ApiOperation({ summary: 'Stream GPS location coordinates during active transit' })
  @ApiResponse({ status: 200, description: 'Location recorded' })
  async recordLocation(
    @Param('id') deliveryId: string,
    @CurrentUser('sub') userId: string,
    @Body() dto: UpdateLocationDto,
  ) {
    return await this.deliveryService.recordLocation(userId, deliveryId, dto);
  }

  @Get('earnings')
  @ApiOperation({ summary: 'Get completed trip counts and payout earnings breakdown' })
  @ApiResponse({ status: 200, description: 'Earnings summary' })
  async getEarnings(@CurrentUser('sub') userId: string) {
    return await this.deliveryService.getEarnings(userId);
  }
}
