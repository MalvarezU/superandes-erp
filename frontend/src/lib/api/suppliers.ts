import { apiFetch } from './client';
import type { Supplier, SupplierFormValues } from '@/lib/types/api';

export function listSuppliers(): Promise<Supplier[]> {
  return apiFetch<Supplier[]>('/suppliers');
}

export function getSupplier(id: number): Promise<Supplier> {
  return apiFetch<Supplier>(`/suppliers/${id}`);
}

export function createSupplier(body: SupplierFormValues): Promise<Supplier> {
  return apiFetch<Supplier>('/suppliers', { method: 'POST', body });
}

export function updateSupplier(id: number, body: SupplierFormValues): Promise<Supplier> {
  return apiFetch<Supplier>(`/suppliers/${id}`, { method: 'PUT', body });
}

export function deactivateSupplier(id: number): Promise<Supplier> {
  return apiFetch<Supplier>(`/suppliers/${id}`, { method: 'DELETE' });
}