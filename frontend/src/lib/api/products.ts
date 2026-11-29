import { apiFetch } from './client';
import type {
  Product,
  ProductFormValues,
  ProductListResponse,
} from '@/lib/types/api';

export interface ProductFilters {
  q?: string;
  categoryId?: number;
  active?: boolean;
  page?: number;
  pageSize?: number;
}

export function listProducts(filters: ProductFilters = {}): Promise<ProductListResponse> {
  const params = new URLSearchParams();
  if (filters.q) params.set('q', filters.q);
  if (filters.categoryId) params.set('categoryId', String(filters.categoryId));
  if (filters.active !== undefined) params.set('active', String(filters.active));
  params.set('page', String(filters.page ?? 1));
  params.set('pageSize', String(filters.pageSize ?? 20));
  return apiFetch<ProductListResponse>(`/products?${params.toString()}`);
}

export function getProduct(id: number): Promise<Product> {
  return apiFetch<Product>(`/products/${id}`);
}

export function createProduct(body: ProductFormValues): Promise<Product> {
  return apiFetch<Product>('/products', { method: 'POST', body });
}

export function updateProduct(id: number, body: ProductFormValues): Promise<Product> {
  return apiFetch<Product>(`/products/${id}`, { method: 'PUT', body });
}

export function deactivateProduct(id: number): Promise<Product> {
  return apiFetch<Product>(`/products/${id}/deactivate`, { method: 'PATCH' });
}
