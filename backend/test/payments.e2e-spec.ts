import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { PrismaService } from '../src/shared/prisma.service';
import { PaypalClient } from '../src/modules/payments/paypal.client';
import request from 'supertest';
import type { App } from 'supertest/types';

const demoPassword = 'Demo2026!';
const runDatabaseTests = process.env.RUN_DB_E2E === 'true';
const describeDatabase = runDatabaseTests ? describe : describe.skip;

type Role = 'ADMIN' | 'MANAGER' | 'CASHIER';

describeDatabase('Payments acceptance (database e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let tokens: Record<Role, string>;
  let paypalMock: { createOrder: jest.Mock; captureOrder: jest.Mock };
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

  const salePayload = (overrides: Record<string, unknown> = {}) => ({
    branchId: 1,
    paymentMethod: 'TARJETA',
    items: [{ productId: productIds[0], quantity: 2 }],
    ...overrides,
  });

  beforeAll(async () => {
    paypalMock = {
      createOrder: jest.fn().mockResolvedValue({
        orderId: 'ORDER-1',
        approvalUrl: 'https://approve',
      }),
      captureOrder: jest.fn().mockResolvedValue({
        status: 'COMPLETED',
        captureId: 'CAP-1',
        amount: '8400.00',
        currency: 'USD',
      }),
    };

    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PaypalClient)
      .useValue(paypalMock)
      .compile();
    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    tokens = {
      ADMIN: await login('admin@superandes.test'),
      MANAGER: await login('manager.poblado@superandes.test'),
      CASHIER: await login('cashier@superandes.test'),
    };
  }, 30000);

  beforeEach(async () => {
    fixtureSequence += 1;
    const suffix = `${Date.now()}-${fixtureSequence}`;
    const product = await prisma.product.create({
      data: {
        sku: `PAY-SALE-${suffix}`,
        name: `Payment product ${suffix}`,
        categoryId: 1,
        salePrice: 4200,
        cost: 3100,
        minStock: 5,
      },
    });
    productIds = [product.id];
    await prisma.inventory.createMany({
      data: [
        { productId: product.id, branchId: 1, quantity: 10 },
        { productId: product.id, branchId: 2, quantity: 20 },
      ],
    });
    paypalMock.createOrder.mockResolvedValue({
      orderId: 'ORDER-1',
      approvalUrl: 'https://approve',
    });
    paypalMock.captureOrder.mockResolvedValue({
      status: 'COMPLETED',
      captureId: 'CAP-1',
      amount: '8400.00',
      currency: 'USD',
    });
  });

  afterEach(async () => {
    if (productIds.length === 0) return;
    const productFilter = { productId: { in: productIds } };
    const sales = await prisma.sale.findMany({
      where: { items: { some: productFilter } },
      select: { id: true },
    });
    const saleIds = sales.map((sale) => sale.id);
    await prisma.auditLog.deleteMany({
      where: {
        OR: [
          { entityType: 'Sale', entityId: { in: saleIds } },
          { entityType: 'Payment', entityId: { in: saleIds } },
        ],
      },
    });
    await prisma.inventoryMovement.deleteMany({ where: productFilter });
    await prisma.payment.deleteMany({ where: { saleId: { in: saleIds } } });
    await prisma.sale.deleteMany({ where: { id: { in: saleIds } } });
    await prisma.inventory.deleteMany({ where: { productId: { in: productIds } } });
    await prisma.product.deleteMany({ where: { id: { in: productIds } } });
    productIds = [];
  });

  afterAll(async () => {
    await app.close();
  });

  it('full flow: create TARJETA sale -> pending; order -> capture -> PAID', async () => {
    const created = await request(app.getHttpServer())
      .post('/api/v1/sales')
      .set('Authorization', authorization(tokens.CASHIER))
      .send(salePayload())
      .expect(201);

    const saleId = created.body.id as number;
    expect(created.body.status).toBe('PENDING_PAYMENT');
    expect(await stock(productIds[0])).toBe(8);

    const order = await request(app.getHttpServer())
      .post(`/api/v1/sales/${saleId}/payments/order`)
      .set('Authorization', authorization(tokens.CASHIER))
      .expect(201);
    expect(order.body).toMatchObject({ paymentId: expect.any(Number), approvalUrl: 'https://approve' });

    const captured = await request(app.getHttpServer())
      .post(`/api/v1/sales/${saleId}/payments/capture`)
      .set('Authorization', authorization(tokens.CASHIER))
      .expect(200);
    expect(captured.body.status).toBe('CAPTURED');

    const sale = await request(app.getHttpServer())
      .get(`/api/v1/sales/${saleId}`)
      .set('Authorization', authorization(tokens.CASHIER))
      .expect(200);
    expect(sale.body.status).toBe('PAID');
  });

  it('double capture is idempotent and does not re-capture', async () => {
    const created = await request(app.getHttpServer())
      .post('/api/v1/sales')
      .set('Authorization', authorization(tokens.CASHIER))
      .send(salePayload())
      .expect(201);
    const saleId = created.body.id as number;

    await request(app.getHttpServer())
      .post(`/api/v1/sales/${saleId}/payments/order`)
      .set('Authorization', authorization(tokens.CASHIER))
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/sales/${saleId}/payments/capture`)
      .set('Authorization', authorization(tokens.CASHIER))
      .expect(200);

    paypalMock.captureOrder.mockClear();

    const second = await request(app.getHttpServer())
      .post(`/api/v1/sales/${saleId}/payments/capture`)
      .set('Authorization', authorization(tokens.CASHIER))
      .expect(200);
    expect(second.body.status).toBe('CAPTURED');
    expect(paypalMock.captureOrder).not.toHaveBeenCalled();
  });

  it('capture with altered amount -> PASARELA_ERROR and payment FAILED', async () => {
    const created = await request(app.getHttpServer())
      .post('/api/v1/sales')
      .set('Authorization', authorization(tokens.CASHIER))
      .send(salePayload())
      .expect(201);
    const saleId = created.body.id as number;

    await request(app.getHttpServer())
      .post(`/api/v1/sales/${saleId}/payments/order`)
      .set('Authorization', authorization(tokens.CASHIER))
      .expect(201);

    paypalMock.captureOrder.mockResolvedValue({
      status: 'COMPLETED',
      captureId: 'CAP-X',
      amount: '100.00',
      currency: 'USD',
    });

    await request(app.getHttpServer())
      .post(`/api/v1/sales/${saleId}/payments/capture`)
      .set('Authorization', authorization(tokens.CASHIER))
      .expect(422)
      .expect(({ body }) => {
        expect(body.error.codigo).toBe('PASARELA_ERROR');
      });

    const payment = await request(app.getHttpServer())
      .get(`/api/v1/sales/${saleId}/payment`)
      .set('Authorization', authorization(tokens.CASHIER))
      .expect(200);
    expect(payment.body.payment.status).toBe('FAILED');
  });

  it('cashier of another branch -> not found', async () => {
    // create sale in branch 2 as manager of centro
    const managerCentroLogin = await login('manager.laureles@superandes.test');
    // need product inventory in branch 2 exists; use direct sale with branchId 2
    const created = await request(app.getHttpServer())
      .post('/api/v1/sales')
      .set('Authorization', authorization(managerCentroLogin))
      .send(salePayload({ branchId: 2 }))
      .expect(201);
    const saleId = created.body.id as number;

    await request(app.getHttpServer())
      .post(`/api/v1/sales/${saleId}/payments/order`)
      .set('Authorization', authorization(tokens.CASHIER))
      .expect(404);
  });

  it('cancel restores stock', async () => {
    const created = await request(app.getHttpServer())
      .post('/api/v1/sales')
      .set('Authorization', authorization(tokens.CASHIER))
      .send(salePayload())
      .expect(201);
    const saleId = created.body.id as number;
    expect(await stock(productIds[0])).toBe(8);

    await request(app.getHttpServer())
      .patch(`/api/v1/sales/${saleId}/cancel`)
      .set('Authorization', authorization(tokens.CASHIER))
      .expect(200)
      .expect(({ body }) => {
        expect(body.status).toBe('CANCELLED');
      });

    expect(await stock(productIds[0])).toBe(10);
  });

  it('cash settles pending sale directly', async () => {
    const created = await request(app.getHttpServer())
      .post('/api/v1/sales')
      .set('Authorization', authorization(tokens.CASHIER))
      .send({ ...salePayload(), paymentMethod: 'TARJETA' })
      .expect(201);
    const saleId = created.body.id as number;

    await request(app.getHttpServer())
      .post(`/api/v1/sales/${saleId}/payments/cash`)
      .set('Authorization', authorization(tokens.CASHIER))
      .expect(200)
      .expect(({ body }) => {
        expect(body.status).toBe('PAID');
      });
  });
});
