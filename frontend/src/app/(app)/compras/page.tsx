/* eslint-disable react-hooks/set-state-in-effect */
'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/lib/auth/auth-context';
import { ApiError } from '@/lib/api/errors';
import { listBranches } from '@/lib/api/branches';
import { listSuppliers } from '@/lib/api/suppliers';
import { listProducts } from '@/lib/api/products';
import {
  listPurchaseOrders,
  createPurchaseOrder,
  updatePurchaseOrderStatus,
  receivePurchaseOrder,
} from '@/lib/api/purchase-orders';
import type { Branch, Product, PurchaseOrder, PurchaseOrderStatus, Supplier } from '@/lib/types/api';
import { Spinner } from '@/components/ui/Spinner';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Badge } from '@/components/ui/Badge';
import { Pagination } from '@/components/ui/Pagination';
import { Modal } from '@/components/ui/Modal';

const PAGE_SIZE = 10;
const STATUS_LABEL: Record<PurchaseOrderStatus, string> = {
  PENDING: 'Pendiente',
  SENT: 'Enviada',
  RECEIVED: 'Recibida',
  CANCELLED: 'Cancelada',
};

function money(n: number) {
  return n.toLocaleString('es-CO');
}

interface OrderItemDraft {
  productId: number;
  sku: string;
  name: string;
  quantity: number;
  unitCost: number;
}

