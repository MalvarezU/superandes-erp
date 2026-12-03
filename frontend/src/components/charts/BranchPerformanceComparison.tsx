'use client';

import { useState } from 'react';
import { formatPercent, type BranchPerformanceChartDatum } from '@/lib/utils/charts';

interface Props {
  data: BranchPerformanceChartDatum[];
  currencyFormatter: (value: number) => string;
}

type SortKey = 'revenue' | 'marginPercent' | 'stockoutCount';

export function BranchPerformanceComparison({ data, currencyFormatter }: Props) {
  const [sortBy, setSortBy] = useState<SortKey>('revenue');
  const [selectedBranchId, setSelectedBranchId] = useState<number | null>(null);

  if (data.length === 0) {
    return <p className="text-sm text-text-muted">Sin datos para mostrar.</p>;
  }

  const sorted = [...data].sort((a, b) => {
    if (sortBy === 'marginPercent') return b.marginPercent - a.marginPercent;
    if (sortBy === 'stockoutCount') return b.stockoutCount - a.stockoutCount;
    return b.revenue - a.revenue;
  });

  const selected = sorted.find((item) => item.branchId === selectedBranchId) ?? sorted[0];

  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setSortBy('revenue')} aria-pressed={sortBy === 'revenue'} className={`min-h-9 rounded-lg px-3 text-sm font-medium transition-colors ${sortBy === 'revenue' ? 'bg-primary text-white' : 'bg-surface-muted text-text hover:bg-slate-200'}`}>Ventas</button>
        <button type="button" onClick={() => setSortBy('marginPercent')} aria-pressed={sortBy === 'marginPercent'} className={`min-h-9 rounded-lg px-3 text-sm font-medium transition-colors ${sortBy === 'marginPercent' ? 'bg-primary text-white' : 'bg-surface-muted text-text hover:bg-slate-200'}`}>Margen %</button>
        <button type="button" onClick={() => setSortBy('stockoutCount')} aria-pressed={sortBy === 'stockoutCount'} className={`min-h-9 rounded-lg px-3 text-sm font-medium transition-colors ${sortBy === 'stockoutCount' ? 'bg-primary text-white' : 'bg-surface-muted text-text hover:bg-slate-200'}`}>Agotados</button>
      </div>

      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[640px] border-collapse text-sm">
          <caption className="sr-only">Comparación de sucursales</caption>
          <thead className="bg-surface-muted text-left text-xs text-text-muted">
            <tr>
              <th scope="col" className="px-3 py-3 font-medium">Sucursal</th>
              <th scope="col" className="px-3 py-3 text-right font-medium">Ventas</th>
              <th scope="col" className="px-3 py-3 text-right font-medium">Margen %</th>
              <th scope="col" className="px-3 py-3 text-right font-medium">Agotados</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {sorted.map((item) => (
              <tr
                key={item.branchId}
                tabIndex={0}
                onClick={() => setSelectedBranchId(item.branchId)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    setSelectedBranchId(item.branchId);
                  }
                }}
                className={`cursor-pointer transition-colors focus-visible:bg-primary-soft ${selectedBranchId === item.branchId ? 'bg-primary-soft' : 'hover:bg-surface-muted'}`}
              >
                <th scope="row" className="max-w-64 break-words px-3 py-3 text-left font-medium text-text [overflow-wrap:anywhere]">{item.label}</th>
                <td className="px-3 py-3 text-right font-semibold tabular-nums text-text">{currencyFormatter(item.revenue)}</td>
                <td className="px-3 py-3 text-right tabular-nums text-text-muted">{formatPercent(item.marginPercent)}</td>
                <td className="px-3 py-3 text-right font-semibold tabular-nums text-text">{item.stockoutCount.toLocaleString('es-CO')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="space-y-2 md:hidden">
        {sorted.map((item) => (
          <button
            key={item.branchId}
            type="button"
            onClick={() => setSelectedBranchId(item.branchId)}
            aria-pressed={selectedBranchId === item.branchId}
            className={`block w-full rounded-xl border px-3 py-3 text-left transition-colors ${selectedBranchId === item.branchId ? 'border-primary bg-primary-soft' : 'border-slate-200 bg-surface hover:bg-surface-muted'}`}
          >
            <p className="text-sm font-semibold text-text [overflow-wrap:anywhere]">{item.label}</p>
            <dl className="mt-2 grid grid-cols-3 gap-2 text-[12px]">
              <div><dt className="text-text-muted">Ventas</dt><dd className="font-medium tabular-nums text-text">{currencyFormatter(item.revenue)}</dd></div>
              <div><dt className="text-text-muted">Margen</dt><dd className="font-medium tabular-nums text-text">{formatPercent(item.marginPercent)}</dd></div>
              <div><dt className="text-text-muted">Agotados</dt><dd className="font-medium tabular-nums text-text">{item.stockoutCount.toLocaleString('es-CO')}</dd></div>
            </dl>
          </button>
        ))}
      </div>

      {selected ? (
        <div role="status" aria-live="polite" className="rounded-xl bg-surface-muted p-4">
          <p className="font-semibold text-text [overflow-wrap:anywhere]">{selected.label}</p>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div><dt className="text-text-muted">Ventas</dt><dd className="font-semibold tabular-nums text-text">{currencyFormatter(selected.revenue)}</dd></div>
            <div><dt className="text-text-muted">Margen</dt><dd className="font-semibold tabular-nums text-text">{currencyFormatter(selected.margin)}</dd></div>
            <div><dt className="text-text-muted">Margen %</dt><dd className="font-semibold tabular-nums text-text">{formatPercent(selected.marginPercent)}</dd></div>
            <div><dt className="text-text-muted">Agotados</dt><dd className="font-semibold tabular-nums text-text">{selected.stockoutCount.toLocaleString('es-CO')}</dd></div>
          </dl>
        </div>
      ) : null}
    </div>
  );
}
