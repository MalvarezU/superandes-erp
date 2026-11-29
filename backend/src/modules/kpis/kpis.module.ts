import { Module } from '@nestjs/common';
import { SharedModule } from '../../shared/shared.module';
import { AccessPolicy } from '../auth/access.policy';
import { KpisController } from './kpis.controller';
import { KpiService } from './kpi.service';

@Module({
  imports: [SharedModule],
  controllers: [KpisController],
  providers: [AccessPolicy, KpiService],
  exports: [KpiService],
})
export class KpisModule {}
