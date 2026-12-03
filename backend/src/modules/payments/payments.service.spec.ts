import { HttpStatus } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { ApiException } from '../../shared/api-exception';
import { PaymentsService } from './payments.service';

const cashierActor = {
  id: 3,
  name: 'Cajero Poblado',
  email: 'cashier@superandes.test',
  role: 'CASHIER',
  branchId: 1,
  isActive: true,
} as any;

function makeSale(overrides: Record<string, unknown> = {}) {
  return {
    id: 10,
    branchId: 1,
    total: new Prisma.Decimal('8400'),
    status: 'PENDING_PAYMENT',
    items: [
      { productId: 1, quantity: 2 },
      { productId: 2, quantity: 1 },
    ],
    payment: null,
    ...overrides,
  } as any;
}

function makePayment(overrides: Record<string, unknown> = {}) {
  return {
    id: 5,
    saleId: 10,
    provider: 'paypal_sandbox',
    providerOrderId: 'ORDER-1',
    captureId: null,
    amount: new Prisma.Decimal('8400'),
    currency: 'USD',
    status: 'CREATED',
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  } as any;
}

function createService() {
  const tx = {
    payment: { update: jest.fn().mockResolvedValue({}) },
    sale: { update: jest.fn().mockResolvedValue({}) },
    auditLog: { create: jest.fn().mockResolvedValue({}) },
    inventory: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    inventoryMovement: { create: jest.fn().mockResolvedValue({}) },
  } as any;

  const prisma = {
    sale: { findFirst: jest.fn() },
    payment: {
      create: jest.fn(),
      update: jest.fn(),
      findUnique: jest.fn(),
    },
    $transaction: jest.fn(async (cb: (tx: any) => Promise<unknown>) => cb(tx)),
  } as any;

  const paypal = {
    createOrder: jest.fn(),
    captureOrder: jest.fn(),
  } as any;

  const events = { emit: jest.fn() } as any;

  const service = new PaymentsService(prisma, paypal, events);
  return { service, prisma, paypal, tx, events };
}

