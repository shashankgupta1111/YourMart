import {
  Controller,
  Get,
  Post,
  Put,
  Param,
  Body,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { AdminService } from './admin.service';
import {
  AdminQueryOrdersDto,
  AdminQueryUsersDto,
  CreateCouponDto,
  ToggleUserStatusDto,
} from './dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '@yourmart/shared-types';

@ApiTags('Super Admin Operations')
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@ApiBearerAuth()
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('dashboard')
  @ApiOperation({ summary: 'Get executive dashboard KPIs, GMV, counts, and recent activity' })
  @ApiResponse({ status: 200, description: 'Executive dashboard metrics' })
  async getDashboard() {
    return await this.adminService.getDashboardMetrics();
  }

  @Get('orders')
  @ApiOperation({ summary: 'List platform orders with status, date, and shop filters' })
  @ApiResponse({ status: 200, description: 'Paginated order list' })
  async listOrders(@Query() query: AdminQueryOrdersDto) {
    return await this.adminService.listOrders(query);
  }

  @Get('users')
  @ApiOperation({ summary: 'List platform users with role and text search filters' })
  @ApiResponse({ status: 200, description: 'Paginated user list' })
  async listUsers(@Query() query: AdminQueryUsersDto) {
    return await this.adminService.listUsers(query);
  }

  @Put('users/:id/status')
  @ApiOperation({ summary: 'Activate or suspend user account with audit log' })
  @ApiResponse({ status: 200, description: 'User active state updated' })
  async toggleUserStatus(
    @Param('id') userId: string,
    @CurrentUser('sub') adminId: string,
    @Body() dto: ToggleUserStatusDto,
  ) {
    return await this.adminService.toggleUserStatus(adminId, userId, dto.isActive);
  }

  @Get('audit-logs')
  @ApiOperation({ summary: 'View immutable system audit logs' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiQuery({ name: 'entityType', required: false, example: 'VENDOR' })
  @ApiResponse({ status: 200, description: 'Audit log entries' })
  async listAuditLogs(
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('entityType') entityType?: string,
  ) {
    return await this.adminService.listAuditLogs(
      page ? Number(page) : 1,
      limit ? Number(limit) : 20,
      entityType,
    );
  }

  @Get('coupons')
  @ApiOperation({ summary: 'List promotional coupons' })
  @ApiResponse({ status: 200, description: 'Coupon list' })
  async listCoupons() {
    return await this.adminService.listCoupons();
  }

  @Post('coupons')
  @ApiOperation({ summary: 'Create new discount coupon' })
  @ApiResponse({ status: 201, description: 'Coupon created' })
  async createCoupon(
    @CurrentUser('sub') adminId: string,
    @Body() dto: CreateCouponDto,
  ) {
    return await this.adminService.createCoupon(adminId, dto);
  }
}
