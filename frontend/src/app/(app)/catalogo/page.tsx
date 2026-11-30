/* eslint-disable react-hooks/set-state-in-effect */
'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth/auth-context';
import { ApiError } from '@/lib/api/errors';
import { listProducts, createProduct, updateProduct, deactivateProduct } from '@/lib/api/products';
import { listCategories } from '@/lib/api/categories';
import type { Product, ProductFormValues } from '@/lib/types/api';
import { Spinner } from '@/components/ui/Spinner';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Badge } from '@/components/ui/Badge';
import { Pagination } from '@/components/ui/Pagination';
import { Modal } from '@/components/ui/Modal';

const PAGE_SIZE = 20;

export default function CatalogoPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const [products, setProducts] = useState<Product[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [qInput, setQInput] = useState('');
  const [q, setQ] = useState('');
  const [categoryId, setCategoryId] = useState<number | undefined>(undefined);
  const [active, setActive] = useState<boolean | undefined>(undefined);

  const [categories, setCategories] = useState<{ id: number; name: string }[]>([]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductFormValues>({
    sku: '',
    name: '',
    categoryId: 0,
    salePrice: 0,
    cost: 0,
    minStock: 0,
  });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadCategories = useCallback(async () => {
    try {
      const cats = await listCategories();
      setCategories(cats);
    } catch {
      // non-blocking
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listProducts({ q, categoryId, active, page, pageSize: PAGE_SIZE });
      setProducts(res.items);
      setTotalPages(res.totalPages);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo cargar el catálogo');
    } finally {
      setLoading(false);
    }
  }, [q, categoryId, active, page]);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  useEffect(() => {
    load();
  }, [load]);

  function openCreate() {
    setEditing(null);
    setForm({ sku: '', name: '', categoryId: categories[0]?.id ?? 0, salePrice: 0, cost: 0, minStock: 0 });
    setFieldErrors({});
    setFormError(null);
    setModalOpen(true);
  }

  function openEdit(p: Product) {
    setEditing(p);
    setForm({
      sku: p.sku,
      name: p.name,
      categoryId: p.categoryId,
      salePrice: p.salePrice,
      cost: p.cost,
      minStock: p.minStock,
    });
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
        await updateProduct(editing.id, form);
      } else {
        await createProduct(form);
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.field) {
          setFieldErrors({ [err.field]: err.message });
        } else {
          setFormError(err.message);
        }
      } else {
        setFormError('No se pudo guardar el producto');
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDeactivate(p: Product) {
    if (!window.confirm(`¿Desactivar "${p.name}"?`)) return;
    try {
      await deactivateProduct(p.id);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo desactivar');
    }
  }

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    setPage(1);
    setQ(qInput.trim());
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-stone-900">Catálogo</h1>
        {isAdmin && (
          <button
            type="button"
            onClick={openCreate}
            className="rounded-md bg-sky-700 px-3 py-2 text-sm font-medium text-white hover:bg-sky-800"
          >
            Nuevo producto
          </button>
        )}
      </div>

      <form onSubmit={handleSearch} className="flex flex-wrap items-end gap-3 rounded-lg border border-stone-200 bg-white p-4">
        <div className="flex-1 min-w-[200px]">
          <label htmlFor="catalog-search" className="block text-xs font-medium text-stone-600">Buscar</label>
          <input
            id="catalog-search"
            name="q"
            type="text"
            value={qInput}
            onChange={(e) => setQInput(e.target.value)}
            placeholder="Nombre o SKU"
            className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
          />
        </div>
        <div>
          <label htmlFor="catalog-category" className="block text-xs font-medium text-stone-600">Categoría</label>
          <select
            id="catalog-category"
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
          <label htmlFor="catalog-status" className="block text-xs font-medium text-stone-600">Estado</label>
          <select
            id="catalog-status"
            name="active"
            value={active === undefined ? '' : String(active)}
            onChange={(e) => {
              const v = e.target.value;
              setActive(v === '' ? undefined : v === 'true');
              setPage(1);
            }}
            className="mt-1 rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
          >
            <option value="">Todos</option>
            <option value="true">Activos</option>
            <option value="false">Inactivos</option>
          </select>
        </div>
        <button
          type="submit"
          className="rounded-md bg-stone-800 px-3 py-2 text-sm font-medium text-white hover:bg-stone-900"
        >
          Buscar
        </button>
      </form>

      {loading && <Spinner />}
      {error && <ErrorState message={error} onRetry={load} />}
      {!loading && !error && products.length === 0 && (
        <EmptyState title="Sin productos" description="No se encontraron productos con los filtros actuales." />
      )}
      {!loading && !error && products.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-stone-200 bg-white">
          <table className="min-w-full text-sm">
            <thead className="bg-stone-50 text-left text-xs font-medium uppercase tracking-wide text-stone-500">
              <tr>
                <th className="px-4 py-3">SKU</th>
                <th className="px-4 py-3">Nombre</th>
                <th className="px-4 py-3">Categoría</th>
                <th className="px-4 py-3 text-right">Precio venta</th>
                <th className="px-4 py-3 text-right">Costo</th>
                <th className="px-4 py-3 text-right">Stock mín.</th>
                <th className="px-4 py-3">Estado</th>
                {isAdmin && <th className="px-4 py-3 text-right">Acciones</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200">
              {products.map((p) => (
                <tr key={p.id} className="hover:bg-stone-50">
                  <td className="px-4 py-3 font-mono text-xs text-stone-700" title={p.sku}>{p.sku}</td>
                  <td className="px-4 py-3 text-stone-900">{p.name}</td>
                  <td className="px-4 py-3 text-stone-600">{p.category.name}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{p.salePrice.toLocaleString('es-CO')}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{p.cost.toLocaleString('es-CO')}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{p.minStock}</td>
                  <td className="px-4 py-3">
                    <Badge tone={p.isActive ? 'active' : 'inactive'}>{p.isActive ? 'Activo' : 'Inactivo'}</Badge>
                  </td>
                  {isAdmin && (
                    <td className="px-4 py-3 text-right">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEdit(p)}
                          className="rounded-md border border-stone-300 min-h-11 px-3 py-2 text-xs text-stone-700 hover:bg-stone-100"
                        >
                          Editar
                        </button>
                        {p.isActive && (
                          <button
                            type="button"
                            onClick={() => handleDeactivate(p)}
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
          <Pagination page={page} totalPages={totalPages} onChange={setPage} />
        </div>
      )}

      <Modal open={modalOpen} title={editing ? 'Editar producto' : 'Nuevo producto'} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSave} className="space-y-3">
          <div>
            <label className="block text-sm font-medium text-stone-700">SKU</label>
            <input
              value={form.sku}
              onChange={(e) => setForm({ ...form, sku: e.target.value })}
              className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
            />
            {fieldErrors.sku && <p className="mt-1 text-xs text-red-600">{fieldErrors.sku}</p>}
          </div>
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
            <label className="block text-sm font-medium text-stone-700">Categoría</label>
            <select
              value={form.categoryId}
              onChange={(e) => setForm({ ...form, categoryId: Number(e.target.value) })}
              className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            {fieldErrors.categoryId && <p className="mt-1 text-xs text-red-600">{fieldErrors.categoryId}</p>}
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium text-stone-700">Precio venta</label>
              <input
                type="number"
                step="0.01"
                value={form.salePrice}
                onChange={(e) => setForm({ ...form, salePrice: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
              />
              {fieldErrors.salePrice && <p className="mt-1 text-xs text-red-600">{fieldErrors.salePrice}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-stone-700">Costo</label>
              <input
                type="number"
                step="0.01"
                value={form.cost}
                onChange={(e) => setForm({ ...form, cost: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
              />
              {fieldErrors.cost && <p className="mt-1 text-xs text-red-600">{fieldErrors.cost}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-stone-700">Stock mín.</label>
              <input
                type="number"
                value={form.minStock}
                onChange={(e) => setForm({ ...form, minStock: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
              />
              {fieldErrors.minStock && <p className="mt-1 text-xs text-red-600">{fieldErrors.minStock}</p>}
            </div>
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
