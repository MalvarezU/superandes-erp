import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import type { Prisma } from '../src/generated/prisma/client';
import { PrismaService } from '../src/shared/prisma.service';
import request from 'supertest';
import type { App } from 'supertest/types';

const demoPassword = 'Demo2026!';
const runDatabaseTests = process.env.RUN_DB_E2E === 'true';
const describeDatabase = runDatabaseTests ? describe : describe.skip;
const millisecondsPerDay = 86_400_000;

type Role = 'ADMIN' | 'MANAGER' | 'CASHIER' | 'BUYER';
type StockRisk = 'critical' | 'low' | 'healthy';

type SaleItemFixture = {
  productId: number;
  quantity: number;
  unitPrice: number;
  unitCost: number;
};

type OverviewBody = {
  salesByBranch: Array<{
    branchId: number;
    branchName: string;
    total: number;
    salesCount: number;
  }>;
  salesByCategory: Array<{
    categoryId: number;
    categoryName: string;
    total: number;
    quantity: number;
  }>;
  categoryPerformance: Array<{
    categoryId: number;
    categoryName: string;
    revenue: number;
    cost: number;
    margin: number;
    marginPercent: number;
    quantity: number;
  }>;
  branchPerformance: Array<{
    branchId: number;
    branchName: string;
    revenue: number;
    cost: number;
    margin: number;
    marginPercent: number;
    salesCount: number;
    stockoutCount: number;
  }>;
  stockCoverage: Array<{
    productId: number;
    sku: string;
    name: string;
    branchId: number;
    branchName: string;
    quantity: number;
    minStock: number;
    averageDailySales: number;
    daysOfCover: number | null;
    risk: StockRisk;
  }>;
  salesByHour: Array<{
    hour: number;
    total: number;
    salesCount: number;
  }>;
  purchasePerformance: {
    total: number;
    received: number;
    late: number;
    onTimeRate: number;
    averageLeadDays: number;
  };
  inventoryStatus: Array<{ status: string; count: number }>;
  purchaseOrdersByStatus: Array<{ status: string; count: number }>;
  topProducts: Array<{
    productId: number;
    sku: string;
    name: string;
    revenue: number;
    quantity: number;
  }>;
  criticalInventoryCount: number;
};

