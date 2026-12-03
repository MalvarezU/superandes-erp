import { Prisma } from '../../generated/prisma/client';
import { SalesService } from './sales.service';

const managerActor = {
  id: 2,
  name: 'Gerente Poblado',
  email: 'manager@superandes.test',
  role: 'MANAGER',
  branchId: 1,
  isActive: true,
} as any;

const saleRow = {
  id: 7,
  branchId: 1,
  customerId: null,
  userId: 2,
  occurredAt: new Date('2026-01-05T10:00:00.000Z'),
  total: new Prisma.Decimal('16800'),
  status: 'PAID',
  branch: { id: 1, name: 'Poblado' },
  customer: null,
  user: { id: 2, name: 'Gerente Poblado' },
  items: [
    {
      id: 1,
      productId: 1,
      quantity: 2,
      unitPrice: new Prisma.Decimal('8400'),
      unitCost: new Prisma.Decimal('5000'),
      product: { id: 1, sku: 'SKU-1', name: 'Arroz' },
    },
  ],
} as any;

function createService() {
  const tx = {
    branch: { findUnique: jest.fn().mockResolvedValue({ isActive: true }) },
    product: {
      findMany: jest.fn().mockResolvedValue([
        {
          id: 1,
          salePrice: new Prisma.Decimal('8400'),
          cost: new Prisma.Decimal('5000'),
          isActive: true,
        },
      ]),
    },
    inventory: {
      findMany: jest.fn().mockResolvedValue([{ productId: 1, quantity: 10 }]),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    sale: { create: jest.fn().mockResolvedValue(saleRow) },
    inventoryMovement: { create: jest.fn().mockResolvedValue({ id: 1 }) },
    auditLog: { create: jest.fn().mockResolvedValue({}) },
  } as any;

  const prisma = {
    $transaction: jest.fn(async (cb: (tx: any) => Promise<unknown>) => cb(tx)),
  } as any;
  const events = { emit: jest.fn() } as any;

  const service = new SalesService(prisma, events);
  return { service, prisma, tx, events };
}

describe('SalesService realtime emission', () => {
  it('create emits domain.sale.created post-commit with the sale branch', async () => {
    const { service, events } = createService();

    const result = await service.create(managerActor, {
      branchId: 1,
      paymentMethod: 'EFECTIVO',
      items: [{ productId: 1, quantity: 2 }],
    });

    expect(result.id).toBe(7);
    expect(events.emit).toHaveBeenCalledTimes(1);
    expect(events.emit).toHaveBeenCalledWith('domain.sale.created', {
      name: 'sale.created',
      branchId: 1,
      payload: {
        id: 7,
        status: 'PAID',
        total: 16800,
        branchName: 'Poblado',
        occurredAt: saleRow.occurredAt,
      },
    });
    expect(events.emit.mock.calls[0][0]).toBe('domain.sale.created');
  });

  it('create still succeeds when the broadcast fails', async () => {
    const { service, events } = createService();
    events.emit.mockImplementation(() => {
      throw new Error('event bus down');
    });

    const result = await service.create(managerActor, {
      branchId: 1,
      paymentMethod: 'EFECTIVO',
      items: [{ productId: 1, quantity: 2 }],
    });

    expect(result.id).toBe(7);
  });

  it('create does not emit when the transaction fails', async () => {
    const { service, prisma, events } = createService();
    prisma.$transaction.mockRejectedValue(new Error('db down'));

    await expect(
      service.create(managerActor, {
        branchId: 1,
        paymentMethod: 'EFECTIVO',
        items: [{ productId: 1, quantity: 2 }],
      }),
    ).rejects.toThrow('db down');
    expect(events.emit).not.toHaveBeenCalled();
  });
});
