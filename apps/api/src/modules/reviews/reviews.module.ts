import { Module } from '@nestjs/common';
import { DeliveryReviewsController } from './delivery-reviews.controller';
import { ReviewsController } from './reviews.controller';
import { ReviewsService } from './reviews.service';
import { VendorReviewsController } from './vendor-reviews.controller';

@Module({
  controllers: [
    ReviewsController,
    VendorReviewsController,
    DeliveryReviewsController,
  ],
  providers: [ReviewsService],
  exports: [ReviewsService],
})
export class ReviewsModule {}
