import { apiFetch } from './client';
import type { ReportsOverview } from '@/lib/types/api';

export interface ReportsFilters {
  dateFrom?: string;
  dateTo?: string;
  branchId?: number;
  categoryId?: number;
}

export function getReportsOverview(filters: ReportsFilters = {}): Promise<ReportsOverview> {
  const params = new URLSearchParams();
  if (filters.dateFrom) params.set('dateFrom', filters.dateFrom);
  if (filters.dateTo) params.set('dateTo', filters.dateTo);
  if (filters.branchId) params.set('branchId', String(filters.branchId));
  if (filters.categoryId) params.set('categoryId', String(filters.categoryId));
  return apiFetch<ReportsOverview>(`/reports/overview?${params.toString()}`);
}

export function buildCsvDownloadUrl(path: string, filters: ReportsFilters = {}): string {
  const params = new URLSearchParams();
  if (filters.branchId) params.set('branchId', String(filters.branchId));
  if (filters.categoryId) params.set('categoryId', String(filters.categoryId));
  if (filters.dateFrom) params.set('dateFrom', filters.dateFrom);
  if (filters.dateTo) params.set('dateTo', filters.dateTo);
  const query = params.toString();
  return `${path}${query ? `?${query}` : ''}`;
}