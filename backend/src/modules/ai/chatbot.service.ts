import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiException } from '../../shared/api-exception';
import { PrismaService } from '../../shared/prisma.service';
import type { AuthUser } from '../auth/auth.types';
import { DeepSeekClient } from './deepseek.client';
import { ToolRegistry } from './tool-registry';
import * as fs from 'node:fs';
import * as path from 'node:path';

const MAX_QUESTION_LENGTH = 500;
const FIXED_NO_DATA = 'No dispongo de información suficiente en el sistema para responder esto.';

export interface ChatResult {
  response: string;
  degraded: boolean;
  toolsInvoked: string[];
  status: 'COMPLETED' | 'FAILED' | 'INSUFFICIENT_DATA';
  model: string | null;
  totalTokens: number;
  latencyMs: number;
}

@Injectable()
export class ChatbotService {
  private readonly logger = new Logger(ChatbotService.name);
  private readonly systemPrompt: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly deepseek: DeepSeekClient,
    private readonly tools: ToolRegistry,
    private readonly config: ConfigService,
  ) {
    this.systemPrompt = this.loadPrompt('chatbot.prompt.txt');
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

  async chat(actor: AuthUser, question: string): Promise<ChatResult> {
    const trimmed = (question ?? '').trim();
    if (!trimmed) {
      throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, 'PREGUNTA_VACIA', 'La pregunta es obligatoria', 'question');
    }
    if (trimmed.length > MAX_QUESTION_LENGTH) {
      throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, 'PREGUNTA_DEMASIADO_LARGA', 'La pregunta supera el tamaño permitido', 'question');
    }

    const started = Date.now();
    const toolsInvoked: string[] = [];
    let totalTokens = 0;
    const model = this.deepseek.getModel();

    // Degraded mode if AI disabled / invalid key
    if (!this.deepseek.isAvailable()) {
      const latencyMs = Date.now() - started;
      await this.persistLog(actor, trimmed, toolsInvoked, null, 'FAILED', totalTokens, latencyMs, model);
      return {
        response: 'La IA no está disponible. El ERP sigue operando; consulta las tablas deterministas.',
        degraded: true,
        toolsInvoked,
        status: 'FAILED',
        model,
        totalTokens,
        latencyMs,
      };
    }

    try {
      const definitions = this.tools.getChatDefinitions();
      const messages: Array<Record<string, unknown>> = [
        { role: 'system', content: this.systemPrompt },
        { role: 'user', content: trimmed },
      ];

      // First LLM call
      const first = await this.deepseek.complete({
        messages: messages as any,
        tools: definitions,
        toolChoice: 'auto',
        maxTokens: 600,
      });
      totalTokens += first.usage.totalTokens;

      const toolCalls = first.toolCalls ?? [];
      const toolResults: Array<{ name: string; result: unknown }> = [];

      if (toolCalls.length > 0) {
        for (const call of toolCalls) {
          if (!this.tools.isAllowed(call.name)) {
            throw new Error(`Tool not allowed: ${call.name}`);
          }
          let args: Record<string, unknown> = {};
          try {
            args = call.arguments ? JSON.parse(call.arguments) : {};
          } catch {
            args = {};
          }
          const result = await this.tools.execute(call.name, args, actor);
          toolsInvoked.push(call.name);
          toolResults.push({ name: call.name, result });

          messages.push({
            role: 'assistant',
            content: first.content,
            tool_calls: [
              {
                id: call.id,
                type: 'function',
                function: { name: call.name, arguments: call.arguments },
                ...(call.extraContent
                  ? { extra_content: call.extraContent }
                  : {}),
              },
            ],
          });
          messages.push({
            role: 'tool',
            tool_call_id: call.id,
            content: JSON.stringify(result),
          });
        }

        // Second LLM call
        const second = await this.deepseek.complete({
          messages: messages as any,
          maxTokens: 600,
        });
        totalTokens += second.usage.totalTokens;

        const finalText = (second.content ?? '').trim();
        if (!finalText) {
          throw new Error('Empty LLM response');
        }

        // Validate cited figures
        const valid = this.validateCitedNumbers(finalText, toolResults.map((t) => t.result));
        if (!valid) {
          const latencyMs = Date.now() - started;
          await this.persistLog(actor, trimmed, toolsInvoked, null, 'FAILED', totalTokens, latencyMs, model);
          return {
            response: 'No dispongo de información suficiente en el sistema para responder esto.',
            degraded: true,
            toolsInvoked,
            status: 'FAILED',
            model,
            totalTokens,
            latencyMs,
          };
        }

        const response = this.ensureLabel(finalText);
        const latencyMs = Date.now() - started;
        await this.persistLog(actor, trimmed, toolsInvoked, response, 'COMPLETED', totalTokens, latencyMs, model);
        await this.persistUsage(actor, 'chat', model, totalTokens, first.usage, second.usage);
        return {
          response,
          degraded: false,
          toolsInvoked,
          status: 'COMPLETED',
          model,
          totalTokens,
          latencyMs,
        };
      }

      // No tool chosen
      const content = (first.content ?? '').trim();
      const isEmptyResult = !content;
      const response = isEmptyResult
        ? FIXED_NO_DATA
        : this.ensureLabel(content);
      const status = isEmptyResult ? 'INSUFFICIENT_DATA' : 'COMPLETED';
      // If content contains numbers but no tool, treat as insufficient
      const hasNumbers = /\d/.test(response);
      const finalStatus = hasNumbers && toolsInvoked.length === 0 ? 'INSUFFICIENT_DATA' : status;
      const finalResponse = finalStatus === 'INSUFFICIENT_DATA' ? FIXED_NO_DATA : response;

      const latencyMs = Date.now() - started;
      await this.persistLog(
        actor,
        trimmed,
        toolsInvoked,
        finalResponse,
        finalStatus,
        totalTokens,
        latencyMs,
        model,
      );
      return {
        response: finalResponse,
        degraded: false,
        toolsInvoked,
        status: finalStatus,
        model,
        totalTokens,
        latencyMs,
      };
    } catch (error) {
      const latencyMs = Date.now() - started;
      const isQuota = this.isQuotaError(error);
      this.logger.error(`Chat falló: ${(error as Error)?.message ?? error}`);
      await this.persistLog(actor, trimmed, toolsInvoked, null, 'FAILED', totalTokens, latencyMs, model);
      if (isQuota) {
        throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, 'CUOTA_AGOTADA', 'Cuota de IA agotada', null);
      }
      throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, 'IA_NO_DISPONIBLE', 'La IA no está disponible', null);
    }
  }

  private ensureLabel(text: string): string {
    const label = 'Respuesta generada por IA, validar con el dashboard.';
    if (text.includes(label)) return text;
    return `${text}\n${label}`;
  }

  private validateCitedNumbers(text: string, toolData: unknown[]): boolean {
    const numbersInText = this.extractNumbers(text);
    if (numbersInText.length === 0) return true;
    const serialized = JSON.stringify(toolData ?? []);
    const normalizedData = serialized.replace(/\s/g, '');
    for (const num of numbersInText) {
      const candidates = [num, num.replace(/,/g, '.'), num.replace(/\./g, '')];
      const found = candidates.some((c) => normalizedData.includes(c.replace(/\s/g, '')));
      if (!found) return false;
    }
    return true;
  }

  private extractNumbers(text: string): string[] {
    const matches = text.match(/\d[\d.,]*/g) ?? [];
    // ignore the trailing label numbers? keep
    return matches.filter((m) => m.length > 1 || /\d/.test(m));
  }

  private isQuotaError(error: unknown): boolean {
    const msg = String((error as any)?.message ?? error ?? '').toLowerCase();
    const status = (error as any)?.status ?? (error as any)?.statusCode;
    return status === 429 || msg.includes('quota') || msg.includes('rate limit') || msg.includes('insufficient_quota');
  }

  private async persistLog(
    actor: AuthUser,
    question: string,
    toolsInvoked: string[],
    response: string | null,
    status: 'COMPLETED' | 'FAILED' | 'INSUFFICIENT_DATA',
    totalTokens: number,
    latencyMs: number,
    model: string | null,
  ): Promise<void> {
    try {
      await this.prisma.chatLog.create({
        data: {
          userId: actor.id,
          question,
          toolsInvoked,
          response,
          status: status as any,
          totalTokens,
          latencyMs,
          model,
        },
      });
    } catch (e) {
      this.logger.warn(`Failed to persist chat log: ${e}`);
    }
  }

  private async persistUsage(
    actor: AuthUser,
    feature: string,
    model: string,
    totalTokens: number,
    ...usages: Array<{ promptTokens: number; completionTokens: number; totalTokens: number }>
  ): Promise<void> {
    const promptTokens = usages.reduce((s, u) => s + (u.promptTokens ?? 0), 0);
    const completionTokens = usages.reduce((s, u) => s + (u.completionTokens ?? 0), 0);
    try {
      await this.prisma.aiUsage.create({
        data: {
          userId: actor.id,
          feature,
          model,
          promptTokens,
          completionTokens,
          totalTokens,
        },
      });
    } catch (e) {
      this.logger.warn(`Failed to persist ai usage: ${e}`);
    }
  }
}
