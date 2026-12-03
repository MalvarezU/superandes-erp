/* eslint-disable react-hooks/set-state-in-effect */
'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/lib/auth/auth-context';
import { ApiError } from '@/lib/api/errors';
import { listSales } from '@/lib/api/sales';
import { listPurchaseOrders } from '@/lib/api/purchase-orders';
import type { PurchaseOrder, Sale } from '@/lib/types/api';
import { PageHeader } from '@/components/ui/PageHeader';
import { SectionCard } from '@/components/ui/SectionCard';
import { StatusBadge } from '@/components/ui/Badge';
import { Spinner } from '@/components/ui/Spinner';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import {
  ConnectionBadge,
  useRealtime,
  useRealtimeEvent,
} from '@/lib/realtime/RealtimeProvider';
import {
  applyRealtimeEvent,
  mergeBoardCards,
  toBoardCard,
  type BoardCard,
} from '@/lib/realtime/board';

const BOARD_PAGE_SIZE = 50;

function money(value: number): string {
  return value.toLocaleString('es-CO');
}

function formatDateTime(value?: string): string {
  if (!value) return 'Hora no disponible';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Hora no disponible' : date.toLocaleString('es-CO');
}

function formatDate(value?: string): string {
  if (!value) return 'Fecha no disponible';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Fecha no disponible' : date.toLocaleDateString('es-CO');
}

function saleToCard(sale: Sale): BoardCard {
  return {
    id: sale.id,
    status: sale.status,
    total: sale.total,
    branchName: sale.branch.name,
    occurredAt: sale.occurredAt,
  };
}

function purchaseOrderToCard(order: PurchaseOrder): BoardCard {
  return {
    id: order.id,
    status: order.status,
    total: order.total,
    branchName: order.branch.name,
    expectedDate: order.expectedDate,
  };
}

const SALE_COLUMNS = [
  { status: 'PENDING_PAYMENT', title: 'Pendiente de pago', tone: 'warning' },
  { status: 'PAID', title: 'Pagada', tone: 'success' },
  { status: 'CANCELLED', title: 'Anulada', tone: 'neutral' },
] as const;

const PURCHASE_COLUMNS = [
  { status: 'PENDING', title: 'Pendiente', tone: 'warning' },
  { status: 'SENT', title: 'Enviada', tone: 'info' },
  { status: 'RECEIVED', title: 'Recibida', tone: 'success' },
  { status: 'CANCELLED', title: 'Cancelada', tone: 'neutral' },
] as const;

function SaleCard({ card }: { card: BoardCard }) {
  return (
    <li className="rounded-xl border border-slate-200 bg-surface p-3">
      <p className="font-mono text-xs text-text-muted">#{card.id}</p>
      <p className="mt-1 text-sm font-semibold tabular-nums text-text">{card.total !== undefined ? money(card.total) : '—'}</p>
      <p className="mt-1 break-words text-xs text-text-muted [overflow-wrap:anywhere]">
        {card.branchName ?? 'Sucursal no disponible'}
      </p>
      <p className="mt-0.5 text-xs tabular-nums text-text-muted">{formatDateTime(card.occurredAt)}</p>
    </li>
  );
}

function PurchaseCard({ card }: { card: BoardCard }) {
  return (
    <li className="rounded-xl border border-slate-200 bg-surface p-3">
      <p className="font-mono text-xs text-text-muted">#{card.id}</p>
      <p className="mt-1 break-words text-sm font-medium text-text [overflow-wrap:anywhere]">
        {card.branchName ?? 'Sucursal no disponible'}
      </p>
      <p className="mt-1 text-xs text-text-muted">
        Esperada: <span className="tabular-nums">{formatDate(card.expectedDate)}</span>
      </p>
      <p className="mt-0.5 text-xs font-semibold tabular-nums text-text">
        {card.total !== undefined ? money(card.total) : '—'}
      </p>
    </li>
  );
}

interface BoardColumnProps {
  title: string;
  tone: string;
  count: number;
  emptyTitle: string;
  children: React.ReactNode;
  isEmpty: boolean;
}

function BoardColumn({ title, tone, count, emptyTitle, children, isEmpty }: BoardColumnProps) {
  return (
    <div className="flex min-w-0 flex-col rounded-xl border border-slate-200 bg-surface-muted p-3">
      <div className="flex items-center justify-between gap-2">
        <StatusBadge tone={tone}>{title}</StatusBadge>
        <span className="text-xs font-semibold tabular-nums text-text-muted" aria-label={`${count} en ${title}`}>
          {count}
        </span>
      </div>
      <div className="mt-3 min-w-0 flex-1">
        {isEmpty ? (
          <EmptyState title={emptyTitle} description="Llegarán aquí en vivo." />
        ) : (
          <ul className="space-y-2">{children}</ul>
        )}
      </div>
    </div>
  );
}