export default function ComprasPage() {
  const { user } = useAuth();
  const canManage = user?.role === 'ADMIN' || user?.role === 'MANAGER' || user?.role === 'BUYER';
  const lockedBranch = !!user?.branchId && user.role === 'MANAGER';

  const [branches, setBranches] = useState<Branch[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);

  // filters
  const [branchId, setBranchId] = useState<number | undefined>(undefined);
  const [supplierId, setSupplierId] = useState<number | undefined>(undefined);
  const [status, setStatus] = useState<PurchaseOrderStatus | undefined>(undefined);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  // list
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<number | null>(null);

  // create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [cSupplierId, setCSupplierId] = useState<number | undefined>(undefined);
  const [cBranchId, setCBranchId] = useState<number | undefined>(undefined);
  const [cExpectedDate, setCExpectedDate] = useState('');
  const [items, setItems] = useState<OrderItemDraft[]>([]);
  const [searchInput, setSearchInput] = useState('');
  const [searchResults, setSearchResults] = useState<Product[]>([]);
  const [searching, setSearching] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // load filters
  useEffect(() => {
    let cancelled = false;
    Promise.all([listBranches(), listSuppliers()])
      .then(([bs, ss]) => {
        if (cancelled) return;
        setBranches(bs);
        setSuppliers(ss);
        if (lockedBranch && user?.branchId) {
          setBranchId(user.branchId);
          setCBranchId(user.branchId);
        } else if (bs.length > 0) {
          setBranchId(bs[0].id);
          setCBranchId(bs[0].id);
        }
        if (ss.length > 0) setCSupplierId(ss[0].id);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [lockedBranch, user?.branchId]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listPurchaseOrders({
        branchId,
        supplierId,
        status,
        from: from ? new Date(from).toISOString() : undefined,
        to: to ? new Date(to).toISOString() : undefined,
        page,
        pageSize: PAGE_SIZE,
      });
      setOrders(res.items);
      setTotalPages(res.totalPages);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudieron cargar las órdenes');
    } finally {
      setLoading(false);
    }
  }, [branchId, supplierId, status, from, to, page]);

  useEffect(() => {
    load();
  }, [load]);

  // product search in create modal
  useEffect(() => {
    const term = searchInput.trim();
    if (!term) {
      setSearchResults([]);
      return;
    }
    const handle = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await listProducts({ q: term, active: true, pageSize: 10 });
        setSearchResults(res.items);
      } catch {
        // ignore
      } finally {
        setSearching(false);
      }
    }, 300);
    return () => clearTimeout(handle);
  }, [searchInput]);

  function openCreate() {
    setCreateError(null);
    setItems([]);
    setSearchInput('');
    setSearchResults([]);
    if (suppliers.length > 0 && !cSupplierId) setCSupplierId(suppliers[0].id);
    setCreateOpen(true);
  }

  function addItem(p: Product) {
    setItems((prev) => {
      if (prev.some((i) => i.productId === p.id)) return prev;
      return [...prev, { productId: p.id, sku: p.sku, name: p.name, quantity: 1, unitCost: p.cost }];
    });
  }

  function updateItem(productId: number, field: 'quantity' | 'unitCost', value: number) {
    setItems((prev) => prev.map((i) => (i.productId === productId ? { ...i, [field]: value } : i)));
  }

  function removeItem(productId: number) {
    setItems((prev) => prev.filter((i) => i.productId !== productId));
  }

  const createTotal = useMemo(() => items.reduce((a, i) => a + i.quantity * i.unitCost, 0), [items]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!cSupplierId || !cBranchId || !cExpectedDate || items.length === 0) {
      setCreateError('Completa todos los campos y agrega al menos un producto');
      return;
    }
    setSaving(true);
    setCreateError(null);
    try {
      await createPurchaseOrder({
        supplierId: cSupplierId,
        branchId: cBranchId,
        expectedDate: new Date(cExpectedDate).toISOString(),
        items: items.map((i) => ({ productId: i.productId, quantity: i.quantity, unitCost: i.unitCost })),
      });
      setCreateOpen(false);
      await load();
    } catch (err) {
      setCreateError(err instanceof ApiError ? err.message : 'No se pudo crear la orden');
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(order: PurchaseOrder, newStatus: PurchaseOrderStatus) {
    try {
      await updatePurchaseOrderStatus(order.id, newStatus);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo cambiar el estado');
    }
  }

  async function handleReceive(order: PurchaseOrder) {
    if (!window.confirm(`¿Recibir la orden #${order.id}?`)) return;
    try {
      await receivePurchaseOrder(order.id);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo recibir la orden');
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-stone-900">Compras</h1>
        {canManage && (
          <button
            type="button"
            onClick={openCreate}
            className="rounded-md bg-sky-700 px-3 py-2 text-sm font-medium text-white hover:bg-sky-800"
          >
            Nueva orden
          </button>
        )}
      </div>

      {/* filters */}
      <div className="flex flex-wrap items-end gap-3 rounded-lg border border-stone-200 bg-white p-4">
        <div>
          <label className="block text-xs font-medium text-stone-600">Sucursal</label>
          <select
            value={branchId ?? ''}
            disabled={lockedBranch}
            onChange={(e) => {
              const v = e.target.value;
              setBranchId(v ? Number(v) : undefined);
              setPage(1);
            }}
            className="mt-1 rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500 disabled:bg-stone-100"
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
          <label className="block text-xs font-medium text-stone-600">Proveedor</label>
          <select
            value={supplierId ?? ''}
            onChange={(e) => {
              const v = e.target.value;
              setSupplierId(v ? Number(v) : undefined);
              setPage(1);
            }}
            className="mt-1 rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
          >
            <option value="">Todos</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-stone-600">Estado</label>
          <select
            value={status ?? ''}
            onChange={(e) => {
              const v = e.target.value;
              setStatus(v ? (v as PurchaseOrderStatus) : undefined);
              setPage(1);
            }}
            className="mt-1 rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
          >
            <option value="">Todos</option>
            <option value="PENDING">Pendiente</option>
            <option value="SENT">Enviada</option>
            <option value="RECEIVED">Recibida</option>
            <option value="CANCELLED">Cancelada</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-stone-600">Desde</label>
          <input
            type="date"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              setPage(1);
            }}
            className="mt-1 rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-stone-600">Hasta</label>
          <input
            type="date"
            value={to}
            onChange={(e) => {
              setTo(e.target.value);
              setPage(1);
            }}
            className="mt-1 rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
          />
        </div>
      </div>

      {loading && <Spinner />}
      {error && <ErrorState message={error} onRetry={load} />}
      {!loading && !error && orders.length === 0 && (
        <EmptyState title="Sin órdenes" description="No hay órdenes de compra con los filtros actuales." />
      )}
      {!loading && !error && orders.length > 0 && (
        <>
          <div className="hidden overflow-x-auto rounded-lg border border-stone-200 bg-white md:block">
            <table className="min-w-full text-sm">
              <thead className="bg-stone-50 text-left text-xs font-medium uppercase tracking-wide text-stone-500">
                <tr>
                  <th className="px-4 py-3">#</th>
                  <th className="px-4 py-3">Proveedor</th>
                  <th className="px-4 py-3">Sucursal</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3">Fecha esperada</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {orders.map((o) => (
                  <tr key={o.id} className="hover:bg-stone-50">
                    <td className="px-4 py-3 font-mono text-xs text-stone-700">{o.id}</td>
                    <td className="px-4 py-3 text-stone-900">{o.supplier.name}</td>
                    <td className="px-4 py-3 text-stone-600">{o.branch.name}</td>
                    <td className="px-4 py-3">
                      <Badge tone={o.status === 'RECEIVED' ? 'active' : o.status === 'CANCELLED' ? 'inactive' : 'low'}>
                        {STATUS_LABEL[o.status]}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-stone-600">
                      {new Date(o.expectedDate).toLocaleDateString('es-CO')}
                      {o.isLate && <span className="ml-1 text-xs text-red-600">(tarde)</span>}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums font-medium">{money(o.total)}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setExpanded(expanded === o.id ? null : o.id)}
                          className="rounded-md border border-stone-300 min-h-11 px-3 py-2 text-xs text-stone-700 hover:bg-stone-100 focus-visible:ring-2 focus-visible:ring-primary/30"
                        >
                          {expanded === o.id ? 'Ocultar' : 'Detalle'}
                        </button>
                        {canManage && o.status === 'PENDING' && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(o, 'SENT')}
                            className="rounded-md border border-sky-300 min-h-11 px-3 py-2 text-xs text-sky-700 hover:bg-sky-50 focus-visible:ring-2 focus-visible:ring-primary/30"
                          >
                            Enviar
                          </button>
                        )}
                        {canManage && o.status === 'SENT' && (
                          <button
                            type="button"
                            onClick={() => handleReceive(o)}
                            className="rounded-md border border-emerald-300 min-h-11 px-3 py-2 text-xs text-emerald-700 hover:bg-emerald-50 focus-visible:ring-2 focus-visible:ring-primary/30"
                          >
                            Recibir
                          </button>
                        )}
                        {canManage && (o.status === 'PENDING' || o.status === 'SENT') && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(o, 'CANCELLED')}
                            className="rounded-md border border-red-300 min-h-11 px-3 py-2 text-xs text-red-700 hover:bg-red-50 focus-visible:ring-2 focus-visible:ring-primary/30"
                          >
                            Cancelar
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {expanded && orders
                  .filter((o) => o.id === expanded)
                  .map((o) => (
                    <tr key={`detail-${o.id}`}>
                      <td colSpan={7} className="bg-stone-50 px-4 py-3">
                        <table className="min-w-full text-xs">
                          <thead className="text-left text-stone-500">
                            <tr>
                              <th className="py-1">Producto</th>
                              <th className="py-1 text-right">Cant.</th>
                              <th className="py-1 text-right">Costo unit.</th>
                              <th className="py-1 text-right">Subtotal</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-stone-200">
                            {o.items.map((it) => (
                              <tr key={it.id}>
                                <td className="py-1 text-stone-700">
                                  {it.product.name} <span className="text-stone-400">({it.product.sku})</span>
                                </td>
                                <td className="py-1 text-right tabular-nums">{it.quantity}</td>
                                <td className="py-1 text-right tabular-nums">{money(it.unitCost)}</td>
                                <td className="py-1 text-right tabular-nums">{money(it.unitCost * it.quantity)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        <p className="mt-2 text-xs text-stone-500">
                          Creada: {new Date(o.createdAt).toLocaleString('es-CO')}
                          {o.receivedDate && ` · Recibida: ${new Date(o.receivedDate).toLocaleString('es-CO')}`}
                        </p>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          <div className="space-y-3 md:hidden">
            {orders.map((o) => (
              <article key={o.id} className="rounded-lg border border-stone-200 bg-white p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-mono text-xs text-stone-700">#{o.id}</p>
                  <Badge tone={o.status === 'RECEIVED' ? 'active' : o.status === 'CANCELLED' ? 'inactive' : 'low'}>
                    {STATUS_LABEL[o.status]}
                  </Badge>
                </div>
                <p className="mt-2 font-medium text-stone-900">{o.supplier.name}</p>
                <p className="text-sm text-stone-600">{o.branch.name}</p>
                <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div><dt className="text-stone-500">Fecha esperada</dt><dd className="text-stone-700">{new Date(o.expectedDate).toLocaleDateString('es-CO')}{o.isLate ? ' (tarde)' : ''}</dd></div>
                  <div><dt className="text-stone-500">Total</dt><dd className="font-medium text-stone-900">{money(o.total)}</dd></div>
                </dl>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setExpanded(expanded === o.id ? null : o.id)}
                    className="rounded-md border border-stone-300 min-h-11 px-3 py-2 text-xs text-stone-700 hover:bg-stone-100 focus-visible:ring-2 focus-visible:ring-primary/30"
                  >
                    {expanded === o.id ? 'Ocultar' : 'Detalle'}
                  </button>
                  {canManage && o.status === 'PENDING' && (
                    <button
                      type="button"
                      onClick={() => handleStatusChange(o, 'SENT')}
                      className="rounded-md border border-sky-300 min-h-11 px-3 py-2 text-xs text-sky-700 hover:bg-sky-50 focus-visible:ring-2 focus-visible:ring-primary/30"
                    >
                      Enviar
                    </button>
                  )}
                  {canManage && o.status === 'SENT' && (
                    <button
                      type="button"
                      onClick={() => handleReceive(o)}
                      className="rounded-md border border-emerald-300 min-h-11 px-3 py-2 text-xs text-emerald-700 hover:bg-emerald-50 focus-visible:ring-2 focus-visible:ring-primary/30"
                    >
                      Recibir
                    </button>
                  )}
                  {canManage && (o.status === 'PENDING' || o.status === 'SENT') && (
                    <button
                      type="button"
                      onClick={() => handleStatusChange(o, 'CANCELLED')}
                      className="rounded-md border border-red-300 min-h-11 px-3 py-2 text-xs text-red-700 hover:bg-red-50 focus-visible:ring-2 focus-visible:ring-primary/30"
                    >
                      Cancelar
                    </button>
                  )}
                </div>
                {expanded === o.id && (
                  <div className="mt-3 rounded-md bg-stone-50 p-3">
                    <table className="min-w-full text-xs">
                      <thead className="text-left text-stone-500">
                        <tr>
                          <th className="py-1">Producto</th>
                          <th className="py-1 text-right">Cant.</th>
                          <th className="py-1 text-right">Costo unit.</th>
                          <th className="py-1 text-right">Subtotal</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-200">
                        {o.items.map((it) => (
                          <tr key={it.id}>
                            <td className="py-1 text-stone-700">
                              {it.product.name} <span className="text-stone-400">({it.product.sku})</span>
                            </td>
                            <td className="py-1 text-right tabular-nums">{it.quantity}</td>
                            <td className="py-1 text-right tabular-nums">{money(it.unitCost)}</td>
                            <td className="py-1 text-right tabular-nums">{money(it.unitCost * it.quantity)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <p className="mt-2 text-xs text-stone-500">
                      Creada: {new Date(o.createdAt).toLocaleString('es-CO')}
                      {o.receivedDate && ` · Recibida: ${new Date(o.receivedDate).toLocaleString('es-CO')}`}
                    </p>
                  </div>
                )}
              </article>
            ))}
          </div>
          <Pagination page={page} totalPages={totalPages} onChange={setPage} />
        </>
      )}

      {/* Create modal */}
      <Modal open={createOpen} title="Nueva orden de compra" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreate} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-stone-700">Proveedor</label>
              <select
                value={cSupplierId ?? ''}
                onChange={(e) => setCSupplierId(Number(e.target.value))}
                className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-stone-700">Sucursal</label>
              <select
                value={cBranchId ?? ''}
                disabled={lockedBranch}
                onChange={(e) => setCBranchId(Number(e.target.value))}
                className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500 disabled:bg-stone-100"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-stone-700">Fecha esperada</label>
            <input
              type="date"
              value={cExpectedDate}
              onChange={(e) => setCExpectedDate(e.target.value)}
              className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-stone-700">Buscar producto</label>
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Nombre o SKU"
              className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
            />
            {searching && <p className="mt-1 text-xs text-stone-500">Buscando…</p>}
            {searchResults.length > 0 && (
              <ul className="mt-2 max-h-40 overflow-y-auto rounded-md border border-stone-200">
                {searchResults.map((p) => (
                  <li key={p.id} className="flex items-center justify-between border-b border-stone-100 px-3 py-2 last:border-b-0">
                    <div>
                      <p className="text-sm text-stone-900">{p.name}</p>
                      <p className="text-xs text-stone-500">
                        {p.sku} · costo {money(p.cost)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => addItem(p)}
                      className="rounded-md bg-sky-700 min-h-11 px-3 py-2 text-xs font-medium text-white hover:bg-sky-800"
                    >
                      Agregar
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {items.length > 0 && (
            <div className="rounded-md border border-stone-200">
              <table className="min-w-full text-xs">
                <thead className="bg-stone-50 text-left text-stone-500">
                  <tr>
                    <th className="px-3 py-2">Producto</th>
                    <th className="px-3 py-2 text-right">Cant.</th>
                    <th className="px-3 py-2 text-right">Costo unit.</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200">
                  {items.map((i) => (
                    <tr key={i.productId}>
                      <td className="px-3 py-2 text-stone-900">
                        {i.name} <span className="text-stone-400">({i.sku})</span>
                      </td>
                      <td className="px-3 py-2 text-right">
                        <input
                          type="number"
                          min={1}
                          value={i.quantity}
                          onChange={(e) => updateItem(i.productId, 'quantity', Number(e.target.value))}
                          className="w-16 rounded-md border border-stone-300 min-h-11 px-3 py-2 text-xs focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
                        />
                      </td>
                      <td className="px-3 py-2 text-right">
                        <input
                          type="number"
                          step="0.01"
                          min={0}
                          value={i.unitCost}
                          onChange={(e) => updateItem(i.productId, 'unitCost', Number(e.target.value))}
                          className="w-24 rounded-md border border-stone-300 min-h-11 px-3 py-2 text-xs focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
                        />
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => removeItem(i.productId)}
                          className="text-xs text-red-600 hover:underline"
                        >
                          Quitar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="flex justify-between border-t border-stone-200 px-3 py-2 text-sm">
                <span className="font-medium text-stone-700">Total</span>
                <span className="font-semibold tabular-nums text-stone-900">{money(createTotal)}</span>
              </div>
            </div>
          )}

          {createError && <p className="text-sm text-red-600">{createError}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-md border border-stone-300 px-3 py-2 text-sm text-stone-700 hover:bg-stone-100"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-sky-700 px-3 py-2 text-sm font-medium text-white hover:bg-sky-800 disabled:opacity-60"
            >
              {saving ? 'Creando…' : 'Crear orden'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}