describe('PaymentsService', () => {
  it('createOrder: pending sale -> creates CREATED payment and returns approvalUrl', async () => {
    const { service, prisma, paypal } = createService();
    const sale = makeSale();
    prisma.sale.findFirst.mockResolvedValue(sale);
    paypal.createOrder.mockResolvedValue({
      orderId: 'ORDER-1',
      approvalUrl: 'https://approve',
    });
    prisma.payment.create.mockResolvedValue(makePayment());

    const result = await service.createOrder(cashierActor, 10);

    expect(paypal.createOrder).toHaveBeenCalledWith({
      amount: '8400.00',
      currency: 'USD',
      referenceId: 'SALE-10',
      saleId: 10,
    });
    expect(prisma.payment.create).toHaveBeenCalled();
    expect(result).toEqual({ paymentId: 5, approvalUrl: 'https://approve' });
  });

  it('createOrder: paid sale -> ESTADO_INVALIDO', async () => {
    const { service, prisma } = createService();
    prisma.sale.findFirst.mockResolvedValue(makeSale({ status: 'PAID' }));

    await expect(service.createOrder(cashierActor, 10)).rejects.toMatchObject({
      response: { error: { codigo: 'ESTADO_INVALIDO' } },
    });
  });

  it('createOrder: sale in another branch -> not found', async () => {
    const { service, prisma } = createService();
    prisma.sale.findFirst.mockResolvedValue(null);

    await expect(service.createOrder(cashierActor, 10)).rejects.toMatchObject({
      response: { error: { codigo: 'VENTA_NO_ENCONTRADA' } },
    });
  });

  it('createOrder: active payment already exists -> PAGO_YA_PROCESADO', async () => {
    const { service, prisma } = createService();
    prisma.sale.findFirst.mockResolvedValue(
      makeSale({ payment: makePayment({ status: 'CREATED' }) }),
    );

    await expect(service.createOrder(cashierActor, 10)).rejects.toMatchObject({
      response: { error: { codigo: 'PAGO_YA_PROCESADO' } },
    });
  });

  it('createOrder: reuses failed payment row instead of creating', async () => {
    const { service, prisma, paypal } = createService();
    prisma.sale.findFirst.mockResolvedValue(
      makeSale({ payment: makePayment({ status: 'FAILED' }) }),
    );
    paypal.createOrder.mockResolvedValue({
      orderId: 'ORDER-2',
      approvalUrl: 'https://approve2',
    });
    prisma.payment.update.mockResolvedValue(makePayment({ providerOrderId: 'ORDER-2' }));

    const result = await service.createOrder(cashierActor, 10);

    expect(prisma.payment.create).not.toHaveBeenCalled();
    expect(prisma.payment.update).toHaveBeenCalled();
    expect(result.approvalUrl).toBe('https://approve2');
  });

  it('capture: completed paypal -> CAPTURED, sale PAID, audit log', async () => {
    const { service, prisma, paypal, tx } = createService();
    const payment = makePayment({ status: 'CREATED' });
    prisma.sale.findFirst.mockResolvedValue(
      makeSale({ status: 'PENDING_PAYMENT', payment }),
    );
    paypal.captureOrder.mockResolvedValue({
      status: 'COMPLETED',
      captureId: 'CAP-1',
      amount: '8400.00',
      currency: 'USD',
    });
    prisma.payment.findUnique.mockResolvedValue(
      makePayment({ status: 'CAPTURED', captureId: 'CAP-1' }),
    );

    const result = await service.capture(cashierActor, 10);

    expect(paypal.captureOrder).toHaveBeenCalledWith('ORDER-1');
    expect(tx.payment.update).toHaveBeenCalledWith({
      where: { id: 5 },
      data: { status: 'CAPTURED', captureId: 'CAP-1' },
    });
    expect(tx.sale.update).toHaveBeenCalledWith({
      where: { id: 10 },
      data: { status: 'PAID' },
    });
    expect(tx.auditLog.create).toHaveBeenCalled();
    expect(result.status).toBe('CAPTURED');
    expect(result.captureId).toBe('CAP-1');
  });

  it('capture: idempotent when already CAPTURED (no re-capture)', async () => {
    const { service, prisma, paypal } = createService();
    const payment = makePayment({ status: 'CAPTURED', captureId: 'CAP-1' });
    prisma.sale.findFirst.mockResolvedValue(
      makeSale({ status: 'PAID', payment }),
    );

    const result = await service.capture(cashierActor, 10);

    expect(paypal.captureOrder).not.toHaveBeenCalled();
    expect(result.status).toBe('CAPTURED');
  });

  it('capture: paypal returns FAILED -> payment FAILED + PASARELA_ERROR', async () => {
    const { service, prisma, paypal } = createService();
    const payment = makePayment({ status: 'CREATED' });
    prisma.sale.findFirst.mockResolvedValue(
      makeSale({ status: 'PENDING_PAYMENT', payment }),
    );
    paypal.captureOrder.mockResolvedValue({
      status: 'VOIDED',
      captureId: '',
      amount: '',
      currency: '',
    });
    prisma.payment.update.mockResolvedValue({});

    await expect(service.capture(cashierActor, 10)).rejects.toMatchObject({
      response: { error: { codigo: 'PASARELA_ERROR' } },
    });
    expect(prisma.payment.update).toHaveBeenCalledWith({
      where: { id: 5 },
      data: { status: 'FAILED' },
    });
  });

  it('capture: captured amount mismatch -> payment FAILED + PASARELA_ERROR', async () => {
    const { service, prisma, paypal } = createService();
    const payment = makePayment({ status: 'CREATED' });
    prisma.sale.findFirst.mockResolvedValue(
      makeSale({ status: 'PENDING_PAYMENT', payment }),
    );
    paypal.captureOrder.mockResolvedValue({
      status: 'COMPLETED',
      captureId: 'CAP-2',
      amount: '100.00',
      currency: 'USD',
    });
    prisma.payment.update.mockResolvedValue({});

    await expect(service.capture(cashierActor, 10)).rejects.toMatchObject({
      response: { error: { codigo: 'PASARELA_ERROR' } },
    });
    expect(prisma.payment.update).toHaveBeenCalledWith({
      where: { id: 5 },
      data: { status: 'FAILED' },
    });
  });

  it('capture: paypal throws -> payment FAILED + rethrow', async () => {
    const { service, prisma, paypal } = createService();
    const payment = makePayment({ status: 'CREATED' });
    prisma.sale.findFirst.mockResolvedValue(
      makeSale({ status: 'PENDING_PAYMENT', payment }),
    );
    const err = new ApiException(
      HttpStatus.BAD_GATEWAY,
      'PASARELA_ERROR',
      'boom',
    );
    paypal.captureOrder.mockRejectedValue(err);
    prisma.payment.update.mockResolvedValue({});

    await expect(service.capture(cashierActor, 10)).rejects.toBe(err);
    expect(prisma.payment.update).toHaveBeenCalledWith({
      where: { id: 5 },
      data: { status: 'FAILED' },
    });
  });

  it('capture: no payment -> ESTADO_INVALIDO', async () => {
    const { service, prisma } = createService();
    prisma.sale.findFirst.mockResolvedValue(
      makeSale({ status: 'PENDING_PAYMENT', payment: null }),
    );

    await expect(service.capture(cashierActor, 10)).rejects.toMatchObject({
      response: { error: { codigo: 'ESTADO_INVALIDO' } },
    });
  });

  it('cash: pending sale -> PAID + audit log', async () => {
    const { service, prisma, tx } = createService();
    prisma.sale.findFirst.mockResolvedValue(
      makeSale({ status: 'PENDING_PAYMENT' }),
    );

    const result = await service.cash(cashierActor, 10);

    expect(tx.sale.update).toHaveBeenCalledWith({
      where: { id: 10 },
      data: { status: 'PAID' },
    });
    expect(tx.auditLog.create).toHaveBeenCalled();
    expect(result).toEqual({ saleId: 10, status: 'PAID' });
  });

  it('cash: paid sale -> ESTADO_INVALIDO', async () => {
    const { service, prisma } = createService();
    prisma.sale.findFirst.mockResolvedValue(makeSale({ status: 'PAID' }));

    await expect(service.cash(cashierActor, 10)).rejects.toMatchObject({
      response: { error: { codigo: 'ESTADO_INVALIDO' } },
    });
  });

  it('cancel: pending sale -> CANCELLED + stock restored + movement + audit', async () => {
    const { service, prisma, tx } = createService();
    prisma.sale.findFirst.mockResolvedValue(
      makeSale({
        status: 'PENDING_PAYMENT',
        items: [
          { productId: 1, quantity: 2 },
          { productId: 2, quantity: 1 },
        ],
        payment: makePayment({ status: 'CREATED' }),
      }),
    );

    const result = await service.cancel(cashierActor, 10);

    expect(tx.sale.update).toHaveBeenCalledWith({
      where: { id: 10 },
      data: { status: 'CANCELLED' },
    });
    expect(tx.inventory.updateMany).toHaveBeenCalledTimes(2);
    expect(tx.inventoryMovement.create).toHaveBeenCalledTimes(2);
    expect(tx.payment.update).toHaveBeenCalledWith({
      where: { id: 5 },
      data: { status: 'CANCELLED' },
    });
    expect(tx.auditLog.create).toHaveBeenCalled();
    expect(result).toEqual({ saleId: 10, status: 'CANCELLED' });
  });

  it('cancel: paid sale -> ESTADO_INVALIDO', async () => {
    const { service, prisma } = createService();
    prisma.sale.findFirst.mockResolvedValue(makeSale({ status: 'PAID' }));

    await expect(service.cancel(cashierActor, 10)).rejects.toMatchObject({
      response: { error: { codigo: 'ESTADO_INVALIDO' } },
    });
  });

  it('getPayment: returns payment + sale status', async () => {
    const { service, prisma } = createService();
    prisma.sale.findFirst.mockResolvedValue(
      makeSale({
        status: 'PENDING_PAYMENT',
        payment: makePayment({ status: 'CREATED' }),
      }),
    );

    const result = await service.getPayment(cashierActor, 10);

    expect(result).toMatchObject({
      saleId: 10,
      saleStatus: 'PENDING_PAYMENT',
      payment: { id: 5, status: 'CREATED' },
    });
  });

  it('getPayment: no payment -> null', async () => {
    const { service, prisma } = createService();
    prisma.sale.findFirst.mockResolvedValue(makeSale({ payment: null }));

    const result = await service.getPayment(cashierActor, 10);

    expect(result.payment).toBeNull();
  });
});
