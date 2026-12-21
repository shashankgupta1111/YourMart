import { Module, forwardRef } from '@nestjs/common';
import { CheckoutController } from './checkout.controller';
import { CouponsController } from './coupons.controller';
import { CheckoutService } from './checkout.service';
import { CartModule } from '../cart/cart.module';
import { InventoryModule } from '../inventory/inventory.module';
import { OrdersModule } from '../orders/orders.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [
    CartModule,
    InventoryModule,
    forwardRef(() => OrdersModule),
    AuthModule,
  ],
  controllers: [CheckoutController, CouponsController],
  providers: [CheckoutService],
  exports: [CheckoutService],
})
export class CheckoutModule {}
