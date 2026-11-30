import { apiFetch } from './client';
import type { CreateUserValues, UpdateUserValues, UserFilters, UserListResponse, UserRecord } from '@/lib/types/api';

export function listUsers(filters: UserFilters = {}): Promise<UserListResponse> {
  const params = new URLSearchParams();
  if (filters.page) params.set('page', String(filters.page));
  if (filters.pageSize) params.set('pageSize', String(filters.pageSize));
  if (filters.q) params.set('q', filters.q);
  if (filters.role) params.set('role', filters.role);
  if (filters.branchId) params.set('branchId', String(filters.branchId));
  if (filters.isActive !== undefined) params.set('isActive', String(filters.isActive));
  return apiFetch<UserListResponse>(`/users?${params.toString()}`);
}

export function createUser(values: CreateUserValues): Promise<UserRecord> {
  return apiFetch<UserRecord>('/users', { method: 'POST', body: values });
}

export function updateUser(id: number, values: UpdateUserValues): Promise<UserRecord> {
  return apiFetch<UserRecord>(`/users/${id}`, { method: 'PUT', body: values });
}

export function deactivateUser(id: number): Promise<UserRecord> {
  return apiFetch<UserRecord>(`/users/${id}`, { method: 'DELETE' });
}
