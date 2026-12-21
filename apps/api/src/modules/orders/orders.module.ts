import { Module, forwardRef } from '@nestjs/common';
import { OrdersController } from './orders.controller';
import { VendorOrdersController } from './vendor-orders.controller';
import { OrdersService } from './orders.service';
import { CheckoutModule } from '../checkout/checkout.module';
import { InventoryModule } from '../inventory/inventory.module';
import { AuthModule } from '../auth/auth.module';
import { DeliveryModule } from '../delivery/delivery.module';

@Module({
  imports: [
    forwardRef(() => CheckoutModule),
    InventoryModule,
    AuthModule,
    forwardRef(() => DeliveryModule),
  ],
  controllers: [OrdersController, VendorOrdersController],
  providers: [OrdersService],
  exports: [OrdersService],
})
export class OrdersModule {}
