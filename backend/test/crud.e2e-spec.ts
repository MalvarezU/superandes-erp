import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PasswordHasher } from '@nestjs/authentication';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { PrismaService } from '../src/shared/prisma.service';

type Role = 'ADMIN' | 'MANAGER' | 'CASHIER' | 'BUYER';

type UserRecord = {
  id: number;
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  branchId: number | null;
  isActive: boolean;
};

type BranchRecord = {
  id: number;
  name: string;
  city: string;
  isActive: boolean;
};

type CategoryRecord = {
  id: number;
  name: string;
  isActive: boolean;
};

const demoPassword = 'Demo2026!';

function uniqueViolation(target: string[]) {
  return Object.assign(new Error('Unique constraint failed'), {
    code: 'P2002',
    meta: { target },
  });
}

describe('Administration CRUD and permissions (e2e)', () => {
  let app: INestApplication<App>;
  let passwordHash: string;
  let users: UserRecord[];
  let branches: BranchRecord[];
  let categories: CategoryRecord[];

  const fixtures = () => ({
    users: [
      {
        id: 1,
        name: 'Administrador General',
        email: 'admin@superandes.test',
        passwordHash,
        role: 'ADMIN' as const,
        branchId: null,
        isActive: true,
      },
      {
        id: 2,
        name: 'Gerente Poblado',
        email: 'manager.poblado@superandes.test',
        passwordHash,
        role: 'MANAGER' as const,
        branchId: 1,
        isActive: true,
      },
      {
        id: 3,
        name: 'Cajero Poblado',
        email: 'cashier@superandes.test',
        passwordHash,
        role: 'CASHIER' as const,
        branchId: 1,
        isActive: true,
      },
    ],
    branches: [
      { id: 1, name: 'Poblado', city: 'Medellín', isActive: true },
      { id: 2, name: 'Laureles', city: 'Medellín', isActive: true },
    ],
    categories: [
      { id: 1, name: 'Lácteos', isActive: true },
      { id: 2, name: 'Despensa', isActive: true },
    ],
  });

  beforeAll(async () => {
    const passwordHasher = new PasswordHasher({ logN: 10 });
    passwordHash = await passwordHasher.hash(demoPassword);
    ({ users, branches, categories } = fixtures());

    const prisma = {
      $queryRaw: jest.fn().mockResolvedValue([{ '1': 1 }]),
      user: {
        findUnique: jest.fn(
          async ({ where }: { where: { id?: number; email?: string } }) => {
            return (
              users.find(
                (user) =>
                  (where.id !== undefined && user.id === where.id) ||
                  (where.email !== undefined && user.email === where.email),
              ) ?? null
            );
          },
        ),
        create: jest.fn(async ({ data }: { data: Omit<UserRecord, 'id'> }) => {
          if (users.some((user) => user.email === data.email)) {
            throw uniqueViolation(['email']);
          }
          const user = {
            id: Math.max(0, ...users.map((item) => item.id)) + 1,
            isActive: true,
            ...data,
          };
          users.push(user);
          return user;
        }),
        update: jest.fn(
          async ({
            where,
            data,
          }: {
            where: { id: number };
            data: Partial<UserRecord>;
          }) => {
            const user = users.find((item) => item.id === where.id);
            if (!user)
              throw Object.assign(new Error('Not found'), { code: 'P2025' });
            if (
              data.email &&
              users.some(
                (item) => item.id !== user.id && item.email === data.email,
              )
            ) {
              throw uniqueViolation(['email']);
            }
            Object.assign(user, data);
            return user;
          },
        ),
        count: jest.fn(
          async ({
            where,
          }: {
            where: { role?: Role; isActive?: boolean; id?: { not: number } };
          }) =>
            users.filter(
              (user) =>
                (where.role === undefined || user.role === where.role) &&
                (where.isActive === undefined ||
                  user.isActive === where.isActive) &&
                (where.id?.not === undefined || user.id !== where.id.not),
            ).length,
        ),
      },
      branch: {
        findMany: jest.fn(async () =>
          branches.filter((branch) => branch.isActive),
        ),
        findUnique: jest.fn(
          async ({ where }: { where: { id: number } }) =>
            branches.find((branch) => branch.id === where.id) ?? null,
        ),
        create: jest.fn(
          async ({ data }: { data: Omit<BranchRecord, 'id'> }) => {
            if (branches.some((branch) => branch.name === data.name)) {
              throw uniqueViolation(['name']);
            }
            const branch = {
              id: Math.max(0, ...branches.map((item) => item.id)) + 1,
              ...data,
            };
            branches.push(branch);
            return branch;
          },
        ),
        update: jest.fn(
          async ({
            where,
            data,
          }: {
            where: { id: number };
            data: Partial<BranchRecord>;
          }) => {
            const branch = branches.find((item) => item.id === where.id);
            if (!branch)
              throw Object.assign(new Error('Not found'), { code: 'P2025' });
            if (
              data.name &&
              branches.some(
                (item) => item.id !== branch.id && item.name === data.name,
              )
            ) {
              throw uniqueViolation(['name']);
            }
            Object.assign(branch, data);
            return branch;
          },
        ),
      },
      category: {
        findMany: jest.fn(async () =>
          categories.filter((category) => category.isActive),
        ),
        findUnique: jest.fn(
          async ({ where }: { where: { id: number } }) =>
            categories.find((category) => category.id === where.id) ?? null,
        ),
        create: jest.fn(
          async ({ data }: { data: Omit<CategoryRecord, 'id'> }) => {
            if (categories.some((category) => category.name === data.name)) {
              throw uniqueViolation(['name']);
            }
            const category = {
              id: Math.max(0, ...categories.map((item) => item.id)) + 1,
              ...data,
            };
            categories.push(category);
            return category;
          },
        ),
        update: jest.fn(
          async ({
            where,
            data,
          }: {
            where: { id: number };
            data: Partial<CategoryRecord>;
          }) => {
            const category = categories.find((item) => item.id === where.id);
            if (!category)
              throw Object.assign(new Error('Not found'), { code: 'P2025' });
            if (
              data.name &&
              categories.some(
                (item) => item.id !== category.id && item.name === data.name,
              )
            ) {
              throw uniqueViolation(['name']);
            }
            Object.assign(category, data);
            return category;
          },
        ),
      },
    };
    Object.assign(prisma, {
      $transaction: jest.fn(async (callback: (client: unknown) => unknown) =>
        callback(prisma),
      ),
    });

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

  beforeEach(() => {
    ({ users, branches, categories } = fixtures());
  });

  afterAll(async () => {
    await app.close();
  });

  async function login(email: string): Promise<string> {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password: demoPassword })
      .expect(200);
    return response.body.accessToken as string;
  }

  it('rejects anonymous administration requests with the standard 401 error', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/branches')
      .expect(401)
      .expect(({ body }) => {
        expect(body.error.codigo).toBe('NO_AUTENTICADO');
        expect(body.error.campo).toBeNull();
      });
  });

  it('allows an administrator to create, edit and deactivate a user', async () => {
    const token = await login('admin@superandes.test');
    const created = await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Gerente Laureles',
        email: 'manager.laureles@superandes.test',
        password: 'AnotherDemo2026!',
        role: 'MANAGER',
        branchId: 2,
      })
      .expect(201);

    expect(created.body).toMatchObject({
      name: 'Gerente Laureles',
      email: 'manager.laureles@superandes.test',
      role: 'MANAGER',
      branchId: 2,
      isActive: true,
    });
    expect(created.body).not.toHaveProperty('passwordHash');

    const updateResponse = await request(app.getHttpServer())
      .put(`/api/v1/users/${created.body.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Gerente Laureles Actualizado' });
    expect(updateResponse.body).toMatchObject({
      name: 'Gerente Laureles Actualizado',
    });
    expect(updateResponse.status).toBe(200);

    await request(app.getHttpServer())
      .delete(`/api/v1/users/${created.body.id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
      .expect(({ body }) => {
        expect(body.isActive).toBe(false);
      });

    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: created.body.email, password: 'AnotherDemo2026!' })
      .expect(401);
  });

  it('prevents a cashier from creating users', async () => {
    const token = await login('cashier@superandes.test');
    await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Usuario No Autorizado',
        email: 'forbidden@superandes.test',
        password: 'AnotherDemo2026!',
        role: 'CASHIER',
        branchId: 1,
      })
      .expect(403)
      .expect(({ body }) => {
        expect(body.error.codigo).toBe('ACCESO_DENEGADO');
      });
  });

  it('lets authenticated users list active categories but only administrators mutate them', async () => {
    const cashierToken = await login('cashier@superandes.test');
    const adminToken = await login('admin@superandes.test');

    await request(app.getHttpServer())
      .get('/api/v1/categories')
      .set('Authorization', `Bearer ${cashierToken}`)
      .expect(200)
      .expect(({ body }) => {
        expect(body).toHaveLength(2);
      });

    await request(app.getHttpServer())
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({ name: 'Panadería' })
      .expect(403);

    const created = await request(app.getHttpServer())
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Panadería' })
      .expect(201);

    await request(app.getHttpServer())
      .put(`/api/v1/categories/${created.body.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Panadería y Bollería' })
      .expect(200)
      .expect(({ body }) => {
        expect(body.name).toBe('Panadería y Bollería');
      });

    await request(app.getHttpServer())
      .delete(`/api/v1/categories/${created.body.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)
      .expect(({ body }) => {
        expect(body.isActive).toBe(false);
      });

    const listed = await request(app.getHttpServer())
      .get('/api/v1/categories')
      .set('Authorization', `Bearer ${cashierToken}`)
      .expect(200);
    expect(listed.body).toHaveLength(2);
  });

  it('returns field-level validation and duplicate errors for categories', async () => {
    const token = await login('admin@superandes.test');

    await request(app.getHttpServer())
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: '' })
      .expect(400)
      .expect(({ body }) => {
        expect(body.error).toMatchObject({
          codigo: 'VALIDACION_FALLIDA',
          campo: 'name',
        });
      });

    await request(app.getHttpServer())
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Lácteos' })
      .expect(409)
      .expect(({ body }) => {
        expect(body.error.codigo).toBe('CATEGORIA_DUPLICADA');
        expect(body.error.campo).toBe('name');
      });
  });

  it('allows only administrators to manage branches and deactivates instead of deleting', async () => {
    const managerToken = await login('manager.poblado@superandes.test');
    const adminToken = await login('admin@superandes.test');

    await request(app.getHttpServer())
      .post('/api/v1/branches')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ name: 'Sede No Autorizada', city: 'Medellín' })
      .expect(403);

    const created = await request(app.getHttpServer())
      .post('/api/v1/branches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Envigado', city: 'Envigado' })
      .expect(201);

    await request(app.getHttpServer())
      .put(`/api/v1/branches/${created.body.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Envigado Centro', city: 'Envigado' })
      .expect(200)
      .expect(({ body }) => {
        expect(body.name).toBe('Envigado Centro');
      });

    await request(app.getHttpServer())
      .delete(`/api/v1/branches/${created.body.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)
      .expect(({ body }) => {
        expect(body.isActive).toBe(false);
      });

    const listed = await request(app.getHttpServer())
      .get('/api/v1/branches')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(listed.body).toHaveLength(2);
  });

  it('rejects duplicate branch names with a standard conflict error', async () => {
    const token = await login('admin@superandes.test');
    await request(app.getHttpServer())
      .post('/api/v1/branches')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Poblado', city: 'Medellín' })
      .expect(409)
      .expect(({ body }) => {
        expect(body.error).toMatchObject({
          codigo: 'SUCURSAL_DUPLICADA',
          campo: 'name',
        });
      });
  });
});
