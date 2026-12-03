import { apiFetch } from './client';
import type { CreateOrderPayment, Payment, Sale, SaleListResponse, SalePaymentStatus, CashPaymentResult } from '@/lib/types/api';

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
  paymentMethod?: 'EFECTIVO' | 'TARJETA';
}): Promise<Sale> {
  return apiFetch<Sale>('/sales', { method: 'POST', body });
}

export function createPaymentOrder(saleId: number): Promise<CreateOrderPayment> {
  return apiFetch<CreateOrderPayment>(`/sales/${saleId}/payments/order`, { method: 'POST' });
}

export function capturePayment(saleId: number): Promise<Payment> {
  return apiFetch<Payment>(`/sales/${saleId}/payments/capture`, { method: 'POST' });
}

export function cashPayment(saleId: number): Promise<CashPaymentResult> {
  return apiFetch<CashPaymentResult>(`/sales/${saleId}/payments/cash`, { method: 'POST' });
}

export function cancelSale(saleId: number): Promise<Sale> {
  return apiFetch<Sale>(`/sales/${saleId}/cancel`, { method: 'PATCH' });
}

export function getSalePayment(saleId: number): Promise<SalePaymentStatus> {
  return apiFetch<SalePaymentStatus>(`/sales/${saleId}/payment`);
}
