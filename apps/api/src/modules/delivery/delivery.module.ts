import { Module } from '@nestjs/common';
import { DeliveryController } from './delivery.controller';
import { AdminDeliveryController } from './admin-delivery.controller';
import { DeliveryService } from './delivery.service';
import { DeliveryDispatchService } from './delivery-dispatch.service';
import { AuthModule } from '../auth/auth.module';
import { PayoutsModule } from '../payouts/payouts.module';

@Module({
  imports: [AuthModule, PayoutsModule],
  controllers: [DeliveryController, AdminDeliveryController],
  providers: [DeliveryService, DeliveryDispatchService],
  exports: [DeliveryService, DeliveryDispatchService],
})
export class DeliveryModule {}
