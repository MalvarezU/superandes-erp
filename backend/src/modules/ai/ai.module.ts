import { Module } from '@nestjs/common';
import { SharedModule } from '../../shared/shared.module';
import { KpisModule } from '../kpis/kpis.module';
import { PurchaseOrdersModule } from '../purchase-orders/purchase-orders.module';
import { AccessPolicy } from '../auth/access.policy';
import { DeepSeekClient } from './deepseek.client';
import { ToolRegistry } from './tool-registry';
import { ChatbotService } from './chatbot.service';
import { InventoryAgentService } from './inventory-agent.service';
import { CommercialAgentService } from './commercial-agent.service';
import { ConsolidatedService } from './consolidated.service';
import { AiController } from './ai.controller';

@Module({
  imports: [SharedModule, KpisModule, PurchaseOrdersModule],
  controllers: [AiController],
  providers: [
    AccessPolicy,
    DeepSeekClient,
    ToolRegistry,
    ChatbotService,
    InventoryAgentService,
    CommercialAgentService,
    ConsolidatedService,
  ],
  exports: [
    DeepSeekClient,
    ToolRegistry,
    ChatbotService,
    InventoryAgentService,
    CommercialAgentService,
    ConsolidatedService,
  ],
})
export class AiModule {}
