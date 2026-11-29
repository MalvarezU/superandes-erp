import { Module } from '@nestjs/common';
import { SharedModule } from '../../shared/shared.module';
import { AccessPolicy } from '../auth/access.policy';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';

@Module({
  imports: [SharedModule],
  controllers: [ProductsController],
  providers: [AccessPolicy, ProductsService],
})
export class ProductsModule {}
