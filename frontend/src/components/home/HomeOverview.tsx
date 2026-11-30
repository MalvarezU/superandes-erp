/* eslint-disable react-hooks/set-state-in-effect */
'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/lib/auth/auth-context';
import { ROLE_LABELS } from '@/lib/auth/roles';
import { ApiError } from '@/lib/api/errors';
import { listBranches } from '@/lib/api/branches';
import { listStock } from '@/lib/api/inventory';
import { listSales } from '@/lib/api/sales';
import { listPurchaseOrders } from '@/lib/api/purchase-orders';
import type { Branch, InventoryStock, PurchaseOrder, PurchaseOrderStatus, Sale, UserRole } from '@/lib/types/api';
import { formatDate } from '@/lib/utils/format';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Icon, type IconName } from '@/components/ui/Icon';
import { SectionCard } from '@/components/ui/SectionCard';

interface QuickAccess {
  href: string;
  label: string;
  description: string;
  icon: IconName;
  roles: UserRole[];
  ai?: boolean;
}

const QUICK_ACCESS: QuickAccess[] = [
  { href: '/dashboard', label: 'Revisar dashboard', description: 'KPIs, tendencias e inventario crítico.', icon: 'dashboard', roles: ['ADMIN', 'MANAGER'] },
  { href: '/chatbot', label: 'Preguntar al asistente', description: 'Consulta el ERP en lenguaje natural.', icon: 'sparkles', roles: ['ADMIN', 'MANAGER', 'CASHIER', 'BUYER'], ai: true },
  { href: '/inventario', label: 'Consultar inventario', description: 'Stock, mínimos y movimientos.', icon: 'layers', roles: ['ADMIN', 'MANAGER', 'CASHIER', 'BUYER'] },
  { href: '/ventas', label: 'Registrar una venta', description: 'Ventas y ticket promedio.', icon: 'cart', roles: ['ADMIN', 'MANAGER', 'CASHIER'] },
  { href: '/compras', label: 'Revisar compras', description: 'Pedidos, proveedores y recepciones.', icon: 'clipboard', roles: ['ADMIN', 'MANAGER', 'BUYER'] },
  { href: '/proveedores', label: 'Ver proveedores', description: 'Contactos y tiempos de entrega.', icon: 'truck', roles: ['ADMIN', 'BUYER'] },
  { href: '/catalogo', label: 'Abrir catálogo', description: 'Productos, precios y categorías.', icon: 'package', roles: ['ADMIN', 'MANAGER', 'CASHIER', 'BUYER'] },
];

const PURCHASE_STATUS: Record<PurchaseOrderStatus, { label: string; tone: string }> = {
  PENDING: { label: 'Pendiente', tone: 'warning' },
  SENT: { label: 'Enviada', tone: 'primary' },
  RECEIVED: { label: 'Recibida', tone: 'success' },
  CANCELLED: { label: 'Cancelada', tone: 'neutral' },
};

interface RecentRecord {
  id: string;
  kind: 'sale' | 'purchase';
  title: string;
  detail: string;
  date: string;
  total: number;
  status: string;
  tone: string;
  href: string;
}

