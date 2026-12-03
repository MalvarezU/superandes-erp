import type {
  ReportsOverviewBranchPerformance,
  ReportsOverviewCategoryPerformance,
  ReportsOverviewSalesByHour,
  ReportsOverviewStockCoverage,
} from '@/lib/types/api';

export interface ChartDatum {
  label: string;
  value: number;
  color?: string;
}

export interface InventoryHealthDatum {
  normal: number;
  bajo: number;
  agotado: number;
}

const ORDER_STATUS_META: Record<string, { label: string; color: string; order: number }> = {
  PENDING: { label: 'Pendiente', color: '#D97706', order: 0 },
  APPROVED: { label: 'Aprobado', color: '#2563EB', order: 1 },
  PARTIAL: { label: 'Parcial', color: '#2563EB', order: 2 },
  RECEIVED: { label: 'Recibido', color: '#059669', order: 3 },
  CANCELLED: { label: 'Cancelado', color: '#DC2626', order: 4 },
};

export function toBranchChartData(
  items: Array<{ branchName: string; total: number }>,
): ChartDatum[] {
  return items
    .map((item) => ({ label: item.branchName, value: item.total }))
    .sort((a, b) => b.value - a.value);
}

export function toCategoryChartData(
  items: Array<{ categoryName: string; total: number }>,
): ChartDatum[] {
  return items
    .map((item) => ({ label: item.categoryName, value: item.total }))
    .sort((a, b) => b.value - a.value);
}

export function toTopProductsChartData(
  items: Array<{ name: string; revenue: number }>,
): ChartDatum[] {
  return items
    .map((item) => ({ label: item.name, value: item.revenue }))
    .sort((a, b) => b.value - a.value);
}

export function toOrdersStatusChartData(
  items: Array<{ status: string; count: number }>,
): ChartDatum[] {
  return items
    .map((item) => {
      const meta = ORDER_STATUS_META[item.status];
      return {
        label: meta?.label ?? item.status,
        value: item.count,
        color: meta?.color ?? '#2563EB',
        order: meta?.order ?? ORDER_STATUS_META.PENDING.order + 1,
      };
    })
    .sort((a, b) => b.value - a.value || a.order - b.order)
    .map(({ label, value, color }) => ({ label, value, color }));
}

export function toInventoryHealthData(
  items: Array<{ status: 'normal' | 'bajo' | 'agotado' | string; count: number }>,
): InventoryHealthDatum {
  const result: InventoryHealthDatum = { normal: 0, bajo: 0, agotado: 0 };
  for (const item of items) {
    if (item.status === 'normal') result.normal += item.count;
    else if (item.status === 'bajo') result.bajo += item.count;
    else if (item.status === 'agotado') result.agotado += item.count;
  }
  return result;
}

export type CategoryQuadrant = 'leader' | 'improve-margin' | 'opportunity' | 'review';

export interface CategoryPerformanceThresholds {
  revenue: number;
  marginPercent: number;
}

export interface CategoryPerformanceChartDatum extends ReportsOverviewCategoryPerformance {
  label: string;
  quadrant: CategoryQuadrant;
}

export interface BranchPerformanceChartDatum extends Omit<ReportsOverviewBranchPerformance, 'branchName'> {
  label: string;
}

export interface StockCoverageChartDatum extends ReportsOverviewStockCoverage {
  label: string;
  barValue: number;
  coverageLabel: string;
  riskLabel: string;
  color: string;
}

export const CATEGORY_QUADRANT_LABELS: Record<CategoryQuadrant, string> = {
  leader: 'Líder',
  'improve-margin': 'Mejorar margen',
  opportunity: 'Oportunidad',
  review: 'Revisar',
};

const STOCK_RISK_META: Record<ReportsOverviewStockCoverage['risk'], { label: string; color: string; order: number }> = {
  critical: { label: 'Crítico', color: '#DC2626', order: 0 },
  low: { label: 'Bajo', color: '#D97706', order: 1 },
  healthy: { label: 'Saludable', color: '#059669', order: 2 },
};

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
}

export function getCategoryPerformanceThresholds(
  items: ReportsOverviewCategoryPerformance[],
): CategoryPerformanceThresholds {
  return {
    revenue: median(items.map((item) => item.revenue)),
    marginPercent: median(items.map((item) => item.marginPercent)),
  };
}

export function classifyCategoryQuadrant(
  item: Pick<ReportsOverviewCategoryPerformance, 'revenue' | 'marginPercent'>,
  thresholds: CategoryPerformanceThresholds,
): CategoryQuadrant {
  const highRevenue = item.revenue >= thresholds.revenue;
  const highMargin = item.marginPercent >= thresholds.marginPercent;
  if (highRevenue && highMargin) return 'leader';
  if (highRevenue) return 'improve-margin';
  if (highMargin) return 'opportunity';
  return 'review';
}

export function toCategoryPerformanceChartData(
  items: ReportsOverviewCategoryPerformance[],
): CategoryPerformanceChartDatum[] {
  const thresholds = getCategoryPerformanceThresholds(items);
  return items
    .map((item) => ({
      ...item,
      label: item.categoryName,
      quadrant: classifyCategoryQuadrant(item, thresholds),
    }))
    .sort((a, b) => b.revenue - a.revenue || a.categoryId - b.categoryId);
}

export function toBranchPerformanceChartData(
  items: ReportsOverviewBranchPerformance[],
): BranchPerformanceChartDatum[] {
  return items
    .map(({ branchName, ...item }) => ({ ...item, label: branchName }))
    .sort((a, b) => b.revenue - a.revenue || a.branchId - b.branchId);
}

