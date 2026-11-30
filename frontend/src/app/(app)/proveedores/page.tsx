/* eslint-disable react-hooks/set-state-in-effect */
'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth/auth-context';
import { ApiError } from '@/lib/api/errors';
import { listSuppliers, createSupplier, updateSupplier, deactivateSupplier } from '@/lib/api/suppliers';
import type { Supplier, SupplierFormValues } from '@/lib/types/api';
import { Spinner } from '@/components/ui/Spinner';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';

export default function ProveedoresPage() {
  const { user } = useAuth();
  const canManage = user?.role === 'ADMIN' || user?.role === 'BUYER';

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [form, setForm] = useState<SupplierFormValues>({ name: '', contact: '', leadTimeDays: 1 });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listSuppliers();
      setSuppliers(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudieron cargar los proveedores');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function openCreate() {
    setEditing(null);
    setForm({ name: '', contact: '', leadTimeDays: 1 });
    setFieldErrors({});
    setFormError(null);
    setModalOpen(true);
  }

  function openEdit(s: Supplier) {
    setEditing(s);
    setForm({ name: s.name, contact: s.contact, leadTimeDays: s.leadTimeDays });
    setFieldErrors({});
    setFormError(null);
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFieldErrors({});
    setFormError(null);
    try {
      if (editing) {
        await updateSupplier(editing.id, form);
      } else {
        await createSupplier(form);
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.field) setFieldErrors({ [err.field]: err.message });
        else setFormError(err.message);
      } else {
        setFormError('No se pudo guardar el proveedor');
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDeactivate(s: Supplier) {
    if (!window.confirm(`¿Desactivar "${s.name}"?`)) return;
    try {
      await deactivateSupplier(s.id);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo desactivar');
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-stone-900">Proveedores</h1>
        {canManage && (
          <button
            type="button"
            onClick={openCreate}
            className="rounded-md bg-sky-700 px-3 py-2 text-sm font-medium text-white hover:bg-sky-800"
          >
            Nuevo proveedor
          </button>
        )}
      </div>

      {loading && <Spinner />}
      {error && <ErrorState message={error} onRetry={load} />}
      {!loading && !error && suppliers.length === 0 && (
        <EmptyState title="Sin proveedores" description="No hay proveedores activos." />
      )}
      {!loading && !error && suppliers.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-stone-200 bg-white">
          <table className="min-w-full text-sm">
            <thead className="bg-stone-50 text-left text-xs font-medium uppercase tracking-wide text-stone-500">
              <tr>
                <th className="px-4 py-3">Nombre</th>
                <th className="px-4 py-3">Contacto</th>
                <th className="px-4 py-3 text-right">Tiempo entrega (días)</th>
                <th className="px-4 py-3">Estado</th>
                {canManage && <th className="px-4 py-3 text-right">Acciones</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200">
              {suppliers.map((s) => (
                <tr key={s.id} className="hover:bg-stone-50">
                  <td className="px-4 py-3 text-stone-900">{s.name}</td>
                  <td className="px-4 py-3 text-stone-600">{s.contact}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{s.leadTimeDays}</td>
                  <td className="px-4 py-3">
                    <Badge tone={s.isActive ? 'active' : 'inactive'}>{s.isActive ? 'Activo' : 'Inactivo'}</Badge>
                  </td>
                  {canManage && (
                    <td className="px-4 py-3 text-right">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEdit(s)}
                          className="rounded-md border border-stone-300 min-h-11 px-3 py-2 text-xs text-stone-700 hover:bg-stone-100"
                        >
                          Editar
                        </button>
                        {s.isActive && (
                          <button
                            type="button"
                            onClick={() => handleDeactivate(s)}
                            className="rounded-md border border-red-300 min-h-11 px-3 py-2 text-xs text-red-700 hover:bg-red-50"
                          >
                            Desactivar
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={modalOpen} title={editing ? 'Editar proveedor' : 'Nuevo proveedor'} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSave} className="space-y-3">
          <div>
            <label className="block text-sm font-medium text-stone-700">Nombre</label>
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
            />
            {fieldErrors.name && <p className="mt-1 text-xs text-red-600">{fieldErrors.name}</p>}
          </div>
          <div>
            <label className="block text-sm font-medium text-stone-700">Contacto</label>
            <input
              value={form.contact}
              onChange={(e) => setForm({ ...form, contact: e.target.value })}
              className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
            />
            {fieldErrors.contact && <p className="mt-1 text-xs text-red-600">{fieldErrors.contact}</p>}
          </div>
          <div>
            <label className="block text-sm font-medium text-stone-700">Tiempo de entrega (días)</label>
            <input
              type="number"
              min={1}
              value={form.leadTimeDays}
              onChange={(e) => setForm({ ...form, leadTimeDays: Number(e.target.value) })}
              className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
            />
            {fieldErrors.leadTimeDays && <p className="mt-1 text-xs text-red-600">{fieldErrors.leadTimeDays}</p>}
          </div>
          {formError && <p className="text-sm text-red-600">{formError}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-md border border-stone-300 px-3 py-2 text-sm text-stone-700 hover:bg-stone-100"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-sky-700 px-3 py-2 text-sm font-medium text-white hover:bg-sky-800 disabled:opacity-60"
            >
              {saving ? 'Guardando…' : 'Guardar'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}