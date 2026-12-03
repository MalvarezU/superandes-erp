import { Module } from '@nestjs/common';
import { SharedModule } from '../../shared/shared.module';
import { AccessPolicy } from '../auth/access.policy';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { PaypalClient } from './paypal.client';

@Module({
  imports: [SharedModule],
  controllers: [PaymentsController],
  providers: [AccessPolicy, PaymentsService, PaypalClient],
  exports: [PaymentsService, PaypalClient],
})
export class PaymentsModule {}
