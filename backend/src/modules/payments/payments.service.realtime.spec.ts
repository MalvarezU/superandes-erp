import { Prisma } from '../../generated/prisma/client';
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
    occurredAt: new Date('2026-01-05T10:00:00.000Z'),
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

  const paypal = { createOrder: jest.fn(), captureOrder: jest.fn() } as any;
  const events = { emit: jest.fn() } as any;

  const service = new PaymentsService(prisma, paypal, events);
  return { service, prisma, paypal, tx, events };
}

describe('PaymentsService realtime emission', () => {
  it('capture emits domain.sale.paid post-commit with the sale branch', async () => {
    const { service, prisma, paypal, events } = createService();
    prisma.sale.findFirst.mockResolvedValue(
      makeSale({
        status: 'PENDING_PAYMENT',
        payment: makePayment({ status: 'CREATED' }),
      }),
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

    await service.capture(cashierActor, 10);

    expect(events.emit).toHaveBeenCalledTimes(1);
    expect(events.emit).toHaveBeenCalledWith(
      'domain.sale.paid',
      expect.objectContaining({ name: 'sale.paid', branchId: 1 }),
    );
    expect(events.emit.mock.calls[0][1].payload).toMatchObject({
      id: 10,
      status: 'PAID',
      total: 8400,
    });
  });

  it('cash emits domain.sale.paid post-commit', async () => {
    const { service, prisma, events } = createService();
    prisma.sale.findFirst.mockResolvedValue(
      makeSale({ status: 'PENDING_PAYMENT' }),
    );

    await service.cash(cashierActor, 10);

    expect(events.emit).toHaveBeenCalledWith(
      'domain.sale.paid',
      expect.objectContaining({ name: 'sale.paid', branchId: 1 }),
    );
  });

  it('cancel emits domain.sale.cancelled post-commit', async () => {
    const { service, prisma, events } = createService();
    prisma.sale.findFirst.mockResolvedValue(
      makeSale({
        status: 'PENDING_PAYMENT',
        payment: makePayment({ status: 'CREATED' }),
      }),
    );

    await service.cancel(cashierActor, 10);

    expect(events.emit).toHaveBeenCalledWith(
      'domain.sale.cancelled',
      expect.objectContaining({ name: 'sale.cancelled', branchId: 1 }),
    );
    expect(events.emit.mock.calls[0][1].payload).toMatchObject({
      id: 10,
      status: 'CANCELLED',
    });
  });

  it('operation still succeeds when the broadcast fails', async () => {
    const { service, prisma, events } = createService();
    prisma.sale.findFirst.mockResolvedValue(
      makeSale({ status: 'PENDING_PAYMENT' }),
    );
    events.emit.mockImplementation(() => {
      throw new Error('event bus down');
    });

    const result = await service.cash(cashierActor, 10);

    expect(result).toEqual({ saleId: 10, status: 'PAID' });
  });
});
