import {
  Controller,
  Post,
  Get,
  Put,
  Body,
  UseGuards,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { UserRole } from '@yourmart/shared-types';
import { VendorsService } from './vendors.service';
import { RegisterVendorDto } from './dto/register-vendor.dto';
import { UpdateVendorDto } from './dto/update-vendor.dto';
import { UploadDocumentDto } from './dto/upload-document.dto';
import { CreateStaffDto } from './dto/create-staff.dto';
import { CurrentUser, AuthenticatedUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { ResourceOwnershipGuard } from '../auth/guards/resource-ownership.guard';

@ApiTags('Vendor Self-Service')
@Controller('vendor')
@UseGuards(JwtAuthGuard, RolesGuard, ResourceOwnershipGuard)
@Roles(UserRole.VENDOR)
@ApiBearerAuth()
export class VendorsController {
  constructor(private readonly vendorsService: VendorsService) {}

  @Post('register')
  @ApiOperation({ summary: 'Submit vendor business details for onboarding verification' })
  @ApiResponse({ status: 201, description: 'Vendor onboarding submitted' })
  async registerVendor(
    @CurrentUser('sub') userId: string,
    @Body() dto: RegisterVendorDto,
  ) {
    return await this.vendorsService.registerVendor(userId, dto);
  }

  @Get('profile')
  @ApiOperation({ summary: 'Get current vendor profile, status, and documents' })
  @ApiResponse({ status: 200, description: 'Vendor profile details' })
  async getProfile(@CurrentUser('sub') userId: string) {
    return await this.vendorsService.getVendorProfile(userId);
  }

  @Put('profile')
  @ApiOperation({ summary: 'Update vendor business details' })
  @ApiResponse({ status: 200, description: 'Vendor details updated' })
  async updateProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateVendorDto,
  ) {
    if (!user.vendorId) {
      throw new UnauthorizedException('No vendor account linked to this user');
    }
    return await this.vendorsService.updateVendorProfile(user.vendorId, dto);
  }

  @Post('documents')
  @ApiOperation({ summary: 'Upload a business license or verification document' })
  @ApiResponse({ status: 201, description: 'Document uploaded' })
  async uploadDocument(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UploadDocumentDto,
  ) {
    if (!user.vendorId) {
      throw new UnauthorizedException('No vendor account linked to this user');
    }
    return await this.vendorsService.uploadDocument(user.vendorId, dto);
  }

  @Post('staff')
  @ApiOperation({ summary: 'Add a vendor delivery staff member' })
  @ApiResponse({ status: 201, description: 'Staff member added' })
  async createStaff(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateStaffDto,
  ) {
    if (!user.vendorId) {
      throw new UnauthorizedException('No vendor account linked to this user');
    }
    return await this.vendorsService.createStaff(user.vendorId, dto);
  }

  @Get('staff')
  @ApiOperation({ summary: 'List all private delivery staff members for this vendor' })
  @ApiResponse({ status: 200, description: 'List of staff members' })
  async listStaff(@CurrentUser() user: AuthenticatedUser) {
    if (!user.vendorId) {
      throw new UnauthorizedException('No vendor account linked to this user');
    }
    return await this.vendorsService.listStaff(user.vendorId);
  }
}
