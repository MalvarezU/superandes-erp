import { Module } from '@nestjs/common';
import { SharedModule } from '../../shared/shared.module';
import { AccessPolicy } from '../auth/access.policy';
import { InventoryController } from './inventory.controller';
import { InventoryService } from './inventory.service';

@Module({
  imports: [SharedModule],
  controllers: [InventoryController],
  providers: [AccessPolicy, InventoryService],
})
export class InventoryModule {}
