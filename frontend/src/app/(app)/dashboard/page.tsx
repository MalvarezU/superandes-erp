/* eslint-disable react-hooks/set-state-in-effect */
'use client';

import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/lib/auth/auth-context';
import { ApiError } from '@/lib/api/errors';
import { listBranches } from '@/lib/api/branches';
import { listCategories } from '@/lib/api/categories';
import { listStock } from '@/lib/api/inventory';
import { listKpis, kpiSeries } from '@/lib/api/kpis';
import { getReportsOverview } from '@/lib/api/reports';
import type { Branch, InventoryStock, KpiResult, KpiSeriesPoint, ReportsOverview, ReportsOverviewPurchasePerformance } from '@/lib/types/api';
import {
  CATEGORY_QUADRANT_LABELS,
  formatChartPeriod,
  formatPercent,
  formatTrendValue,
  toBranchChartData,
  toCategoryPerformanceChartData,
  toCategoryTurnoverChartData,
  toInventoryHealthData,
  toLowRotationChartData,
  toOrdersStatusChartData,
  toSalesByHourHeatmapData,
  toStockCoverageChartData,
  toTopProductsChartData,
} from '@/lib/utils/charts';
import { getDashboardPeriod } from '@/lib/utils/kpis';
import { ChartCard } from '@/components/charts/ChartCard';
import { KpiCard, KPI_META } from '@/components/charts/KpiCard';
import { PurchasePerformanceSummary } from '@/components/charts/PurchasePerformanceSummary';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Icon } from '@/components/ui/Icon';
import { PageHeader } from '@/components/ui/PageHeader';
import { SectionCard } from '@/components/ui/SectionCard';
import { StatusBadge } from '@/components/ui/Badge';

const HorizontalBarChart = dynamic(() => import('@/components/charts/HorizontalBarChart'), { ssr: false, loading: () => <div className="h-48 animate-pulse rounded-xl bg-surface-muted motion-reduce:animate-none" /> });
const VerticalBarChart = dynamic(() => import('@/components/charts/VerticalBarChart'), { ssr: false, loading: () => <div className="h-56 animate-pulse rounded-xl bg-surface-muted motion-reduce:animate-none" /> });
const StackedInventoryBar = dynamic(() => import('@/components/charts/StackedInventoryBar'), { ssr: false, loading: () => <div className="h-28 animate-pulse rounded-xl bg-surface-muted motion-reduce:animate-none" /> });
const TrendChart = dynamic(() => import('@/components/charts/TrendChart'), { ssr: false, loading: () => <div className="h-64 animate-pulse rounded-xl bg-surface-muted motion-reduce:animate-none" /> });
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

const METRIC_LABELS: Record<string, string> = {
  totalSales: 'Ventas totales',
  averageTicket: 'Ticket promedio',
  grossMarginPercent: 'Margen bruto',
  inventoryTurnover: 'Rotación de inventario',
  recurrentCustomers: 'Clientes recurrentes',
};

const METRIC_TONES: Record<string, 'primary' | 'ai' | 'success'> = {
  totalSales: 'primary',
  averageTicket: 'primary',
  grossMarginPercent: 'success',
  inventoryTurnover: 'ai',
  recurrentCustomers: 'ai',
};

const SPARKLINE_METRICS = Object.values(KPI_META).flatMap((meta) => meta.metric ? [meta.metric] : []);

function number(value: number): string {
  return value.toLocaleString('es-CO', { maximumFractionDigits: 2 });
}

function currency(value: number): string {
  return `$${number(value)}`;
}

function turnover(value: number): string {
  return `${value.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}x`;
}

