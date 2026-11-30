import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { PrismaService } from '../src/shared/prisma.service';

describe('HTTP configuration (e2e)', () => {
  let app: INestApplication<App>;
  const prisma = { $queryRaw: jest.fn().mockResolvedValue([{ '1': 1 }]) };

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
  });

  beforeEach(() => {
    prisma.$queryRaw.mockResolvedValue([{ '1': 1 }]);
  });

  afterAll(async () => {
    await app.close();
  });

  it('serves Swagger at /api and documents the versioned login route', async () => {
    await request(app.getHttpServer()).get('/api').expect(200);
    const response = await request(app.getHttpServer())
      .get('/api-json')
      .expect(200);
    expect(response.body.paths).toHaveProperty('/api/v1/auth/login');
    expect(response.body.paths).toHaveProperty('/api/v1/sales');
    expect(response.body.paths).toHaveProperty('/api/v1/sales/{id}');
    expect(response.body.paths).toHaveProperty('/api/v1/purchase-orders');
    expect(response.body.paths).toHaveProperty(
      '/api/v1/purchase-orders/{id}/status',
    );
    expect(response.body.paths).toHaveProperty(
      '/api/v1/purchase-orders/{id}/receive',
    );
    expect(response.body.paths).toHaveProperty('/api');
  });

  it('documents the audit-log route in OpenAPI', async () => {
    const response = await request(app.getHttpServer())
      .get('/api-json')
      .expect(200);
    expect(response.body.paths).toHaveProperty('/api/v1/audit-log');
    expect(response.body.paths['/api/v1/audit-log']).toHaveProperty('get');
  });

  it('allows the configured frontend origin through CORS', async () => {
    await request(app.getHttpServer())
      .options('/api/v1/auth/login')
      .set('Origin', 'http://localhost:3000')
      .set('Access-Control-Request-Method', 'POST')
      .expect('Access-Control-Allow-Origin', 'http://localhost:3000');
  });

  it('uses the standard error shape for unknown routes', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/not-found')
      .expect(404)
      .expect(({ body }) => {
        expect(body).toEqual({
          error: {
            codigo: 'RECURSO_NO_ENCONTRADO',
            mensaje: expect.any(String),
            campo: null,
          },
        });
      });
  });

  it('returns a standard 503 error when the database health check fails', async () => {
    prisma.$queryRaw.mockRejectedValueOnce(new Error('database unavailable'));
    await request(app.getHttpServer())
      .get('/health')
      .expect(503)
      .expect(({ body }) => {
        expect(body.error.codigo).toBe('SERVICIO_NO_DISPONIBLE');
        expect(body.error.campo).toBeNull();
      });
  });
});
