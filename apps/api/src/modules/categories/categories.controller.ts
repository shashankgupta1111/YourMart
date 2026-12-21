import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Body,
  Header,
  UseGuards,
  Query,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { CategoriesService } from './categories.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { CreateAttributeDto } from './dto/create-attribute.dto';
import { Public } from '../auth/decorators/public.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { UserRole } from '@yourmart/shared-types';

@ApiTags('Categories')
@Controller('categories')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Public()
  @Get()
  @Header('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300')
  @ApiOperation({ summary: 'List all active vendor & shop categories' })
  @ApiResponse({ status: 200, description: 'List of categories with attributes' })
  async findAll(@Query('all') all?: string) {
    const activeOnly = all !== 'true';
    return await this.categoriesService.findAll(activeOnly);
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Get category details and dynamic attribute definitions' })
  @ApiResponse({ status: 200, description: 'Category details' })
  async findById(@Param('id') id: string) {
    return await this.categoriesService.findById(id);
  }

  @Post()
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a new vendor category (Admin only)' })
  @ApiResponse({ status: 201, description: 'Category created' })
  async createCategory(@Body() dto: CreateCategoryDto) {
    return await this.categoriesService.createCategory(dto);
  }

  @Put(':id')
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update an existing vendor category (Admin only)' })
  @ApiResponse({ status: 200, description: 'Category updated' })
  async updateCategory(@Param('id') id: string, @Body() dto: Partial<CreateCategoryDto>) {
    return await this.categoriesService.updateCategory(id, dto);
  }

  @Post(':id/attributes')
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Define a dynamic attribute for a category (Admin only)' })
  @ApiResponse({ status: 201, description: 'Attribute added' })
  async addAttribute(@Param('id') id: string, @Body() dto: CreateAttributeDto) {
    return await this.categoriesService.addAttribute(id, dto);
  }

  @Delete('attributes/:attributeId')
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Remove a dynamic attribute (Admin only)' })
  @ApiResponse({ status: 200, description: 'Attribute removed' })
  async removeAttribute(@Param('attributeId') attributeId: string) {
    return await this.categoriesService.removeAttribute(attributeId);
  }
}
