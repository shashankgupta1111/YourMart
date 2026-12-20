import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { VendorsService } from './vendors.service';
import { RejectVendorDto } from './dto/reject-vendor.dto';
import { AdminCreateVendorDto } from './dto/admin-create-vendor.dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { UserRole, VerificationStatus } from '@yourmart/shared-types';

@ApiTags('Admin Operations — Vendors')
@Controller('admin/vendors')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@ApiBearerAuth()
export class AdminVendorsController {
  constructor(private readonly vendorsService: VendorsService) {}

  @Post()
  @ApiOperation({ summary: 'Manually create and approve a Vendor Partner from Super Admin' })
  @ApiResponse({ status: 201, description: 'Vendor Partner created and approved' })
  @ApiResponse({ status: 409, description: 'Vendor already exists for this phone number' })
  async createVendor(
    @CurrentUser('sub') adminId: string,
    @Body() dto: AdminCreateVendorDto,
  ) {
    return await this.vendorsService.createVendorByAdmin(adminId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List all vendor applications with pagination, status, and search' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiQuery({ name: 'status', required: false, enum: VerificationStatus })
  @ApiQuery({ name: 'search', required: false, example: 'Sharma' })
  @ApiResponse({ status: 200, description: 'Paginated list of vendors' })
  async listVendors(
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('status') status?: VerificationStatus,
    @Query('search') search?: string,
  ) {
    return await this.vendorsService.listVendors({ page, limit, status, search });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get detailed vendor KYC application by ID' })
  @ApiResponse({ status: 200, description: 'Full vendor details including documents and shops' })
  async getVendorById(@Param('id') id: string) {
    return await this.vendorsService.getVendorById(id);
  }

  @Post(':id/approve')
  @ApiOperation({ summary: 'Approve vendor KYC, promote user role to VENDOR, and activate vendor account' })
  @ApiResponse({ status: 200, description: 'Vendor approved successfully' })
  async approveVendor(
    @Param('id') id: string,
    @CurrentUser('sub') adminId: string,
  ) {
    return await this.vendorsService.approveVendor(id, adminId);
  }

  @Post(':id/reject')
  @ApiOperation({ summary: 'Reject vendor application with a mandatory explanation reason' })
  @ApiResponse({ status: 200, description: 'Vendor rejected' })
  async rejectVendor(
    @Param('id') id: string,
    @CurrentUser('sub') adminId: string,
    @Body() dto: RejectVendorDto,
  ) {
    return await this.vendorsService.rejectVendor(id, adminId, dto.reason);
  }
}
