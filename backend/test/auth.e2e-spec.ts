import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PasswordHasher } from '@nestjs/authentication';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { PrismaService } from '../src/shared/prisma.service';

const demoPassword = 'Demo2026!';

describe('Authentication (e2e)', () => {
  let app: INestApplication<App>;
  let passwordHash: string;
  let accessToken: string;

  const admin = {
    id: 1,
    name: 'Administrador General',
    email: 'admin@superandes.test',
    role: 'ADMIN',
    branchId: null,
    isActive: true,
  };

  beforeAll(async () => {
    const passwordHasher = new PasswordHasher({ logN: 10 });
    passwordHash = await passwordHasher.hash(demoPassword);

    const prisma = {
      $queryRaw: jest.fn().mockResolvedValue([{ '1': 1 }]),
      user: {
        findUnique: jest.fn(
          async ({ where }: { where: { id?: number; email?: string } }) => {
            if (where.id === admin.id || where.email === admin.email) {
              return { ...admin, passwordHash };
            }
            return null;
          },
        ),
      },
    };

    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(PasswordHasher)
      .useValue(passwordHasher)
      .compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('signs in with HTTP 200 and never returns the password hash', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: admin.email, password: demoPassword })
      .expect(200);

    expect(response.body).toEqual({
      accessToken: expect.any(String),
      tokenType: 'Bearer',
      expiresIn: 3600,
      user: {
        id: admin.id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
        branchId: null,
      },
    });
    expect(response.body.user).not.toHaveProperty('passwordHash');
    accessToken = response.body.accessToken;
  });

  it('returns the same unauthorized error for an unknown email and a wrong password', async () => {
    const expectedError = {
      error: {
        codigo: 'CREDENCIALES_INVALIDAS',
        mensaje: 'Credenciales inválidas',
        campo: 'email',
      },
    };

    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'unknown@superandes.test', password: demoPassword })
      .expect(401)
      .expect(expectedError);

    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: admin.email, password: 'WrongPassword123!' })
      .expect(401)
      .expect(expectedError);
  });

  it('rejects malformed credentials with a field-level standard error', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'not-an-email', password: '' })
      .expect(400)
      .expect(({ body }) => {
        expect(body.error.codigo).toBe('VALIDACION_FALLIDA');
        expect(body.error.campo).toMatch(/email|password/);
      });
  });

  it('requires a bearer token for the current user endpoint', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .expect(401)
      .expect(({ body }) => {
        expect(body.error.codigo).toBe('NO_AUTENTICADO');
        expect(body.error.campo).toBeNull();
      });
  });

  it('returns the current user and role for a valid bearer token', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200)
      .expect({
        id: admin.id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
        branchId: null,
      });
  });
});
