import { apiFetch } from './client';
import type { AuditLogListResponse, QueryAuditLog } from '../types/api';

export async function listAuditLogs(query: QueryAuditLog = {}): Promise<AuditLogListResponse> {
  const params = new URLSearchParams();
  if (query.page) params.set('page', String(query.page));
  if (query.pageSize) params.set('pageSize', String(query.pageSize));
  if (query.userId) params.set('userId', String(query.userId));
  if (query.action) params.set('action', query.action);
  if (query.entityType) params.set('entityType', query.entityType);
  if (query.from) params.set('from', query.from);
  if (query.to) params.set('to', query.to);

  const suffix = params.toString() ? `?${params.toString()}` : '';
  return apiFetch<AuditLogListResponse>(`/audit-log${suffix}`);
}
