import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { PayoutRecipientType, PayoutStatus } from '@prisma/client';
import {
  ArrayMinSize,
  IsArray,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';
import { UserRole } from '@yourmart/shared-types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { PayoutsService } from './payouts.service';

export class SettlePayoutsDto {
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  entryIds!: string[];

  @IsString()
  @IsNotEmpty()
  settlementRef!: string;
}

export class RecordCodDepositDto {
  @IsUUID()
  partnerId!: string;

  @IsNumber()
  @Min(0.01)
  amount!: number;

  @IsString()
  @IsNotEmpty()
  reference!: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

@ApiTags('Vendor Payouts')
@Controller('vendor/payouts')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.VENDOR)
@ApiBearerAuth()
export class VendorPayoutsController {
  constructor(private readonly payoutsService: PayoutsService) {}

  @Get()
  @ApiOperation({ summary: 'Get vendor payout ledger, commissions, TDS, and pending balance' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiResponse({ status: 200, description: 'Vendor payout summary and ledger' })
  async getVendorPayouts(
    @CurrentUser('sub') userId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return await this.payoutsService.getVendorPayoutSummary(
      userId,
      page ? Number(page) : 1,
      limit ? Number(limit) : 20,
    );
  }
}

@ApiTags('Delivery Partner Payouts & COD')
@Controller('delivery/payouts')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.DELIVERY_PARTNER)
@ApiBearerAuth()
export class DeliveryPayoutsController {
  constructor(private readonly payoutsService: PayoutsService) {}

  @Get()
  @ApiOperation({ summary: 'Get delivery partner payout ledger and COD floating cash summary' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiResponse({ status: 200, description: 'Rider payout & COD floating cash summary' })
  async getRiderPayouts(
    @CurrentUser('sub') userId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return await this.payoutsService.getRiderPayoutAndCodSummary(
      userId,
      page ? Number(page) : 1,
      limit ? Number(limit) : 20,
    );
  }
}

@ApiTags('Admin Payouts & COD Reconciliation')
@Controller('admin/payouts')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@ApiBearerAuth()
export class AdminPayoutsController {
  constructor(private readonly payoutsService: PayoutsService) {}

  @Get()
  @ApiOperation({ summary: 'List all vendor and delivery partner payout ledger entries' })
  @ApiQuery({ name: 'recipientType', required: false, enum: PayoutRecipientType })
  @ApiQuery({ name: 'status', required: false, enum: PayoutStatus })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async listPayouts(
    @Query('recipientType') recipientType?: PayoutRecipientType,
    @Query('status') status?: PayoutStatus,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return await this.payoutsService.adminListPayouts({
      recipientType,
      status,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 25,
    });
  }

  @Post('settle')
  @ApiOperation({ summary: 'Mark selected payout ledger entries as PAID with settlement reference' })
  async settlePayouts(
    @CurrentUser('sub') adminId: string,
    @Body() dto: SettlePayoutsDto,
  ) {
    return await this.payoutsService.adminSettlePayouts(
      dto.entryIds,
      dto.settlementRef,
      adminId,
    );
  }

  @Get('cod-floating')
  @ApiOperation({ summary: 'List delivery partners COD floating cash balances' })
  async listCodFloatingCash() {
    return await this.payoutsService.adminListCodFloatingCash();
  }

  @Post('cod-deposit')
  @ApiOperation({ summary: 'Record a delivery partner COD cash deposit back to platform' })
  async recordCodDeposit(
    @CurrentUser('sub') adminId: string,
    @Body() dto: RecordCodDepositDto,
  ) {
    return await this.payoutsService.recordRiderCodDeposit({
      partnerId: dto.partnerId,
      amount: dto.amount,
      reference: dto.reference,
      notes: dto.notes,
      adminId,
    });
  }
}
