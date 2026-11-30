import Link from 'next/link';
import { Icon, type IconName } from '@/components/ui/Icon';

type Tone = 'primary' | 'success' | 'warning' | 'ai' | 'danger' | 'neutral';

const toneStyles: Record<Tone, { icon: string; dot: string }> = {
  primary: { icon: 'bg-primary-soft text-primary', dot: 'bg-primary' },
  success: { icon: 'bg-success-soft text-success', dot: 'bg-success' },
  warning: { icon: 'bg-warning-soft text-warning-text', dot: 'bg-warning' },
  ai: { icon: 'bg-ai-soft text-ai', dot: 'bg-ai' },
  danger: { icon: 'bg-danger-soft text-danger-text', dot: 'bg-danger' },
  neutral: { icon: 'bg-slate-100 text-slate-700', dot: 'bg-slate-500' },
};

function FlowNode({
  icon,
  label,
  detail,
  tone,
  href,
}: {
  icon: IconName;
  label: string;
  detail: string;
  tone: Tone;
  href: string;
}) {
  return (
    <div role="listitem" className="min-w-0 flex-1">
      <Link
        href={href}
        className="group flex h-full min-h-[60px] min-w-0 items-center gap-3 rounded-2xl border border-slate-200 bg-surface px-3.5 py-3 transition duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:bg-surface-muted hover:shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transform-none md:min-h-[68px]"
      >
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105 motion-reduce:transform-none ${toneStyles[tone].icon}`}>
          <Icon name={icon} size={19} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold leading-5 text-text">{label}</span>
          <span className="mt-0.5 block text-xs leading-4 text-text-muted">{detail}</span>
        </span>
        <Icon
          name="arrow-up-right"
          size={15}
          className="shrink-0 text-slate-400 opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none"
        />
      </Link>
    </div>
  );
}

function FlowConnector({ label, direction = 'right' }: { label: string; direction?: 'right' | 'left' }) {
  return (
    <div
      aria-hidden="true"
      className="flex flex-col items-center justify-center gap-0.5 px-1 text-slate-400 md:w-14 xl:w-16"
    >
      <span className="hidden text-center text-xs font-medium uppercase leading-3 tracking-[0.08em] text-text-muted md:block">
        {label}
      </span>
      <span className="flex items-center">
        <span className="h-4 w-px bg-slate-300 md:h-px md:w-4" />
        <Icon
          name="arrow-right"
          size={14}
          className={direction === 'left' ? 'rotate-90 md:rotate-180' : 'rotate-90 md:rotate-0'}
        />
      </span>
    </div>
  );
}

function LaneHeading({ children, tone }: { children: React.ReactNode; tone: Tone }) {
  return (
    <div className="mb-3 flex items-center gap-2">
      <span className={`h-1.5 w-1.5 rounded-full ${toneStyles[tone].dot}`} aria-hidden="true" />
      <h3 className="text-xs font-semibold uppercase tracking-[0.1em] text-text-muted">{children}</h3>
    </div>
  );
}

export function AgentFlowDiagram({ title = 'Flujo operativo' }: { title?: string }) {
  return (
    <figure className="overflow-hidden rounded-2xl border border-slate-200 bg-surface">
      <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="min-w-0">
          <figcaption className="text-sm font-semibold text-text">{title}</figcaption>
          <p className="mt-1 text-xs leading-5 text-text-muted">
            Ventas y compras mueven stock; la IA detecta necesidades y prepara la reposición.
          </p>
        </div>
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-ai-soft px-3 py-1 text-xs font-medium text-ai-text">
          <span className="h-1.5 w-1.5 rounded-full bg-ai" aria-hidden="true" />
          Ciclo cerrado
        </span>
      </div>

      <div className="space-y-6 p-5 sm:p-6">
        <section aria-label="Movimiento de stock">
          <LaneHeading tone="primary">Movimiento de stock</LaneHeading>
          <div className="flex flex-col items-stretch gap-2 md:flex-row md:items-center" role="list">
            <FlowNode icon="cart" label="Venta" detail="Descuenta existencias" tone="primary" href="/ventas" />
            <FlowConnector label="descuenta" />
            <FlowNode icon="layers" label="Inventario" detail="Fuente de verdad" tone="success" href="/inventario" />
            <FlowConnector label="repone" direction="left" />
            <FlowNode icon="truck" label="Compra" detail="Recibe mercancía" tone="warning" href="/compras" />
          </div>
        </section>

        <div className="flex items-center gap-3" aria-hidden="true">
          <span className="h-px flex-1 bg-slate-200" />
          <span className="rounded-full bg-ai-soft px-3 py-1 text-xs font-medium text-ai-text">
            Cuando el stock requiere atención
          </span>
          <span className="h-px flex-1 bg-slate-200" />
        </div>

        <section aria-label="Reposición inteligente">
          <LaneHeading tone="ai">Reposición inteligente</LaneHeading>
          <div className="flex flex-col items-stretch gap-2 xl:flex-row xl:items-center" role="list">
            <FlowNode icon="package-x" label="Stock crítico" detail="Bajo o agotado" tone="danger" href="/inventario" />
            <FlowConnector label="detecta" />
            <FlowNode icon="sparkles" label="Análisis IA" detail="Cruza los datos" tone="ai" href="/chatbot" />
            <FlowConnector label="propone" />
            <FlowNode icon="target" label="Recomendación" detail="Cantidad y costo" tone="ai" href="/compras" />
            <FlowConnector label="requiere" />
            <FlowNode icon="check-circle" label="Aprobación" detail="Decisión humana" tone="success" href="/agentes" />
            <FlowConnector label="crea" />
            <FlowNode icon="clipboard" label="Orden" detail="Pedido de compra" tone="warning" href="/compras" />
          </div>
        </section>
      </div>

      <div className="flex flex-col gap-3 border-t border-slate-200 bg-surface-muted px-5 py-3 text-xs text-text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="flex items-center gap-2">
          <Icon name="repeat" size={15} className="shrink-0 text-ai" />
          La recepción de la orden vuelve a actualizar el inventario.
        </p>
        <div className="flex flex-wrap items-center gap-3" aria-label="Leyenda de colores">
          <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-primary" />Operación</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-ai" />IA</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-warning" />Decisión</span>
        </div>
      </div>
    </figure>
  );
}

export default AgentFlowDiagram;
