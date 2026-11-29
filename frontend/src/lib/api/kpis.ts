import { apiFetch } from './client';
import type { KpiResult, KpiSeriesResponse } from '@/lib/types/api';

export interface KpiFilters {
  dateFrom?: string;
  dateTo?: string;
  branchId?: number;
  categoryId?: number;
}

export function listKpis(filters: KpiFilters = {}): Promise<KpiResult[]> {
  const params = new URLSearchParams();
  if (filters.dateFrom) params.set('dateFrom', filters.dateFrom);
  if (filters.dateTo) params.set('dateTo', filters.dateTo);
  if (filters.branchId) params.set('branchId', String(filters.branchId));
  if (filters.categoryId) params.set('categoryId', String(filters.categoryId));
  return apiFetch<KpiResult[]>(`/kpis?${params.toString()}`);
}

export function kpiSeries(params: {
  metric: string;
  granularity?: 'day' | 'week' | 'month';
  dateFrom?: string;
  dateTo?: string;
  branchId?: number;
  categoryId?: number;
}): Promise<KpiSeriesResponse> {
  const q = new URLSearchParams();
  q.set('metric', params.metric);
  if (params.granularity) q.set('granularity', params.granularity);
  if (params.dateFrom) q.set('dateFrom', params.dateFrom);
  if (params.dateTo) q.set('dateTo', params.dateTo);
  if (params.branchId) q.set('branchId', String(params.branchId));
  if (params.categoryId) q.set('categoryId', String(params.categoryId));
  return apiFetch<KpiSeriesResponse>(`/kpis/series?${q.toString()}`);
}