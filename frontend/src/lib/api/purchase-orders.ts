import { apiFetch } from './client';
import type {
  PurchaseOrder,
  PurchaseOrderFilters,
  PurchaseOrderListResponse,
  PurchaseOrderStatus,
} from '@/lib/types/api';

export function listPurchaseOrders(filters: PurchaseOrderFilters = {}): Promise<PurchaseOrderListResponse> {
  const params = new URLSearchParams();
  if (filters.branchId) params.set('branchId', String(filters.branchId));
  if (filters.supplierId) params.set('supplierId', String(filters.supplierId));
  if (filters.status) params.set('status', filters.status);
  if (filters.from) params.set('from', filters.from);
  if (filters.to) params.set('to', filters.to);
  params.set('page', String(filters.page ?? 1));
  params.set('pageSize', String(filters.pageSize ?? 20));
  return apiFetch<PurchaseOrderListResponse>(`/purchase-orders?${params.toString()}`);
}

export function getPurchaseOrder(id: number): Promise<PurchaseOrder> {
  return apiFetch<PurchaseOrder>(`/purchase-orders/${id}`);
}

export function createPurchaseOrder(body: {
  supplierId: number;
  branchId: number;
  expectedDate: string;
  items: { productId: number; quantity: number; unitCost: number }[];
}): Promise<PurchaseOrder> {
  return apiFetch<PurchaseOrder>('/purchase-orders', { method: 'POST', body });
}

export function updatePurchaseOrderStatus(
  id: number,
  status: PurchaseOrderStatus,
): Promise<PurchaseOrder> {
  return apiFetch<PurchaseOrder>(`/purchase-orders/${id}/status`, {
    method: 'PATCH',
    body: { status },
  });
}

export function receivePurchaseOrder(id: number): Promise<PurchaseOrder> {
  return apiFetch<PurchaseOrder>(`/purchase-orders/${id}/receive`, { method: 'POST' });
}

export type { PurchaseOrderStatus };