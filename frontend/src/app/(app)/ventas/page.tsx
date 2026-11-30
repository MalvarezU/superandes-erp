/* eslint-disable react-hooks/set-state-in-effect */
'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/lib/auth/auth-context';
import { ApiError } from '@/lib/api/errors';
import { listBranches } from '@/lib/api/branches';
import { listProducts } from '@/lib/api/products';
import { listSales, createSale } from '@/lib/api/sales';
import type { Branch, CartItem, Product, Sale } from '@/lib/types/api';
import { Spinner } from '@/components/ui/Spinner';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Pagination } from '@/components/ui/Pagination';

const PAGE_SIZE = 10;

function money(n: number) {
  return n.toLocaleString('es-CO');
}

export default function VentasPage() {
  const { user } = useAuth();

  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState<number | undefined>(undefined);
  const lockedBranch = !!user?.branchId && user.role !== 'ADMIN' && user.role !== 'BUYER';

  const [cart, setCart] = useState<CartItem[]>([]);

  // product search
  const [searchInput, setSearchInput] = useState('');
  const [searchResults, setSearchResults] = useState<Product[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // sales history
  const [sales, setSales] = useState<Sale[]>([]);
  const [salesTotalPages, setSalesTotalPages] = useState(1);
  const [salesPage, setSalesPage] = useState(1);
  const [salesLoading, setSalesLoading] = useState(true);
  const [salesError, setSalesError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<number | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [saleError, setSaleError] = useState<string | null>(null);
  const [lastSale, setLastSale] = useState<Sale | null>(null);

  // load branches
  useEffect(() => {
    let cancelled = false;
    listBranches()
      .then((bs) => {
        if (cancelled) return;
        setBranches(bs);
        if (lockedBranch && user?.branchId) {
          setBranchId(user.branchId);
        } else if (bs.length > 0) {
          setBranchId(bs[0].id);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [lockedBranch, user?.branchId]);

  const loadSales = useCallback(async () => {
    setSalesLoading(true);
    setSalesError(null);
    try {
      const res = await listSales({ branchId, page: salesPage, pageSize: PAGE_SIZE });
      setSales(res.items);
      setSalesTotalPages(res.totalPages);
    } catch (err) {
      setSalesError(err instanceof ApiError ? err.message : 'No se pudo cargar el historial');
    } finally {
      setSalesLoading(false);
    }
  }, [branchId, salesPage]);

  useEffect(() => {
    loadSales();
  }, [loadSales]);

  // debounced product search
  useEffect(() => {
    const term = searchInput.trim();
    if (!term) {
      setSearchResults([]);
      return;
    }
    const handle = setTimeout(async () => {
      setSearching(true);
      setSearchError(null);
      try {
        const res = await listProducts({ q: term, active: true, pageSize: 10 });
        setSearchResults(res.items);
      } catch (err) {
        setSearchError(err instanceof ApiError ? err.message : 'Error al buscar');
      } finally {
        setSearching(false);
      }
    }, 300);
    return () => clearTimeout(handle);
  }, [searchInput]);

  const total = useMemo(() => cart.reduce((acc, c) => acc + c.unitPrice * c.quantity, 0), [cart]);

  function addToCart(p: Product) {
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.productId === p.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + 1 };
        return copy;
      }
      return [...prev, { productId: p.id, sku: p.sku, name: p.name, unitPrice: p.salePrice, quantity: 1 }];
    });
  }

  function updateQty(productId: number, qty: number) {
    if (qty < 1) return;
    setCart((prev) => prev.map((c) => (c.productId === productId ? { ...c, quantity: qty } : c)));
  }

  function removeItem(productId: number) {
    setCart((prev) => prev.filter((c) => c.productId !== productId));
  }

  async function handleConfirm() {
    if (!branchId || cart.length === 0) return;
    setSubmitting(true);
    setSaleError(null);
    setLastSale(null);
    try {
      const sale = await createSale({
        branchId,
        items: cart.map((c) => ({ productId: c.productId, quantity: c.quantity })),
      });
      setLastSale(sale);
      setCart([]);
      await loadSales();
    } catch (err) {
      if (err instanceof ApiError) {
        setSaleError(err.message);
      } else {
        setSaleError('No se pudo registrar la venta');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-stone-900">Ventas</h1>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Nueva venta */}
        <div className="space-y-4 rounded-lg border border-stone-200 bg-white p-4">
          <h2 className="text-base font-semibold text-stone-900">Nueva venta</h2>

          <div>
            <label htmlFor="sale-branch" className="block text-sm font-medium text-stone-700">Sucursal</label>
            <select
              id="sale-branch"
              name="branchId"
              value={branchId ?? ''}
              disabled={lockedBranch}
              onChange={(e) => setBranchId(Number(e.target.value))}
              className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500 disabled:bg-stone-100"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="sale-product-search" className="block text-sm font-medium text-stone-700">Buscar producto</label>
            <input
              id="sale-product-search"
              name="productSearch"
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Nombre o SKU"
              className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
            />
            {searching && <p className="mt-1 text-xs text-stone-500">Buscando…</p>}
            {searchError && <p className="mt-1 text-xs text-red-600">{searchError}</p>}
            {searchResults.length > 0 && (
              <ul className="mt-2 max-h-48 overflow-y-auto rounded-md border border-stone-200">
                {searchResults.map((p) => (
                  <li key={p.id} className="flex items-center justify-between border-b border-stone-100 px-3 py-2 last:border-b-0">
                    <div>
                      <p className="text-sm text-stone-900">{p.name}</p>
                      <p className="text-xs text-stone-500">
                        {p.sku} · {money(p.salePrice)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => addToCart(p)}
                      className="rounded-md bg-sky-700 min-h-11 px-3 py-2 text-xs font-medium text-white hover:bg-sky-800"
                    >
                      Agregar
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <h3 className="text-sm font-medium text-stone-700">Carrito</h3>
            {cart.length === 0 ? (
              <p className="mt-2 text-xs text-stone-500">Agrega productos para comenzar.</p>
            ) : (
              <ul className="mt-2 divide-y divide-stone-100 rounded-md border border-stone-200">
                {cart.map((c) => (
                  <li key={c.productId} className="flex items-center gap-2 px-3 py-2">
                    <div className="flex-1">
                      <p className="text-sm text-stone-900">{c.name}</p>
                      <p className="text-xs text-stone-500">
                        {c.sku} · {money(c.unitPrice)} c/u
                      </p>
                    </div>
                    <input
                      type="number"
                      min={1}
                      value={c.quantity}
                      onChange={(e) => updateQty(c.productId, Number(e.target.value))}
                      className="w-16 rounded-md border border-stone-300 px-2 py-1 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
                    />
                    <span className="w-24 text-right text-sm tabular-nums text-stone-700">
                      {money(c.unitPrice * c.quantity)}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeItem(c.productId)}
                      className="rounded-md min-h-11 px-3 py-2 text-xs text-red-600 hover:bg-red-50"
                    >
                      Quitar
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex items-center justify-between border-t border-stone-200 pt-3">
            <span className="text-sm font-medium text-stone-700">Total</span>
            <span className="text-lg font-semibold tabular-nums text-stone-900">{money(total)}</span>
          </div>

          {saleError && (
            <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {saleError}
            </div>
          )}
          {lastSale && (
            <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
              Venta #{lastSale.id} registrada. Total {money(lastSale.total)}.
            </div>
          )}

          <button
            type="button"
            onClick={handleConfirm}
            disabled={submitting || cart.length === 0 || !branchId}
            className="w-full rounded-md bg-sky-700 px-3 py-2 text-sm font-medium text-white hover:bg-sky-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? 'Registrando…' : 'Confirmar venta'}
          </button>
        </div>

        {/* Historial */}
        <div className="space-y-4 rounded-lg border border-stone-200 bg-white p-4">
          <h2 className="text-base font-semibold text-stone-900">Historial de ventas</h2>
          {salesLoading && <Spinner />}
          {salesError && <ErrorState message={salesError} onRetry={loadSales} />}
          {!salesLoading && !salesError && sales.length === 0 && (
            <EmptyState title="Sin ventas" description="No hay ventas registradas para esta sucursal." />
          )}
          {!salesLoading && !salesError && sales.length > 0 && (
            <>
              <ul className="divide-y divide-stone-200">
                {sales.map((s) => (
                  <li key={s.id} className="py-3">
                    <button
                      type="button"
                      onClick={() => setExpanded(expanded === s.id ? null : s.id)}
                      className="flex w-full items-center justify-between text-left"
                    >
                      <div>
                        <p className="text-sm font-medium text-stone-900">
                          Venta #{s.id} · {s.branch.name}
                        </p>
                        <p className="text-xs text-stone-500">
                          {new Date(s.occurredAt).toLocaleString('es-CO')} · {s.user.name}
                          {s.customer ? ` · ${s.customer.name}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-semibold tabular-nums text-stone-900">{money(s.total)}</span>
                        <span className="text-xs text-stone-500">{expanded === s.id ? 'Ocultar' : 'Ver detalle'}</span>
                      </div>
                    </button>
                    {expanded === s.id && (
                      <div className="mt-2 rounded-md bg-stone-50 p-3">
                        <table className="min-w-full text-xs">
                          <thead className="text-left text-stone-500">
                            <tr>
                              <th className="py-1">Producto</th>
                              <th className="py-1 text-right">Cant.</th>
                              <th className="py-1 text-right">P. unit.</th>
                              <th className="py-1 text-right">Subtotal</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-stone-200">
                            {s.items.map((it) => (
                              <tr key={it.id}>
                                <td className="py-1 text-stone-700">
                                  {it.product.name} <span className="text-stone-400">({it.product.sku})</span>
                                </td>
                                <td className="py-1 text-right tabular-nums">{it.quantity}</td>
                                <td className="py-1 text-right tabular-nums">{money(it.unitPrice)}</td>
                                <td className="py-1 text-right tabular-nums">{money(it.unitPrice * it.quantity)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
              <Pagination page={salesPage} totalPages={salesTotalPages} onChange={setSalesPage} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
