import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery, ApiProperty } from '@nestjs/swagger';
import { ShopsService } from './shops.service';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { UserRole } from '@yourmart/shared-types';
import { IsBoolean } from 'class-validator';

class VerifyShopDto {
  @ApiProperty({ example: true, description: 'True to approve shop for public customer discovery' })
  @IsBoolean()
  isVerified!: boolean;
}

@ApiTags('Admin Operations — Shops')
@Controller('admin/shops')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@ApiBearerAuth()
export class AdminShopsController {
  constructor(private readonly shopsService: ShopsService) {}

  @Get()
  @ApiOperation({ summary: 'List all shops on the platform with pagination and verification filter' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiQuery({ name: 'search', required: false, example: 'Sector 14' })
  @ApiQuery({ name: 'isVerified', required: false, type: Boolean })
  @ApiResponse({ status: 200, description: 'Paginated list of shops' })
  async listShops(
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('search') search?: string,
    @Query('isVerified') isVerified?: string,
  ) {
    const isVerifiedBool = isVerified === undefined ? undefined : isVerified === 'true';
    return await this.shopsService.adminListShops({
      page,
      limit,
      search,
      isVerified: isVerifiedBool,
    });
  }

  @Post(':id/verify')
  @ApiOperation({ summary: 'Verify or unverify a shop for customer marketplace discovery' })
  @ApiResponse({ status: 200, description: 'Shop verification status updated' })
  async verifyShop(
    @Param('id') id: string,
    @CurrentUser('sub') adminId: string,
    @Body() dto: VerifyShopDto,
  ) {
    return await this.shopsService.adminVerifyShop(id, dto.isVerified, adminId);
  }
}
