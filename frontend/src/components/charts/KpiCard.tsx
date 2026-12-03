'use client';

import dynamic from 'next/dynamic';
import { useId } from 'react';
import type { KpiResult, KpiSeriesPoint } from '@/lib/types/api';
import { calculateKpiDelta, formatKpiDelta } from '@/lib/utils/kpis';
import { Icon, type IconName } from '@/components/ui/Icon';
const Sparkline = dynamic(() => import('./Sparkline'), {
  ssr: false,
  loading: () => <div className="mt-2 h-11 w-full animate-pulse rounded bg-surface-muted motion-reduce:animate-none" />,
});

const KPI_META: Record<string, {
  label: string;
  icon: IconName;
  tone: 'primary' | 'ai' | 'success' | 'warning' | 'danger';
  metric?: string;
  lowerIsBetter?: boolean;
}> = {
  'KPI-1': { label: 'Ventas totales', icon: 'wallet', tone: 'primary', metric: 'totalSales' },
  'KPI-2': { label: 'Ticket promedio', icon: 'trending-up', tone: 'primary', metric: 'averageTicket' },
  'KPI-3': { label: 'Margen bruto', icon: 'target', tone: 'success', metric: 'grossMarginPercent' },
  'KPI-4': { label: 'Nivel de agotamiento', icon: 'package-x', tone: 'danger', lowerIsBetter: true },
  'KPI-5': { label: 'Productos baja rotación', icon: 'clock', tone: 'warning', lowerIsBetter: true },
  'KPI-6': { label: 'Cumplimiento de pedidos', icon: 'check-circle', tone: 'success' },
  'KPI-7': { label: 'Clientes recurrentes', icon: 'repeat', tone: 'ai', metric: 'recurrentCustomers' },
  'KPI-8': { label: 'Rotación de inventario', icon: 'activity', tone: 'ai', metric: 'inventoryTurnover' },
};

const TONE_CLASS = {
  primary: 'bg-primary-soft text-primary',
  ai: 'bg-ai-soft text-ai',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning-text',
  danger: 'bg-danger-soft text-danger-text',
};

const STROKE_COLORS = {
  primary: '#2563EB',
  ai: '#4F46E5',
  success: '#059669',
  warning: '#D97706',
  danger: '#DC2626',
};

function isPercentKpi(code: string): boolean {
  return code === 'KPI-3' || code === 'KPI-4' || code === 'KPI-6';
}

function number(value: number): string {
  return value.toLocaleString('es-CO', { maximumFractionDigits: 2 });
}

function formatKpiValue(code: string, value: number): string {
  if (code === 'KPI-8') {
    return `${value.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}x`;
  }
  if (code === 'KPI-7') {
    return Math.round(value).toLocaleString('es-CO', { maximumFractionDigits: 0 });
  }
  return `${number(value)}${isPercentKpi(code) ? '%' : ''}`;
}

interface Props {
  kpi: KpiResult;
  previousKpi?: KpiResult;
  previousPeriodLabel: string;
  sparklinePoints?: KpiSeriesPoint[];
}

export function KpiCard({ kpi, previousKpi, previousPeriodLabel, sparklinePoints }: Props) {
  const meta = KPI_META[kpi.code] ?? { label: kpi.title, icon: 'chart' as const, tone: 'primary' as const };
  const label = meta.label || kpi.title;
  const percent = isPercentKpi(kpi.code);
  const delta = calculateKpiDelta(kpi, previousKpi, percent ? 'points' : 'percent');
  const tooltipId = useId();
  const favorable = delta.direction === 'increase' ? !meta.lowerIsBetter : delta.direction === 'decrease' ? Boolean(meta.lowerIsBetter) : false;
  const deltaTone = delta.direction === 'unavailable' || delta.direction === 'unchanged'
    ? 'bg-surface-muted text-text-muted'
    : favorable ? 'bg-success-soft text-success-text' : 'bg-danger-soft text-danger-text';
  const tooltip = delta.direction === 'unavailable'
    ? kpi.sinDatos
      ? 'No hay datos suficientes en el periodo actual ni en el anterior.'
      : `No hay datos suficientes en el periodo anterior (${previousPeriodLabel}).`
    : `Comparado con ${previousPeriodLabel}: ${formatKpiValue(kpi.code, previousKpi?.value ?? 0)} a ${formatKpiValue(kpi.code, kpi.value)}.`;

  return (
    <article className="min-w-0 rounded-2xl border border-slate-200 bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="min-w-0 text-[13px] font-medium leading-5 text-text-muted [overflow-wrap:anywhere]">{label}</h3>
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${TONE_CLASS[meta.tone]}`}>
          <Icon name={meta.icon} size={17} />
        </span>
      </div>
      <p className="mt-2 break-words text-2xl font-semibold tracking-tight tabular-nums text-text">
        {kpi.sinDatos ? '—' : formatKpiValue(kpi.code, kpi.value)}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="group relative inline-flex">
          <span
            tabIndex={0}
            aria-describedby={tooltipId}
            className={`inline-flex min-h-7 items-center rounded-lg px-2 text-[12px] font-semibold tabular-nums ${deltaTone}`}
          >
            {formatKpiDelta(delta)}
          </span>
          <span
            id={tooltipId}
            role="tooltip"
            className="pointer-events-none absolute bottom-full left-0 z-20 mb-2 hidden w-64 rounded-lg bg-text px-3 py-2 text-xs font-normal leading-5 text-white shadow-lg group-hover:block group-focus-within:block"
          >
            {tooltip}
          </span>
        </span>
        <span className="text-[12px] text-text-muted">vs. {previousPeriodLabel}</span>
      </div>
      <p className="mt-1 text-[12px] tabular-nums text-text-muted">
        Periodo anterior: {kpi.sinDatos || !previousKpi || previousKpi.sinDatos ? '—' : formatKpiValue(kpi.code, previousKpi.value)}
      </p>
      {!kpi.sinDatos && sparklinePoints && sparklinePoints.length > 1 ? (
        <Sparkline
          points={sparklinePoints}
          color={STROKE_COLORS[meta.tone]}
          label={label}
          valueFormatter={(value) => formatKpiValue(kpi.code, value)}
        />
      ) : null}
      <time dateTime={kpi.generatedAt} className="mt-1 block text-xs text-text-muted">
        Actualizado {new Date(kpi.generatedAt).toLocaleDateString('es-CO')}
      </time>
    </article>
  );
}

export { KPI_META };
