import { apiFetch } from './client';
import type { Branch, BranchFormValues } from '@/lib/types/api';

export function listBranches(): Promise<Branch[]> {
  return apiFetch<Branch[]>('/branches');
}

export function createBranch(values: BranchFormValues): Promise<Branch> {
  return apiFetch<Branch>('/branches', { method: 'POST', body: values });
}

export function updateBranch(id: number, values: BranchFormValues): Promise<Branch> {
  return apiFetch<Branch>(`/branches/${id}`, { method: 'PUT', body: values });
}

export function deactivateBranch(id: number): Promise<Branch> {
  return apiFetch<Branch>(`/branches/${id}`, { method: 'DELETE' });
}