function KpiSkeletons() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" role="status" aria-label="Cargando indicadores">
      {[0, 1, 2, 3].map((item) => (
        <div key={item} className="animate-pulse rounded-2xl border border-slate-200 bg-surface p-4 motion-reduce:animate-none">
          <div className="h-4 w-2/3 rounded bg-slate-200" />
          <div className="mt-3 h-7 w-1/2 rounded bg-slate-200" />
          <div className="mt-3 h-6 w-3/4 rounded bg-slate-200" />
          <div className="mt-3 h-8 w-full rounded bg-slate-200" />
        </div>
      ))}
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [categories, setCategories] = useState<{ id: number; name: string }[]>([]);
  const [branchId, setBranchId] = useState<number | undefined>();
  const [categoryId, setCategoryId] = useState<number | undefined>();
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const period = useMemo(() => getDashboardPeriod(dateFrom, dateTo), [dateFrom, dateTo]);
  const currentPeriod = period.current;
  const previousPeriod = period.previous;

  const [kpis, setKpis] = useState<KpiResult[]>([]);
  const [previousKpis, setPreviousKpis] = useState<KpiResult[]>([]);
  const [kpiLoading, setKpiLoading] = useState(true);
  const [kpiError, setKpiError] = useState<string | null>(null);
  const kpiRequest = useRef(0);

  const [seriesMetric, setSeriesMetric] = useState('totalSales');
  const [granularity, setGranularity] = useState<'day' | 'week' | 'month'>('day');
  const [series, setSeries] = useState<KpiSeriesPoint[]>([]);
  const [seriesLoading, setSeriesLoading] = useState(true);
  const [seriesError, setSeriesError] = useState<string | null>(null);
  const [seriesReload, setSeriesReload] = useState(0);

  const [critical, setCritical] = useState<InventoryStock[]>([]);
  const [criticalLoading, setCriticalLoading] = useState(true);
  const [criticalError, setCriticalError] = useState<string | null>(null);
  const [criticalReload, setCriticalReload] = useState(0);
  const [criticalHasMore, setCriticalHasMore] = useState(false);
  const [showAllCritical, setShowAllCritical] = useState(false);

  const [overview, setOverview] = useState<ReportsOverview | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [overviewReload, setOverviewReload] = useState(0);

  const [sparklines, setSparklines] = useState<Record<string, KpiSeriesPoint[]>>({});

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

  const loadKpis = useCallback(async () => {
    const request = ++kpiRequest.current;
    setKpiLoading(true);
    setKpiError(null);
    const scope = { branchId, categoryId };
    const currentFilters = { dateFrom: currentPeriod.from, dateTo: currentPeriod.to };
    const previousFilters = { dateFrom: previousPeriod.from, dateTo: previousPeriod.to };
    try {
      const [result, previous] = await Promise.all([
        listKpis({ ...scope, ...currentFilters }),
        listKpis({ ...scope, ...previousFilters }).catch(() => []),
      ]);
      if (request === kpiRequest.current) {
        setKpis(result);
        setPreviousKpis(previous);
      }
    } catch (error) {
      if (request === kpiRequest.current) {
        setKpis([]);
        setPreviousKpis([]);
        setKpiError(error instanceof ApiError ? error.message : 'No se pudieron cargar los KPIs.');
      }
    } finally {
      if (request === kpiRequest.current) setKpiLoading(false);
    }
  }, [branchId, categoryId, currentPeriod, previousPeriod]);

  useEffect(() => {
    void loadKpis();
  }, [loadKpis]);

  useEffect(() => {
    let cancelled = false;
    setSeriesLoading(true);
    setSeriesError(null);

    kpiSeries({ metric: seriesMetric, granularity, dateFrom: period.current.from, dateTo: period.current.to, branchId, categoryId })
      .then((result) => {
        if (cancelled) return;
        setSeries(result.points ?? []);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setSeries([]);
        setSeriesError(error instanceof ApiError ? error.message : 'No se pudo cargar la serie temporal.');
      })
      .finally(() => {
        if (!cancelled) setSeriesLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [branchId, categoryId, granularity, seriesMetric, seriesReload, period]);

  useEffect(() => {
    let cancelled = false;
    setCriticalLoading(true);
    setCriticalError(null);
    setShowAllCritical(false);
    const scope = { branchId, categoryId, pageSize: 100 };
    Promise.all([
      listStock({ ...scope, status: 'bajo' }),
      listStock({ ...scope, status: 'agotado' }),
    ])
      .then(([low, out]) => {
        if (cancelled) return;
        setCritical([...low.items, ...out.items]);
        setCriticalHasMore(low.total > low.items.length || out.total > out.items.length);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setCritical([]);
        setCriticalHasMore(false);
        setCriticalError(error instanceof ApiError ? error.message : 'No se pudo consultar el inventario crítico.');
      })
      .finally(() => {
        if (!cancelled) setCriticalLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [branchId, categoryId, criticalReload]);

  useEffect(() => {
    let cancelled = false;
    setOverviewLoading(true);
    setOverviewError(null);
    getReportsOverview({ dateFrom: period.current.from, dateTo: period.current.to, branchId, categoryId })
      .then((result) => {
        if (cancelled) return;
        setOverview(result);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setOverview(null);
        setOverviewError(error instanceof ApiError ? error.message : 'No se pudo cargar el resumen operativo.');
      })
      .finally(() => {
        if (!cancelled) setOverviewLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [branchId, categoryId, period, overviewReload]);

  useEffect(() => {
    let cancelled = false;
    Promise.all(
      SPARKLINE_METRICS.map((metric) =>
        kpiSeries({ metric, granularity: 'day', dateFrom: period.current.from, dateTo: period.current.to, branchId, categoryId })
          .then((result) => ({ metric, points: result.points ?? [] }))
          .catch(() => ({ metric, points: [] as KpiSeriesPoint[] })),
      ),
    ).then((results) => {
      if (cancelled) return;
      const next: Record<string, KpiSeriesPoint[]> = {};
      for (const result of results) next[result.metric] = result.points;
      setSparklines(next);
    });
    return () => {
      cancelled = true;
    };
  }, [branchId, categoryId, period]);

  const previousByCode = useMemo(() => new Map(previousKpis.map((kpi) => [kpi.code, kpi])), [previousKpis]);
  const branchData = useMemo(() => overview ? toBranchChartData(overview.salesByBranch) : [], [overview]);
  const topProductData = useMemo(() => overview ? toTopProductsChartData(overview.topProducts) : [], [overview]);
  const orderData = useMemo(() => overview ? toOrdersStatusChartData(overview.purchaseOrdersByStatus) : [], [overview]);
  const inventoryHealth = useMemo(() => overview ? toInventoryHealthData(overview.inventoryStatus) : { normal: 0, bajo: 0, agotado: 0 }, [overview]);
  const inventoryTotal = inventoryHealth.normal + inventoryHealth.bajo + inventoryHealth.agotado;
  const categoryPerformance = useMemo(() => overview ? toCategoryPerformanceChartData(overview.categoryPerformance ?? []) : [], [overview]);
  const categoryTurnover = useMemo(() => overview ? toCategoryTurnoverChartData(overview.categoryPerformance ?? []) : [], [overview]);
  const categoryTurnoverRows = useMemo(() => {
    const byName = new Map((overview?.categoryPerformance ?? []).map((item) => [item.categoryName, item]));
    return categoryTurnover.map((row) => {
      const item = byName.get(row.label);
      return {
        label: row.label,
        value: turnover(row.value),
        details: {
          'Costo vendido': currency(item?.cost ?? 0),
          'Costo inventario': currency(item?.inventoryCost ?? 0),
          'Rotación': turnover(item?.turnover ?? 0),
          'Unidades': number(item?.quantity ?? 0),
        },
      };
    });
  }, [overview, categoryTurnover]);
  const stockCoverage = useMemo(() => overview ? toStockCoverageChartData(overview.stockCoverage ?? []) : [], [overview]);
  const lowRotation = useMemo(() => overview ? toLowRotationChartData(overview.stockCoverage ?? []) : [], [overview]);
  const salesByHour = useMemo(() => toSalesByHourHeatmapData(overview?.salesByHour ?? []), [overview]);
  const purchasePerformance = overview?.purchasePerformance ?? EMPTY_PURCHASE_PERFORMANCE;
  const hasHourlySales = salesByHour.some((item) => item.total > 0 || item.salesCount > 0);
  const sortedCritical = useMemo(() => [...critical].sort((a, b) => {
    const severity = Number(a.status === 'agotado') - Number(b.status === 'agotado');
    return severity || a.quantity - b.quantity || a.product.name.localeCompare(b.product.name, 'es');
  }), [critical]);
  const visibleCritical = showAllCritical ? sortedCritical : sortedCritical.slice(0, 8);
  const criticalCountLabel = sortedCritical.length === 1 ? 'producto crítico' : 'productos críticos';
  const activeFilterCount = Number(Boolean(branchId)) + Number(Boolean(categoryId)) + Number(Boolean(dateFrom || dateTo));
  const trendFormatter = (value: number) => formatTrendValue(seriesMetric, value);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard operativo"
        description="Una lectura rápida del desempeño, las tendencias y el inventario que necesita atención."
        actions={
          <Link href="/chatbot" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-ai px-4 text-sm font-semibold text-white transition-colors hover:bg-ai-hover">
            <Icon name="sparkles" size={17} />
            Preguntar a IA
          </Link>
        }
      />

      <details className="group rounded-2xl border border-slate-200 bg-surface">
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-5 py-3 [&::-webkit-details-marker]:hidden sm:px-6">
          <span className="flex min-w-0 flex-wrap items-center gap-2 text-sm font-semibold text-text">
            <Icon name="filter" size={17} className="text-primary" />
            <span>Filtros</span>
            <span className="font-normal text-text-muted">{period.currentLabel}</span>
            {activeFilterCount > 0 ? <span className="rounded-full bg-primary-soft px-2 py-0.5 text-xs tabular-nums text-primary-text">{activeFilterCount} {activeFilterCount === 1 ? 'filtro activo' : 'filtros activos'}</span> : null}
          </span>
          <Icon name="chevron-right" size={18} className="shrink-0 text-text-muted transition-transform group-open:rotate-90 motion-reduce:transition-none" />
        </summary>
        <div id="dashboard-filters" className="border-t border-slate-200 p-5 sm:p-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_1.2fr_1.2fr_auto] xl:items-end">
            <div>
              <label htmlFor="dashboard-from" className="text-sm font-medium text-text">Desde</label>
              <input id="dashboard-from" name="dateFrom" type="date" autoComplete="off" max={dateTo || undefined} value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} className={CONTROL_CLASS} />
            </div>
            <div>
              <label htmlFor="dashboard-to" className="text-sm font-medium text-text">Hasta</label>
              <input id="dashboard-to" name="dateTo" type="date" autoComplete="off" min={dateFrom || undefined} value={dateTo} onChange={(event) => setDateTo(event.target.value)} className={CONTROL_CLASS} />
            </div>
            <div>
              <label htmlFor="dashboard-branch" className="text-sm font-medium text-text">Sucursal</label>
              <select id="dashboard-branch" name="branchId" autoComplete="off" value={branchId ?? ''} disabled={user?.role === 'MANAGER'} onChange={(event) => setBranchId(event.target.value ? Number(event.target.value) : undefined)} className={`${CONTROL_CLASS} disabled:bg-slate-100`}>
                <option value="">Todas</option>
                {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="dashboard-category" className="text-sm font-medium text-text">Categoría</label>
              <select id="dashboard-category" name="categoryId" autoComplete="off" value={categoryId ?? ''} onChange={(event) => setCategoryId(event.target.value ? Number(event.target.value) : undefined)} className={CONTROL_CLASS}>
                <option value="">Todas</option>
                {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
            </div>
            <button type="button" onClick={() => void loadKpis()} disabled={kpiLoading} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-primary-hover disabled:bg-slate-300">
              <Icon name="refresh" size={17} />
              Actualizar
            </button>
          </div>
        </div>
      </details>

      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(300px,1fr)]">
        <ChartCard
          title="Tendencia de ventas"
          description="Evolución de la métrica seleccionada, con escala desde cero."
          period={period.currentLabel}
          source="API de KPIs"
          loading={seriesLoading}
          error={seriesError}
          emptyMessage={!seriesLoading && !seriesError && series.length === 0 ? 'Sin datos en el periodo' : null}
          onRetry={() => setSeriesReload((value) => value + 1)}
          tableRows={series.map((point) => ({ label: formatChartPeriod(point.period, 'long'), value: trendFormatter(point.value) }))}
          exportName="tendencia-ventas"
          action={
            <div className="grid grid-cols-2 gap-2 sm:flex">
              <div>
                <label htmlFor="dashboard-metric" className="sr-only">Métrica</label>
                <select id="dashboard-metric" name="metric" autoComplete="off" value={seriesMetric} onChange={(event) => setSeriesMetric(event.target.value)} className={`${CONTROL_CLASS} mt-0 min-w-36`}>
                  {Object.entries(METRIC_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="dashboard-granularity" className="sr-only">Agrupación</label>
                <select id="dashboard-granularity" name="granularity" autoComplete="off" value={granularity} onChange={(event) => setGranularity(event.target.value as 'day' | 'week' | 'month')} className={`${CONTROL_CLASS} mt-0`}>
                  <option value="day">Día</option>
                  <option value="week">Semana</option>
                  <option value="month">Mes</option>
                </select>
              </div>
            </div>
          }
        >
          <TrendChart points={series} label={METRIC_LABELS[seriesMetric]} tone={METRIC_TONES[seriesMetric] ?? 'primary'} valueFormatter={trendFormatter} />
        </ChartCard>

        <ChartCard
          title="Salud de inventario"
          description="Distribución del stock actual por estado."
          period={period.currentLabel}
          source="API de reportes"
          loading={overviewLoading}
          error={overviewError}
          emptyMessage={!overviewLoading && inventoryTotal === 0 ? 'Sin datos de inventario' : null}
          onRetry={() => setOverviewReload((value) => value + 1)}
          tableRows={[
            { label: 'Normal', value: number(inventoryHealth.normal) },
            { label: 'Stock bajo', value: number(inventoryHealth.bajo) },
            { label: 'Agotado', value: number(inventoryHealth.agotado) },
          ]}
          exportName="salud-inventario"
        >
          <StackedInventoryBar {...inventoryHealth} label="Salud de inventario" />
        </ChartCard>
      </div>

      <section aria-labelledby="kpi-section-title">
        <div className="mb-4">
          <h2 id="kpi-section-title" className="text-lg font-semibold tracking-tight text-text">Indicadores clave</h2>
          <p className="mt-1 text-sm text-text-muted">Resultados de {period.currentLabel}, comparados con {period.previousLabel}.</p>
        </div>
        {kpiLoading ? <KpiSkeletons /> : null}
        {!kpiLoading && kpiError ? <ErrorState message={kpiError} onRetry={() => void loadKpis()} /> : null}
        {!kpiLoading && !kpiError && kpis.length === 0 ? (
          <EmptyState title="Sin indicadores" description="No hay KPI disponibles para los filtros seleccionados." />
        ) : null}
        {!kpiLoading && !kpiError && kpis.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {kpis.map((kpi) => {
              const metric = KPI_META[kpi.code]?.metric;
              return (
                <KpiCard
                  key={kpi.id}
                  kpi={kpi}
                  previousKpi={previousByCode.get(kpi.code)}
                  previousPeriodLabel={period.previousLabel}
                  sparklinePoints={metric ? sparklines[metric] : undefined}
                />
              );
            })}
          </div>
        ) : null}
      </section>

      <section aria-labelledby="charts-title" className="space-y-4">
        <div>
          <h2 id="charts-title" className="text-lg font-semibold tracking-tight text-text">Panorama operativo</h2>
          <p className="mt-1 text-sm text-text-muted">Ventas, inventario y pedidos con los filtros actuales.</p>
        </div>
        <div className="grid min-w-0 gap-4 lg:grid-cols-2">
          <ChartCard
            title="Ventas por sucursal"
            description="Ingresos por sucursal en el periodo."
            period={period.currentLabel}
            source="API de reportes"
            loading={overviewLoading}
            error={overviewError}
            emptyMessage={!overviewLoading && branchData.length === 0 ? 'Sin ventas por sucursal' : null}
            onRetry={() => setOverviewReload((value) => value + 1)}
            tableRows={branchData.map((row) => ({ label: row.label, value: currency(row.value) }))}
            exportName="ventas-por-sucursal"
          >
            <HorizontalBarChart data={branchData} color="#2563EB" valueFormatter={currency} label="Ventas por sucursal" />
          </ChartCard>
          <ChartCard
            title="Top productos por ingresos"
            description="Los productos con mayor ingreso en el periodo."
            period={period.currentLabel}
            source="API de reportes"
            loading={overviewLoading}
            error={overviewError}
            emptyMessage={!overviewLoading && topProductData.length === 0 ? 'Sin productos con ventas' : null}
            onRetry={() => setOverviewReload((value) => value + 1)}
            tableRows={topProductData.map((row) => ({ label: row.label, value: currency(row.value) }))}
            exportName="top-productos"
          >
            <HorizontalBarChart data={topProductData} color="#059669" valueFormatter={currency} label="Top productos por ingresos" />
          </ChartCard>
          <ChartCard
            title="Estado de pedidos"
            description="Pedidos de compra por estado."
            period={period.currentLabel}
            source="API de reportes"
            loading={overviewLoading}
            error={overviewError}
            emptyMessage={!overviewLoading && orderData.length === 0 ? 'Sin pedidos en el periodo' : null}
            tableRows={orderData.map((row) => ({ label: row.label, value: number(row.value) }))}
            exportName="estado-pedidos"
          >
            <VerticalBarChart data={orderData} label="Estado de pedidos" />
          </ChartCard>
          <ChartCard
            title="Resumen de compras"
            description="Puntualidad de recepciones y tiempo promedio de abastecimiento."
            period={period.currentLabel}
            source="API de reportes"
            loading={overviewLoading}
            error={overviewError}
            emptyMessage={!overviewLoading && purchasePerformance.total === 0 ? 'Sin pedidos de compra' : null}
            onRetry={() => setOverviewReload((value) => value + 1)}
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
        </div>

        <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(320px,0.75fr)]">
          <ChartCard
            title="Categorías: ingresos y margen"
            description="Cuadrantes relativos a las medianas del periodo; cada burbuja representa una categoría."
            period={period.currentLabel}
            source="API de reportes"
            loading={overviewLoading}
            error={overviewError}
            emptyMessage={!overviewLoading && categoryPerformance.length === 0 ? 'Sin ventas por categoría' : null}
            onRetry={() => setOverviewReload((value) => value + 1)}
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
            exportName="categorias-ingresos-margen"
          >
            <CategoryQuadrantChart data={overview?.categoryPerformance ?? []} />
          </ChartCard>
          <ChartCard
            title="Cobertura de stock"
            description="Días de cobertura de los productos con mayor riesgo; la tabla incluye hasta 20 registros."
            period={period.currentLabel}
            source="API de reportes"
            loading={overviewLoading}
            error={overviewError}
            emptyMessage={!overviewLoading && stockCoverage.length === 0 ? 'Sin cobertura de stock' : null}
            onRetry={() => setOverviewReload((value) => value + 1)}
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
            <StockCoverageChart data={stockCoverage.slice(0, 20)} />
          </ChartCard>
        </div>

        <ChartCard
          title="Rotación de inventario por categoría"
          description="Veces que cada categoría vendió su inventario en el periodo (costo de lo vendido / costo del inventario actual)."
          period={period.currentLabel}
          source="API de reportes"
          loading={overviewLoading}
          error={overviewError}
          emptyMessage={!overviewLoading && categoryTurnover.length === 0 ? 'Sin rotación por categoría' : null}
          onRetry={() => setOverviewReload((value) => value + 1)}
          tableRows={categoryTurnoverRows}
          exportName="rotacion-por-categoria"
        >
          <HorizontalBarChart data={categoryTurnover} color="#4F46E5" valueFormatter={turnover} label="Rotación de inventario por categoría" />
        </ChartCard>

        <ChartCard
          title="Baja rotación: productos sin movimiento"
          description="Productos con menos de 10 unidades vendidas en 30 días y stock disponible. El valor muestra las unidades estimadas vendidas en 30 días (venta diaria × 30)."
          period={period.currentLabel}
          source="API de reportes"
          loading={overviewLoading}
          error={overviewError}
          emptyMessage={!overviewLoading && lowRotation.length === 0 ? 'Sin productos en baja rotación' : null}
          onRetry={() => setOverviewReload((value) => value + 1)}
          tableRows={lowRotation.map((row) => ({
            label: row.label,
            value: `${number(row.value)} uds`,
            details: {
              Sucursal: row.branchName,
              Cantidad: number(row.quantity),
              'Venta diaria': number(row.averageDailySales),
              Riesgo: row.riskLabel,
            },
          }))}
          exportName="baja-rotacion"
        >
          <HorizontalBarChart data={lowRotation} color="#D97706" valueFormatter={(value) => `${number(value)} uds`} label="Baja rotación: productos sin movimiento" />
        </ChartCard>

        <ChartCard
          title="Ventas por hora"
          description="Distribución de las ventas en las 24 horas UTC del periodo."
          period={period.currentLabel}
          source="API de reportes"
          loading={overviewLoading}
          error={overviewError}
          emptyMessage={!overviewLoading && !hasHourlySales ? 'Sin ventas en el periodo' : null}
          onRetry={() => setOverviewReload((value) => value + 1)}
          tableRows={salesByHour.map((row) => ({
            label: `${String(row.hour).padStart(2, '0')}:00`,
            value: currency(row.total),
            details: { Ventas: number(row.salesCount) },
          }))}
        >
          <SalesByHourHeatmap data={salesByHour} />
        </ChartCard>
      </section>

      <SectionCard
        title="Inventario crítico"
        description="Productos que requieren reposición o una revisión de stock."
        action={
          <Link href="/inventario" className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-primary hover:bg-primary-soft">
            Ver inventario
          </Link>
        }
        contentClassName="p-0 sm:p-0"
      >
        {criticalLoading ? (
          <div className="space-y-3 p-5 sm:p-6" role="status" aria-label="Cargando inventario crítico">
            {[0, 1, 2].map((item) => <div key={item} className="h-12 animate-pulse rounded-xl bg-slate-100 motion-reduce:animate-none" />)}
          </div>
        ) : null}
        {!criticalLoading && criticalError ? <div className="p-5 sm:p-6"><ErrorState message={criticalError} onRetry={() => setCriticalReload((value) => value + 1)} /></div> : null}
        {!criticalLoading && !criticalError && sortedCritical.length === 0 ? (
          <div className="p-5 sm:p-6"><EmptyState title="Sin inventario crítico" description="No hay productos con stock bajo o agotado para estos filtros." icon={<Icon name="check-circle" size={21} className="text-success" />} /></div>
        ) : null}
        {!criticalLoading && !criticalError && sortedCritical.length > 0 ? (
          <div id="critical-inventory-items">
            <ul className="divide-y divide-slate-200 md:hidden">
              {visibleCritical.map((item) => (
                <li key={item.id} className="space-y-3 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <p className="min-w-0 font-medium text-text [overflow-wrap:anywhere]">{item.product.name}</p>
                    <StatusBadge tone={item.status === 'agotado' ? 'danger' : 'warning'}>
                      {item.status === 'agotado' ? 'Agotado' : 'Stock bajo'}
                    </StatusBadge>
                  </div>
                  <p className="break-all font-mono text-xs text-text-muted">{item.product.sku}</p>
                  <p className="text-sm text-text-muted [overflow-wrap:anywhere]">{item.branch.name}</p>
                  <dl className="grid grid-cols-2 gap-3 text-sm">
                    <div><dt className="text-text-muted">Cantidad</dt><dd className="font-semibold tabular-nums text-text">{item.quantity}</dd></div>
                    <div><dt className="text-text-muted">Mínimo</dt><dd className="tabular-nums text-text-muted">{item.minStock}</dd></div>
                  </dl>
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[680px] border-collapse text-sm">
                <caption className="sr-only">Productos con stock bajo o agotado</caption>
                <thead className="bg-surface-muted text-left text-xs font-medium text-text-muted">
                  <tr>
                    <th scope="col" className="px-5 py-3 sm:px-6">Producto</th>
                    <th scope="col" className="px-4 py-3">SKU</th>
                    <th scope="col" className="px-4 py-3">Sucursal</th>
                    <th scope="col" className="px-4 py-3 text-right">Cantidad</th>
                    <th scope="col" className="px-4 py-3 text-right">Mínimo</th>
                    <th scope="col" className="px-5 py-3 sm:px-6">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {visibleCritical.map((item) => (
                    <tr key={item.id} className="transition-colors hover:bg-surface-muted">
                      <td className="max-w-72 break-words px-5 py-3.5 font-medium text-text sm:px-6 [overflow-wrap:anywhere]">{item.product.name}</td>
                      <td className="break-all px-4 py-3.5 font-mono text-xs text-text-muted" title={item.product.sku}>{item.product.sku}</td>
                      <td className="max-w-48 break-words px-4 py-3.5 text-text-muted [overflow-wrap:anywhere]">{item.branch.name}</td>
                      <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-text">{item.quantity}</td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-text-muted">{item.minStock}</td>
                      <td className="px-5 py-3.5 sm:px-6">
                        <StatusBadge tone={item.status === 'agotado' ? 'danger' : 'warning'}>
                          {item.status === 'agotado' ? 'Agotado' : 'Stock bajo'}
                        </StatusBadge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-col gap-3 border-t border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <p className="text-xs tabular-nums text-text-muted">
                Mostrando {visibleCritical.length} de {sortedCritical.length} {criticalCountLabel}{criticalHasMore ? ' cargados' : ''}
              </p>
              {sortedCritical.length > 8 ? (
                <button
                  type="button"
                  aria-expanded={showAllCritical}
                  aria-controls="critical-inventory-items"
                  onClick={() => setShowAllCritical((value) => !value)}
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-surface px-4 text-sm font-medium text-text transition-colors hover:bg-surface-muted"
                >
                  {showAllCritical ? 'Mostrar menos' : `Ver todos (${sortedCritical.length})`}
                </button>
              ) : null}
            </div>
            {criticalHasMore ? <p className="px-5 pb-4 text-xs text-text-muted sm:px-6">Se alcanzó el límite de carga. Ajustá los filtros o consultá el inventario completo.</p> : null}
          </div>
        ) : null}
      </SectionCard>
    </div>
  );
}
