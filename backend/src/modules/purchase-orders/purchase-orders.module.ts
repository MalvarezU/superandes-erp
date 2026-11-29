import { Module } from '@nestjs/common';
import { SharedModule } from '../../shared/shared.module';
import { AccessPolicy } from '../auth/access.policy';
import { PurchaseOrdersController } from './purchase-orders.controller';
import { PurchaseOrdersService } from './purchase-orders.service';

@Module({
  imports: [SharedModule],
  controllers: [PurchaseOrdersController],
  providers: [AccessPolicy, PurchaseOrdersService],
  exports: [PurchaseOrdersService],
})
export class PurchaseOrdersModule {}
