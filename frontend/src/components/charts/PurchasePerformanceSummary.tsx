import type { ReportsOverviewPurchasePerformance } from '@/lib/types/api';
import { formatPercent } from '@/lib/utils/charts';
import { StatusBadge } from '@/components/ui/Badge';

interface Props {
  data: ReportsOverviewPurchasePerformance;
}

function number(value: number): string {
  return value.toLocaleString('es-CO', { maximumFractionDigits: 1 });
}

export function PurchasePerformanceSummary({ data }: Props) {
  const received = data.received > 0;
  const onTime = received && data.late === 0;
  const tone = !received ? 'neutral' : onTime ? 'success' : 'warning';
  const status = !received ? 'Sin recepciones' : onTime ? 'Todas a tiempo' : 'Con retrasos';
  const rate = Math.min(100, Math.max(0, data.onTimeRate));
  const onTimeCount = Math.max(0, data.received - data.late);
  const pending = Math.max(0, data.total - data.received);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-text-muted">Estado de las recepciones</p>
        <StatusBadge tone={tone}>{status}</StatusBadge>
      </div>
      <dl className="grid gap-5 sm:grid-cols-2">
        <div>
          <dt className="text-sm text-text-muted">Puntualidad</dt>
          <dd className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-text">{formatPercent(data.onTimeRate)}</dd>
          <div
            className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100"
            role="img"
            aria-label={`Puntualidad de ${formatPercent(data.onTimeRate)}`}
          >
            <div className={`h-full rounded-full ${onTime ? 'bg-success' : 'bg-warning'}`} style={{ width: `${rate}%` }} />
          </div>
          <p className="mt-2 text-[12px] text-text-muted">{onTimeCount} de {data.received} recibidos a tiempo</p>
        </div>
        <div>
          <dt className="text-sm text-text-muted">Lead time promedio</dt>
          <dd className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-text">{number(data.averageLeadDays)} días</dd>
          <p className="mt-3 text-[12px] text-text-muted">Desde la creación hasta la recepción.</p>
        </div>
      </dl>
      <div className="space-y-2">
        <p className="text-sm font-medium text-text">Distribución de pedidos</p>
        <div className="h-3 overflow-hidden rounded-full bg-slate-100" role="img" aria-label="Distribución de pedidos">
          {data.total > 0 ? (
            <>
              <span className="inline-block h-full bg-success" style={{ width: `${(onTimeCount / data.total) * 100}%` }} />
              <span className="inline-block h-full bg-warning" style={{ width: `${(data.late / data.total) * 100}%` }} />
              <span className="inline-block h-full bg-slate-300" style={{ width: `${(pending / data.total) * 100}%` }} />
            </>
          ) : null}
        </div>
        <dl className="grid grid-cols-3 gap-3 text-sm">
          <div><dt className="text-text-muted">A tiempo</dt><dd className="mt-1 font-semibold tabular-nums text-text">{number(onTimeCount)}</dd></div>
          <div><dt className="text-text-muted">Tardíos</dt><dd className="mt-1 font-semibold tabular-nums text-text">{number(data.late)}</dd></div>
          <div><dt className="text-text-muted">Pendientes</dt><dd className="mt-1 font-semibold tabular-nums text-text">{number(pending)}</dd></div>
        </dl>
      </div>
      <dl className="grid grid-cols-3 gap-3 border-t border-slate-200 pt-4 text-sm">
        <div><dt className="text-text-muted">Pedidos</dt><dd className="mt-1 font-semibold tabular-nums text-text">{number(data.total)}</dd></div>
        <div><dt className="text-text-muted">Recibidos</dt><dd className="mt-1 font-semibold tabular-nums text-text">{number(data.received)}</dd></div>
        <div><dt className="text-text-muted">Tardíos</dt><dd className="mt-1 font-semibold tabular-nums text-text">{number(data.late)}</dd></div>
      </dl>
    </div>
  );
}
