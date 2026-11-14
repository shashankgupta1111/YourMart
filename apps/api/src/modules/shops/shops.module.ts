import { Module } from '@nestjs/common';
import { ShopsController } from './shops.controller';
import { AdminShopsController } from './admin-shops.controller';
import { ShopsService } from './shops.service';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [AuthModule],
  controllers: [ShopsController, AdminShopsController],
  providers: [ShopsService],
  exports: [ShopsService],
})
export class ShopsModule {}
