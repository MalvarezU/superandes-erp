import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../shared/prisma.service';
import type { AuthUser } from '../auth/auth.types';
import { InventoryAgentService } from './inventory-agent.service';
import { CommercialAgentService } from './commercial-agent.service';
import { ToolRegistry } from './tool-registry';

const PROMPT_VERSION = 'consolidated-1.0';

export interface ConsolidatedResult {
  runId: number | null;
  degraded: boolean;
  inventory: unknown;
  commercial: unknown;
  recommendation: {
    status: 'PENDING' | 'NONE';
    draft?: Record<string, unknown>;
  };
  model: string;
}

@Injectable()
export class ConsolidatedService {
  private readonly logger = new Logger(ConsolidatedService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly inventoryAgent: InventoryAgentService,
    private readonly commercialAgent: CommercialAgentService,
    private readonly tools: ToolRegistry,
    private readonly config: ConfigService,
  ) {}

  async run(actor: AuthUser, params: Record<string, unknown>): Promise<ConsolidatedResult> {
    const inventoryResult = await this.inventoryAgent.run(actor, params);
    const commercialResult = await this.commercialAgent.run(actor, params, inventoryResult.output);

    const degraded = inventoryResult.degraded || commercialResult.degraded;

    // Build purchase order draft from deterministic replenishments
    let draft: Record<string, unknown> | null = null;
    const replenishments = (inventoryResult.data as any)?.reposicion ?? [];
    const items = (replenishments as any[])
      .filter((r) => r && r.cantidadSugerida > 0)
      .map((r) => ({
        productId: r.productId,
        quantity: r.cantidadSugerida,
        unitCost: r.costoUnitario ?? 0,
      }));
    if (items.length > 0) {
      const branchId = (inventoryResult.data as any)?.filtros?.sucursal ?? params.branchId ?? actor.branchId ?? 1;
      const supplierId = (replenishments as any[])[0]?.proveedorSugerido?.id ?? 1;
      draft = {
        supplierId,
        branchId,
        expectedDate: new Date(Date.now() + 7 * 86_400_000).toISOString(),
        items,
        status: 'PENDING',
      };
    }

    const recommendation = degraded || !draft
      ? { status: 'NONE' as const }
      : { status: 'PENDING' as const, draft: draft as Record<string, unknown> };

    const model = inventoryResult.model;
    const combinedData = {
      inventory: inventoryResult.data,
      commercial: commercialResult.data,
    };
    const output = {
      degraded,
      inventory: inventoryResult.output,
      commercial: commercialResult.output,
      recommendation,
    };

    let runId: number | null = null;
    try {
      const run = await this.prisma.agentRun.create({
        data: {
          agentType: 'CONSOLIDATED' as any,
          userId: actor.id,
          parameters: params as any,
          dataUsed: combinedData as any,
          output: output as any,
          approved: false,
          status: (degraded ? 'FAILED' : 'COMPLETED') as any,
          promptVersion: PROMPT_VERSION,
          model,
        },
      });
      runId = run.id;
    } catch (e) {
      this.logger.warn(`Failed to persist consolidated run: ${e}`);
    }

    return {
      runId,
      degraded,
      inventory: inventoryResult.output ?? inventoryResult.data,
      commercial: commercialResult.output ?? commercialResult.data,
      recommendation,
      model,
    };
  }
}
