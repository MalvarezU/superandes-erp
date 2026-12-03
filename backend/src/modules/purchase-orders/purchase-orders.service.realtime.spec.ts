import { Prisma } from '../../generated/prisma/client';
import { PurchaseOrdersService } from './purchase-orders.service';

const buyerActor = {
  id: 7,
  name: 'Comprador',
  email: 'buyer@superandes.test',
  role: 'BUYER',
  branchId: null,
  isActive: true,
} as any;

const orderRow = {
  id: 4,
  supplierId: 2,
  branchId: 1,
  status: 'PENDING',
  createdAt: new Date('2026-01-05T10:00:00.000Z'),
  expectedDate: new Date('2026-01-20T00:00:00.000Z'),
  receivedDate: null,
  total: new Prisma.Decimal('25000'),
  supplier: { id: 2, name: 'Proveedor Andino' },
  branch: { id: 1, name: 'Poblado' },
  items: [
    {
      id: 1,
      productId: 1,
      quantity: 5,
      unitCost: new Prisma.Decimal('5000'),
      product: { id: 1, sku: 'SKU-1', name: 'Arroz' },
    },
  ],
} as any;

function createService() {
  const tx = {
    branch: { findUnique: jest.fn().mockResolvedValue({ isActive: true }) },
    supplier: { findUnique: jest.fn().mockResolvedValue({ isActive: true }) },
    product: {
      findMany: jest.fn().mockResolvedValue([{ id: 1, isActive: true }]),
    },
    purchaseOrder: {
      create: jest.fn().mockResolvedValue(orderRow),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      findUniqueOrThrow: jest.fn().mockResolvedValue(orderRow),
    },
    inventory: {
      upsert: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    inventoryMovement: { create: jest.fn().mockResolvedValue({ id: 9 }) },
    auditLog: { create: jest.fn().mockResolvedValue({}) },
  } as any;

  const prisma = {
    purchaseOrder: { findMany: jest.fn(), findFirst: jest.fn(), count: jest.fn() },
    $transaction: jest.fn(async (cb: (tx: any) => Promise<unknown>) => cb(tx)),
  } as any;
  const events = { emit: jest.fn() } as any;

  const service = new PurchaseOrdersService(prisma, events);
  return { service, prisma, tx, events };
}

const createInput = {
  supplierId: 2,
  branchId: 1,
  expectedDate: '2026-01-20T00:00:00.000+00:00',
  items: [{ productId: 1, quantity: 5, unitCost: 5000 }],
};

describe('PurchaseOrdersService realtime emission', () => {
  it('create emits domain.purchase-order.created post-commit', async () => {
    const { service, events } = createService();

    const result = await service.create(buyerActor, createInput);

    expect(result.id).toBe(4);
    expect(events.emit).toHaveBeenCalledTimes(1);
    expect(events.emit).toHaveBeenCalledWith(
      'domain.purchase-order.created',
      expect.objectContaining({
        name: 'purchase-order.created',
        branchId: 1,
      }),
    );
    expect(events.emit.mock.calls[0][1].payload).toMatchObject({
      id: 4,
      status: 'PENDING',
      branchName: 'Poblado',
    });
  });

  it('updateStatus to SENT emits domain.purchase-order.sent', async () => {
    const { service, prisma, tx, events } = createService();
    prisma.purchaseOrder.findFirst.mockResolvedValue({
      ...orderRow,
      status: 'PENDING',
    } as any);
    tx.purchaseOrder.findUniqueOrThrow.mockResolvedValue({
      ...orderRow,
      status: 'SENT',
    } as any);

    await service.updateStatus(buyerActor, 4, { status: 'SENT' });

    expect(events.emit).toHaveBeenCalledWith(
      'domain.purchase-order.sent',
      expect.objectContaining({
        name: 'purchase-order.sent',
        branchId: 1,
      }),
    );
  });

  it('updateStatus to CANCELLED emits domain.purchase-order.cancelled', async () => {
    const { service, prisma, tx, events } = createService();
    prisma.purchaseOrder.findFirst.mockResolvedValue({
      ...orderRow,
      status: 'SENT',
    } as any);
    tx.purchaseOrder.findUniqueOrThrow.mockResolvedValue({
      ...orderRow,
      status: 'CANCELLED',
    } as any);

    await service.updateStatus(buyerActor, 4, { status: 'CANCELLED' });

    expect(events.emit).toHaveBeenCalledWith(
      'domain.purchase-order.cancelled',
      expect.objectContaining({
        name: 'purchase-order.cancelled',
        branchId: 1,
      }),
    );
  });

  it('receive emits domain.purchase-order.received post-commit', async () => {
    const { service, prisma, tx, events } = createService();
    prisma.purchaseOrder.findFirst.mockResolvedValue({
      ...orderRow,
      status: 'SENT',
    } as any);
    tx.purchaseOrder.findUniqueOrThrow.mockResolvedValue({
      ...orderRow,
      status: 'RECEIVED',
      receivedDate: new Date('2026-01-10T00:00:00.000Z'),
    } as any);

    await service.receive(buyerActor, 4);

    expect(events.emit).toHaveBeenCalledWith(
      'domain.purchase-order.received',
      expect.objectContaining({
        name: 'purchase-order.received',
        branchId: 1,
      }),
    );
    expect(events.emit.mock.calls[0][1].payload).toMatchObject({
      id: 4,
      status: 'RECEIVED',
    });
  });

  it('operation still succeeds when the broadcast fails', async () => {
    const { service, events } = createService();
    events.emit.mockImplementation(() => {
      throw new Error('event bus down');
    });

    const result = await service.create(buyerActor, createInput);

    expect(result.id).toBe(4);
  });
});
