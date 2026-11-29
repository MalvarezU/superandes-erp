import { Module } from '@nestjs/common';
import { SharedModule } from '../../shared/shared.module';
import { AccessPolicy } from '../auth/access.policy';
import { SalesController } from './sales.controller';
import { SalesService } from './sales.service';

@Module({
  imports: [SharedModule],
  controllers: [SalesController],
  providers: [AccessPolicy, SalesService],
})
export class SalesModule {}
