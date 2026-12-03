'use client';

import { useEffect, useMemo, useState } from 'react';
import type { ReportsOverviewSalesByHour } from '@/lib/types/api';
import { getSalesHeatLevel, toSalesByHourHeatmapData } from '@/lib/utils/charts';

interface Props {
  data: ReportsOverviewSalesByHour[];
}

interface HourBlock {
  start: number;
  end: number;
  total: number;
  salesCount: number;
  label: string;
}

const HEAT_COLORS = [
  { background: '#F1F5F9', foreground: '#475569' },
  { background: '#DBEAFE', foreground: '#1E3A8A' },
  { background: '#BFDBFE', foreground: '#1E3A8A' },
  { background: '#60A5FA', foreground: '#172554' },
  { background: '#2563EB', foreground: '#FFFFFF' },
];

function currency(value: number): string {
  return `$${value.toLocaleString('es-CO', { maximumFractionDigits: 2 })}`;
}

function aggregate(hours: ReportsOverviewSalesByHour[], size: number): HourBlock[] {
  const blocks: HourBlock[] = [];
  for (let start = 0; start < 24; start += size) {
    const subset = hours.slice(start, start + size);
    blocks.push({
      start,
      end: start + size - 1,
      total: subset.reduce((sum, item) => sum + item.total, 0),
      salesCount: subset.reduce((sum, item) => sum + item.salesCount, 0),
      label: `${String(start).padStart(2, '0')}:00–${String(start + size - 1).padStart(2, '0')}:59`,
    });
  }
  return blocks;
}

export default function SalesByHourHeatmap({ data }: Props) {
  const hours = useMemo(() => toSalesByHourHeatmapData(data), [data]);
  const [isMobile, setIsMobile] = useState(false);
  const [hovered, setHovered] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);

  useEffect(() => {
    const media = window.matchMedia('(max-width: 639px)');
    const update = () => setIsMobile(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  const blockSize = isMobile ? 4 : 2;
  const blocks = useMemo(() => aggregate(hours, blockSize), [hours, blockSize]);
  const peakTotal = Math.max(0, ...blocks.map((block) => block.total));
  const peakIndex = blocks.findIndex((block) => block.total === peakTotal);
  const detailIndex = hovered ?? selected ?? (peakTotal > 0 ? peakIndex : 0);
  const detail = blocks[detailIndex];

  return (
    <div className="min-w-0 space-y-4">
      <div
        role="group"
        className={`grid gap-2 ${isMobile ? 'grid-cols-3' : 'grid-cols-4 sm:grid-cols-6 xl:grid-cols-12'}`}
        aria-label="Ventas por bloque de horas"
      >
        {blocks.map((block, index) => {
          const level = getSalesHeatLevel(block.total, peakTotal);
          const colors = HEAT_COLORS[level];
          const salesLabel = `${block.salesCount} ${block.salesCount === 1 ? 'venta' : 'ventas'}`;
          const accessibleLabel = `${block.label}: ${currency(block.total)}, ${salesLabel}`;
          return (
            <button
              key={block.start}
              type="button"
              title={accessibleLabel}
              aria-label={accessibleLabel}
              aria-pressed={selected === index}
              onMouseEnter={() => setHovered(index)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(index)}
              onBlur={() => setHovered(null)}
              onClick={() => setSelected(index)}
              className={`flex min-h-12 min-w-0 flex-col items-center justify-center rounded-lg border text-[12px] font-semibold tabular-nums transition-colors motion-reduce:transition-none ${selected === index ? 'border-primary ring-2 ring-primary/25' : 'border-slate-200'}`}
              style={{ backgroundColor: colors.background, color: colors.foreground }}
            >
              <span>{String(block.start).padStart(2, '0')}</span>
            </button>
          );
        })}
      </div>
      <div className="flex flex-col gap-3 rounded-xl bg-surface-muted p-4 sm:flex-row sm:items-center sm:justify-between">
        <div role="status" aria-live="polite">
          <p className="text-sm font-semibold text-text">{detail.label}</p>
          <p className="mt-1 flex flex-wrap gap-x-3 text-sm text-text-muted">
            <span className="tabular-nums">{currency(detail.total)}</span>
            <span className="tabular-nums">{detail.salesCount} {detail.salesCount === 1 ? 'venta' : 'ventas'}</span>
          </p>
        </div>
        <p className="max-w-72 text-xs leading-5 text-text-muted">La intensidad es relativa al bloque con mayores ventas del periodo.</p>
      </div>
    </div>
  );
}
