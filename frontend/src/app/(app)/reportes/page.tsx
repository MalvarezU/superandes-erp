/* eslint-disable react-hooks/set-state-in-effect */
'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useAuth } from '@/lib/auth/auth-context';
import { ApiError } from '@/lib/api/errors';
import { listBranches } from '@/lib/api/branches';
import { listCategories } from '@/lib/api/categories';
import { buildCsvDownloadUrl, getReportsOverview } from '@/lib/api/reports';
import type { Branch, Category, ReportsOverview, ReportsOverviewPurchasePerformance } from '@/lib/types/api';
import {
  CATEGORY_QUADRANT_LABELS,
  formatPercent,
  toBranchPerformanceChartData,
  toCategoryPerformanceChartData,
  toInventoryHealthData,
  toOrdersStatusChartData,
  toSalesByHourHeatmapData,
  toStockCoverageChartData,
  toTopProductsChartData,
} from '@/lib/utils/charts';
import { getDashboardPeriod } from '@/lib/utils/kpis';
import { ChartCard } from '@/components/charts/ChartCard';
import { BranchPerformanceComparison } from '@/components/charts/BranchPerformanceComparison';
import { PurchasePerformanceSummary } from '@/components/charts/PurchasePerformanceSummary';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Icon } from '@/components/ui/Icon';
import { PageHeader } from '@/components/ui/PageHeader';
import { SectionCard } from '@/components/ui/SectionCard';

const HorizontalBarChart = dynamic(() => import('@/components/charts/HorizontalBarChart'), { ssr: false, loading: () => <div className="h-48 animate-pulse rounded-xl bg-surface-muted motion-reduce:animate-none" /> });
const VerticalBarChart = dynamic(() => import('@/components/charts/VerticalBarChart'), { ssr: false, loading: () => <div className="h-56 animate-pulse rounded-xl bg-surface-muted motion-reduce:animate-none" /> });
const StackedInventoryBar = dynamic(() => import('@/components/charts/StackedInventoryBar'), { ssr: false, loading: () => <div className="h-28 animate-pulse rounded-xl bg-surface-muted motion-reduce:animate-none" /> });
const CategoryQuadrantChart = dynamic(() => import('@/components/charts/CategoryQuadrantChart'), { ssr: false, loading: () => <div className="h-96 animate-pulse rounded-xl bg-surface-muted motion-reduce:animate-none" /> });
const StockCoverageChart = dynamic(() => import('@/components/charts/StockCoverageChart'), { ssr: false, loading: () => <div className="h-64 animate-pulse rounded-xl bg-surface-muted motion-reduce:animate-none" /> });
const SalesByHourHeatmap = dynamic(() => import('@/components/charts/SalesByHourHeatmap'), { ssr: false, loading: () => <div className="h-48 animate-pulse rounded-xl bg-surface-muted motion-reduce:animate-none" /> });

const EMPTY_PURCHASE_PERFORMANCE: ReportsOverviewPurchasePerformance = {
  total: 0,
  received: 0,
  late: 0,
  onTimeRate: 0,
  averageLeadDays: 0,
};

const CONTROL_CLASS = 'mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-surface px-3 text-base text-text outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/15 sm:text-sm';

function currency(value: number): string {
  return `$${value.toLocaleString('es-CO', { maximumFractionDigits: 2 })}`;
}

function number(value: number): string {
  return value.toLocaleString('es-CO', { maximumFractionDigits: 2 });
}

