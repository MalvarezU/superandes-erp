import { Module } from '@nestjs/common';
import { AuthenticationModule } from '@nestjs/authentication';
import { AuthorizationModule } from '@nestjs/authorization';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { envValidationSchema } from './config/env.validation';
import { HealthModule } from './health/health.module';
import { AuthModule } from './modules/auth/auth.module';
import { BranchesModule } from './modules/branches/branches.module';
import { CategoriesModule } from './modules/categories/categories.module';
import { ProductsModule } from './modules/products/products.module';
import { SuppliersModule } from './modules/suppliers/suppliers.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { SalesModule } from './modules/sales/sales.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { PurchaseOrdersModule } from './modules/purchase-orders/purchase-orders.module';
import { KpisModule } from './modules/kpis/kpis.module';
import { ReportsModule } from './modules/reports/reports.module';
import { RealtimeModule } from './modules/realtime/realtime.module';
import { AiModule } from './modules/ai/ai.module';
import { AuditModule } from './modules/audit/audit.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../.env'],
      validationSchema: envValidationSchema,
    }),
    AuthenticationModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        accessToken: {
          key: config.getOrThrow<string>('JWT_SECRET'),
          ttl: `${config.getOrThrow<number>('JWT_EXPIRE_MINUTES')}m`,
        },
        refreshToken: false,
      }),
    }),
    AuthorizationModule.forRoot(),
    EventEmitterModule.forRoot({ wildcard: true }),
    AuthModule,
    BranchesModule,
    CategoriesModule,
    ProductsModule,
    SuppliersModule,
    InventoryModule,
    SalesModule,
    PaymentsModule,
    PurchaseOrdersModule,
    KpisModule,
    ReportsModule,
    RealtimeModule,
    AiModule,
    AuditModule,
    HealthModule,
  ],
})
export class AppModule {}
