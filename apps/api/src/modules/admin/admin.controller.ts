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
import { AppVersionService } from './app-version.service';
import { FeatureFlagsService } from '../auth/feature-flags.service';
import {
  AdminQueryOrdersDto,
  AdminQueryUsersDto,
  AssignAdminRolesDto,
  CreateCouponDto,
  ToggleUserStatusDto,
  UpdateAppVersionPolicyDto,
  UpdateFeatureFlagDto,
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
  constructor(
    private readonly adminService: AdminService,
    private readonly featureFlagsService: FeatureFlagsService,
    private readonly appVersionService: AppVersionService,
  ) {}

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

  @Get('payments')
  @ApiOperation({ summary: 'List platform payments and associated refunds with pagination' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiQuery({ name: 'status', required: false, example: 'COMPLETED' })
  @ApiResponse({ status: 200, description: 'Paginated payment records' })
  async listPayments(
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('status') status?: string,
  ) {
    return await this.adminService.listPayments(
      page ? Number(page) : 1,
      limit ? Number(limit) : 20,
      status,
    );
  }

  @Get('roles')
  @ApiOperation({ summary: 'List available admin sub-roles and permissions' })
  @ApiResponse({ status: 200, description: 'Admin sub-role catalog' })
  async listRoles() {
    return await this.adminService.listRoles();
  }

  @Put('users/:id/roles')
  @ApiOperation({ summary: 'Assign admin sub-roles to an ADMIN user with audit trail' })
  @ApiResponse({ status: 200, description: 'Updated admin sub-roles' })
  async assignUserRoles(
    @Param('id') userId: string,
    @CurrentUser('sub') adminId: string,
    @Body() dto: AssignAdminRolesDto,
  ) {
    return await this.adminService.assignUserRoles(adminId, userId, dto.roleIds);
  }

  @Get('feature-flags')
  @ApiOperation({ summary: 'List all platform feature flags (e.g. Google Login toggle)' })
  @ApiResponse({ status: 200, description: 'Feature flags list' })
  async listFeatureFlags() {
    return await this.featureFlagsService.listFlags();
  }

  @Put('feature-flags/:key')
  @ApiOperation({ summary: 'Enable or disable a platform feature flag with audit log' })
  @ApiResponse({ status: 200, description: 'Updated feature flag' })
  async updateFeatureFlag(
    @Param('key') key: string,
    @CurrentUser('sub') adminId: string,
    @Body() dto: UpdateFeatureFlagDto,
  ) {
    return await this.featureFlagsService.updateFlag(adminId, key, dto.enabled, dto.value);
  }

  @Get('app-versions')
  @ApiOperation({ summary: 'List mobile app force/soft update policies for Android and iOS' })
  @ApiResponse({ status: 200, description: 'Mobile app version policies' })
  async listAppVersionPolicies() {
    return await this.appVersionService.listPolicies();
  }

  @Put('app-versions/:platform')
  @ApiOperation({ summary: 'Update mobile app force/soft update policy for Android or iOS' })
  @ApiResponse({ status: 200, description: 'Updated mobile app version policy' })
  async updateAppVersionPolicy(
    @Param('platform') platform: string,
    @CurrentUser('sub') adminId: string,
    @Body() dto: UpdateAppVersionPolicyDto,
  ) {
    return await this.appVersionService.updatePolicy(adminId, platform, dto);
  }
}
