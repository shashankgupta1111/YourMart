import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { UserRole } from '@yourmart/shared-types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { SubmitOrderReviewDto } from './dto';
import { ReviewsService } from './reviews.service';

@ApiTags('Reviews')
@Controller('reviews')
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Post('orders/:orderId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.CUSTOMER)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Submit or update shop, item, and delivery partner ratings for a delivered order',
  })
  @ApiResponse({ status: 201, description: 'Order review saved and aggregates updated' })
  @ApiResponse({ status: 400, description: 'Order not delivered or invalid review payload' })
  @ApiResponse({ status: 403, description: 'Order does not belong to this customer' })
  async submitOrderReview(
    @Param('orderId', new ParseUUIDPipe()) orderId: string,
    @CurrentUser('sub') userId: string,
    @Body() dto: SubmitOrderReviewDto,
  ) {
    return await this.reviewsService.submitOrderReview(orderId, userId, dto);
  }

  @Get('orders/:orderId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.CUSTOMER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get existing review state for a customer order' })
  @ApiResponse({ status: 200, description: 'Order review state' })
  async getOrderReview(
    @Param('orderId', new ParseUUIDPipe()) orderId: string,
    @CurrentUser('sub') userId: string,
  ) {
    return await this.reviewsService.getOrderReview(orderId, userId);
  }

  @Get('shops/:shopId')
  @ApiOperation({ summary: 'List public ratings and reviews for a shop' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiResponse({ status: 200, description: 'Paginated shop reviews and rating summary' })
  async listShopReviews(
    @Param('shopId', new ParseUUIDPipe()) shopId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return await this.reviewsService.listShopReviews(
      shopId,
      page ? Number(page) : 1,
      limit ? Number(limit) : 20,
    );
  }

  @Get('products/:shopProductId')
  @ApiOperation({ summary: 'List public ratings and reviews for a shop product' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiResponse({ status: 200, description: 'Paginated product reviews and rating summary' })
  async listProductReviews(
    @Param('shopProductId', new ParseUUIDPipe()) shopProductId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return await this.reviewsService.listProductReviews(
      shopProductId,
      page ? Number(page) : 1,
      limit ? Number(limit) : 20,
    );
  }
}
