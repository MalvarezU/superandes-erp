/* eslint-disable react-hooks/set-state-in-effect */
'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth/auth-context';
import { ApiError } from '@/lib/api/errors';
import { listStock, adjustInventory } from '@/lib/api/inventory';
import { listBranches } from '@/lib/api/branches';
import { listCategories } from '@/lib/api/categories';
import type { InventoryStock } from '@/lib/types/api';
import { Spinner } from '@/components/ui/Spinner';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Badge } from '@/components/ui/Badge';
import { Pagination } from '@/components/ui/Pagination';
import { Modal } from '@/components/ui/Modal';

const PAGE_SIZE = 20;
const STATUS_LABEL: Record<string, string> = { normal: 'Normal', bajo: 'Bajo', agotado: 'Agotado' };

export default function InventarioPage() {
  const { user } = useAuth();
  const canAdjust = user?.role === 'ADMIN' || user?.role === 'MANAGER';

  const [items, setItems] = useState<InventoryStock[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [branchId, setBranchId] = useState<number | undefined>(undefined);
  const [categoryId, setCategoryId] = useState<number | undefined>(undefined);
  const [status, setStatus] = useState<'normal' | 'bajo' | 'agotado' | undefined>(undefined);

  const [branches, setBranches] = useState<{ id: number; name: string }[]>([]);
  const [categories, setCategories] = useState<{ id: number; name: string }[]>([]);

  const [adjustOpen, setAdjustOpen] = useState(false);
  const [adjustItem, setAdjustItem] = useState<InventoryStock | null>(null);
  const [delta, setDelta] = useState<number>(0);
  const [reason, setReason] = useState('');
  const [adjustError, setAdjustError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const loadFilters = useCallback(async () => {
    try {
      const [bs, cs] = await Promise.all([listBranches(), listCategories()]);
      setBranches(bs);
      setCategories(cs);
    } catch {
      // non-blocking
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listStock({ branchId, categoryId, status, page, pageSize: PAGE_SIZE });
      setItems(res.items);
      setTotalPages(res.totalPages);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo cargar el inventario');
    } finally {
      setLoading(false);
    }
  }, [branchId, categoryId, status, page]);

  useEffect(() => {
    loadFilters();
  }, [loadFilters]);

  useEffect(() => {
    load();
  }, [load]);

  function openAdjust(item: InventoryStock) {
    setAdjustItem(item);
    setDelta(0);
    setReason('');
    setAdjustError(null);
    setFieldErrors({});
    setAdjustOpen(true);
  }

  async function handleAdjust(e: React.FormEvent) {
    e.preventDefault();
    if (!adjustItem) return;
    setSaving(true);
    setAdjustError(null);
    setFieldErrors({});
    try {
      await adjustInventory({
        productId: adjustItem.productId,
        branchId: adjustItem.branchId,
        delta,
        reason: reason.trim(),
      });
      setAdjustOpen(false);
      await load();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.field) setFieldErrors({ [err.field]: err.message });
        else setAdjustError(err.message);
      } else {
        setAdjustError('No se pudo aplicar el ajuste');
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold text-stone-900">Inventario</h1>

      <div className="flex flex-wrap items-end gap-3 rounded-lg border border-stone-200 bg-white p-4">
        <div>
          <label htmlFor="inventory-branch" className="block text-xs font-medium text-stone-600">Sucursal</label>
          <select
            id="inventory-branch"
            name="branchId"
            value={branchId ?? ''}
            onChange={(e) => {
              const v = e.target.value;
              setBranchId(v ? Number(v) : undefined);
              setPage(1);
            }}
            className="mt-1 rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
          >
            <option value="">Todas</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="inventory-category" className="block text-xs font-medium text-stone-600">Categoría</label>
          <select
            id="inventory-category"
            name="categoryId"
            value={categoryId ?? ''}
            onChange={(e) => {
              const v = e.target.value;
              setCategoryId(v ? Number(v) : undefined);
              setPage(1);
            }}
            className="mt-1 rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
          >
            <option value="">Todas</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="inventory-status" className="block text-xs font-medium text-stone-600">Estado</label>
          <select
            id="inventory-status"
            name="status"
            value={status ?? ''}
            onChange={(e) => {
              const v = e.target.value;
              setStatus(v ? (v as 'normal' | 'bajo' | 'agotado') : undefined);
              setPage(1);
            }}
            className="mt-1 rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
          >
            <option value="">Todos</option>
            <option value="normal">Normal</option>
            <option value="bajo">Bajo</option>
            <option value="agotado">Agotado</option>
          </select>
        </div>
      </div>

      {loading && <Spinner />}
      {error && <ErrorState message={error} onRetry={load} />}
      {!loading && !error && items.length === 0 && (
        <EmptyState title="Sin stock" description="No hay inventario con los filtros actuales." />
      )}
      {!loading && !error && items.length > 0 && (
        <>
          <div className="hidden overflow-x-auto rounded-lg border border-stone-200 bg-white md:block">
            <table className="min-w-full text-sm">
              <thead className="bg-stone-50 text-left text-xs font-medium uppercase tracking-wide text-stone-500">
                <tr>
                  <th className="px-4 py-3">Producto</th>
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3">Sucursal</th>
                  <th className="px-4 py-3 text-right">Cantidad</th>
                  <th className="px-4 py-3 text-right">Stock mín.</th>
                  <th className="px-4 py-3">Estado</th>
                  {canAdjust && <th className="px-4 py-3 text-right">Acción</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {items.map((it) => (
                  <tr key={it.id} className="hover:bg-stone-50">
                    <td className="px-4 py-3 text-stone-900">{it.product.name}</td>
                    <td className="px-4 py-3 font-mono text-xs text-stone-700" title={it.product.sku}>{it.product.sku}</td>
                    <td className="px-4 py-3 text-stone-600">{it.branch.name}</td>
                    <td className="px-4 py-3 text-right tabular-nums font-medium">{it.quantity}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{it.minStock}</td>
                    <td className="px-4 py-3">
                      <Badge tone={it.status}>{STATUS_LABEL[it.status]}</Badge>
                    </td>
                    {canAdjust && (
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openAdjust(it)}
                          className="rounded-md border border-stone-300 min-h-11 px-3 py-2 text-xs text-stone-700 hover:bg-stone-100 focus-visible:ring-2 focus-visible:ring-primary/30"
                        >
                          Ajustar
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="space-y-3 md:hidden">
            {items.map((it) => (
              <article key={it.id} className="rounded-lg border border-stone-200 bg-white p-4">
                <p className="font-medium text-stone-900">{it.product.name}</p>
                <p className="mt-1 font-mono text-xs text-stone-700">{it.product.sku}</p>
                <p className="mt-1 text-sm text-stone-600">{it.branch.name}</p>
                <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div><dt className="text-stone-500">Cantidad</dt><dd className="font-medium text-stone-900">{it.quantity}</dd></div>
                  <div><dt className="text-stone-500">Stock mín.</dt><dd className="font-medium text-stone-900">{it.minStock}</dd></div>
                  <div><dt className="text-stone-500">Estado</dt><dd><Badge tone={it.status}>{STATUS_LABEL[it.status]}</Badge></dd></div>
                </dl>
                {canAdjust && (
                  <div className="mt-3">
                    <button
                      type="button"
                      onClick={() => openAdjust(it)}
                      className="rounded-md border border-stone-300 min-h-11 px-3 py-2 text-xs text-stone-700 hover:bg-stone-100 focus-visible:ring-2 focus-visible:ring-primary/30"
                    >
                      Ajustar
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
          <Pagination page={page} totalPages={totalPages} onChange={setPage} />
        </>
      )}

      <Modal open={adjustOpen} title="Ajuste de inventario" onClose={() => setAdjustOpen(false)}>
        {adjustItem && (
          <form onSubmit={handleAdjust} className="space-y-3">
            <div className="rounded-md bg-stone-50 p-3 text-sm">
              <p className="font-medium text-stone-900">{adjustItem.product.name}</p>
              <p className="text-xs text-stone-500">
                {adjustItem.product.sku} · {adjustItem.branch.name} · Stock actual: {adjustItem.quantity}
              </p>
            </div>
            <div>
              <label className="block text-sm font-medium text-stone-700">Delta (positivo o negativo)</label>
              <input
                type="number"
                value={delta}
                onChange={(e) => setDelta(Number(e.target.value))}
                className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
              />
              {fieldErrors.delta && <p className="mt-1 text-xs text-red-600">{fieldErrors.delta}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-stone-700">Motivo (mín. 10 caracteres)</label>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={3}
                className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
              />
              {fieldErrors.reason && <p className="mt-1 text-xs text-red-600">{fieldErrors.reason}</p>}
              {fieldErrors.productId && <p className="mt-1 text-xs text-red-600">{fieldErrors.productId}</p>}
              {fieldErrors.branchId && <p className="mt-1 text-xs text-red-600">{fieldErrors.branchId}</p>}
            </div>
            {adjustError && <p className="text-sm text-red-600">{adjustError}</p>}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAdjustOpen(false)}
                className="rounded-md border border-stone-300 px-3 py-2 text-sm text-stone-700 hover:bg-stone-100"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-md bg-sky-700 px-3 py-2 text-sm font-medium text-white hover:bg-sky-800 disabled:opacity-60"
              >
                {saving ? 'Aplicando…' : 'Aplicar'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
