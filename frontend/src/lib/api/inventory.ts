import { apiFetch } from './client';
import type {
  InventoryAdjustmentResponse,
  InventoryStockListResponse,
} from '@/lib/types/api';

export interface StockFilters {
  branchId?: number;
  categoryId?: number;
  status?: 'normal' | 'bajo' | 'agotado';
  page?: number;
  pageSize?: number;
}

export function listStock(filters: StockFilters = {}): Promise<InventoryStockListResponse> {
  const params = new URLSearchParams();
  if (filters.branchId) params.set('branchId', String(filters.branchId));
  if (filters.categoryId) params.set('categoryId', String(filters.categoryId));
  if (filters.status) params.set('status', filters.status);
  params.set('page', String(filters.page ?? 1));
  params.set('pageSize', String(filters.pageSize ?? 20));
  return apiFetch<InventoryStockListResponse>(`/inventory?${params.toString()}`);
}

export function adjustInventory(body: {
  productId: number;
  branchId: number;
  delta: number;
  reason: string;
}): Promise<InventoryAdjustmentResponse> {
  return apiFetch<InventoryAdjustmentResponse>('/inventory/adjustments', {
    method: 'POST',
    body,
  });
}
