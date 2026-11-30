import { apiFetch } from './client';
import type { Category, CategoryFormValues } from '@/lib/types/api';

export function listCategories(): Promise<Category[]> {
  return apiFetch<Category[]>('/categories');
}

export function createCategory(values: CategoryFormValues): Promise<Category> {
  return apiFetch<Category>('/categories', { method: 'POST', body: values });
}

export function updateCategory(id: number, values: CategoryFormValues): Promise<Category> {
  return apiFetch<Category>(`/categories/${id}`, { method: 'PUT', body: values });
}

export function deactivateCategory(id: number): Promise<Category> {
  return apiFetch<Category>(`/categories/${id}`, { method: 'DELETE' });
}
