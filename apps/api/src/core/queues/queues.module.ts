import { Global, Module } from '@nestjs/common';
import { InventoryModule } from '../../modules/inventory/inventory.module';
import { QueueService } from './queue.service';
import { StockReservationProcessor } from './stock-reservation.processor';

@Global()
@Module({
  imports: [InventoryModule],
  providers: [QueueService, StockReservationProcessor],
  exports: [QueueService, StockReservationProcessor],
})
export class QueuesModule {}