function number(value: number): string {
  return value.toLocaleString('es-CO', { maximumFractionDigits: 2 });
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

function recordTimestamp(value: string): number {
  const timestamp = new Date(value).getTime();
  return Number.isNaN(timestamp) ? 0 : timestamp;
}

function LoadingRows() {
  return (
    <div className="space-y-3" role="status" aria-label="Cargando datos del resumen">
      {[0, 1, 2].map((item) => (
        <div key={item} className="flex animate-pulse items-center gap-3 rounded-xl bg-surface-muted px-3 py-3 motion-reduce:animate-none">
          <div className="h-9 w-9 shrink-0 rounded-xl bg-slate-200" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="h-3 w-2/5 rounded bg-slate-200" />
            <div className="h-3 w-3/5 rounded bg-slate-200" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function HomeOverview() {
  const { user } = useAuth();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [critical, setCritical] = useState<InventoryStock[]>([]);
  const [alertTotal, setAlertTotal] = useState(0);
  const [sales, setSales] = useState<Sale[]>([]);
  const [purchases, setPurchases] = useState<PurchaseOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [inventoryError, setInventoryError] = useState<string | null>(null);
  const [recordsError, setRecordsError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const role = user?.role;
  const branchId = role === 'MANAGER' ? user?.branchId ?? undefined : undefined;
  const canViewSales = role === 'ADMIN' || role === 'MANAGER' || role === 'CASHIER';
  const canViewPurchases = role === 'ADMIN' || role === 'MANAGER' || role === 'BUYER';

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setInventoryError(null);
    setRecordsError(null);

    const requests = [
      listBranches(),
      listStock({ branchId, status: 'agotado', pageSize: 4 }),
      listStock({ branchId, status: 'bajo', pageSize: 4 }),
      canViewSales ? listSales({ branchId, pageSize: 5 }) : Promise.resolve(null),
      canViewPurchases ? listPurchaseOrders({ branchId, pageSize: 5 }) : Promise.resolve(null),
    ] as const;

    Promise.allSettled(requests).then((results) => {
      if (cancelled) return;

      if (results[0].status === 'fulfilled') setBranches(results[0].value);

      const [, outOfStock, lowStock] = results;
      if (outOfStock.status === 'fulfilled' && lowStock.status === 'fulfilled') {
        setCritical([...outOfStock.value.items, ...lowStock.value.items]);
        setAlertTotal(outOfStock.value.total + lowStock.value.total);
      } else {
        setCritical([]);
        setAlertTotal(0);
        setInventoryError(errorMessage(
          outOfStock.status === 'rejected' ? outOfStock.reason : lowStock.status === 'rejected' ? lowStock.reason : null,
          'No se pudieron consultar las alertas de inventario.',
        ));
      }

      const [, , , salesResult, purchaseResult] = results;
      if (salesResult.status === 'fulfilled') setSales(salesResult.value?.items ?? []);
      if (purchaseResult.status === 'fulfilled') setPurchases(purchaseResult.value?.items ?? []);

      const failedResult = [salesResult, purchaseResult].find((result) => result.status === 'rejected');
      if (failedResult?.status === 'rejected') {
        setRecordsError(errorMessage(failedResult.reason, 'No se pudieron cargar los últimos registros.'));
      }

      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [branchId, canViewPurchases, canViewSales, reloadKey]);

  const branchName = user?.branchId
    ? branches.find((branch) => branch.id === user.branchId)?.name ?? `Sucursal #${user.branchId}`
    : 'Todas las sucursales';

  const quickAccess = QUICK_ACCESS.filter((item) => role && item.roles.includes(role)).slice(0, 4);

  const recentRecords = useMemo<RecentRecord[]>(() => {
    const saleRecords: RecentRecord[] = sales.map((sale) => ({
      id: `sale-${sale.id}`,
      kind: 'sale',
      title: `Venta #${sale.id}`,
      detail: sale.customer?.name ?? sale.branch.name,
      date: sale.occurredAt,
      total: sale.total,
      status: 'Registrada',
      tone: 'success',
      href: '/ventas',
    }));

    const purchaseRecords: RecentRecord[] = purchases.map((purchase) => ({
      id: `purchase-${purchase.id}`,
      kind: 'purchase',
      title: `Pedido #${purchase.id}`,
      detail: purchase.supplier.name,
      date: purchase.createdAt,
      total: purchase.total,
      status: PURCHASE_STATUS[purchase.status].label,
      tone: PURCHASE_STATUS[purchase.status].tone,
      href: '/compras',
    }));

    return [...saleRecords, ...purchaseRecords]
      .sort((a, b) => recordTimestamp(b.date) - recordTimestamp(a.date))
      .slice(0, 5);
  }, [purchases, sales]);

  if (!user) return null;

  return (
    <div className="space-y-7">
      <section className="overflow-hidden rounded-2xl bg-primary px-6 py-7 text-white shadow-sm sm:px-8 sm:py-9">
        <div className="flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0 max-w-2xl">
            <h1 className="text-balance break-words text-3xl font-semibold tracking-[-0.03em] [overflow-wrap:anywhere] sm:text-4xl">
              Bienvenido, {user.name}
            </h1>
            <p className="mt-3 max-w-xl text-base leading-7 text-blue-50">
              Todo lo importante de tu operación, en un solo lugar. Revisa alertas, consulta datos y continúa donde lo dejaste.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/15 px-3 py-1.5 text-sm font-medium text-white">
                <Icon name="users" size={16} />
                {ROLE_LABELS[user.role]}
              </span>
              <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-slate-950/15 px-3 py-1.5 text-sm font-medium text-white">
                <Icon name="building" size={16} />
                <span className="break-words [overflow-wrap:anywhere]" title={branchName}>{branchName}</span>
              </span>
            </div>
          </div>
          <Link
            href="/chatbot"
            className="inline-flex min-h-12 w-fit items-center gap-2 rounded-xl bg-surface px-5 text-sm font-semibold text-ai-text shadow-sm transition-colors hover:bg-ai-soft"
          >
            <Icon name="sparkles" size={18} className="text-ai" />
            Preguntar al asistente
          </Link>
        </div>
      </section>

      <section aria-labelledby="quick-access-title">
        <div className="mb-4">
          <h2 id="quick-access-title" className="text-lg font-semibold tracking-tight text-text">Accesos rápidos</h2>
          <p className="mt-1 text-sm text-text-muted">Las tareas más útiles para tu rol.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {quickAccess.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="group min-w-0 rounded-2xl border border-slate-200 bg-surface p-5 transition-colors hover:border-primary/30 hover:bg-primary-soft/40"
            >
              <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${item.ai ? 'bg-ai-soft text-ai' : 'bg-primary-soft text-primary'}`}>
                <Icon name={item.icon} size={20} />
              </div>
              <div className="mt-4 flex items-start justify-between gap-3">
                <h3 className="text-sm font-semibold text-text">{item.label}</h3>
              </div>
              <p className="mt-1.5 text-sm leading-5 text-text-muted">{item.description}</p>
            </Link>
          ))}
        </div>
      </section>

      <div className="grid min-w-0 gap-5 lg:grid-cols-2">
        <SectionCard
          title="Alertas de inventario"
          description={alertTotal > 0 ? `${alertTotal} ${alertTotal === 1 ? 'producto necesita' : 'productos necesitan'} atención.` : 'Productos con stock bajo o agotado.'}
          action={
            <Link href="/inventario" className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-primary hover:bg-primary-soft">
              Ver inventario
            </Link>
          }
        >
          {loading ? <LoadingRows /> : null}
          {!loading && inventoryError ? <ErrorState message={inventoryError} onRetry={() => setReloadKey((value) => value + 1)} /> : null}
          {!loading && !inventoryError && critical.length === 0 ? (
            <EmptyState
              title="Inventario sin alertas"
              description="No hay productos con stock bajo o agotado para tu alcance."
              icon={<Icon name="check-circle" size={21} className="text-success" />}
            />
          ) : null}
          {!loading && !inventoryError && critical.length > 0 ? (
            <ul className="divide-y divide-slate-200">
              {critical.map((item) => (
                <li key={item.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                  <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${item.status === 'agotado' ? 'bg-danger-soft text-danger-text' : 'bg-warning-soft text-warning-text'}`}>
                    <Icon name={item.status === 'agotado' ? 'package-x' : 'alert'} size={19} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-sm font-medium text-text [overflow-wrap:anywhere]" title={item.product.name}>{item.product.name}</p>
                    <p className="mt-0.5 break-words text-xs text-text-muted [overflow-wrap:anywhere]" title={item.branch.name}>{item.branch.name}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <StatusBadge tone={item.status === 'agotado' ? 'danger' : 'warning'}>
                      {item.status === 'agotado' ? 'Agotado' : 'Stock bajo'}
                    </StatusBadge>
                    <p className="mt-1 text-xs tabular-nums text-text-muted">{item.quantity} de {item.minStock} mín.</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
        </SectionCard>

        <SectionCard
          title="Últimos registros"
          description="Ventas y pedidos recientes disponibles para tu rol."
          action={
            <Link href={canViewSales ? '/ventas' : '/compras'} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-primary hover:bg-primary-soft">
              Ver registros
            </Link>
          }
        >
          {loading ? <LoadingRows /> : null}
          {!loading && recordsError ? <ErrorState message={recordsError} onRetry={() => setReloadKey((value) => value + 1)} /> : null}
          {!loading && !recordsError && recentRecords.length === 0 ? (
            <EmptyState title="Aún no hay registros" description="Las ventas y los pedidos que crees aparecerán aquí." />
          ) : null}
          {!loading && !recordsError && recentRecords.length > 0 ? (
            <ul className="divide-y divide-slate-200">
              {recentRecords.map((record) => (
                <li key={record.id}>
                  <Link href={record.href} className="group flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                    <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${record.kind === 'sale' ? 'bg-primary-soft text-primary' : 'bg-ai-soft text-ai'}`}>
                      <Icon name={record.kind === 'sale' ? 'cart' : 'clipboard'} size={19} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="break-words text-sm font-medium text-text [overflow-wrap:anywhere]" title={record.title}>{record.title}</p>
                        <Badge tone={record.tone} dot={false}>{record.status}</Badge>
                      </div>
                      <p className="mt-0.5 break-words text-xs text-text-muted [overflow-wrap:anywhere]" title={record.detail}>{record.detail}</p>
                      <p className="mt-0.5 break-words text-xs text-text-muted [overflow-wrap:anywhere]">{formatDate(record.date)}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-semibold tabular-nums text-text">{number(record.total)}</p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </SectionCard>
      </div>
    </div>
  );
}
