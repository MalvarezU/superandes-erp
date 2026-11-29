import { Module } from '@nestjs/common';
import { SharedModule } from '../../shared/shared.module';
import { AccessPolicy } from '../auth/access.policy';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';

@Module({
  imports: [SharedModule],
  controllers: [ReportsController],
  providers: [AccessPolicy, ReportsService],
})
export class ReportsModule {}