describeDatabase('Reports overview phase 2 (database e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let tokens: Record<Role, string>;
  let categoryId = 0;
  let fixtureSequence = 0;
  let productIds: number[] = [];
  let saleIds: number[] = [];
  let orderIds: number[] = [];

  const authorization = (token: string) => `Bearer ${token}`;

  const login = async (email: string): Promise<string> => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password: demoPassword })
      .expect(200);
    return response.body.accessToken as string;
  };

  const getOverview = (
    token: string,
    query: Record<string, string | number> = {},
  ) =>
    request(app.getHttpServer())
      .get('/api/v1/reports/overview')
      .query(query)
      .set('Authorization', authorization(token));

  const createProduct = async (
    overrides: Partial<
      Pick<
        Prisma.ProductCreateInput,
        'sku' | 'name' | 'categoryId' | 'minStock'
      >
    > = {},
  ) => {
    fixtureSequence += 1;
    const suffix = `${Date.now()}-${fixtureSequence}`;
    const product = await prisma.product.create({
      data: {
        sku: `RO-${suffix}`,
        name: `Report product ${suffix}`,
        categoryId,
        salePrice: 100,
        cost: 60,
        minStock: 1,
        ...overrides,
      },
    });
    productIds.push(product.id);
    return product;
  };

  const createInventory = async (
    productId: number,
    branchId: number,
    quantity: number,
  ): Promise<void> => {
    await prisma.inventory.create({ data: { productId, branchId, quantity } });
  };

  const createSale = async (
    branchId: number,
    occurredAt: Date,
    items: SaleItemFixture[],
  ): Promise<number> => {
    const total = items.reduce(
      (sum, item) => sum + item.unitPrice * item.quantity,
      0,
    );
    const sale = await prisma.sale.create({
      data: {
        branchId,
        userId: 1,
        occurredAt,
        total,
        items: { create: items },
      },
    });
    saleIds.push(sale.id);
    return sale.id;
  };

  const createOrder = async (data: {
    branchId: number;
    productId: number;
    status: Prisma.PurchaseOrderStatus;
    createdAt: Date;
    expectedDate: Date;
    receivedDate?: Date;
  }): Promise<number> => {
    const order = await prisma.purchaseOrder.create({
      data: {
        supplierId: 1,
        branchId: data.branchId,
        status: data.status,
        createdAt: data.createdAt,
        expectedDate: data.expectedDate,
        receivedDate: data.receivedDate,
        total: 100,
        items: {
          create: { productId: data.productId, quantity: 1, unitCost: 100 },
        },
      },
    });
    orderIds.push(order.id);
    return order.id;
  };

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
    const category = await prisma.category.create({
      data: {
        name: `Report phase 2 ${Date.now()}-${fixtureSequence}`,
        isActive: true,
      },
    });
    categoryId = category.id;
  });

  afterEach(async () => {
    await prisma.sale.deleteMany({ where: { id: { in: saleIds } } });
    await prisma.purchaseOrder.deleteMany({ where: { id: { in: orderIds } } });
    await prisma.inventory.deleteMany({
      where: { productId: { in: productIds } },
    });
    await prisma.product.deleteMany({ where: { id: { in: productIds } } });
    await prisma.category.deleteMany({ where: { id: categoryId } });
    productIds = [];
    saleIds = [];
    orderIds = [];
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns every phase 2 field and a complete 24-hour series', async () => {
    const response = await getOverview(tokens.ADMIN).expect(200);
    const body = response.body as OverviewBody;

    expect(body).toHaveProperty('salesByBranch');
    expect(body).toHaveProperty('salesByCategory');
    expect(body).toHaveProperty('inventoryStatus');
    expect(body).toHaveProperty('purchaseOrdersByStatus');
    expect(body).toHaveProperty('topProducts');
    expect(body).toHaveProperty('criticalInventoryCount');
    expect(body.categoryPerformance[0]).toEqual({
      categoryId: expect.any(Number),
      categoryName: expect.any(String),
      revenue: expect.any(Number),
      cost: expect.any(Number),
      inventoryCost: expect.any(Number),
      margin: expect.any(Number),
      marginPercent: expect.any(Number),
      quantity: expect.any(Number),
      turnover: expect.any(Number),
    });
    expect(body.branchPerformance[0]).toEqual({
      branchId: expect.any(Number),
      branchName: expect.any(String),
      revenue: expect.any(Number),
      cost: expect.any(Number),
      margin: expect.any(Number),
      marginPercent: expect.any(Number),
      salesCount: expect.any(Number),
      stockoutCount: expect.any(Number),
    });
    expect(body.stockCoverage.length).toBeLessThanOrEqual(20);
    expect(body.stockCoverage[0]).toMatchObject({
      productId: expect.any(Number),
      sku: expect.any(String),
      name: expect.any(String),
      branchId: expect.any(Number),
      branchName: expect.any(String),
      quantity: expect.any(Number),
      minStock: expect.any(Number),
      averageDailySales: expect.any(Number),
      risk: expect.stringMatching(/^(critical|low|healthy)$/),
    });
    expect(
      body.stockCoverage[0].daysOfCover === null ||
        typeof body.stockCoverage[0].daysOfCover === 'number',
    ).toBe(true);
    expect(body.salesByHour.map((point) => point.hour)).toEqual(
      Array.from({ length: 24 }, (_, hour) => hour),
    );
    expect(body.purchasePerformance).toEqual({
      total: expect.any(Number),
      received: expect.any(Number),
      late: expect.any(Number),
      onTimeRate: expect.any(Number),
      averageLeadDays: expect.any(Number),
    });
  });

  it('computes performance from frozen item values and applies all filters', async () => {
    const productA = await createProduct({ sku: `RO-A-${Date.now()}` });
    const productB = await createProduct({
      sku: `RO-B-${Date.now()}`,
      minStock: 2,
    });
    await createInventory(productA.id, 1, 20);
    await createInventory(productB.id, 1, 0);
    await createInventory(productA.id, 2, 0);

    await createSale(1, new Date('2026-04-05T10:15:00.000Z'), [
      { productId: productA.id, quantity: 2, unitPrice: 150, unitCost: 100 },
      { productId: productB.id, quantity: 1, unitPrice: 80, unitCost: 50 },
    ]);
    await createSale(1, new Date('2026-04-05T18:45:00.000Z'), [
      { productId: productA.id, quantity: 1, unitPrice: 150, unitCost: 100 },
    ]);
    await createSale(2, new Date('2026-04-05T10:15:00.000Z'), [
      { productId: productA.id, quantity: 4, unitPrice: 150, unitCost: 100 },
    ]);
    await createSale(1, new Date('2026-03-05T10:15:00.000Z'), [
      { productId: productA.id, quantity: 10, unitPrice: 150, unitCost: 100 },
    ]);

    const response = await getOverview(tokens.ADMIN, {
      branchId: 1,
      categoryId,
      dateFrom: '2026-04-01T00:00:00.000Z',
      dateTo: '2026-04-30T23:59:59.999Z',
    }).expect(200);
    const body = response.body as OverviewBody;

    expect(body.categoryPerformance).toHaveLength(1);
    expect(body.categoryPerformance[0]).toMatchObject({
      categoryId,
      revenue: 530,
      cost: 350,
      margin: 180,
      quantity: 4,
    });
    expect(body.categoryPerformance[0].marginPercent).toBeCloseTo(
      (180 / 530) * 100,
      10,
    );
    expect(body.branchPerformance).toEqual([
      {
        branchId: 1,
        branchName: 'Poblado',
        revenue: 530,
        cost: 350,
        margin: 180,
        marginPercent: expect.closeTo((180 / 530) * 100, 10),
        salesCount: 2,
        stockoutCount: 1,
      },
    ]);
    expect(body.salesByBranch).toEqual([
      { branchId: 1, branchName: 'Poblado', total: 530, salesCount: 2 },
    ]);
    expect(body.salesByCategory).toEqual([
      {
        categoryId,
        categoryName: expect.any(String),
        total: 530,
        quantity: 4,
      },
    ]);
    expect(body.salesByHour[10]).toEqual({
      hour: 10,
      total: 380,
      salesCount: 1,
    });
    expect(body.salesByHour[18]).toEqual({
      hour: 18,
      total: 150,
      salesCount: 1,
    });
    expect(body.salesByHour.reduce((sum, point) => sum + point.total, 0)).toBe(
      530,
    );
    expect(
      body.salesByHour.reduce((sum, point) => sum + point.salesCount, 0),
    ).toBe(2);

    const coverageA = body.stockCoverage.find(
      (item) => item.productId === productA.id,
    );
    const coverageB = body.stockCoverage.find(
      (item) => item.productId === productB.id,
    );
    expect(coverageA).toMatchObject({
      branchId: 1,
      quantity: 20,
      averageDailySales: 0.1,
      daysOfCover: 200,
      risk: 'healthy',
    });
    expect(coverageB).toMatchObject({
      branchId: 1,
      quantity: 0,
      averageDailySales: 1 / 30,
      daysOfCover: 0,
      risk: 'critical',
    });
  });

  it('uses the last 30 days for coverage and handles products without sales', async () => {
    const soldProduct = await createProduct({ sku: `RO-SOLD-${Date.now()}` });
    const lowProduct = await createProduct({
      sku: `RO-NO-SALES-LOW-${Date.now()}`,
      minStock: 5,
    });
    const healthyProduct = await createProduct({
      sku: `RO-NO-SALES-HEALTHY-${Date.now()}`,
      minStock: 5,
    });
    await createInventory(soldProduct.id, 1, 20);
    await createInventory(lowProduct.id, 1, 2);
    await createInventory(healthyProduct.id, 1, 10);
    await createSale(1, new Date(Date.now() - 10 * millisecondsPerDay), [
      { productId: soldProduct.id, quantity: 10, unitPrice: 100, unitCost: 60 },
    ]);

    const response = await getOverview(tokens.ADMIN, { categoryId }).expect(
      200,
    );
    const body = response.body as OverviewBody;
    const soldCoverage = body.stockCoverage.find(
      (item) => item.productId === soldProduct.id,
    );
    const lowCoverage = body.stockCoverage.find(
      (item) => item.productId === lowProduct.id,
    );
    const healthyCoverage = body.stockCoverage.find(
      (item) => item.productId === healthyProduct.id,
    );

    expect(soldCoverage).toMatchObject({
      averageDailySales: 1 / 3,
      daysOfCover: 60,
      risk: 'healthy',
    });
    expect(lowCoverage).toMatchObject({
      averageDailySales: 0,
      daysOfCover: null,
      risk: 'critical',
    });
    expect(healthyCoverage).toMatchObject({
      averageDailySales: 0,
      daysOfCover: null,
      risk: 'healthy',
    });
    expect(body.stockCoverage[0].risk).toBe('critical');
  });

  it('returns empty sales aggregates and null coverage for a period without sales', async () => {
    const lowProduct = await createProduct({ minStock: 5 });
    const healthyProduct = await createProduct({ minStock: 5 });
    await createInventory(lowProduct.id, 1, 2);
    await createInventory(healthyProduct.id, 1, 10);

    const response = await getOverview(tokens.ADMIN, {
      categoryId,
      dateFrom: '2030-01-01T00:00:00.000Z',
      dateTo: '2030-01-31T23:59:59.999Z',
    }).expect(200);
    const body = response.body as OverviewBody;

    expect(body.categoryPerformance).toEqual([]);
    expect(body.branchPerformance).toEqual([]);
    expect(body.salesByBranch).toEqual([]);
    expect(body.salesByCategory).toEqual([]);
    expect(body.topProducts).toEqual([]);
    expect(body.salesByHour).toEqual(
      Array.from({ length: 24 }, (_, hour) => ({
        hour,
        total: 0,
        salesCount: 0,
      })),
    );
    expect(body.purchasePerformance).toEqual({
      total: 0,
      received: 0,
      late: 0,
      onTimeRate: 0,
      averageLeadDays: 0,
    });
    expect(body.purchaseOrdersByStatus).toEqual([]);
    expect(body.stockCoverage).toHaveLength(2);
    expect(
      body.stockCoverage.every(
        (item) => item.averageDailySales === 0 && item.daysOfCover === null,
      ),
    ).toBe(true);
    expect(
      body.stockCoverage.find((item) => item.productId === lowProduct.id)?.risk,
    ).toBe('critical');
    expect(
      body.stockCoverage.find((item) => item.productId === healthyProduct.id)
        ?.risk,
    ).toBe('healthy');
  });

  it('computes purchase performance for the selected branch, category and period', async () => {
    const product = await createProduct();
    const otherCategoryProduct = await createProduct({ categoryId: 2 });
    await createOrder({
      branchId: 1,
      productId: product.id,
      status: 'RECEIVED',
      createdAt: new Date('2026-04-01T00:00:00.000Z'),
      expectedDate: new Date('2026-04-05T00:00:00.000Z'),
      receivedDate: new Date('2026-04-04T00:00:00.000Z'),
    });
    await createOrder({
      branchId: 1,
      productId: product.id,
      status: 'RECEIVED',
      createdAt: new Date('2026-04-02T00:00:00.000Z'),
      expectedDate: new Date('2026-04-05T00:00:00.000Z'),
      receivedDate: new Date('2026-04-07T00:00:00.000Z'),
    });
    await createOrder({
      branchId: 1,
      productId: product.id,
      status: 'PENDING',
      createdAt: new Date('2026-04-03T00:00:00.000Z'),
      expectedDate: new Date('2026-04-08T00:00:00.000Z'),
    });
    await createOrder({
      branchId: 2,
      productId: product.id,
      status: 'RECEIVED',
      createdAt: new Date('2026-04-01T00:00:00.000Z'),
      expectedDate: new Date('2026-04-05T00:00:00.000Z'),
      receivedDate: new Date('2026-04-04T00:00:00.000Z'),
    });
    await createOrder({
      branchId: 1,
      productId: otherCategoryProduct.id,
      status: 'RECEIVED',
      createdAt: new Date('2026-04-01T00:00:00.000Z'),
      expectedDate: new Date('2026-04-05T00:00:00.000Z'),
      receivedDate: new Date('2026-04-04T00:00:00.000Z'),
    });

    const response = await getOverview(tokens.ADMIN, {
      branchId: 1,
      categoryId,
      dateFrom: '2026-04-01T00:00:00.000Z',
      dateTo: '2026-04-30T23:59:59.999Z',
    }).expect(200);
    const body = response.body as OverviewBody;

    expect(body.purchasePerformance).toEqual({
      total: 3,
      received: 2,
      late: 1,
      onTimeRate: 50,
      averageLeadDays: 4,
    });
    expect(body.purchaseOrdersByStatus).toEqual([
      { status: 'PENDING', count: 1 },
      { status: 'RECEIVED', count: 2 },
    ]);
  });

  it('sorts all coverage rows by risk before applying the 20-row limit', async () => {
    const products = await Promise.all(
      Array.from({ length: 25 }, (_, index) =>
        createProduct({ sku: `RO-COVER-${Date.now()}-${index}` }),
      ),
    );
    await prisma.inventory.createMany({
      data: products.map((product, index) => ({
        productId: product.id,
        branchId: 1,
        quantity: index < 20 ? 10 : 0,
      })),
    });

    const response = await getOverview(tokens.ADMIN, { categoryId }).expect(
      200,
    );
    const body = response.body as OverviewBody;
    const criticalSkus = products.slice(20).map((product) => product.sku);

    expect(body.stockCoverage).toHaveLength(20);
    expect(body.stockCoverage.slice(0, 5).map((item) => item.risk)).toEqual(
      Array.from({ length: 5 }, () => 'critical'),
    );
    expect(
      new Set(body.stockCoverage.slice(0, 5).map((item) => item.sku)),
    ).toEqual(new Set(criticalSkus));
    expect(
      body.stockCoverage.slice(5).every((item) => item.risk === 'healthy'),
    ).toBe(true);
  });

  it('classifies sold products by days of cover and minimum stock', async () => {
    const critical = await createProduct({ sku: `RO-RISK-C-${Date.now()}` });
    const low = await createProduct({ sku: `RO-RISK-L-${Date.now()}` });
    const healthy = await createProduct({ sku: `RO-RISK-H-${Date.now()}` });
    const belowMinimum = await createProduct({
      sku: `RO-RISK-M-${Date.now()}`,
      minStock: 5,
    });
    await createInventory(critical.id, 1, 5);
    await createInventory(low.id, 1, 15);
    await createInventory(healthy.id, 1, 30);
    await createInventory(belowMinimum.id, 1, 2);
    await createSale(1, new Date('2026-04-05T12:00:00.000Z'), [
      { productId: critical.id, quantity: 10, unitPrice: 100, unitCost: 60 },
      { productId: low.id, quantity: 10, unitPrice: 100, unitCost: 60 },
      { productId: healthy.id, quantity: 10, unitPrice: 100, unitCost: 60 },
      { productId: belowMinimum.id, quantity: 1, unitPrice: 100, unitCost: 60 },
    ]);

    const response = await getOverview(tokens.ADMIN, {
      categoryId,
      dateFrom: '2026-04-01T00:00:00.000Z',
      dateTo: '2026-04-10T23:59:59.999Z',
    }).expect(200);
    const body = response.body as OverviewBody;
    const riskByProduct = new Map(
      body.stockCoverage.map((item) => [item.productId, item.risk]),
    );

    expect(riskByProduct.get(critical.id)).toBe('critical');
    expect(riskByProduct.get(low.id)).toBe('low');
    expect(riskByProduct.get(healthy.id)).toBe('healthy');
    expect(riskByProduct.get(belowMinimum.id)).toBe('critical');
    expect(body.stockCoverage.map((item) => item.risk)).toEqual([
      'critical',
      'critical',
      'low',
      'healthy',
    ]);
  });

  it('enforces manager branch scope and report roles for every new aggregate', async () => {
    const product = await createProduct();
    await createInventory(product.id, 1, 10);
    await createInventory(product.id, 2, 0);
    await createSale(1, new Date('2026-04-05T12:00:00.000Z'), [
      { productId: product.id, quantity: 1, unitPrice: 100, unitCost: 60 },
    ]);
    await createSale(2, new Date('2026-04-05T12:00:00.000Z'), [
      { productId: product.id, quantity: 1, unitPrice: 100, unitCost: 60 },
    ]);

    const implicit = await getOverview(tokens.MANAGER, { categoryId }).expect(
      200,
    );
    const explicit = await getOverview(tokens.MANAGER, {
      branchId: 1,
      categoryId,
    }).expect(200);

    for (const response of [implicit, explicit]) {
      const body = response.body as OverviewBody;
      expect(body.branchPerformance.every((item) => item.branchId === 1)).toBe(
        true,
      );
      expect(body.stockCoverage.every((item) => item.branchId === 1)).toBe(
        true,
      );
    }
    await getOverview(tokens.MANAGER, { branchId: 2 }).expect(403);
    await getOverview(tokens.CASHIER).expect(403);
    await getOverview(tokens.BUYER).expect(403);
  });
});
