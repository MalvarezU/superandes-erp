import { apiFetch } from './client';
import type { AgentRun, ChatResult, ConsolidatedResult } from '@/lib/types/api';

export function chat(question: string): Promise<ChatResult> {
  return apiFetch<ChatResult>('/chat', { method: 'POST', body: { question } });
}

export function runInventoryAgent(body: { branchId?: number; categoryId?: number }): Promise<unknown> {
  return apiFetch<unknown>('/agents/inventory/run', { method: 'POST', body });
}

export function runCommercialAgent(body: { branchId?: number; periodo?: string }): Promise<unknown> {
  return apiFetch<unknown>('/agents/commercial/run', { method: 'POST', body });
}

export function runConsolidatedAgent(body: {
  branchId?: number;
  categoryId?: number;
  periodo?: string;
}): Promise<ConsolidatedResult> {
  return apiFetch<ConsolidatedResult>('/agents/consolidated/run', { method: 'POST', body });
}

export function approveAgentRun(id: number): Promise<{ runId: number; purchaseOrder: unknown; status: string }> {
  return apiFetch<{ runId: number; purchaseOrder: unknown; status: string }>(
    `/agents/runs/${id}/approve`,
    { method: 'POST' },
  );
}

export function listAgentRuns(limit?: number): Promise<AgentRun[]> {
  const q = limit ? `?limit=${limit}` : '';
  return apiFetch<AgentRun[]>(`/agents/runs${q}`);
}