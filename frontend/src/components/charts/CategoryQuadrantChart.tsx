'use client';

import { useMemo, useState } from 'react';
import type { ReportsOverviewCategoryPerformance } from '@/lib/types/api';
import {
  CATEGORY_QUADRANT_LABELS,
  formatPercent,
  getCategoryPerformanceThresholds,
  toCategoryPerformanceChartData,
} from '@/lib/utils/charts';

interface Props {
  data: ReportsOverviewCategoryPerformance[];
  label?: string;
}

function currency(value: number): string {
  return `$${value.toLocaleString('es-CO', { maximumFractionDigits: 2 })}`;
}

const QUADRANTS = [
  { key: 'leader', title: 'Líderes', description: 'Alto ingreso y alto margen' },
  { key: 'improve-margin', title: 'Mejorar margen', description: 'Alto ingreso, margen bajo' },
  { key: 'opportunity', title: 'Oportunidad', description: 'Bajo ingreso, alto margen' },
  { key: 'review', title: 'Revisar', description: 'Bajo ingreso y bajo margen' },
] as const;

export default function CategoryQuadrantChart({
  data,
  label = 'Categorías: ingresos y margen',
}: Props) {
  const points = useMemo(() => toCategoryPerformanceChartData(data), [data]);
  const thresholds = useMemo(() => getCategoryPerformanceThresholds(data), [data]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [sortBy, setSortBy] = useState<'revenue' | 'margin' | 'name'>('revenue');

  const selected = points.find((item) => item.categoryId === selectedId) ?? points[0];

  const mobileSorted = useMemo(() => {
    const copy = [...points];
    if (sortBy === 'name') return copy.sort((a, b) => a.label.localeCompare(b.label, 'es'));
    if (sortBy === 'margin') return copy.sort((a, b) => b.marginPercent - a.marginPercent);
    return copy.sort((a, b) => b.revenue - a.revenue);
  }, [points, sortBy]);

  if (data.length === 0) {
    return <p className="text-sm text-text-muted">Sin datos para mostrar.</p>;
  }

  return (
    <div data-chart-visual className="min-w-0 space-y-4" aria-label={label}>
      <div className="grid gap-3 sm:grid-cols-2">
        {QUADRANTS.map((quadrant) => {
          const items = points.filter((item) => item.quadrant === quadrant.key);
          return (
            <section key={quadrant.key} className="rounded-xl border border-slate-200 bg-surface-muted p-3">
              <div className="mb-2">
                <h3 className="text-sm font-semibold text-text">{quadrant.title}</h3>
                <p className="text-[12px] text-text-muted">{quadrant.description}</p>
              </div>
              <div className="space-y-2">
                {items.length === 0 ? <p className="text-[12px] text-text-muted">Sin categorías</p> : null}
                {items.map((item) => (
                  <button
                    key={item.categoryId}
                    type="button"
                    onClick={() => setSelectedId(item.categoryId)}
                    aria-pressed={selectedId === item.categoryId}
                    className={`block w-full rounded-lg border px-3 py-2 text-left transition-colors ${selectedId === item.categoryId ? 'border-primary bg-primary-soft' : 'border-transparent bg-surface hover:bg-slate-100'}`}
                  >
                    <p className="text-sm font-medium text-text [overflow-wrap:anywhere]">{item.label}</p>
                    <div className="mt-1 flex flex-wrap gap-x-3 text-[12px] tabular-nums text-text-muted">
                      <span>Ingresos: {currency(item.revenue)}</span>
                      <span>Margen: {formatPercent(item.marginPercent)}</span>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      <div className="sm:hidden">
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-sm font-medium text-text">Lista ordenable</p>
          <select
            value={sortBy}
            onChange={(event) => setSortBy(event.target.value as 'revenue' | 'margin' | 'name')}
            aria-label="Ordenar categorías"
            className="min-h-9 rounded-lg border border-slate-300 bg-surface px-2 text-sm text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
          >
            <option value="revenue">Ingresos</option>
            <option value="margin">Margen</option>
            <option value="name">Nombre</option>
          </select>
        </div>
        <div className="space-y-2">
          {mobileSorted.map((item) => (
            <button
              key={item.categoryId}
              type="button"
              onClick={() => setSelectedId(item.categoryId)}
              aria-pressed={selectedId === item.categoryId}
              className={`block w-full rounded-lg border px-3 py-2 text-left transition-colors ${selectedId === item.categoryId ? 'border-primary bg-primary-soft' : 'border-slate-200 bg-surface hover:bg-surface-muted'}`}
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-medium text-text [overflow-wrap:anywhere]">{item.label}</p>
                <span className="shrink-0 rounded-full bg-surface-muted px-2 py-0.5 text-[12px] text-text-muted">{CATEGORY_QUADRANT_LABELS[item.quadrant]}</span>
              </div>
              <div className="mt-1 flex flex-wrap gap-x-3 text-[12px] tabular-nums text-text-muted">
                <span>Ingresos: {currency(item.revenue)}</span>
                <span>Margen: {formatPercent(item.marginPercent)}</span>
              </div>
            </button>
          ))}
        </div>
      </div>

      {selected ? (
        <div role="status" aria-live="polite" className="rounded-xl bg-surface-muted p-4">
          <p className="font-semibold text-text [overflow-wrap:anywhere]">{selected.label}</p>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div><dt className="text-text-muted">Ingresos</dt><dd className="font-semibold tabular-nums text-text">{currency(selected.revenue)}</dd></div>
            <div><dt className="text-text-muted">Margen</dt><dd className="font-semibold tabular-nums text-text">{currency(selected.margin)}</dd></div>
            <div><dt className="text-text-muted">Margen %</dt><dd className="font-semibold tabular-nums text-text">{formatPercent(selected.marginPercent)}</dd></div>
            <div><dt className="text-text-muted">Unidades</dt><dd className="font-semibold tabular-nums text-text">{selected.quantity.toLocaleString('es-CO')}</dd></div>
            <div><dt className="text-text-muted">Cuadrante</dt><dd className="font-semibold text-text">{CATEGORY_QUADRANT_LABELS[selected.quadrant]}</dd></div>
          </dl>
          <p className="mt-2 text-[12px] text-text-muted">Medianas del periodo: ingresos {currency(thresholds.revenue)}, margen {formatPercent(thresholds.marginPercent)}.</p>
        </div>
      ) : null}
    </div>
  );
}
