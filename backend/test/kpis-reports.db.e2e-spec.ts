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

describeDatabase('KPI and reports acceptance (database e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let tokens: Record<Role, string>;

  const authorization = (token: string) => `Bearer ${token}`;

  const login = async (email: string): Promise<string> => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password: demoPassword })
      .expect(200);
    return response.body.accessToken as string;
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

  afterAll(async () => {
    await app.close();
  });

  it('CP-16 returns 8 KPIs and total sales equal to the seed sum', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/kpis')
      .set('Authorization', authorization(tokens.ADMIN))
      .expect(200);

    expect(Array.isArray(response.body)).toBe(true);
    expect(response.body).toHaveLength(8);
    const ventas = response.body.find((k: any) => k.key === 'totalSales');
    expect(ventas.value).toBe(139100);
    expect(ventas.sinDatos).toBe(false);
  });

  it('CP-17 returns the average ticket for the seeded sales', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/kpis')
      .set('Authorization', authorization(tokens.ADMIN))
      .expect(200);

    const ticket = response.body.find((k: any) => k.key === 'averageTicket');
    expect(ticket.value).toBeCloseTo(139100 / 6, 5);
    expect(ticket.sinDatos).toBe(false);
  });

  it('CP-18 returns the gross margin for known seeded cost and price', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/kpis')
      .set('Authorization', authorization(tokens.ADMIN))
      .expect(200);

    const margin = response.body.find((k: any) => k.key === 'grossMarginPercent');
    expect(margin.value).toBeCloseTo(27.9654924515, 5);
    expect(margin.sinDatos).toBe(false);
  });

  it('CP-20 filters KPIs by branch', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/kpis?branchId=1')
      .set('Authorization', authorization(tokens.ADMIN))
      .expect(200);

    const ventas = response.body.find((k: any) => k.key === 'totalSales');
    expect(ventas.value).toBe(62600);
    expect(ventas.filters.branchId).toBe(1);
  });

  it('CP-21 returns zero and sinDatos for a period without sales', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/kpis?dateFrom=2030-01-01T00:00:00.000Z&dateTo=2030-01-31T23:59:59.999Z')
      .set('Authorization', authorization(tokens.ADMIN))
      .expect(200);

    const ticket = response.body.find((k: any) => k.key === 'averageTicket');
    expect(ticket.value).toBe(0);
    expect(ticket.sinDatos).toBe(true);
  });

  it('CP-19 returns stockout percentage for seed data', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/kpis')
      .set('Authorization', authorization(tokens.ADMIN))
      .expect(200);

    const kpi = response.body.find((k: any) => k.key === 'stockoutLevel');
    expect(typeof kpi.value).toBe('number');
    expect(kpi.value).toBeGreaterThanOrEqual(0);
  });

  it('CP-37 returns recurrent customers from seed data', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/kpis')
      .set('Authorization', authorization(tokens.ADMIN))
      .expect(200);

    const kpi = response.body.find((k: any) => k.key === 'recurrentCustomers');
    expect(kpi.value).toBe(1);
  });

  it('CP-36 computes order compliance from seeded orders', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/kpis')
      .set('Authorization', authorization(tokens.ADMIN))
      .expect(200);

    const kpi = response.body.find((k: any) => k.key === 'orderCompliance');
    expect(kpi.value).toBe(20);
  });

  it('CP-35 returns low rotation count', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/kpis')
      .set('Authorization', authorization(tokens.ADMIN))
      .expect(200);

    const kpi = response.body.find((k: any) => k.key === 'lowRotationProducts');
    expect(typeof kpi.value).toBe('number');
    expect(kpi.value).toBeGreaterThanOrEqual(0);
  });

  it('CP-38 returns inventory turnover', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/kpis')
      .set('Authorization', authorization(tokens.ADMIN))
      .expect(200);

    const kpi = response.body.find((k: any) => k.key === 'inventoryTurnover');
    expect(typeof kpi.value).toBe('number');
    expect(Number.isFinite(kpi.value)).toBe(true);
  });

  it('denies a manager querying another branch and audits the denial', async () => {
    const before = await prisma.auditLog.count({
      where: { action: 'KPI_BRANCH_SCOPE_DENIED' },
    });

    await request(app.getHttpServer())
      .get('/api/v1/kpis?branchId=2')
      .set('Authorization', authorization(tokens.MANAGER))
      .expect(403);

    const after = await prisma.auditLog.count({
      where: { action: 'KPI_BRANCH_SCOPE_DENIED' },
    });
    expect(after).toBe(before + 1);
  });

  it('denies cashiers and buyers from KPI endpoints', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/kpis')
      .set('Authorization', authorization(tokens.CASHIER))
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/kpis')
      .set('Authorization', authorization(tokens.BUYER))
      .expect(403);
  });

  it('returns a KPI series', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/kpis/series?metric=ventas&granularity=month')
      .set('Authorization', authorization(tokens.ADMIN))
      .expect(200);

    expect(Array.isArray(response.body.points)).toBe(true);
    expect(response.body.points.length).toBeGreaterThan(0);
  });

  it('exports critical inventory CSV', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/reports/critical-inventory.csv')
      .set('Authorization', authorization(tokens.ADMIN))
      .expect(200);

    expect(response.headers['content-type']).toContain('text/csv');
    expect(response.text.split('\n')[0]).toContain('branchId');
  });

  it('exports sales CSV', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/reports/sales.csv')
      .set('Authorization', authorization(tokens.ADMIN))
      .expect(200);

    expect(response.headers['content-type']).toContain('text/csv');
    expect(response.text.split('\n')[0]).toContain('saleId');
  });

  it('allows buyers to export critical inventory but not sales', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/reports/critical-inventory.csv')
      .set('Authorization', authorization(tokens.BUYER))
      .expect(200);
    await request(app.getHttpServer())
      .get('/api/v1/reports/sales.csv')
      .set('Authorization', authorization(tokens.BUYER))
      .expect(403);
  });
});
