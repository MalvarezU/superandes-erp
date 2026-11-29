import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { PrismaService } from '../src/shared/prisma.service';
import request from 'supertest';
import type { App } from 'supertest/types';

const demoPassword = 'Demo2026!';
const runDatabaseTests = process.env.RUN_DB_E2E === 'true';
const describeDatabase = runDatabaseTests ? describe : describe.skip;

type Role = 'ADMIN' | 'MANAGER' | 'CASHIER' | 'BUYER';

describeDatabase('Sales and purchase orders acceptance (database e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let tokens: Record<Role, string>;
  let productIds: number[] = [];
  let fixtureSequence = 0;

  const authorization = (token: string) => `Bearer ${token}`;

  const login = async (email: string): Promise<string> => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password: demoPassword })
      .expect(200);
    return response.body.accessToken as string;
  };

  const stock = async (productId: number, branchId = 1): Promise<number> => {
    const row = await prisma.inventory.findUnique({
      where: { productId_branchId: { productId, branchId } },
      select: { quantity: true },
    });
    return row?.quantity ?? -1;
  };

  const setStock = async (
    productId: number,
    quantity: number,
    branchId = 1,
  ): Promise<void> => {
    await prisma.inventory.update({
      where: { productId_branchId: { productId, branchId } },
      data: { quantity },
    });
  };

  const salePayload = (
    overrides: Record<string, unknown> = {},
  ): Record<string, unknown> => ({
    branchId: 1,
    items: [{ productId: productIds[0], quantity: 2 }],
    ...overrides,
  });

  const orderPayload = (
    overrides: Record<string, unknown> = {},
  ): Record<string, unknown> => ({
    supplierId: 1,
    branchId: 1,
    expectedDate: new Date(Date.now() + 86_400_000).toISOString(),
    items: [{ productId: productIds[0], quantity: 4, unitCost: 3000 }],
    ...overrides,
  });

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    tokens = {
      ADMIN: await login('admin@superandes.test'),
      MANAGER: await login('manager.poblado@superandes.test'),
      CASHIER: await login('cashier@superandes.test'),
      BUYER: await login('buyer@superandes.test'),
    };
  });

  beforeEach(async () => {
    fixtureSequence += 1;
    const suffix = `${Date.now()}-${fixtureSequence}`;
    const products = await Promise.all([
      prisma.product.create({
        data: {
          sku: `CP-SALE-A-${suffix}`,
          name: `Acceptance product A ${suffix}`,
          categoryId: 1,
          salePrice: 4200,
          cost: 3100,
          minStock: 5,
        },
      }),
      prisma.product.create({
        data: {
          sku: `CP-SALE-B-${suffix}`,
          name: `Acceptance product B ${suffix}`,
          categoryId: 1,
          salePrice: 7800,
          cost: 5700,
          minStock: 5,
        },
      }),
    ]);
    productIds = products.map((product) => product.id);
    await prisma.inventory.createMany({
      data: [
        { productId: productIds[0], branchId: 1, quantity: 10 },
        { productId: productIds[1], branchId: 1, quantity: 10 },
        { productId: productIds[0], branchId: 2, quantity: 20 },
        { productId: productIds[1], branchId: 2, quantity: 20 },
      ],
    });
  });

  afterEach(async () => {
    if (productIds.length === 0) return;
    const productFilter = { productId: { in: productIds } };
    const [sales, orders] = await Promise.all([
      prisma.sale.findMany({
        where: { items: { some: productFilter } },
        select: { id: true },
      }),
      prisma.purchaseOrder.findMany({
        where: { items: { some: productFilter } },
        select: { id: true },
      }),
    ]);
    const saleIds = sales.map((sale) => sale.id);
    const orderIds = orders.map((order) => order.id);
    await prisma.auditLog.deleteMany({
      where: {
        OR: [
          { entityType: 'Sale', entityId: { in: saleIds } },
          { entityType: 'PurchaseOrder', entityId: { in: orderIds } },
        ],
      },
    });
    await prisma.inventoryMovement.deleteMany({ where: productFilter });
    await prisma.sale.deleteMany({ where: { id: { in: saleIds } } });
    await prisma.purchaseOrder.deleteMany({
      where: { id: { in: orderIds } },
    });
    await prisma.inventory.deleteMany({
      where: { productId: { in: productIds } },
    });
    await prisma.product.deleteMany({ where: { id: { in: productIds } } });
    productIds = [];
  });

  afterAll(async () => {
    await app.close();
  });

  it('CP-04 creates a sale, frozen items, stock movement and audit atomically', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/sales')
      .set('Authorization', authorization(tokens.CASHIER))
      .send(salePayload({ customerId: 1 }))
      .expect(201);

    expect(response.body).toMatchObject({
      branchId: 1,
      customerId: 1,
      total: 8400,
      items: [
        {
          productId: productIds[0],
          quantity: 2,
          unitPrice: 4200,
          unitCost: 3100,
        },
      ],
    });
    expect(await stock(productIds[0])).toBe(8);

    const movement = await prisma.inventoryMovement.findFirst({
      where: {
        productId: productIds[0],
        reference: `SALE-${response.body.id}`,
      },
    });
    expect(movement).toMatchObject({ type: 'SALE', quantity: -2, branchId: 1 });
    const audit = await prisma.auditLog.findFirst({
      where: { entityType: 'Sale', entityId: response.body.id },
    });
    expect(audit?.action).toBe('SALE_CREATED');
  });

  it('CP-05 rejects insufficient stock without changing inventory', async () => {
    await setStock(productIds[0], 3);
    await request(app.getHttpServer())
      .post('/api/v1/sales')
      .set('Authorization', authorization(tokens.CASHIER))
      .send(salePayload({ items: [{ productId: productIds[0], quantity: 5 }] }))
      .expect(422)
      .expect(({ body }) => {
        expect(body.error.codigo).toBe('STOCK_INSUFICIENTE');
      });

    expect(await stock(productIds[0])).toBe(3);
    expect(
      await prisma.sale.count({
        where: { items: { some: { productId: productIds[0] } } },
      }),
    ).toBe(0);
    expect(
      await prisma.inventoryMovement.count({
        where: { productId: productIds[0] },
      }),
    ).toBe(0);
  });

  it('CP-06 rolls back every item when a later item has no stock', async () => {
    await setStock(productIds[0], 5);
    await setStock(productIds[1], 0);
    await request(app.getHttpServer())
      .post('/api/v1/sales')
      .set('Authorization', authorization(tokens.CASHIER))
      .send(
        salePayload({
          items: [
            { productId: productIds[0], quantity: 2 },
            { productId: productIds[1], quantity: 1 },
          ],
        }),
      )
      .expect(422);

    expect(await stock(productIds[0])).toBe(5);
    expect(await stock(productIds[1])).toBe(0);
    expect(
      await prisma.sale.count({
        where: { items: { some: { productId: { in: productIds } } } },
      }),
    ).toBe(0);
    expect(
      await prisma.inventoryMovement.count({
        where: { productId: { in: productIds } },
      }),
    ).toBe(0);
  });

  it('CP-07 ignores a manipulated total and stores the server total', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/sales')
      .set('Authorization', authorization(tokens.CASHIER))
      .send(
        salePayload({
          total: 1,
          items: [
            { productId: productIds[0], quantity: 2 },
            { productId: productIds[1], quantity: 1 },
          ],
        }),
      )
      .expect(201);

    expect(response.body.total).toBe(16200);
    const stored = await prisma.sale.findUniqueOrThrow({
      where: { id: response.body.id },
      select: { total: true },
    });
    expect(stored.total.toNumber()).toBe(16200);
  });

  it('CP-29 allows only one concurrent sale for the last unit', async () => {
    await setStock(productIds[0], 1);
    const payload = salePayload({
      items: [{ productId: productIds[0], quantity: 1 }],
    });
    const results = await Promise.allSettled([
      request(app.getHttpServer())
        .post('/api/v1/sales')
        .set('Authorization', authorization(tokens.CASHIER))
        .send(payload),
      request(app.getHttpServer())
        .post('/api/v1/sales')
        .set('Authorization', authorization(tokens.CASHIER))
        .send(payload),
    ]);
    const statuses: number[] = results.map((result) =>
      result.status === 'fulfilled'
        ? result.value.status
        : (result.reason.status as number),
    );
    expect(statuses.sort((left, right) => left - right)).toEqual([201, 422]);
    const successful =
      results[0].status === 'fulfilled' ? results[0] : results[1];
    if (successful.status !== 'fulfilled') {
      throw new Error('Expected one successful sale');
    }
    const saleId = successful.value.body.id as number;
    expect(await stock(productIds[0])).toBe(0);
    expect(
      await prisma.sale.count({
        where: { items: { some: { productId: productIds[0] } } },
      }),
    ).toBe(1);
    expect(
      await prisma.inventoryMovement.count({
        where: { productId: productIds[0] },
      }),
    ).toBe(1);
    expect(
      await prisma.auditLog.count({
        where: { entityType: 'Sale', entityId: saleId, action: 'SALE_CREATED' },
      }),
    ).toBe(1);
  });

  it('rejects future and out-of-seed sale dates with 422', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/sales')
      .set('Authorization', authorization(tokens.CASHIER))
      .send(
        salePayload({
          occurredAt: new Date(Date.now() + 86_400_000).toISOString(),
        }),
      )
      .expect(422)
      .expect(({ body }) => {
        expect(body.error.codigo).toBe('FECHA_VENTA_INVALIDA');
      });
    await request(app.getHttpServer())
      .post('/api/v1/sales')
      .set('Authorization', authorization(tokens.CASHIER))
      .send(salePayload({ occurredAt: '2025-12-31T23:59:59.999Z' }))
      .expect(422);
    expect(await stock(productIds[0])).toBe(10);
  });

  it('supports optional customers, filtered pagination and sale detail', async () => {
    const created = await request(app.getHttpServer())
      .post('/api/v1/sales')
      .set('Authorization', authorization(tokens.CASHIER))
      .send(salePayload({ occurredAt: '2026-02-01T12:00:00.000Z' }))
      .expect(201);
    expect(created.body.customerId).toBeNull();

    const listed = await request(app.getHttpServer())
      .get('/api/v1/sales')
      .query({
        branchId: 1,
        from: '2026-02-01T00:00:00.000Z',
        to: '2026-02-01T23:59:59.999Z',
        page: 1,
        pageSize: 10,
      })
      .set('Authorization', authorization(tokens.MANAGER))
      .expect(200);
    expect(listed.body.items.map((item: { id: number }) => item.id)).toContain(
      created.body.id,
    );

    await request(app.getHttpServer())
      .get(`/api/v1/sales/${created.body.id}`)
      .set('Authorization', authorization(tokens.CASHIER))
      .expect(200)
      .expect(({ body }) => {
        expect(body.id).toBe(created.body.id);
        expect(body.items).toHaveLength(1);
      });
  });

  it('enforces sales roles and manager/cashier branch scope', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/sales')
      .set('Authorization', authorization(tokens.BUYER))
      .expect(403);
    await request(app.getHttpServer())
      .post('/api/v1/sales')
      .set('Authorization', authorization(tokens.CASHIER))
      .send(salePayload({ branchId: 2 }))
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/sales')
      .query({ branchId: 2 })
      .set('Authorization', authorization(tokens.MANAGER))
      .expect(403);
  });

  it('CP-09 creates, sends and receives a purchase order once', async () => {
    const created = await request(app.getHttpServer())
      .post('/api/v1/purchase-orders')
      .set('Authorization', authorization(tokens.BUYER))
      .send(orderPayload({ total: 1 }))
      .expect(201);
    expect(created.body).toMatchObject({
      status: 'PENDING',
      total: 12000,
      items: [{ productId: productIds[0], quantity: 4, unitCost: 3000 }],
    });

    await request(app.getHttpServer())
      .patch(`/api/v1/purchase-orders/${created.body.id}/status`)
      .set('Authorization', authorization(tokens.BUYER))
      .send({ status: 'SENT' })
      .expect(200)
      .expect(({ body }) => {
        expect(body.status).toBe('SENT');
      });

    const received = await request(app.getHttpServer())
      .post(`/api/v1/purchase-orders/${created.body.id}/receive`)
      .set('Authorization', authorization(tokens.BUYER))
      .expect(200);
    expect(received.body).toMatchObject({
      status: 'RECEIVED',
      isLate: false,
      receivedDate: expect.any(String),
    });
    expect(await stock(productIds[0])).toBe(14);
    const movement = await prisma.inventoryMovement.findFirst({
      where: {
        productId: productIds[0],
        reference: `PURCHASE-ORDER-${created.body.id}`,
      },
    });
    expect(movement).toMatchObject({ type: 'PURCHASE', quantity: 4 });
    const audit = await prisma.auditLog.findFirst({
      where: {
        entityType: 'PurchaseOrder',
        entityId: created.body.id,
        action: 'PURCHASE_ORDER_RECEIVED',
      },
    });
    expect(audit?.action).toBe('PURCHASE_ORDER_RECEIVED');
  });

  it('CP-10 rejects a second receipt without duplicating stock', async () => {
    const created = await request(app.getHttpServer())
      .post('/api/v1/purchase-orders')
      .set('Authorization', authorization(tokens.BUYER))
      .send(orderPayload())
      .expect(201);
    await request(app.getHttpServer())
      .patch(`/api/v1/purchase-orders/${created.body.id}/status`)
      .set('Authorization', authorization(tokens.BUYER))
      .send({ status: 'SENT' })
      .expect(200);
    await request(app.getHttpServer())
      .post(`/api/v1/purchase-orders/${created.body.id}/receive`)
      .set('Authorization', authorization(tokens.BUYER))
      .expect(200);
    await request(app.getHttpServer())
      .post(`/api/v1/purchase-orders/${created.body.id}/receive`)
      .set('Authorization', authorization(tokens.BUYER))
      .expect(409)
      .expect(({ body }) => {
        expect(body.error.codigo).toBe('ORDEN_NO_RECIBIBLE');
      });
    expect(await stock(productIds[0])).toBe(14);
    expect(
      await prisma.inventoryMovement.count({
        where: {
          productId: productIds[0],
          reference: `PURCHASE-ORDER-${created.body.id}`,
        },
      }),
    ).toBe(1);
  });

  it('CP-11 rejects invalid transitions from a received order', async () => {
    const created = await request(app.getHttpServer())
      .post('/api/v1/purchase-orders')
      .set('Authorization', authorization(tokens.BUYER))
      .send(orderPayload())
      .expect(201);
    await request(app.getHttpServer())
      .patch(`/api/v1/purchase-orders/${created.body.id}/status`)
      .set('Authorization', authorization(tokens.BUYER))
      .send({ status: 'SENT' })
      .expect(200);
    await request(app.getHttpServer())
      .post(`/api/v1/purchase-orders/${created.body.id}/receive`)
      .set('Authorization', authorization(tokens.BUYER))
      .expect(200);
    await request(app.getHttpServer())
      .patch(`/api/v1/purchase-orders/${created.body.id}/status`)
      .set('Authorization', authorization(tokens.BUYER))
      .send({ status: 'PENDING' })
      .expect(409)
      .expect(({ body }) => {
        expect(body.error.codigo).toBe('TRANSICION_ESTADO_INVALIDA');
      });
    const stored = await prisma.purchaseOrder.findUniqueOrThrow({
      where: { id: created.body.id },
      select: { status: true },
    });
    expect(stored.status).toBe('RECEIVED');
  });

  it('CP-12 marks a receipt as late when receivedDate is after expectedDate', async () => {
    const created = await request(app.getHttpServer())
      .post('/api/v1/purchase-orders')
      .set('Authorization', authorization(tokens.BUYER))
      .send(orderPayload({ expectedDate: '2026-01-02T09:00:00.000Z' }))
      .expect(201);
    await request(app.getHttpServer())
      .patch(`/api/v1/purchase-orders/${created.body.id}/status`)
      .set('Authorization', authorization(tokens.BUYER))
      .send({ status: 'SENT' })
      .expect(200);
    const received = await request(app.getHttpServer())
      .post(`/api/v1/purchase-orders/${created.body.id}/receive`)
      .set('Authorization', authorization(tokens.BUYER))
      .expect(200);
    expect(received.body.isLate).toBe(true);
    expect(new Date(received.body.receivedDate).getTime()).toBeGreaterThan(
      new Date(received.body.expectedDate).getTime(),
    );
  });

  it('allows cancellation only from pending or sent orders', async () => {
    const pending = await request(app.getHttpServer())
      .post('/api/v1/purchase-orders')
      .set('Authorization', authorization(tokens.BUYER))
      .send(orderPayload())
      .expect(201);
    await request(app.getHttpServer())
      .patch(`/api/v1/purchase-orders/${pending.body.id}/status`)
      .set('Authorization', authorization(tokens.BUYER))
      .send({ status: 'CANCELLED' })
      .expect(200)
      .expect(({ body }) => {
        expect(body.status).toBe('CANCELLED');
      });

    const sent = await request(app.getHttpServer())
      .post('/api/v1/purchase-orders')
      .set('Authorization', authorization(tokens.BUYER))
      .send(orderPayload())
      .expect(201);
    await request(app.getHttpServer())
      .patch(`/api/v1/purchase-orders/${sent.body.id}/status`)
      .set('Authorization', authorization(tokens.BUYER))
      .send({ status: 'SENT' })
      .expect(200);
    await request(app.getHttpServer())
      .patch(`/api/v1/purchase-orders/${sent.body.id}/status`)
      .set('Authorization', authorization(tokens.BUYER))
      .send({ status: 'CANCELLED' })
      .expect(200);
    await request(app.getHttpServer())
      .post(`/api/v1/purchase-orders/${sent.body.id}/receive`)
      .set('Authorization', authorization(tokens.BUYER))
      .expect(409);
  });

  it('enforces purchase roles and manager branch scope', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/purchase-orders')
      .set('Authorization', authorization(tokens.CASHIER))
      .send(orderPayload())
      .expect(403);
    await request(app.getHttpServer())
      .post('/api/v1/purchase-orders')
      .set('Authorization', authorization(tokens.MANAGER))
      .send(orderPayload({ branchId: 2 }))
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/purchase-orders')
      .query({ branchId: 2 })
      .set('Authorization', authorization(tokens.MANAGER))
      .expect(403);

    const created = await request(app.getHttpServer())
      .post('/api/v1/purchase-orders')
      .set('Authorization', authorization(tokens.ADMIN))
      .send(orderPayload({ branchId: 2 }))
      .expect(201);
    await request(app.getHttpServer())
      .get(`/api/v1/purchase-orders/${created.body.id}`)
      .set('Authorization', authorization(tokens.MANAGER))
      .expect(404);
  });

  it('lists filtered purchase orders and returns order detail', async () => {
    const created = await request(app.getHttpServer())
      .post('/api/v1/purchase-orders')
      .set('Authorization', authorization(tokens.ADMIN))
      .send(orderPayload({ branchId: 2 }))
      .expect(201);

    const listed = await request(app.getHttpServer())
      .get('/api/v1/purchase-orders')
      .query({
        branchId: 2,
        supplierId: 1,
        status: 'PENDING',
        page: 1,
        pageSize: 10,
      })
      .set('Authorization', authorization(tokens.ADMIN))
      .expect(200);
    expect(listed.body).toMatchObject({
      total: 1,
      page: 1,
      pageSize: 10,
      totalPages: 1,
    });
    expect(listed.body.items.map((item: { id: number }) => item.id)).toEqual([
      created.body.id,
    ]);

    await request(app.getHttpServer())
      .get(`/api/v1/purchase-orders/${created.body.id}`)
      .set('Authorization', authorization(tokens.ADMIN))
      .expect(200)
      .expect(({ body }) => {
        expect(body.id).toBe(created.body.id);
        expect(body.items).toHaveLength(1);
      });
  });

  it('seeds deterministic sales and every required purchase order state', async () => {
    const sales = await prisma.sale.findMany({
      where: { id: { lte: 6 } },
      orderBy: { id: 'asc' },
      select: { id: true, total: true, occurredAt: true },
    });
    expect(sales).toHaveLength(6);
    expect(sales.every((sale) => sale.total.toNumber() > 0)).toBe(true);

    const orders = await prisma.purchaseOrder.findMany({
      where: { id: { lte: 5 } },
      orderBy: { id: 'asc' },
    });
    expect(orders.map((order) => order.status)).toEqual([
      'RECEIVED',
      'RECEIVED',
      'PENDING',
      'SENT',
      'CANCELLED',
    ]);
    expect(orders[0].receivedDate! <= orders[0].expectedDate).toBe(true);
    expect(orders[1].receivedDate! > orders[1].expectedDate).toBe(true);
  });
});