export default function TableroPage() {
  const { user, loading: authLoading } = useAuth();
  const { connected } = useRealtime();

  // Igual que en ventas/compras: quien tiene sucursal asignada (salvo ADMIN)
  // solo ve su sucursal; el backend ya filtra los eventos por room.
  const lockedBranch = !!user?.branchId && user.role !== 'ADMIN';
  const branchFilter = lockedBranch && user?.branchId ? user.branchId : undefined;

  const [salesCards, setSalesCards] = useState<BoardCard[]>([]);
  const [purchaseCards, setPurchaseCards] = useState<BoardCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const connectedPrevRef = useRef(connected);
  const loadedRef = useRef(false);

  const load = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!user) return;
      const silent = options?.silent ?? false;
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const [salesRes, purchaseRes] = await Promise.all([
          listSales({ branchId: branchFilter, page: 1, pageSize: BOARD_PAGE_SIZE }),
          listPurchaseOrders({ branchId: branchFilter, page: 1, pageSize: BOARD_PAGE_SIZE }),
        ]);
        setSalesCards((prev) => mergeBoardCards(prev, salesRes.items.map(saleToCard)));
        setPurchaseCards((prev) => mergeBoardCards(prev, purchaseRes.items.map(purchaseOrderToCard)));
        if (!silent) setError(null);
      } catch (err) {
        if (!silent) {
          setError(err instanceof ApiError ? err.message : 'No se pudo cargar el tablero');
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [user, branchFilter],
  );

  useEffect(() => {
    void load().finally(() => {
      loadedRef.current = true;
    });
  }, [load]);

  // Re-sync silencioso al reconectar: re-fetch REST y mezcla por id.
  useEffect(() => {
    const was = connectedPrevRef.current;
    connectedPrevRef.current = connected;
    if (connected && !was && loadedRef.current) {
      void load({ silent: true });
    }
  }, [connected, load]);

  const handleSalePayload = useCallback((payload: unknown) => {
    const card = toBoardCard(payload);
    if (!card) return;
    setSalesCards((prev) => applyRealtimeEvent(prev, card));
  }, []);

  const handlePurchasePayload = useCallback((payload: unknown) => {
    const card = toBoardCard(payload);
    if (!card) return;
    setPurchaseCards((prev) => applyRealtimeEvent(prev, card));
  }, []);

  useRealtimeEvent('sale.created', handleSalePayload);
  useRealtimeEvent('sale.paid', handleSalePayload);
  useRealtimeEvent('sale.cancelled', handleSalePayload);
  useRealtimeEvent('purchase-order.created', handlePurchasePayload);
  useRealtimeEvent('purchase-order.sent', handlePurchasePayload);
  useRealtimeEvent('purchase-order.received', handlePurchasePayload);
  useRealtimeEvent('purchase-order.cancelled', handlePurchasePayload);

  const showLoading = authLoading || (loading && salesCards.length === 0 && purchaseCards.length === 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tablero en vivo"
        description="Ventas y compras actualizándose a medida que ocurren, sin recargar la página."
        actions={<ConnectionBadge />}
      />

      {showLoading ? (
        <Spinner label="Cargando tablero…" />
      ) : error && salesCards.length === 0 && purchaseCards.length === 0 ? (
        <ErrorState message={error} onRetry={() => load()} />
      ) : (
        <>
          <SectionCard
            title="Ventas"
            description="Últimas ventas por estado de pago."
            action={
              <span className="text-xs tabular-nums text-text-muted" aria-label={`${salesCards.length} ventas en el tablero`}>
                {salesCards.length} en tablero
              </span>
            }
          >
            <div className="grid gap-4 lg:grid-cols-3">
              {SALE_COLUMNS.map((column) => {
                const cards = salesCards.filter((card) => card.status === column.status);
                return (
                  <BoardColumn
                    key={column.status}
                    title={column.title}
                    tone={column.tone}
                    count={cards.length}
                    emptyTitle={`Sin ventas: ${column.title.toLowerCase()}`}
                    isEmpty={cards.length === 0}
                  >
                    {cards.map((card) => (
                      <SaleCard key={card.id} card={card} />
                    ))}
                  </BoardColumn>
                );
              })}
            </div>
          </SectionCard>

          <SectionCard
            title="Compras"
            description="Órdenes de compra por estado."
            action={
              <span className="text-xs tabular-nums text-text-muted" aria-label={`${purchaseCards.length} órdenes en el tablero`}>
                {purchaseCards.length} en tablero
              </span>
            }
          >
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {PURCHASE_COLUMNS.map((column) => {
                const cards = purchaseCards.filter((card) => card.status === column.status);
                return (
                  <BoardColumn
                    key={column.status}
                    title={column.title}
                    tone={column.tone}
                    count={cards.length}
                    emptyTitle={`Sin órdenes: ${column.title.toLowerCase()}`}
                    isEmpty={cards.length === 0}
                  >
                    {cards.map((card) => (
                      <PurchaseCard key={card.id} card={card} />
                    ))}
                  </BoardColumn>
                );
              })}
            </div>
          </SectionCard>
        </>
      )}
    </div>
  );
}
