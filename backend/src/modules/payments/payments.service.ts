import {
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Prisma } from '../../generated/prisma/client';
import type { SaleStatus } from '../../generated/prisma/enums';
import { ApiException } from '../../shared/api-exception';
import { PrismaService } from '../../shared/prisma.service';
import {
  domainChannel,
  type DomainEventData,
} from '../realtime/realtime.events';
import type { AuthUser } from '../auth/auth.types';
import { PaypalClient } from './paypal.client';
import type { PaymentResponseDto, CreateOrderResponseDto } from './dto/payments.responses';

const paymentSelect = {
  id: true,
  saleId: true,
  provider: true,
  providerOrderId: true,
  captureId: true,
  amount: true,
  currency: true,
  status: true,
  createdAt: true,
  updatedAt: true,
} as const;

type PaymentRow = Prisma.PaymentGetPayload<{ select: typeof paymentSelect }>;

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly paypal: PaypalClient,
    private readonly events: EventEmitter2,
  ) {}

  private resolveBranchId(
    actor: AuthUser,
    requestedBranchId?: number,
  ): number | undefined {
    if (actor.role === 'MANAGER' || actor.role === 'CASHIER') {
      if (actor.branchId === null) {
        throw new ApiException(
          HttpStatus.FORBIDDEN,
          'SIN_PERMISO',
          'Debes tener una sucursal asignada',
        );
      }
      if (
        requestedBranchId !== undefined &&
        requestedBranchId !== actor.branchId
      ) {
        throw new ApiException(
          HttpStatus.FORBIDDEN,
          'SIN_PERMISO',
          'No puedes operar con ventas de otra sucursal',
        );
      }
      return actor.branchId;
    }
    return requestedBranchId;
  }

  private async findSale(actor: AuthUser, saleId: number) {
    const branchId = this.resolveBranchId(actor);
    const sale = await this.prisma.sale.findFirst({
      where: {
        id: saleId,
        ...(branchId !== undefined ? { branchId } : {}),
      },
      include: {
        items: true,
        payment: { select: paymentSelect },
      },
    });
    if (!sale) {
      throw new ApiException(
        HttpStatus.NOT_FOUND,
        'VENTA_NO_ENCONTRADA',
        'La venta no existe',
      );
    }
    return sale;
  }

  private toPaymentResponse(row: PaymentRow): PaymentResponseDto {
    return {
      id: row.id,
      saleId: row.saleId,
      provider: row.provider,
      providerOrderId: row.providerOrderId,
      captureId: row.captureId,
      amount: row.amount.toNumber(),
      currency: row.currency,
      status: row.status,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  async createOrder(
    actor: AuthUser,
    saleId: number,
  ): Promise<CreateOrderResponseDto> {
    const sale = await this.findSale(actor, saleId);

    if (sale.status !== 'PENDING_PAYMENT') {
      throw new ApiException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'ESTADO_INVALIDO',
        'La venta no está pendiente de pago',
      );
    }

    const existingPayment = sale.payment;
    if (
      existingPayment &&
      existingPayment.status !== 'FAILED' &&
      existingPayment.status !== 'CANCELLED'
    ) {
      throw new ApiException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'PAGO_YA_PROCESADO',
        'Ya existe un pago activo para esta venta',
      );
    }

    const amount = sale.total.toFixed(2);
    const currency = 'USD';

    const order = await this.paypal.createOrder({
      amount,
      currency,
      referenceId: `SALE-${sale.id}`,
      saleId: sale.id,
    });

    let paymentRow: PaymentRow;
    if (existingPayment) {
      paymentRow = (await this.prisma.payment.update({
        where: { saleId: sale.id },
        data: {
          provider: 'paypal_sandbox',
          providerOrderId: order.orderId,
          captureId: null,
          amount: sale.total,
          currency,
          status: 'CREATED',
        },
        select: paymentSelect,
      })) as PaymentRow;
    } else {
      paymentRow = (await this.prisma.payment.create({
        data: {
          saleId: sale.id,
          provider: 'paypal_sandbox',
          providerOrderId: order.orderId,
          amount: sale.total,
          currency,
          status: 'CREATED',
        },
        select: paymentSelect,
      })) as PaymentRow;
    }

    return {
      paymentId: paymentRow.id,
      approvalUrl: order.approvalUrl,
    };
  }

  async capture(
    actor: AuthUser,
    saleId: number,
  ): Promise<PaymentResponseDto> {
    const sale = await this.findSale(actor, saleId);

    if (!sale.payment) {
      throw new ApiException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'ESTADO_INVALIDO',
        'No hay pago asociado a la venta',
      );
    }

    const payment = sale.payment;

    // Idempotent: already captured.
    if (payment.status === 'CAPTURED') {
      return this.toPaymentResponse(payment);
    }

    if (sale.status !== 'PENDING_PAYMENT') {
      throw new ApiException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'ESTADO_INVALIDO',
        'La venta no está pendiente de pago',
      );
    }

    let captureResult;
    try {
      captureResult = await this.paypal.captureOrder(payment.providerOrderId);
    } catch (error) {
      await this.prisma.payment.update({
        where: { id: payment.id },
        data: { status: 'FAILED' },
      });
      throw error;
    }

    if (captureResult.status !== 'COMPLETED') {
      await this.prisma.payment.update({
        where: { id: payment.id },
        data: { status: 'FAILED' },
      });
      throw new ApiException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'PASARELA_ERROR',
        'El pago no fue completado por la pasarela',
      );
    }

    const capturedAmount = new Prisma.Decimal(captureResult.amount);
    if (
      !capturedAmount.equals(sale.total) ||
      captureResult.currency !== payment.currency
    ) {
      await this.prisma.payment.update({
        where: { id: payment.id },
        data: { status: 'FAILED' },
      });
      throw new ApiException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'PASARELA_ERROR',
        'El monto capturado no coincide con el total de la venta',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.payment.update({
        where: { id: payment.id },
        data: { status: 'CAPTURED', captureId: captureResult.captureId },
      });
      await tx.sale.update({
        where: { id: sale.id },
        data: { status: 'PAID' },
      });
      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: 'PAYMENT_CAPTURED',
          entityType: 'Payment',
          entityId: payment.id,
          detail: {
            saleId: sale.id,
            captureId: captureResult.captureId,
            amount: captureResult.amount,
            currency: captureResult.currency,
          },
        },
      });
    });

    this.emitDomainEvent('sale.paid', {
      name: 'sale.paid',
      branchId: sale.branchId,
      payload: {
        id: sale.id,
        status: 'PAID',
        total: Number(sale.total),
        occurredAt: sale.occurredAt,
      },
    });

    const updated = await this.prisma.payment.findUnique({
      where: { id: payment.id },
      select: paymentSelect,
    });
    if (!updated) {
      throw new ApiException(
        HttpStatus.INTERNAL_SERVER_ERROR,
        'PASARELA_ERROR',
        'No se pudo recuperar el pago actualizado',
      );
    }
    return this.toPaymentResponse(updated as PaymentRow);
  }

  async cash(actor: AuthUser, saleId: number): Promise<{ saleId: number; status: SaleStatus }> {
    const sale = await this.findSale(actor, saleId);

    if (sale.status !== 'PENDING_PAYMENT') {
      throw new ApiException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'ESTADO_INVALIDO',
        'La venta no está pendiente de pago',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.sale.update({
        where: { id: sale.id },
        data: { status: 'PAID' },
      });
      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: 'PAYMENT_CASH',
          entityType: 'Sale',
          entityId: sale.id,
          detail: {
            saleId: sale.id,
            method: 'EFECTIVO',
          },
        },
      });
    });

    this.emitDomainEvent('sale.paid', {
      name: 'sale.paid',
      branchId: sale.branchId,
      payload: {
        id: sale.id,
        status: 'PAID',
        total: Number(sale.total),
        occurredAt: sale.occurredAt,
      },
    });

    return { saleId: sale.id, status: 'PAID' };
  }

  async cancel(
    actor: AuthUser,
    saleId: number,
  ): Promise<{ saleId: number; status: SaleStatus }> {
    const sale = await this.findSale(actor, saleId);

    if (sale.status !== 'PENDING_PAYMENT') {
      throw new ApiException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'ESTADO_INVALIDO',
        'La venta no está pendiente de pago',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.sale.update({
        where: { id: sale.id },
        data: { status: 'CANCELLED' },
      });

      const items = [...sale.items].sort(
        (left, right) => left.productId - right.productId,
      );
      for (const item of items) {
        await tx.inventory.updateMany({
          where: { productId: item.productId, branchId: sale.branchId },
          data: { quantity: { increment: item.quantity } },
        });
        await tx.inventoryMovement.create({
          data: {
            productId: item.productId,
            branchId: sale.branchId,
            type: 'ADJUSTMENT',
            quantity: item.quantity,
            reference: `CANCEL-SALE-${sale.id}`,
            userId: actor.id,
          },
        });
      }

      if (sale.payment) {
        await tx.payment.update({
          where: { id: sale.payment.id },
          data: { status: 'CANCELLED' },
        });
      }

      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: 'SALE_CANCELLED',
          entityType: 'Sale',
          entityId: sale.id,
          detail: {
            saleId: sale.id,
            branchId: sale.branchId,
            itemCount: sale.items.length,
            reason: 'ANULACION_VENTA',
          },
        },
      });
    });

    this.emitDomainEvent('sale.cancelled', {
      name: 'sale.cancelled',
      branchId: sale.branchId,
      payload: {
        id: sale.id,
        status: 'CANCELLED',
        total: Number(sale.total),
        occurredAt: sale.occurredAt,
      },
    });

    return { saleId: sale.id, status: 'CANCELLED' };
  }

  private emitDomainEvent(
    name: DomainEventData['name'],
    data: DomainEventData,
  ): void {
    try {
      this.events.emit(domainChannel(name), data);
    } catch (error) {
      this.logger.warn(
        `Realtime broadcast failed for ${name}: ${(error as Error)?.message ?? error}`,
      );
    }
  }

  async getPayment(
    actor: AuthUser,
    saleId: number,
  ): Promise<{
    saleId: number;
    saleStatus: SaleStatus;
    payment: PaymentResponseDto | null;
  }> {
    const sale = await this.findSale(actor, saleId);
    return {
      saleId: sale.id,
      saleStatus: sale.status as SaleStatus,
      payment: sale.payment
        ? this.toPaymentResponse(sale.payment as PaymentRow)
        : null,
    };
  }
}
