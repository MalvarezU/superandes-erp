'use client';

import { useId, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';

export interface ChartTableRow {
  label: string;
  value: string;
  details?: Record<string, string>;
}

interface ChartCardProps {
  title: string;
  description?: string;
  period?: string;
  source?: string;
  action?: ReactNode;
  loading?: boolean;
  error?: string | null;
  emptyMessage?: string | null;
  onRetry?: () => void;
  tableRows?: ChartTableRow[];
  exportName?: string;
  children?: ReactNode;
  className?: string;
  expandable?: boolean;
}

export function ChartCard({
  title,
  description,
  period,
  source,
  action,
  loading = false,
  error = null,
  emptyMessage = null,
  onRetry,
  tableRows = [],
  exportName,
  children,
  className = '',
  expandable = true,
}: ChartCardProps) {
  const titleId = useId();
  const cardRef = useRef<HTMLElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [showData, setShowData] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const hasData = !loading && !error && !emptyMessage;
  const detailColumns = [...new Set(tableRows.flatMap((row) => Object.keys(row.details ?? {})))];

  function exportSvg() {
    setExportError(null);
    const svg =
      modalRef.current?.querySelector('svg') ??
      cardRef.current?.querySelector('[data-chart-visual] svg');
    if (!svg || !exportName) {
      setExportError('No se pudo exportar el gráfico.');
      return;
    }

    const clone = svg.cloneNode(true) as SVGSVGElement;
    const viewBox = svg.getAttribute('viewBox')?.split(/\s+/).map(Number) ?? [];
    const width = viewBox[2] || svg.clientWidth || 640;
    const height = viewBox[3] || svg.clientHeight || 320;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', String(width));
    clone.setAttribute('height', String(height));
    clone.setAttribute('aria-label', title);
    clone.style.fontFamily = 'Inter, Arial, sans-serif';
    clone.querySelectorAll('title').forEach((node) => node.remove());
    const titleNode = document.createElementNS('http://www.w3.org/2000/svg', 'title');
    titleNode.textContent = title;
    clone.insertBefore(titleNode, clone.firstChild);
    const background = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    background.setAttribute('width', '100%');
    background.setAttribute('height', '100%');
    background.setAttribute('fill', '#FFFFFF');
    clone.insertBefore(background, titleNode.nextSibling);

    const blob = new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml;charset=utf-8' });
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = `${exportName}.svg`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(objectUrl);
  }

  const renderTable = (scrollable: boolean) => (
    <div className={`${scrollable ? 'max-h-64 ' : ''}overflow-auto rounded-xl border border-slate-200`}>
      <table className="w-full text-sm">
        <caption className="sr-only">{title}</caption>
        <thead className={`${scrollable ? 'sticky top-0 ' : ''}bg-surface-muted text-left text-xs text-text-muted`}>
          <tr>
            <th scope="col" className="px-4 py-2.5 font-medium">Etiqueta</th>
            <th scope="col" className="px-4 py-2.5 text-right font-medium">Valor</th>
            {detailColumns.map((column) => (
              <th key={column} scope="col" className="whitespace-nowrap px-4 py-2.5 text-right font-medium">{column}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {tableRows.map((row, index) => (
            <tr key={`${row.label}-${index}`}>
              <td className="break-words px-4 py-2 text-text [overflow-wrap:anywhere]">{row.label}</td>
              <td className="px-4 py-2 text-right tabular-nums text-text">{row.value}</td>
              {detailColumns.map((column) => (
                <td key={column} className="whitespace-nowrap px-4 py-2 text-right tabular-nums text-text-muted">{row.details?.[column] ?? '—'}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  const table = renderTable(true);
  const expandedTable = renderTable(false);

  return (
    <>
    <section
      ref={cardRef}
      aria-labelledby={titleId}
      className={`min-w-0 rounded-2xl border border-slate-200 bg-surface ${expandable && hasData ? 'cursor-pointer' : ''} ${className}`}
      onClick={(event: ReactMouseEvent) => {
        if (!expandable || !hasData) return;
        const target = event.target as HTMLElement | null;
        if (target?.closest('button, a, [role="button"], input, select, [tabindex], summary, details')) return;
        setExpanded(true);
      }}
    >
      <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 lg:flex-row lg:items-start lg:justify-between sm:px-6">
        <div className="min-w-0">
          <h2 id={titleId} className="text-base font-semibold tracking-tight text-text [text-wrap:balance]">{title}</h2>
          {description ? <p className="mt-1 text-sm leading-5 text-text-muted">{description}</p> : null}
          {period || source ? (
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-muted">
              {period ? <span>Periodo: {period}</span> : null}
              {source ? <span>Fuente: {source}</span> : null}
            </div>
          ) : null}
          {expandable && hasData ? (
            <p className="mt-1 text-xs text-text-muted">Haz clic en el gráfico para ampliarlo.</p>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {expandable && hasData ? (
            <button
              type="button"
              onClick={() => setExpanded(true)}
              aria-label={`Ampliar ${title}`}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 bg-surface px-3 text-sm font-medium text-text transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Icon name="arrow-up-right" size={16} />
              Ampliar
            </button>
          ) : null}
          {action}
          {hasData ? (
            <div className="inline-flex rounded-xl border border-slate-300 bg-surface p-1" role="group" aria-label={`Vista de ${title}`}>
              <button
                type="button"
                aria-pressed={!showData}
                onClick={() => setShowData(false)}
                className={`min-h-9 rounded-lg px-3 text-sm font-medium transition-colors ${!showData ? 'bg-primary text-white' : 'text-text hover:bg-surface-muted'}`}
              >
                Gráfico
              </button>
              <button
                type="button"
                aria-pressed={showData}
                onClick={() => setShowData(true)}
                className={`min-h-9 rounded-lg px-3 text-sm font-medium transition-colors ${showData ? 'bg-primary text-white' : 'text-text hover:bg-surface-muted'}`}
              >
                Datos
              </button>
            </div>
          ) : null}
          {hasData && exportName ? (
            <button
              type="button"
              onClick={exportSvg}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 bg-surface px-3 text-sm font-medium text-text transition-colors hover:bg-surface-muted"
              aria-label={`Descargar SVG: ${title}`}
            >
              <Icon name="download" size={16} />
              Descargar SVG
            </button>
          ) : null}
        </div>
      </div>
      <div className={`p-5 sm:p-6 ${expandable && hasData ? 'cursor-pointer' : ''}`}>
        {loading ? (
          <div className="flex h-64 flex-col justify-center gap-3 rounded-xl bg-surface-muted p-5" role="status" aria-label={`Cargando ${title}`}>
            <div className="h-4 w-2/3 animate-pulse rounded bg-slate-200 motion-reduce:animate-none" />
            <div className="h-40 w-full animate-pulse rounded bg-slate-200/70 motion-reduce:animate-none" />
            <span className="sr-only">Cargando {title}</span>
          </div>
        ) : null}
        {!loading && error ? <ErrorState message={error} onRetry={onRetry} className="border-0 bg-transparent p-0" /> : null}
        {!loading && !error && emptyMessage ? <EmptyState title={emptyMessage} className="border-0 bg-transparent px-0 py-8" /> : null}
        {hasData ? (
          <>
            {!showData ? (
              expanded ? (
                <div aria-hidden="true" className="flex h-64 items-center justify-center rounded-xl bg-surface-muted px-4 text-center text-sm text-text-muted">
                  Gráfico abierto en vista ampliada
                </div>
              ) : (
                <div data-chart-visual>{children}</div>
              )
            ) : null}
            {showData ? table : null}
          </>
        ) : null}
        {exportError ? <p role="alert" className="mt-3 text-sm text-danger-text">{exportError}</p> : null}
        {hasData && tableRows.length > 0 && !showData ? (
          <details className="group mt-4">
            <summary aria-label={`Ver datos del gráfico: ${title}`} className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium text-primary hover:bg-primary-soft [&::-webkit-details-marker]:hidden">
              Ver datos del gráfico
              <Icon name="chevron-right" size={16} className="transition-transform group-open:rotate-90 motion-reduce:transition-none" />
            </summary>
            <div className="mt-2 hidden group-open:block">{table}</div>
          </details>
        ) : null}
      </div>
    </section>
    {expanded ? (
    <Modal
      open
      title={title}
      onClose={() => setExpanded(false)}
      wide
    >
      <div ref={modalRef}>
      {description ? <p className="mb-3 text-sm leading-5 text-text-muted">{description}</p> : null}
      {period || source ? (
        <div className="mb-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-muted">
          {period ? <span>Periodo: {period}</span> : null}
          {source ? <span>Fuente: {source}</span> : null}
        </div>
      ) : null}
      <div className="w-full max-w-[90vw] min-h-[60vh] overflow-auto">
        <div data-chart-visual>{children}</div>
      </div>
      {tableRows.length > 0 ? (
        <div className="mt-4">
          <h3 className="mb-2 text-sm font-semibold text-text">Datos</h3>
          {expandedTable}
        </div>
      ) : null}
      {exportName ? (
        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={exportSvg}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 bg-surface px-3 text-sm font-medium text-text transition-colors hover:bg-surface-muted"
            aria-label={`Descargar SVG: ${title}`}
          >
            <Icon name="download" size={16} />
            Descargar SVG
          </button>
        </div>
      ) : null}
      {exportError ? <p role="alert" className="mt-3 text-sm text-danger-text">{exportError}</p> : null}
      </div>
    </Modal>
    ) : null}
  </>
  );
}
