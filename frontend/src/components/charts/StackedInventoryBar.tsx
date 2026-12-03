'use client';

import Link from 'next/link';

interface Props {
  normal: number;
  bajo: number;
  agotado: number;
  emptyMessage?: string;
  label?: string;
}

const STATUS_META = [
  { key: 'normal', label: 'Normal', color: '#059669', href: '/inventario?status=normal' },
  { key: 'bajo', label: 'Stock bajo', color: '#D97706', href: '/inventario?status=bajo' },
  { key: 'agotado', label: 'Agotado', color: '#DC2626', href: '/inventario?status=agotado' },
] as const;

export default function StackedInventoryBar({
  normal,
  bajo,
  agotado,
  emptyMessage = 'Sin datos de inventario.',
  label = 'Salud del inventario',
}: Props) {
  const total = normal + bajo + agotado;
  if (total === 0) {
    return <p className="text-sm text-text-muted">{emptyMessage}</p>;
  }

  const values = { normal, bajo, agotado };

  return (
    <div data-chart-visual className="min-w-0 space-y-4">
      <div className="h-4 overflow-hidden rounded-full bg-slate-100" role="img" aria-label={label}>
        {STATUS_META.map((status) => {
          const value = values[status.key];
          const width = total > 0 ? (value / total) * 100 : 0;
          if (width === 0) return null;
          return (
            <Link
              key={status.key}
              href={status.href}
              className="inline-block h-full transition-opacity hover:opacity-80"
              style={{ width: `${width}%`, backgroundColor: status.color }}
              aria-label={`${status.label}: ${value}`}
            />
          );
        })}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {STATUS_META.map((status) => (
          <Link
            key={status.key}
            href={status.href}
            className="flex items-center gap-3 rounded-xl border border-slate-200 bg-surface px-3 py-3 text-sm transition-colors hover:bg-surface-muted"
          >
            <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: status.color }} aria-hidden="true" />
            <span className="min-w-0">
              <span className="block font-medium text-text">{status.label}</span>
              <span className="block text-[12px] tabular-nums text-text-muted">{values[status.key]} productos</span>
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
