import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';

export interface LlmToolDefinition {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

export interface LlmToolCall {
  id: string;
  name: string;
  arguments: string;
  extraContent?: unknown;
}

export interface LlmUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface LlmCompletion {
  content: string | null;
  toolCalls: LlmToolCall[];
  usage: LlmUsage;
  finishReason: string | null;
}

export interface LlmCompleteInput {
  messages: Array<{
    role: 'system' | 'user' | 'assistant' | 'tool';
    content?: string | null;
    tool_call_id?: string;
    tool_calls?: Array<{
      id: string;
      type: 'function';
      function: { name: string; arguments: string };
      extra_content?: unknown;
    }>;
  }>;
  tools?: LlmToolDefinition[];
  maxTokens?: number;
  temperature?: number;
  toolChoice?: 'auto' | 'none' | 'required';
  responseFormat?: { type: 'json_object' | 'text' };
}

@Injectable()
export class DeepSeekClient {
  private readonly logger = new Logger(DeepSeekClient.name);
  private readonly client: OpenAI | null;
  private readonly model: string;
  private readonly enabled: boolean;
  private readonly maxConcurrency = 2;
  private active = 0;
  private readonly waiters: Array<() => void> = [];

  constructor(private readonly config: ConfigService) {
    this.enabled = this.config.get<boolean>('AI_ENABLED', true);
    const apiKey = this.config.get<string>('LLM_API_KEY');
    const baseUrl = this.config.get<string>(
      'LLM_BASE_URL',
      'https://api.deepseek.com',
    );
    this.model = this.config.get<string>('LLM_MODEL', 'deepseek-chat');

    if (!this.enabled || !apiKey) {
      this.client = null;
      return;
    }

    this.client = new OpenAI({
      apiKey,
      baseURL: baseUrl,
      timeout: 30_000,
      maxRetries: 1,
    });
  }

  isAvailable(): boolean {
    return this.enabled && this.client !== null;
  }

  getModel(): string {
    return this.model;
  }

  async complete(input: LlmCompleteInput): Promise<LlmCompletion> {
    if (!this.client) {
      throw new Error('LLM client is not available');
    }

    await this.acquire();
    try {
      const response = await this.client.chat.completions.create({
        model: this.model,
        messages: input.messages as OpenAI.Chat.Completions.ChatCompletionMessageParam[],
        tools: input.tools as OpenAI.Chat.Completions.ChatCompletionTool[] | undefined,
        tool_choice: input.toolChoice ?? (input.tools?.length ? 'auto' : undefined),
        max_tokens: input.maxTokens ?? 2000,
        temperature: input.temperature ?? 0.2,
        ...(input.responseFormat ? { response_format: input.responseFormat } : {}),
      });

      const choice = response.choices?.[0];
      const message = choice?.message;
      const toolCalls: LlmToolCall[] = (message?.tool_calls ?? [])
        .filter(
          (
            call,
          ): call is OpenAI.Chat.Completions.ChatCompletionMessageToolCall & {
            function: { name: string; arguments: string };
          } => call.type === 'function',
        )
        .map((call) => ({
          id: call.id,
          name: (call as any).function.name,
          arguments: (call as any).function.arguments,
          extraContent: (call as any).extra_content,
        }));

      return {
        content: message?.content ?? null,
        toolCalls,
        usage: {
          promptTokens: response.usage?.prompt_tokens ?? 0,
          completionTokens: response.usage?.completion_tokens ?? 0,
          totalTokens: response.usage?.total_tokens ?? 0,
        },
        finishReason: choice?.finish_reason ?? null,
      };
    } finally {
      this.release();
    }
  }

  private async acquire(): Promise<void> {
    if (this.active < this.maxConcurrency) {
      this.active += 1;
      return;
    }
    await new Promise<void>((resolve) => {
      this.waiters.push(() => {
        this.active += 1;
        resolve();
      });
    });
  }

  private release(): void {
    this.active = Math.max(0, this.active - 1);
    const next = this.waiters.shift();
    if (next) next();
  }
}