export function toCategoryTurnoverChartData(
  items: ReportsOverviewCategoryPerformance[],
): ChartDatum[] {
  return items
    .map((item) => ({
      label: item.categoryName,
      value: Number.isFinite(item.turnover) ? item.turnover : 0,
    }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, 'es'));
}

export function toStockCoverageChartData(
  items: ReportsOverviewStockCoverage[],
): StockCoverageChartDatum[] {
  return items
    .map((item) => {
      const risk = STOCK_RISK_META[item.risk];
      return {
        ...item,
        label: item.name,
        barValue: item.daysOfCover ?? 0,
        coverageLabel: formatDaysOfCover(item.daysOfCover),
        riskLabel: risk.label,
        color: risk.color,
      };
    })
    .sort((a, b) => {
      const riskDifference = STOCK_RISK_META[a.risk].order - STOCK_RISK_META[b.risk].order;
      const daysDifference = a.daysOfCover === null
        ? b.daysOfCover === null ? 0 : 1
        : b.daysOfCover === null ? -1 : a.daysOfCover - b.daysOfCover;
      return riskDifference || daysDifference || a.productId - b.productId || a.branchId - b.branchId;
    });
}

export interface LowRotationChartDatum extends ReportsOverviewStockCoverage {
  label: string;
  value: number;
  riskLabel: string;
}

/**
 * Umbral de baja rotación (KPI-5): menos de 10 unidades vendidas en 30 días
 * con stock disponible, es decir `averageDailySales < 10/30`.
 */
export const LOW_ROTATION_DAILY_THRESHOLD = 10 / 30;

export function toLowRotationChartData(
  items: ReportsOverviewStockCoverage[],
): LowRotationChartDatum[] {
  return items
    .filter(
      (item) =>
        item.quantity > 0 &&
        (item.averageDailySales < LOW_ROTATION_DAILY_THRESHOLD || item.daysOfCover === null),
    )
    .map((item) => ({
      ...item,
      label: `${item.name} · ${item.branchName}`,
      value: item.averageDailySales * 30,
      riskLabel: STOCK_RISK_META[item.risk].label,
    }))
    .sort(
      (a, b) =>
        a.value - b.value ||
        b.quantity - a.quantity ||
        a.productId - b.productId ||
        a.branchId - b.branchId,
    )
    .slice(0, 10);
}

export function toSalesByHourHeatmapData(
  items: ReportsOverviewSalesByHour[],
): ReportsOverviewSalesByHour[] {
  const byHour = new Map(items.map((item) => [item.hour, item]));
  return Array.from({ length: 24 }, (_, hour) => byHour.get(hour) ?? { hour, total: 0, salesCount: 0 });
}

export function formatPercent(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return `${value.toLocaleString('es-CO', { maximumFractionDigits: 2 })} %`;
}

export function formatDaysOfCover(value: number | null): string {
  if (value === null) return 'Sin ventas';
  if (!Number.isFinite(value) || value < 0) return '—';
  const formatted = value.toLocaleString('es-CO', { maximumFractionDigits: 1 });
  return `${formatted} ${value === 1 ? 'día' : 'días'}`;
}

export function formatHourLabel(hour: number): string {
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) return '—';
  return `${String(hour).padStart(2, '0')}:00`;
}

export function formatTrendValue(metric: string, value: number): string {
  if (metric === 'totalSales' || metric === 'averageTicket') {
    return `$${value.toLocaleString('es-CO', { maximumFractionDigits: 2 })}`;
  }
  if (metric === 'grossMarginPercent') {
    return `${value.toLocaleString('es-CO', { maximumFractionDigits: 2 })}%`;
  }
  if (metric === 'inventoryTurnover') {
    return `${value.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}x`;
  }
  if (metric === 'recurrentCustomers') {
    return Math.round(value).toLocaleString('es-CO', { maximumFractionDigits: 0 });
  }
  return value.toLocaleString('es-CO', { maximumFractionDigits: 2 });
}
export function getSalesHeatLevel(total: number, peakTotal: number): number {
  if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(peakTotal) || peakTotal <= 0) return 0;
  const ratio = total / peakTotal;
  if (ratio >= 0.8) return 4;
  if (ratio >= 0.5) return 3;
  if (ratio >= 0.25) return 2;
  return 1;
}

export function formatChartLabel(value: string, maxLength = 18): string {
  return value.length > maxLength ? `${value.slice(0, maxLength - 1)}…` : value;
}

export function formatChartPeriod(period: string, style: 'short' | 'long' = 'short'): string {
  const monthly = /^(\d{4})-(\d{2})$/.test(period);
  const daily = /^(\d{4})-(\d{2})-(\d{2})$/.test(period);
  if (!monthly && !daily) return period;

  const date = monthly
    ? new Date(Date.UTC(Number(period.slice(0, 4)), Number(period.slice(5, 7)) - 1, 1))
    : new Date(`${period}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return period;

  if (style === 'short') {
    const parts = new Intl.DateTimeFormat('es-CO', {
      ...(daily ? { day: 'numeric' as const } : {}),
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }).formatToParts(date);
    const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? '';
    const month = part('month').replace(/\./g, '');
    return daily ? `${part('day')} ${month}` : `${month} ${part('year')}`;
  }

  return new Intl.DateTimeFormat('es-CO', {
    ...(daily ? { day: 'numeric' as const } : {}),
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}
