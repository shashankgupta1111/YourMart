import {
  Controller,
  Post,
  Get,
  Put,
  Delete,
  Param,
  Body,
  Query,
  UseGuards,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { ProductsService } from './products.service';
import { CreateShopProductDto } from './dto/create-shop-product.dto';
import { UpdateShopProductDto } from './dto/update-shop-product.dto';
import { FilterProductsDto } from './dto/filter-products.dto';
import { BulkImportProductsDto } from './dto/bulk-import-products.dto';
import { CurrentUser, AuthenticatedUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@ApiTags('Vendor Self-Service — Products')
@Controller('vendor/shops/:shopId/products')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class VendorProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Post()
  @ApiOperation({ summary: 'Add a product listing to shop (Enforces subscription catalogue limits)' })
  @ApiResponse({ status: 201, description: 'Product listed with initialized inventory' })
  async createProductListing(
    @Param('shopId') shopId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateShopProductDto,
  ) {
    if (!user.vendorId) {
      throw new UnauthorizedException('No vendor account linked to this user');
    }
    return await this.productsService.createShopProductListing(shopId, user.vendorId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List and filter all products in this shop for the merchant' })
  @ApiResponse({ status: 200, description: 'List of shop products' })
  async listProducts(
    @Param('shopId') shopId: string,
    @Query() filters: FilterProductsDto,
  ) {
    return await this.productsService.listShopProducts(shopId, filters);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update price, MRP, or availability of a shop product' })
  @ApiResponse({ status: 200, description: 'Product updated' })
  async updateProductListing(
    @Param('id') shopProductId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateShopProductDto,
  ) {
    if (!user.vendorId) {
      throw new UnauthorizedException('No vendor account linked to this user');
    }
    return await this.productsService.updateShopProductListing(shopProductId, user.vendorId, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Deactivate a product listing from shop' })
  @ApiResponse({ status: 200, description: 'Product listing deactivated' })
  async deleteProductListing(
    @Param('id') shopProductId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    if (!user.vendorId) {
      throw new UnauthorizedException('No vendor account linked to this user');
    }
    return await this.productsService.deleteShopProductListing(shopProductId, user.vendorId);
  }

  @Post('bulk')
  @ApiOperation({ summary: 'Bulk import products into shop' })
  @ApiResponse({ status: 200, description: 'Bulk import summary' })
  async bulkImport(
    @Param('shopId') shopId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: BulkImportProductsDto,
  ) {
    if (!user.vendorId) {
      throw new UnauthorizedException('No vendor account linked to this user');
    }
    return await this.productsService.bulkImportShopProducts(shopId, user.vendorId, dto);
  }
}
