import { Module } from '@nestjs/common';
import { SharedModule } from '../../shared/shared.module';
import { AccessPolicy } from '../auth/access.policy';
import { SuppliersController } from './suppliers.controller';
import { SuppliersService } from './suppliers.service';

@Module({
  imports: [SharedModule],
  controllers: [SuppliersController],
  providers: [AccessPolicy, SuppliersService],
})
export class SuppliersModule {}
