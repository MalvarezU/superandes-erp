'use client';

import { useMemo, useState } from 'react';
import { StatusBadge } from '@/components/ui/Badge';
import { type StockCoverageChartDatum } from '@/lib/utils/charts';

interface Props {
  data: StockCoverageChartDatum[];
  label?: string;
}

const RISK_META: Record<string, { label: string; tone: 'danger' | 'warning' | 'success' }> = {
  critical: { label: 'Crítico', tone: 'danger' },
  low: { label: 'Bajo', tone: 'warning' },
  healthy: { label: 'Saludable', tone: 'success' },
};

const FILTERS = [
  { key: 'all', label: 'Todos' },
  { key: 'critical', label: 'Crítico' },
  { key: 'low', label: 'Bajo' },
  { key: 'healthy', label: 'Saludable' },
] as const;

function number(value: number): string {
  return value.toLocaleString('es-CO', { maximumFractionDigits: 2 });
}

function coverageWidth(value: number | null): number {
  if (value === null || !Number.isFinite(value) || value < 0) return 0;
  return Math.min(100, (value / 60) * 100);
}

export default function StockCoverageChart({
  data,
  label = 'Cobertura de stock',
}: Props) {
  const [filter, setFilter] = useState<'all' | 'critical' | 'low' | 'healthy'>('all');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'risk' | 'coverage' | 'name'>('risk');
  const [expanded, setExpanded] = useState(false);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const riskOrder = { critical: 0, low: 1, healthy: 2 } as const;
    const normalizedQuery = query.trim().toLocaleLowerCase('es');
    return data
      .filter((item) => filter === 'all' || item.risk === filter)
      .filter((item) => {
        if (!normalizedQuery) return true;
        return `${item.name} ${item.sku} ${item.branchName}`.toLocaleLowerCase('es').includes(normalizedQuery);
      })
      .sort((a, b) => {
        if (sortBy === 'name') return a.name.localeCompare(b.name, 'es');
        if (sortBy === 'coverage') {
          const aDays = a.daysOfCover ?? Number.POSITIVE_INFINITY;
          const bDays = b.daysOfCover ?? Number.POSITIVE_INFINITY;
          return aDays - bDays;
        }
        return riskOrder[a.risk] - riskOrder[b.risk] || (a.daysOfCover ?? 999) - (b.daysOfCover ?? 999);
      });
  }, [data, filter, query, sortBy]);

  const visible = expanded ? filtered : filtered.slice(0, 6);
  const selected = data.find((item) => `${item.productId}:${item.branchId}` === selectedKey) ?? filtered[0] ?? data[0];

  if (data.length === 0) {
    return <p className="text-sm text-text-muted">Sin datos para mostrar.</p>;
  }

  return (
    <div data-chart-visual className="min-w-0 space-y-4" aria-label={label}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Buscar producto, SKU o sucursal"
          aria-label="Buscar cobertura de stock"
          className="min-h-10 min-w-0 flex-1 rounded-xl border border-slate-300 bg-surface px-3 text-sm text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
        />
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={sortBy}
            onChange={(event) => setSortBy(event.target.value as 'risk' | 'coverage' | 'name')}
            aria-label="Ordenar cobertura"
            className="min-h-10 rounded-xl border border-slate-300 bg-surface px-3 text-sm text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
          >
            <option value="risk">Riesgo</option>
            <option value="coverage">Cobertura</option>
            <option value="name">Nombre</option>
          </select>
          {FILTERS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setFilter(item.key)}
              aria-pressed={filter === item.key}
              className={`min-h-9 rounded-lg px-3 text-sm font-medium transition-colors ${filter === item.key ? 'bg-primary text-white' : 'bg-surface-muted text-text hover:bg-slate-200'}`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div role="list" aria-label={label} className="space-y-2">
        {visible.map((item) => {
          const risk = RISK_META[item.risk];
          const key = `${item.productId}:${item.branchId}`;
          const isSelected = selectedKey === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setSelectedKey(key)}
              aria-pressed={isSelected}
              className={`block w-full rounded-xl border px-3 py-3 text-left transition-colors ${isSelected ? 'border-primary bg-primary-soft' : 'border-slate-200 hover:bg-surface-muted'}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-text [overflow-wrap:anywhere]">{item.name}</p>
                  <p className="mt-0.5 text-[12px] text-text-muted [overflow-wrap:anywhere]">{item.branchName} · {item.sku}</p>
                </div>
                <StatusBadge tone={risk.tone}>{risk.label}</StatusBadge>
              </div>
              <div className="mt-3 flex items-center gap-3">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                  <div className="h-full rounded-full" style={{ width: `${coverageWidth(item.daysOfCover)}%`, backgroundColor: item.color }} />
                </div>
                <span className="shrink-0 text-sm font-semibold tabular-nums text-text">{item.coverageLabel}</span>
              </div>
              <dl className="mt-2 grid grid-cols-4 gap-2 text-[12px] text-text-muted">
                <div><dt>Stock</dt><dd className="font-medium tabular-nums text-text">{number(item.quantity)}</dd></div>
                <div><dt>Mínimo</dt><dd className="font-medium tabular-nums text-text">{number(item.minStock)}</dd></div>
                <div><dt>Venta/día</dt><dd className="font-medium tabular-nums text-text">{number(item.averageDailySales)}</dd></div>
                <div><dt>Riesgo</dt><dd className="font-medium text-text">{risk.label}</dd></div>
              </dl>
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? <p className="text-sm text-text-muted">Sin resultados para los filtros.</p> : null}

      {filtered.length > 6 ? (
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-surface px-4 text-sm font-medium text-text transition-colors hover:bg-surface-muted"
        >
          {expanded ? 'Mostrar menos' : `Ver los ${filtered.length > 20 ? 20 : filtered.length}`}
        </button>
      ) : null}

      {selected ? (
        <div role="status" aria-live="polite" className="rounded-xl bg-surface-muted p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-semibold text-text [overflow-wrap:anywhere]">{selected.name}</p>
              <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-text-muted [overflow-wrap:anywhere]">
                <span className="font-mono">{selected.sku}</span>
                <span>{selected.branchName}</span>
              </p>
            </div>
            <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${selected.risk === 'critical' ? 'bg-danger-soft text-danger-text' : selected.risk === 'low' ? 'bg-warning-soft text-warning-text' : 'bg-success-soft text-success-text'}`}>
              {RISK_META[selected.risk].label}
            </span>
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div><dt className="text-text-muted">Cobertura</dt><dd className="font-semibold tabular-nums text-text">{selected.coverageLabel}</dd></div>
            <div><dt className="text-text-muted">Stock</dt><dd className="font-semibold tabular-nums text-text">{number(selected.quantity)}</dd></div>
            <div><dt className="text-text-muted">Mínimo</dt><dd className="tabular-nums text-text">{number(selected.minStock)}</dd></div>
            <div><dt className="text-text-muted">Venta diaria</dt><dd className="tabular-nums text-text">{number(selected.averageDailySales)}</dd></div>
          </dl>
        </div>
      ) : null}
    </div>
  );
}
