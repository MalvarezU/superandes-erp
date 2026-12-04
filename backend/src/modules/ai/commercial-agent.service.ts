import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../shared/prisma.service';
import type { AuthUser } from '../auth/auth.types';
import { DeepSeekClient } from './deepseek.client';
import { ToolRegistry } from './tool-registry';
import * as fs from 'node:fs';
import * as path from 'node:path';

const PROMPT_VERSION = 'commercial-1.0';

export interface CommercialAgentResult {
  degraded: boolean;
  data: Record<string, unknown>;
  output: Record<string, unknown> | null;
  runId: number | null;
  model: string;
}

@Injectable()
export class CommercialAgentService {
  private readonly logger = new Logger(CommercialAgentService.name);
  private readonly systemPrompt: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly deepseek: DeepSeekClient,
    private readonly tools: ToolRegistry,
    private readonly config: ConfigService,
  ) {
    this.systemPrompt = this.loadPrompt('commercial-agent.prompt.txt');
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

  async run(
    actor: AuthUser,
    params: Record<string, unknown>,
    inventoryOutput: Record<string, unknown> | null,
  ): Promise<CommercialAgentResult> {
    const period = params.periodo ?? 'mes actual';
    const branchId = params.branchId !== undefined ? Number(params.branchId) : undefined;

    const topProducts = await this.tools.execute('top_productos_vendidos', { periodo: period, n: 10, sucursal: branchId }, actor);
    const salesByBranch = await this.tools.execute('ventas_por_sucursal', { periodo: period }, actor);
    const margin = await this.tools.execute('margen_por_categoria', { periodo: period }, actor);
    const lowRotation = await this.tools.execute('productos_baja_rotacion', { umbral: 5, dias: 30 }, actor);
    const trend = await this.tools.execute('tendencia_ventas', { dias: 30, sucursal: branchId }, actor);

    const data = {
      topProductos: topProducts.datos,
      ventasPorSucursal: salesByBranch.datos,
      margenPorCategoria: margin.datos,
      bajaRotacion: lowRotation.datos,
      tendencia: trend.datos,
      reposicionInventario: inventoryOutput,
      filtros: { periodo: period, sucursal: branchId ?? null },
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
        output = parsed;
      } catch (e) {
        this.logger.warn(`Commercial agent failed: ${e}`);
        degraded = true;
        status = 'FAILED';
        output = null;
      }
    }

    let runId: number | null = null;
    try {
      const run = await this.prisma.agentRun.create({
        data: {
          agentType: 'COMMERCIAL' as any,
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

    return { degraded, data, output, runId, model };
  }

  private parseStrictJson(text: string): Record<string, unknown> | null {
    const trimmed = text.trim();
    const cleaned = trimmed.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/i, '').trim();
    try {
      const parsed = JSON.parse(cleaned);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
      return null;
    } catch {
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
}
