import { Module } from '@nestjs/common';
import { ProductsController } from './products.controller';
import { VendorProductsController } from './vendor-products.controller';
import { AdminProductsController } from './admin-products.controller';
import { ProductsService } from './products.service';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [AuthModule],
  controllers: [
    ProductsController,
    VendorProductsController,
    AdminProductsController,
  ],
  providers: [ProductsService],
  exports: [ProductsService],
})
export class ProductsModule {}
