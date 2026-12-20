import {
  Body,
  Controller,
  ForbiddenException,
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
import { PrismaService } from '../../core/database/prisma.service';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { VendorReplyDto } from './dto';
import { ReviewsService } from './reviews.service';

@ApiTags('Vendor Reviews')
@Controller('vendor/reviews')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.VENDOR)
@ApiBearerAuth()
export class VendorReviewsController {
  constructor(
    private readonly reviewsService: ReviewsService,
    private readonly prisma: PrismaService,
  ) {}

  private async resolveVendorId(user: AuthenticatedUser): Promise<string> {
    if (user.vendorId) {
      return user.vendorId;
    }

    const vendor = await this.prisma.vendor.findUnique({
      where: { userId: user.sub },
      select: { id: true },
    });

    if (!vendor) {
      throw new ForbiddenException(
        'No registered vendor profile found for this user account.',
      );
    }

    return vendor.id;
  }

  @Get()
  @ApiOperation({ summary: 'List customer reviews across vendor shops' })
  @ApiQuery({ name: 'shopId', required: false })
  @ApiQuery({ name: 'rating', required: false, example: 5 })
  @ApiQuery({ name: 'replied', required: false, example: false })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiResponse({ status: 200, description: 'Paginated vendor shop reviews' })
  async listVendorReviews(
    @CurrentUser() user: AuthenticatedUser,
    @Query('shopId') shopId?: string,
    @Query('rating') rating?: string,
    @Query('replied') replied?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const vendorId = await this.resolveVendorId(user);
    return await this.reviewsService.listVendorReviews(vendorId, {
      shopId: shopId || undefined,
      rating: rating ? Number(rating) : undefined,
      replied:
        replied === 'true' ? true : replied === 'false' ? false : undefined,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Post(':reviewId/reply')
  @ApiOperation({ summary: 'Post or update a vendor reply to a shop review' })
  @ApiResponse({ status: 200, description: 'Reply saved' })
  @ApiResponse({ status: 403, description: 'Review does not belong to vendor shop' })
  async replyToReview(
    @CurrentUser() user: AuthenticatedUser,
    @Param('reviewId', new ParseUUIDPipe()) reviewId: string,
    @Body() dto: VendorReplyDto,
  ) {
    const vendorId = await this.resolveVendorId(user);
    return await this.reviewsService.replyToShopReview(
      vendorId,
      reviewId,
      dto.reply,
    );
  }
}
