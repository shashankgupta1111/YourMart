import {
  Controller,
  Get,
  Param,
  Query,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery } from '@nestjs/swagger';
import { ProductsService } from './products.service';
import { FilterProductsDto } from './dto/filter-products.dto';
import { Public } from '../auth/decorators/public.decorator';

@ApiTags('Customer Catalogue & Products')
@Controller()
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Public()
  @Get('product-categories')
  @ApiOperation({ summary: 'List all active product category hierarchies' })
  @ApiResponse({ status: 200, description: 'Category tree' })
  async getCategories() {
    return await this.productsService.listCategories();
  }

  @Public()
  @Get('shops/:shopId/products')
  @ApiOperation({ summary: 'List and search products in a specific shop with filters and pagination' })
  @ApiResponse({ status: 200, description: 'Paginated shop products list' })
  async listShopProducts(
    @Param('shopId') shopId: string,
    @Query() filters: FilterProductsDto,
  ) {
    return await this.productsService.listShopProducts(shopId, filters);
  }

  @Public()
  @Get('products/:id')
  @ApiOperation({ summary: 'Get single shop product listing details, inventory, and variants' })
  @ApiResponse({ status: 200, description: 'Product listing details' })
  async getProductById(@Param('id') id: string) {
    return await this.productsService.getShopProductById(id);
  }

  @Public()
  @Get('catalogue/search')
  @ApiOperation({ summary: 'Search universal master product catalogue' })
  @ApiQuery({ name: 'q', required: true, example: 'Milk' })
  @ApiQuery({ name: 'categoryId', required: false })
  @ApiResponse({ status: 200, description: 'Matching master catalogue products' })
  async searchCatalogue(
    @Query('q') query: string,
    @Query('categoryId') categoryId?: string,
  ) {
    return await this.productsService.searchMasterCatalogue(query, categoryId);
  }
}
