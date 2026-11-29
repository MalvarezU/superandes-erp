import { apiFetch } from './client';
import type { Category } from '@/lib/types/api';

export function listCategories(): Promise<Category[]> {
  return apiFetch<Category[]>('/categories');
}
