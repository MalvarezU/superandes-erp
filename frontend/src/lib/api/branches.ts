import { apiFetch } from './client';
import type { Branch } from '@/lib/types/api';

export function listBranches(): Promise<Branch[]> {
  return apiFetch<Branch[]>('/branches');
}
