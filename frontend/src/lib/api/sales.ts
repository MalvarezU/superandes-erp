import { apiFetch } from './client';
import type { Sale, SaleListResponse } from '@/lib/types/api';

export interface SaleFilters {
  branchId?: number;
  page?: number;
  pageSize?: number;
}

export function listSales(filters: SaleFilters = {}): Promise<SaleListResponse> {
  const params = new URLSearchParams();
  if (filters.branchId) params.set('branchId', String(filters.branchId));
  params.set('page', String(filters.page ?? 1));
  params.set('pageSize', String(filters.pageSize ?? 20));
  return apiFetch<SaleListResponse>(`/sales?${params.toString()}`);
}

export function getSale(id: number): Promise<Sale> {
  return apiFetch<Sale>(`/sales/${id}`);
}

export function createSale(body: {
  branchId: number;
  items: { productId: number; quantity: number }[];
}): Promise<Sale> {
  return apiFetch<Sale>('/sales', { method: 'POST', body });
}
