import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DeliveryReviewsController } from './delivery-reviews.controller';
import { ReviewsController } from './reviews.controller';
import { ReviewsService } from './reviews.service';
import { VendorReviewsController } from './vendor-reviews.controller';

@Module({
  imports: [AuthModule],
  controllers: [
    ReviewsController,
    VendorReviewsController,
    DeliveryReviewsController,
  ],
  providers: [ReviewsService],
  exports: [ReviewsService],
})
export class ReviewsModule {}
