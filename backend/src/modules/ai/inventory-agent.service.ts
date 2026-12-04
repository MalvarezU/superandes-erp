import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../shared/prisma.service';
import type { AuthUser } from '../auth/auth.types';
import { DeepSeekClient } from './deepseek.client';
import { ToolRegistry } from './tool-registry';
import * as fs from 'node:fs';
import * as path from 'node:path';

const PROMPT_VERSION = 'inventory-1.0';

export interface InventoryAgentResult {
  degraded: boolean;
  data: Record<string, unknown>;
  output: Record<string, unknown> | null;
  runId: number | null;
  model: string;
}

@Injectable()
export class InventoryAgentService {
  private readonly logger = new Logger(InventoryAgentService.name);
  private readonly systemPrompt: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly deepseek: DeepSeekClient,
    private readonly tools: ToolRegistry,
    private readonly config: ConfigService,
  ) {
    this.systemPrompt = this.loadPrompt('inventory-agent.prompt.txt');
  }

  private loadPrompt(file: string): string {
    const candidates = [
      path.join(__dirname, 'prompts', file),
      path.join(process.cwd(), 'src', 'modules', 'ai', 'prompts', file),
      path.join(process.cwd(), 'dist', 'modules', 'ai', 'prompts', file),
    ];
    for (const candidate of candidates) {
      try {
        if (fs.existsSync(candidate)) return fs.readFileSync(candidate, 'utf8');
      } catch {
        // ignore
      }
    }
    return '';
  }

  async run(actor: AuthUser, params: Record<string, unknown>): Promise<InventoryAgentResult> {
    const branchId = this.tools['branchFor']
      ? (this.tools as any).branchFor(actor, params.branchId)
      : undefined;
    const targetBranch = branchId ?? (params.branchId !== undefined ? Number(params.branchId) : undefined);
    const categoryId = params.categoryId !== undefined ? Number(params.categoryId) : undefined;

    // Deterministic data
    const below = await this.tools.execute('productos_bajo_minimo', { sucursal: targetBranch, categoria: categoryId }, actor);
    const pending = await this.tools.execute('ordenes_pendientes', {}, actor);
    const replenishments: unknown[] = [];
    for (const row of (below.datos as any[]) ?? []) {
      const rep = await this.tools.execute(
        'calcular_reposicion',
        { producto: row.productId, sucursal: row.sucursalId ?? targetBranch, dias_objetivo: 30 },
        actor,
      );
      replenishments.push(rep.datos);
    }
    const data = {
      productosBajoMinimo: below.datos,
      ordenesPendientes: pending.datos,
      reposicion: replenishments,
      filtros: { sucursal: targetBranch ?? null, categoria: categoryId ?? null },
    };

    const model = this.deepseek.getModel();
    let output: Record<string, unknown> | null = null;
    let degraded = !this.deepseek.isAvailable();
    let status: 'COMPLETED' | 'FAILED' = degraded ? 'FAILED' : 'COMPLETED';

    if (!degraded) {
      try {
        const completion = await this.deepseek.complete({
          messages: [
            { role: 'system', content: this.systemPrompt },
            { role: 'user', content: JSON.stringify(data) },
          ],
          maxTokens: 4000,
          responseFormat: { type: 'json_object' },
        });
        this.logger.warn(
          `Inventory raw (finish=${completion.finishReason}, tokens=${completion.usage.completionTokens}): ${(completion.content ?? '').slice(0, 500)}`,
        );
        const parsed = this.parseStrictJson(completion.content ?? '');
        if (!parsed) throw new Error('Invalid JSON');
        // validate cited figures: quantities in output must match replenishments
        if (!this.validateFigures(parsed, [data])) throw new Error('Inconsistent figures');
        output = parsed;
      } catch (e) {
        this.logger.warn(`Inventory agent failed: ${e}`);
        degraded = true;
        status = 'FAILED';
        output = null;
      }
    }

    // Persist run
    let runId: number | null = null;
    try {
      const run = await this.prisma.agentRun.create({
        data: {
          agentType: 'INVENTORY' as any,
          userId: actor.id,
          parameters: params as any,
          dataUsed: data as any,
          output: (output ?? (degraded ? { degraded: true, data } : null)) as any,
          approved: false,
          status: status as any,
          promptVersion: PROMPT_VERSION,
          model,
        },
      });
      runId = run.id;
    } catch (e) {
      this.logger.warn(`Failed to persist agent run: ${e}`);
    }

    if (!degraded) {
      await this.persistUsage(actor, 'inventory-agent', model, 0);
    }

    return { degraded, data, output, runId, model };
  }

  private parseStrictJson(text: string): Record<string, unknown> | null {
    const trimmed = text.trim();
    // strip code fences
    const cleaned = trimmed.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/i, '').trim();
    try {
      const parsed = JSON.parse(cleaned);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
      return null;
    } catch {
      // try extract first {...}
      const match = cleaned.match(/\{[\s\S]*\}/);
      if (match) {
        try {
          const parsed = JSON.parse(match[0]);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
        } catch {
          return null;
        }
      }
      return null;
    }
  }

  private validateFigures(output: Record<string, unknown>, replenishments: unknown[]): boolean {
    const serialized = JSON.stringify(replenishments);
    const text = JSON.stringify(output);
    const nums = text.match(/\d[\d.,]*/g) ?? [];
    for (const raw of nums) {
      const n = raw.replace(/[.,]+$/, '');
      if (n.length <= 1) continue;
      if (!serialized.includes(n) && !serialized.includes(n.replace(/,/g, '.'))) {
        this.logger.warn(`Cifra no encontrada en los datos: "${n}"`);
        return false;
      }
    }
    return true;
  }

  private async persistUsage(actor: AuthUser, feature: string, model: string, totalTokens: number) {
    try {
      await this.prisma.aiUsage.create({
        data: { userId: actor.id, feature, model, promptTokens: 0, completionTokens: 0, totalTokens },
      });
    } catch {
      // ignore
    }
  }
}
