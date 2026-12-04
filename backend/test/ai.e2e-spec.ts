import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';

import { DeepSeekClient } from '../src/modules/ai/deepseek.client';
import request from 'supertest';
import type { App } from 'supertest/types';

const demoPassword = 'Demo2026!';
const runDatabaseTests = process.env.RUN_DB_E2E === 'true';
const describeDatabase = runDatabaseTests ? describe : describe.skip;

describeDatabase('AI endpoints (database e2e)', () => {
  let app: INestApplication<App>;
  let token: string;
  let cashierToken: string;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(DeepSeekClient)
      .useValue({
        isAvailable: () => false,
        getModel: () => 'deepseek-chat',
        complete: jest.fn(),
      })
      .compile();
    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'admin@superandes.test', password: demoPassword })
      .expect(200);
    token = res.body.accessToken;
    const cashierRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'cashier@superandes.test', password: demoPassword })
      .expect(200);
    cashierToken = cashierRes.body.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  it('chat returns degraded when AI unavailable', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ question: 'hola' })
      .expect(200);
    expect(res.body.degraded).toBe(true);
  });

  it('inventory agent returns degraded', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/agents/inventory/run')
      .set('Authorization', `Bearer ${token}`)
      .send({})
      .expect(200);
    expect(res.body.degraded).toBe(true);
  });

  // CP-14: Cajero aprueba recomendación → 403 y registro en bitácora
  it('CP-14 cashier cannot approve an agent run (403)', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/agents/runs/1/approve')
      .set('Authorization', `Bearer ${cashierToken}`)
      .expect(403);
    expect(res.body.error.codigo).toBe('ACCESO_DENEGADO');
  });

  // CP-15: Sin sesión → 401
  it('CP-15 rejects unauthenticated request to /runs (401)', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/runs')
      .expect(401);
  });
});
