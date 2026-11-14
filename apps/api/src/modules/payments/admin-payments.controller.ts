import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { PaymentsService } from './payments.service';
import { CreateRefundDto } from './dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '@yourmart/shared-types';

@ApiTags('Admin Payments & Refunds')
@Controller('admin/payments')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@ApiBearerAuth()
export class AdminPaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post('refund')
  @ApiOperation({ summary: 'Admin: Issue refund for a captured payment' })
  @ApiResponse({ status: 201, description: 'Refund issued and logged to audit trail' })
  @ApiResponse({ status: 400, description: 'Invalid amount or payment not completed' })
  async issueRefund(
    @CurrentUser('sub') adminId: string,
    @Body() dto: CreateRefundDto,
  ) {
    return await this.paymentsService.issueRefund(adminId, dto);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Admin: Get payment details, transaction history, and associated refunds' })
  @ApiResponse({ status: 200, description: 'Payment record' })
  async getPayment(@Param('id') paymentId: string) {
    return await this.paymentsService.getPaymentById(paymentId);
  }
}
