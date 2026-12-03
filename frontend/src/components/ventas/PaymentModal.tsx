/* eslint-disable react-hooks/set-state-in-effect */
'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth/auth-context';
import { ApiError } from '@/lib/api/errors';
import { cancelSale, capturePayment, createPaymentOrder } from '@/lib/api/sales';
import type { Sale } from '@/lib/types/api';
import { Modal } from '@/components/ui/Modal';
import { Spinner } from '@/components/ui/Spinner';
import { StatusBadge } from '@/components/ui/Badge';

function money(n: number) {
  return n.toLocaleString('es-CO');
}

const PAYMENT_ROLES = ['CASHIER', 'MANAGER', 'ADMIN'] as const;

export function PaymentModal({
  sale,
  onClose,
  onPaid,
}: {
  sale: Sale;
  onClose: () => void;
  onPaid: (sale: Sale) => void;
}) {
  const { user } = useAuth();
  const canManage = !!user && (PAYMENT_ROLES as readonly string[]).includes(user.role);

  const [creatingOrder, setCreatingOrder] = useState(false);
  const [approvalUrl, setApprovalUrl] = useState<string | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [paid, setPaid] = useState(false);
  const [cancelled, setCancelled] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const cobro = params.get('cobro');
    const estado = params.get('estado');
    if (cobro === String(sale.id) && estado === 'cancelada') {
      setCancelled(true);
    }
  }, [sale.id]);

  async function handlePay() {
    setCreatingOrder(true);
    setError(null);
    setCancelled(false);
    try {
      const result = await createPaymentOrder(sale.id);
      setApprovalUrl(result.approvalUrl);
      if (result.approvalUrl) {
        window.open(result.approvalUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'PASARELA_NO_CONFIGURADA' || err.isServiceUnavailable) {
          setError('La pasarela de pagos no está configurada. Contacta al administrador.');
        } else {
          setError(err.message);
        }
      } else {
        setError('No se pudo crear la orden de pago');
      }
    } finally {
      setCreatingOrder(false);
    }
  }

  async function handleConfirm() {
    setCapturing(true);
    setError(null);
    try {
      await capturePayment(sale.id);
      setPaid(true);
      onPaid(sale);
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('No se pudo confirmar el pago');
      }
      setApprovalUrl(null);
    } finally {
      setCapturing(false);
    }
  }

  async function handleCancelSale() {
    if (!window.confirm('¿Anular esta venta? El stock se repondrá.')) return;
    setCancelling(true);
    setError(null);
    try {
      await cancelSale(sale.id);
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('No se pudo anular la venta');
      }
    } finally {
      setCancelling(false);
    }
  }

  const showConfirm = !!approvalUrl && !paid;

  return (
    <Modal open title={`Cobro venta #${sale.id}`} onClose={onClose}>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-stone-700">Total a cobrar</span>
          <span className="text-lg font-semibold tabular-nums text-stone-900">{money(sale.total)}</span>
        </div>

        <div className="rounded-md border border-stone-200 bg-stone-50 px-3 py-2 text-sm text-stone-700">
          Método: <span className="font-medium">Tarjeta (PayPal Sandbox)</span>
        </div>

        {cancelled && (
          <div role="alert" className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            El pago fue cancelado en PayPal. Puedes reintentar o anular la venta.
          </div>
        )}

        {error && (
          <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </div>
        )}

        {!showConfirm && !paid && (
          <div className="space-y-3">
            <p className="text-xs text-stone-500">
              Aprueba el pago en la ventana de PayPal (sandbox) y vuelve acá.
            </p>
            <button
              type="button"
              onClick={handlePay}
              disabled={creatingOrder || !canManage}
              className="w-full rounded-md bg-sky-700 px-3 py-2 text-sm font-medium text-white hover:bg-sky-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {creatingOrder ? <span className="inline-flex items-center gap-2"><Spinner label="Creando orden…" /></span> : 'Pagar con PayPal'}
            </button>
          </div>
        )}

        {showConfirm && (
          <div className="space-y-3">
            <p className="text-xs text-stone-500">
              Una vez aprobado el pago en PayPal, confirma acá para capturar el cobro.
            </p>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={capturing || !canManage}
              className="w-full rounded-md bg-emerald-600 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {capturing ? <span className="inline-flex items-center gap-2"><Spinner label="Confirmando…" /></span> : 'Ya aprobé el pago — confirmar'}
            </button>
            <button
              type="button"
              onClick={handlePay}
              disabled={creatingOrder}
              className="w-full rounded-md border border-stone-300 px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {creatingOrder ? 'Creando nueva orden…' : 'Reintentar con nueva orden'}
            </button>
          </div>
        )}

        {paid && (
          <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            <StatusBadge tone="success">Pagada</StatusBadge>
            <span className="ml-2">Venta #{sale.id} cobrada correctamente.</span>
          </div>
        )}

        <div className="border-t border-stone-200 pt-3">
          <button
            type="button"
            onClick={handleCancelSale}
            disabled={cancelling || !canManage}
            className="w-full rounded-md px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {cancelling ? 'Anulando…' : 'Anular venta'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