export default function ReportesPage() {
  const { user } = useAuth();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [branchId, setBranchId] = useState<number | undefined>();
  const [categoryId, setCategoryId] = useState<number | undefined>();
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const period = useMemo(() => getDashboardPeriod(dateFrom, dateTo), [dateFrom, dateTo]);
  const currentPeriod = period.current;

  const [overview, setOverview] = useState<ReportsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const requestRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    Promise.all([listBranches(), listCategories()])
      .then(([branchItems, categoryItems]) => {
        if (cancelled) return;
        setBranches(branchItems);
        setCategories(categoryItems);
        if (user?.branchId && user.role === 'MANAGER') setBranchId(user.branchId);
      })
      .catch(() => {
        if (cancelled) return;
        setBranches([]);
        setCategories([]);
      });
    return () => {
      cancelled = true;
    };
  }, [user?.branchId, user?.role]);

  const load = useCallback(async () => {
    const request = ++requestRef.current;
    setLoading(true);
    setError(null);
    try {
      const result = await getReportsOverview({ dateFrom: currentPeriod.from, dateTo: currentPeriod.to, branchId, categoryId });
      if (request === requestRef.current) setOverview(result);
    } catch (err) {
      if (request === requestRef.current) {
        setOverview(null);
        setError(err instanceof ApiError ? err.message : 'No se pudo cargar el reporte.');
      }
    } finally {
      if (request === requestRef.current) setLoading(false);
    }
  }, [branchId, categoryId, currentPeriod]);

  useEffect(() => {
    void load();
  }, [load, reload]);

  const inventoryHealth = useMemo(
    () => (overview ? toInventoryHealthData(overview.inventoryStatus) : { normal: 0, bajo: 0, agotado: 0 }),
    [overview],
  );
  const inventoryTotal = inventoryHealth.normal + inventoryHealth.bajo + inventoryHealth.agotado;
  const branchPerformance = useMemo(() => overview ? toBranchPerformanceChartData(overview.branchPerformance ?? []) : [], [overview]);
  const categoryPerformance = useMemo(() => overview ? toCategoryPerformanceChartData(overview.categoryPerformance ?? []) : [], [overview]);
  const stockCoverage = useMemo(() => overview ? toStockCoverageChartData(overview.stockCoverage ?? []) : [], [overview]);
  const salesByHour = useMemo(() => toSalesByHourHeatmapData(overview?.salesByHour ?? []), [overview]);
  const purchasePerformance = overview?.purchasePerformance ?? EMPTY_PURCHASE_PERFORMANCE;
  const hasHourlySales = salesByHour.some((item) => item.total > 0 || item.salesCount > 0);
  const orderData = useMemo(() => overview ? toOrdersStatusChartData(overview.purchaseOrdersByStatus) : [], [overview]);
  const topProductData = useMemo(() => overview ? toTopProductsChartData(overview.topProducts) : [], [overview]);

  async function downloadCsv(path: string) {
    const url = `${process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '')}${buildCsvDownloadUrl(path, { dateFrom: period.current.from, dateTo: period.current.to, branchId, categoryId })}`;
    const token = window.localStorage.getItem('sa_access_token');
    try {
      const response = await fetch(url, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!response.ok) throw new Error('No se pudo descargar el CSV.');
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = path.split('/').pop() ?? 'reporte.csv';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(objectUrl);
    } catch {
      setError('No se pudo descargar el CSV. Intentá de nuevo.');
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reportes"
        description="Lectura consolidada de ventas, inventario y pedidos con filtros y exportación."
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void downloadCsv('/reports/sales.csv')}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-hover"
            >
              <Icon name="download" size={17} />
              Exportar ventas CSV
            </button>
            <button
              type="button"
              onClick={() => void downloadCsv('/reports/critical-inventory.csv')}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 bg-surface px-4 text-sm font-semibold text-text transition-colors hover:bg-surface-muted"
            >
              <Icon name="download" size={17} />
              Exportar inventario crítico CSV
            </button>
          </div>
        }
      />

      <SectionCard title="Filtros" description="Ajusta el periodo y el alcance del reporte." contentClassName="p-5 sm:p-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_1.2fr_1.2fr_auto] xl:items-end">
          <div>
            <label htmlFor="reports-from" className="text-sm font-medium text-text">Desde</label>
            <input id="reports-from" name="dateFrom" type="date" autoComplete="off" max={dateTo || undefined} value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} className={CONTROL_CLASS} />
          </div>
          <div>
            <label htmlFor="reports-to" className="text-sm font-medium text-text">Hasta</label>
            <input id="reports-to" name="dateTo" type="date" autoComplete="off" min={dateFrom || undefined} value={dateTo} onChange={(event) => setDateTo(event.target.value)} className={CONTROL_CLASS} />
          </div>
          <div>
            <label htmlFor="reports-branch" className="text-sm font-medium text-text">Sucursal</label>
            <select id="reports-branch" name="branchId" autoComplete="off" value={branchId ?? ''} disabled={user?.role === 'MANAGER'} onChange={(event) => setBranchId(event.target.value ? Number(event.target.value) : undefined)} className={`${CONTROL_CLASS} disabled:bg-slate-100`}>
              <option value="">Todas</option>
              {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="reports-category" className="text-sm font-medium text-text">Categoría</label>
            <select id="reports-category" name="categoryId" autoComplete="off" value={categoryId ?? ''} onChange={(event) => setCategoryId(event.target.value ? Number(event.target.value) : undefined)} className={CONTROL_CLASS}>
              <option value="">Todas</option>
              {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          </div>
          <button type="button" onClick={() => void load()} disabled={loading} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-primary-hover disabled:bg-slate-300">
            <Icon name="refresh" size={17} />
            Actualizar
          </button>
        </div>
      </SectionCard>

      {error ? <ErrorState message={error} onRetry={() => setReload((value) => value + 1)} /> : null}
      {!loading && !error && !overview ? <EmptyState title="Sin datos" description="No hay información para los filtros seleccionados." /> : null}

      {!error ? (
        <>
          {!loading && overview ? <div className="grid gap-3 sm:grid-cols-3">
            <article className="rounded-2xl border border-slate-200 bg-surface p-4">
              <p className="text-sm text-text-muted">Inventario crítico</p>
              <p className="mt-2 text-xl font-semibold tabular-nums text-text">{overview.criticalInventoryCount}</p>
            </article>
            <article className="rounded-2xl border border-slate-200 bg-surface p-4">
              <p className="text-sm text-text-muted">Ventas por sucursal</p>
              <p className="mt-2 text-xl font-semibold tabular-nums text-text">{overview.salesByBranch.length}</p>
            </article>
            <article className="rounded-2xl border border-slate-200 bg-surface p-4">
              <p className="text-sm text-text-muted">Categorías con ventas</p>
              <p className="mt-2 text-xl font-semibold tabular-nums text-text">{overview.salesByCategory.length}</p>
            </article>
          </div> : null}

          <div className="grid min-w-0 gap-4 lg:grid-cols-2">
            <ChartCard
              title="Ventas por sucursal"
              description="Comparación de ingresos, margen, operaciones y productos agotados."
              className="lg:col-span-2"
              period={period.currentLabel}
              source="API de reportes"
              loading={loading}
              emptyMessage={!loading && branchPerformance.length === 0 ? 'Sin ventas por sucursal' : null}
              tableRows={branchPerformance.map((row) => ({
                label: row.label,
                value: currency(row.revenue),
                details: {
                  Margen: currency(row.margin),
                  'Margen %': formatPercent(row.marginPercent),
                  Operaciones: number(row.salesCount),
                  Agotados: number(row.stockoutCount),
                },
              }))}
            >
              <BranchPerformanceComparison data={branchPerformance} currencyFormatter={currency} />
            </ChartCard>
            <ChartCard
              title="Rendimiento por categoría"
              description="Ingresos y margen por categoría, con burbujas proporcionales a las unidades."
              period={period.currentLabel}
              source="API de reportes"
              loading={loading}
              emptyMessage={!loading && categoryPerformance.length === 0 ? 'Sin ventas por categoría' : null}
              tableRows={categoryPerformance.map((row) => ({
                label: row.label,
                value: currency(row.revenue),
                details: {
                  Costo: currency(row.cost),
                  Margen: currency(row.margin),
                  'Margen %': formatPercent(row.marginPercent),
                  Unidades: number(row.quantity),
                  Cuadrante: CATEGORY_QUADRANT_LABELS[row.quadrant],
                },
              }))}
              exportName="rendimiento-por-categoria"
            >
              <CategoryQuadrantChart data={overview?.categoryPerformance ?? []} label="Rendimiento por categoría" />
            </ChartCard>
            <ChartCard
              title="Resumen de compras"
              description="Puntualidad de recepciones y tiempo promedio de abastecimiento."
              period={period.currentLabel}
              source="API de reportes"
              loading={loading}
              emptyMessage={!loading && purchasePerformance.total === 0 ? 'Sin pedidos de compra' : null}
              tableRows={[
                { label: 'Pedidos', value: number(purchasePerformance.total) },
                { label: 'Recibidos', value: number(purchasePerformance.received) },
                { label: 'Tardíos', value: number(purchasePerformance.late) },
                { label: 'Puntualidad', value: formatPercent(purchasePerformance.onTimeRate) },
                { label: 'Lead time promedio', value: `${number(purchasePerformance.averageLeadDays)} días` },
              ]}
            >
              <PurchasePerformanceSummary data={purchasePerformance} />
            </ChartCard>
            <ChartCard
              title="Salud de inventario"
              description="Distribución del stock actual por estado."
              period={period.currentLabel}
              source="API de reportes"
              loading={loading}
              emptyMessage={!loading && inventoryTotal === 0 ? 'Sin datos de inventario' : null}
              tableRows={[
                { label: 'Normal', value: number(inventoryHealth.normal) },
                { label: 'Stock bajo', value: number(inventoryHealth.bajo) },
                { label: 'Agotado', value: number(inventoryHealth.agotado) },
              ]}
              exportName="salud-inventario"
            >
              <StackedInventoryBar {...inventoryHealth} label="Salud de inventario" />
            </ChartCard>
            <ChartCard
              title="Estado de pedidos"
              description="Pedidos de compra por estado."
              period={period.currentLabel}
              source="API de reportes"
              loading={loading}
              emptyMessage={!loading && orderData.length === 0 ? 'Sin pedidos en el periodo' : null}
              tableRows={orderData.map((row) => ({ label: row.label, value: number(row.value) }))}
              exportName="estado-pedidos"
            >
              <VerticalBarChart data={orderData} label="Estado de pedidos" />
            </ChartCard>
            <ChartCard
              title="Top productos por ingresos"
              description="Los productos con mayor ingreso en el periodo."
              period={period.currentLabel}
              source="API de reportes"
              loading={loading}
              emptyMessage={!loading && topProductData.length === 0 ? 'Sin productos con ventas' : null}
              tableRows={topProductData.map((row) => ({ label: row.label, value: currency(row.value) }))}
              exportName="top-productos"
            >
              <HorizontalBarChart data={topProductData} color="#059669" valueFormatter={currency} label="Top productos por ingresos" />
            </ChartCard>
          </div>

          <ChartCard
            title="Cobertura de stock"
            description="Cobertura completa priorizada por riesgo, con detalle de stock y velocidad de venta."
            period={period.currentLabel}
            source="API de reportes"
            loading={loading}
            emptyMessage={!loading && stockCoverage.length === 0 ? 'Sin cobertura de stock' : null}
            tableRows={stockCoverage.map((row) => ({
              label: row.name,
              value: row.coverageLabel,
              details: {
                Sucursal: row.branchName,
                Cantidad: number(row.quantity),
                Mínimo: number(row.minStock),
                'Venta diaria': number(row.averageDailySales),
                Riesgo: row.riskLabel,
              },
            }))}
            exportName="cobertura-stock"
          >
            <StockCoverageChart data={stockCoverage} />
          </ChartCard>

          <ChartCard
            title="Ventas por hora"
            description="Distribución de las ventas en las 24 horas UTC del periodo."
            period={period.currentLabel}
            source="API de reportes"
            loading={loading}
            emptyMessage={!loading && !hasHourlySales ? 'Sin ventas en el periodo' : null}
            tableRows={salesByHour.map((row) => ({
              label: `${String(row.hour).padStart(2, '0')}:00`,
              value: currency(row.total),
              details: { Ventas: number(row.salesCount) },
            }))}
          >
            <SalesByHourHeatmap data={salesByHour} />
          </ChartCard>
        </>
      ) : null}

      <div className="text-xs text-text-muted">
        <Link href="/dashboard" className="text-primary hover:underline">Volver al dashboard</Link>
      </div>
    </div>
  );
}
