import { apiFetch } from './client';
import type { AgentRun } from '../types/api';

export async function listAgentRuns(limit = 50): Promise<AgentRun[]> {
  return apiFetch<AgentRun[]>(`/agents/runs?limit=${limit}`);
}
