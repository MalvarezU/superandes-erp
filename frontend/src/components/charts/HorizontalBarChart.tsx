'use client';

import { useState } from 'react';

export interface HorizontalBarDatum {
  label: string;
  value: number;
}

interface Props {
  data: HorizontalBarDatum[];
  color?: string;
  valueFormatter?: (value: number) => string;
  emptyMessage?: string;
  label?: string;
}

export default function HorizontalBarChart({
  data,
  color = '#2563EB',
  valueFormatter = (value) => value.toLocaleString('es-CO'),
  emptyMessage = 'Sin datos para mostrar.',
  label = 'Ranking',
}: Props) {
  const [expanded, setExpanded] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);

  if (!data || data.length === 0) {
    return <p className="text-sm text-text-muted">{emptyMessage}</p>;
  }

  const visible = expanded ? data : data.slice(0, 6);
  const maximum = Math.max(1, ...data.map((item) => Math.abs(item.value)));

  return (
    <div data-chart-visual className="min-w-0 space-y-2">
      <div role="list" aria-label={label} className="space-y-2">
        {visible.map((item) => {
          const width = maximum > 0 ? Math.min(100, Math.abs(item.value) / maximum * 100) : 0;
          const isSelected = selected === item.label;
          return (
            <button
              key={item.label}
              type="button"
              onClick={() => setSelected((current) => (current === item.label ? null : item.label))}
              aria-pressed={isSelected}
              className={`block w-full rounded-xl border px-3 py-2 text-left transition-colors ${isSelected ? 'border-primary bg-primary-soft' : 'border-transparent hover:bg-surface-muted'}`}
            >
              <div className="flex items-start justify-between gap-3">
                <span className="min-w-0 text-sm font-medium text-text [overflow-wrap:anywhere]">{item.label}</span>
                <span className="shrink-0 text-sm font-semibold tabular-nums text-text">{valueFormatter(item.value)}</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                <div className="h-full rounded-full" style={{ width: `${width}%`, backgroundColor: color }} />
              </div>
              {isSelected ? <p className="mt-2 text-xs text-primary-text">Seleccionado: {item.label}</p> : null}
            </button>
          );
        })}
      </div>
      {data.length > 6 ? (
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-surface px-4 text-sm font-medium text-text transition-colors hover:bg-surface-muted"
        >
          {expanded ? 'Mostrar menos' : `Ver todos (${data.length})`}
        </button>
      ) : null}
    </div>
  );
}
