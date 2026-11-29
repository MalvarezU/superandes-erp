/* eslint-disable react-hooks/set-state-in-effect */
'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/lib/auth/auth-context';
import { ApiError } from '@/lib/api/errors';
import { listBranches } from '@/lib/api/branches';
import { listCategories } from '@/lib/api/categories';
import { listStock } from '@/lib/api/inventory';
import { listKpis, kpiSeries } from '@/lib/api/kpis';
import type { Branch, InventoryStock, KpiResult, KpiSeriesPoint } from '@/lib/types/api';
import { Spinner } from '@/components/ui/Spinner';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';


function money(n: number) {
  return n.toLocaleString('es-CO', { maximumFractionDigits: 2 });
}

const KPI_LABELS: Record<string, string> = {
  'KPI-1': 'Ventas totales',
  'KPI-2': 'Ticket promedio',
  'KPI-3': 'Margen bruto %',
  'KPI-4': 'Nivel de agotamiento %',
  'KPI-5': 'Productos baja rotación',
  'KPI-6': 'Cumplimiento pedidos %',
  'KPI-7': 'Clientes recurrentes',
  'KPI-8': 'Rotación inventario',
};

export default function DashboardPage() {
  const { user } = useAuth();

  const [branches, setBranches] = useState<Branch[]>([]);
  const [categories, setCategories] = useState<{ id: number; name: string }[]>([]);

  const [branchId, setBranchId] = useState<number | undefined>(undefined);
  const [categoryId, setCategoryId] = useState<number | undefined>(undefined);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [kpis, setKpis] = useState<KpiResult[]>([]);
  const [kpiLoading, setKpiLoading] = useState(true);
  const [kpiError, setKpiError] = useState<string | null>(null);

  const [seriesMetric, setSeriesMetric] = useState('totalSales');
  const [granularity, setGranularity] = useState<'day' | 'week' | 'month'>('day');
  const [series, setSeries] = useState<KpiSeriesPoint[]>([]);
  const [seriesLoading, setSeriesLoading] = useState(false);

  const [critical, setCritical] = useState<InventoryStock[]>([]);
  const [criticalLoading, setCriticalLoading] = useState(true);

  // load filters
  useEffect(() => {
    Promise.all([listBranches(), listCategories()])
      .then(([bs, cs]) => {
        setBranches(bs);
        setCategories(cs);
        if (user?.branchId && user.role === 'MANAGER') {
          setBranchId(user.branchId);
        }
      })
      .catch(() => {});
  }, [user?.branchId, user?.role]);

  const loadKpis = useCallback(async () => {
    setKpiLoading(true);
    setKpiError(null);
    try {
      const res = await listKpis({
        dateFrom: dateFrom ? new Date(dateFrom).toISOString() : undefined,
        dateTo: dateTo ? new Date(dateTo).toISOString() : undefined,
        branchId,
        categoryId,
      });
      setKpis(res);
    } catch (err) {
      setKpiError(err instanceof ApiError ? err.message : 'No se pudieron cargar los KPIs');
    } finally {
      setKpiLoading(false);
    }
  }, [dateFrom, dateTo, branchId, categoryId]);

  useEffect(() => {
    loadKpis();
  }, [loadKpis]);

  // series
  useEffect(() => {
    let cancelled = false;
    setSeriesLoading(true);
    const df = dateFrom ? new Date(dateFrom).toISOString() : new Date(Date.now() - 30 * 86400000).toISOString();
    const dt = dateTo ? new Date(dateTo).toISOString() : new Date().toISOString();
    kpiSeries({ metric: seriesMetric, granularity, dateFrom: df, dateTo: dt, branchId, categoryId })
      .then((res) => {
        if (cancelled) return;
        setSeries(res.points ?? []);
      })
      .catch(() => {
        if (cancelled) return;
        setSeries([]);
      })
      .finally(() => {
        if (!cancelled) setSeriesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [seriesMetric, granularity, dateFrom, dateTo, branchId, categoryId]);

  // critical inventory
  useEffect(() => {
    let cancelled = false;
    setCriticalLoading(true);
    listStock({ branchId, categoryId, pageSize: 100 })
      .then((res) => {
        if (cancelled) return;
        setCritical(res.items.filter((i) => i.status !== 'normal'));
      })
      .catch(() => {
        if (cancelled) return;
        setCritical([]);
      })
      .finally(() => {
        if (!cancelled) setCriticalLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [branchId, categoryId]);

  const maxSeries = useMemo(() => Math.max(1, ...series.map((p) => p.value)), [series]);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-stone-900">Dashboard</h1>

      {/* filters */}
      <div className="flex flex-wrap items-end gap-3 rounded-lg border border-stone-200 bg-white p-4">
        <div>
          <label className="block text-xs font-medium text-stone-600">Desde</label>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="mt-1 rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-stone-600">Hasta</label>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="mt-1 rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-stone-600">Sucursal</label>
          <select
            value={branchId ?? ''}
            disabled={user?.role === 'MANAGER'}
            onChange={(e) => {
              const v = e.target.value;
              setBranchId(v ? Number(v) : undefined);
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
          <label className="block text-xs font-medium text-stone-600">Categoría</label>
          <select
            value={categoryId ?? ''}
            onChange={(e) => {
              const v = e.target.value;
              setCategoryId(v ? Number(v) : undefined);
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
        <button
          type="button"
          onClick={loadKpis}
          className="rounded-md bg-stone-800 px-3 py-2 text-sm font-medium text-white hover:bg-stone-900"
        >
          Aplicar
        </button>
      </div>

      {/* KPI cards */}
      {kpiLoading && <Spinner />}
      {kpiError && <ErrorState message={kpiError} onRetry={loadKpis} />}
      {!kpiLoading && !kpiError && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {kpis.map((k) => (
            <div key={k.id} className="rounded-lg border border-stone-200 bg-white p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-stone-500">
                {KPI_LABELS[k.code] ?? k.title}
              </p>
              <p className="mt-2 text-2xl font-semibold tabular-nums text-stone-900">
                {k.code === 'KPI-3' || k.code === 'KPI-4' || k.code === 'KPI-6'
                  ? `${money(k.value)}%`
                  : money(k.value)}
              </p>
              {k.sinDatos && <p className="mt-1 text-xs text-amber-600">Sin datos</p>}
            </div>
          ))}
        </div>
      )}

      {/* series chart */}
      <div className="rounded-lg border border-stone-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-stone-900">Serie temporal</h2>
          <div className="flex flex-wrap items-end gap-2">
            <select
              value={seriesMetric}
              onChange={(e) => setSeriesMetric(e.target.value)}
              className="rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
            >
              <option value="totalSales">Ventas totales</option>
              <option value="averageTicket">Ticket promedio</option>
              <option value="grossMarginPercent">Margen bruto %</option>
              <option value="inventoryTurnover">Rotación inventario</option>
              <option value="recurrentCustomers">Clientes recurrentes</option>
            </select>
            <select
              value={granularity}
              onChange={(e) => setGranularity(e.target.value as 'day' | 'week' | 'month')}
              className="rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
            >
              <option value="day">Día</option>
              <option value="week">Semana</option>
              <option value="month">Mes</option>
            </select>
          </div>
        </div>
        {seriesLoading && <Spinner />}
        {!seriesLoading && series.length === 0 && (
          <p className="mt-4 text-sm text-stone-500">Sin datos para el periodo seleccionado.</p>
        )}
        {!seriesLoading && series.length > 0 && (
          <div className="mt-4 flex items-end gap-1 overflow-x-auto">
            {series.map((p) => {
              const h = Math.max(2, (p.value / maxSeries) * 120);
              return (
                <div key={p.period} className="flex flex-col items-center gap-1" style={{ minWidth: 24 }}>
                  <div
                    className="w-4 rounded-t bg-sky-700"
                    style={{ height: h }}
                    title={`${p.period}: ${money(p.value)}`}
                  />
                  <span className="text-[10px] text-stone-400">{p.period.slice(5)}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* critical inventory */}
      <div className="rounded-lg border border-stone-200 bg-white p-4">
        <h2 className="text-base font-semibold text-stone-900">Inventario crítico</h2>
        {criticalLoading && <Spinner />}
        {!criticalLoading && critical.length === 0 && (
          <EmptyState title="Sin críticos" description="No hay productos con stock bajo o agotado." />
        )}
        {!criticalLoading && critical.length > 0 && (
          <div className="mt-3 overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-stone-50 text-left text-xs font-medium uppercase tracking-wide text-stone-500">
                <tr>
                  <th className="px-4 py-3">Producto</th>
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3">Sucursal</th>
                  <th className="px-4 py-3 text-right">Cantidad</th>
                  <th className="px-4 py-3 text-right">Mín.</th>
                  <th className="px-4 py-3">Semáforo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {critical.map((it) => (
                  <tr key={it.id} className="hover:bg-stone-50">
                    <td className="px-4 py-3 text-stone-900">{it.product.name}</td>
                    <td className="px-4 py-3 font-mono text-xs text-stone-700">{it.product.sku}</td>
                    <td className="px-4 py-3 text-stone-600">{it.branch.name}</td>
                    <td className="px-4 py-3 text-right tabular-nums font-medium">{it.quantity}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{it.minStock}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block h-3 w-3 rounded-full ${
                          it.status === 'agotado' ? 'bg-red-600' : 'bg-amber-500'
                        }`}
                        title={it.status}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}