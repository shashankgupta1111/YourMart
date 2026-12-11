import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Body,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { CustomerService } from './customer.service';
import { NearbyShopsDto } from './dto/nearby-shops.dto';
import { CreateAddressDto, UpdateAddressDto } from './dto/create-address.dto';
import { Public } from '../auth/decorators/public.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ResourceOwnershipGuard } from '../auth/guards/resource-ownership.guard';

@ApiTags('Customer Discovery & Locations')
@Controller('customer')
@UseGuards(JwtAuthGuard)
export class CustomerController {
  constructor(private readonly customerService: CustomerService) {}

  @Public()
  @Get('home')
  @ApiOperation({ summary: 'Customer homepage feed: top categories and nearby open shops' })
  @ApiQuery({ name: 'lat', required: false, example: 28.4595 })
  @ApiQuery({ name: 'lng', required: false, example: 77.0266 })
  @ApiResponse({ status: 200, description: 'Homepage feed' })
  async getHomeFeed(@Query('lat') lat?: number, @Query('lng') lng?: number) {
    const parsedLat = lat !== undefined ? Number(lat) : undefined;
    const parsedLng = lng !== undefined ? Number(lng) : undefined;
    return await this.customerService.getHomeFeed(parsedLat, parsedLng);
  }

  @Public()
  @Get('shops/nearby')
  @ApiOperation({ summary: 'Geospatial shop discovery: find open shops within delivery range' })
  @ApiResponse({ status: 200, description: 'List of deliverable nearby shops sorted by distance' })
  async findNearbyShops(@Query() dto: NearbyShopsDto) {
    return await this.customerService.findNearbyShops(dto);
  }

  @Get('addresses')
  @UseGuards(ResourceOwnershipGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List all saved delivery addresses for the authenticated customer' })
  @ApiResponse({ status: 200, description: 'List of customer addresses' })
  async listAddresses(@CurrentUser('sub') userId: string) {
    return await this.customerService.listAddresses(userId);
  }

  @Post('addresses')
  @UseGuards(ResourceOwnershipGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Add a new delivery address with pin-drop coordinates' })
  @ApiResponse({ status: 201, description: 'Address created' })
  async createAddress(
    @CurrentUser('sub') userId: string,
    @Body() dto: CreateAddressDto,
  ) {
    return await this.customerService.createAddress(userId, dto);
  }

  @Put('addresses/:id')
  @UseGuards(ResourceOwnershipGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update an existing delivery address' })
  @ApiResponse({ status: 200, description: 'Address updated' })
  @ApiResponse({ status: 403, description: 'You do not own this address' })
  @ApiResponse({ status: 404, description: 'Address not found' })
  async updateAddress(
    @Param('id') addressId: string,
    @CurrentUser('sub') userId: string,
    @Body() dto: UpdateAddressDto,
  ) {
    return await this.customerService.updateAddress(addressId, userId, dto);
  }

  @Delete('addresses/:id')
  @UseGuards(ResourceOwnershipGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete a saved delivery address' })
  @ApiResponse({ status: 200, description: 'Address deleted' })
  @ApiResponse({ status: 403, description: 'You do not own this address' })
  @ApiResponse({ status: 404, description: 'Address not found' })
  async deleteAddress(
    @Param('id') addressId: string,
    @CurrentUser('sub') userId: string,
  ) {
    return await this.customerService.deleteAddress(addressId, userId);
  }
}
