import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Query,
  UsePipes,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ApiStandardSchemaValidationPipe } from '../../shared/standard-schema.pipe';
import { AccessPolicy } from '../auth/access.policy';
import type { AuthUser } from '../auth/auth.types';
import { ApiException } from '../../shared/api-exception';
import { ChatbotService } from './chatbot.service';
import { InventoryAgentService } from './inventory-agent.service';
import { CommercialAgentService } from './commercial-agent.service';
import { ConsolidatedService } from './consolidated.service';
import { PrismaService } from '../../shared/prisma.service';
import { PurchaseOrdersService } from '../purchase-orders/purchase-orders.service';
import {
  chatSchema,
  consolidatedRunSchema,
  commercialRunSchema,
  inventoryRunSchema,
  type ChatInput,
  type ConsolidatedRunInput,
  type CommercialRunInput,
  type InventoryRunInput,
} from './dto/ai.schemas';

@ApiTags('AI')
@ApiBearerAuth()
@UsePipes(new ApiStandardSchemaValidationPipe(HttpStatus.UNPROCESSABLE_ENTITY))
@Controller()
export class AiController {
  constructor(
    private readonly chatbot: ChatbotService,
    private readonly inventoryAgent: InventoryAgentService,
    private readonly commercialAgent: CommercialAgentService,
    private readonly consolidated: ConsolidatedService,
    private readonly prisma: PrismaService,
    private readonly purchaseOrders: PurchaseOrdersService,
  ) {}

  @Post('chat')
  @HttpCode(200)
  @Can.Anyone()
  @ApiOperation({ summary: 'Ask the ERP chatbot' })
  @ApiBody({ schema: { type: 'object', required: ['question'], properties: { question: { type: 'string' } } } })
  @ApiResponse({ status: 200, description: 'Chatbot response' })
  chat(
    @CurrentUser() actor: AuthUser,
    @Body({ schema: chatSchema }) body: ChatInput,
  ) {
    return this.chatbot.chat(actor, body.question);
  }

  @Post('agents/inventory/run')
  @HttpCode(200)
  @Can(AccessPolicy, 'runInventoryAgent')
  @ApiOperation({ summary: 'Run inventory agent' })
  @ApiResponse({ status: 200, description: 'Inventory agent result' })
  runInventory(
    @CurrentUser() actor: AuthUser,
    @Body({ schema: inventoryRunSchema }) body: InventoryRunInput,
  ) {
    return this.inventoryAgent.run(actor, body as Record<string, unknown>);
  }

  @Post('agents/commercial/run')
  @HttpCode(200)
  @Can(AccessPolicy, 'runCommercialAgent')
  @ApiOperation({ summary: 'Run commercial agent' })
  @ApiResponse({ status: 200, description: 'Commercial agent result' })
  runCommercial(
    @CurrentUser() actor: AuthUser,
    @Body({ schema: commercialRunSchema }) body: CommercialRunInput,
  ) {
    return this.commercialAgent.run(actor, body as Record<string, unknown>, null);
  }

  @Post('agents/consolidated/run')
  @HttpCode(200)
  @Can(AccessPolicy, 'runCommercialAgent')
  @ApiOperation({ summary: 'Run consolidated inventory + commercial analysis' })
  @ApiResponse({ status: 200, description: 'Consolidated result' })
  runConsolidated(
    @CurrentUser() actor: AuthUser,
    @Body({ schema: consolidatedRunSchema }) body: ConsolidatedRunInput,
  ) {
    return this.consolidated.run(actor, body as Record<string, unknown>);
  }

  @Post('agents/runs/:id/approve')
  @HttpCode(200)
  @Can(AccessPolicy, 'approveAgentRun')
  @HttpCode(200)
  @ApiOperation({ summary: 'Approve a consolidated run and create a pending purchase order' })
  @ApiResponse({ status: 200, description: 'Purchase order created' })
  @ApiResponse({ status: 409, description: 'Run not approvable' })
  async approve(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    const run = await this.prisma.agentRun.findUnique({ where: { id } });
    if (!run) {
      throw new ApiException(
        HttpStatus.NOT_FOUND,
        'EJECUCION_NO_ENCONTRADA',
        'La ejecución no existe',
        'id',
      );
    }
    if (run.approved) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'EJECUCION_YA_APROBADA',
        'La ejecución ya fue aprobada',
        'id',
      );
    }
    if (run.status !== 'COMPLETED') {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'EJECUCION_NO_APROBABLE',
        'La ejecución no está en estado aprobable',
        'id',
      );
    }
    const output = (run.output ?? {}) as Record<string, unknown>;
    const recommendation = output.recommendation as Record<string, unknown> | undefined;
    if (!recommendation || recommendation.status !== 'PENDING' || !recommendation.draft) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'SIN_RECOMENDACION_PENDIENTE',
        'La ejecución no tiene una recomendación pendiente',
        'id',
      );
    }
    const draft = recommendation.draft as any;
    const order = await this.purchaseOrders.create(actor, draft);
    await this.prisma.agentRun.update({
      where: { id },
      data: { approved: true, status: 'APPROVED' as any },
    });
    return { runId: id, purchaseOrder: order, status: 'APPROVED' };
  }

  @Get('runs')
  @Can(AccessPolicy, 'approveAgentRun')
  @ApiOperation({ summary: 'List agent runs' })
  @ApiResponse({ status: 200, description: 'Agent runs' })
  listRuns(@Query('limit') limit?: string) {
    const take = limit ? Math.min(Number(limit) || 50, 200) : 50;
    return this.prisma.agentRun.findMany({
      orderBy: { createdAt: 'desc' },
      take,
    });
  }
}
