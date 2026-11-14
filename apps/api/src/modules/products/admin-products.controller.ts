import {
  Controller,
  Post,
  Body,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { ProductsService } from './products.service';
import { CreateProductCategoryDto } from './dto/create-product-category.dto';
import { CreateProductDto } from './dto/create-product.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { UserRole } from '@yourmart/shared-types';

@ApiTags('Admin Operations — Catalogue')
@Controller('admin/catalogue')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@ApiBearerAuth()
export class AdminProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Post('categories')
  @ApiOperation({ summary: 'Create master product category (Admin only)' })
  @ApiResponse({ status: 201, description: 'Product category created' })
  async createCategory(@Body() dto: CreateProductCategoryDto) {
    return await this.productsService.createCategory(dto);
  }

  @Post('products')
  @ApiOperation({ summary: 'Add universal product to master catalogue (Admin only)' })
  @ApiResponse({ status: 201, description: 'Master product created' })
  async createProduct(@Body() dto: CreateProductDto) {
    return await this.productsService.createMasterProduct(dto);
  }
}
