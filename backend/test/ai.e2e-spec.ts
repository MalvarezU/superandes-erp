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
});
