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

type UserWhere = {
  role?: Role;
  branchId?: number;
  isActive?: boolean;
  OR?: Array<{
    name?: { contains: string };
    email?: { contains: string };
  }>;
};

type UserSelect = Partial<Record<keyof UserRecord, boolean>>;

const demoPassword = 'Demo2026!';

function matchesUser(user: UserRecord, where: UserWhere): boolean {
  if (where.role !== undefined && user.role !== where.role) return false;
  if (where.branchId !== undefined && user.branchId !== where.branchId) {
    return false;
  }
  if (where.isActive !== undefined && user.isActive !== where.isActive) {
    return false;
  }
  if (!where.OR) return true;

  return where.OR.some((condition) => {
    if (condition.name?.contains !== undefined) {
      return user.name
        .toLowerCase()
        .includes(condition.name.contains.toLowerCase());
    }
    if (condition.email?.contains !== undefined) {
      return user.email
        .toLowerCase()
        .includes(condition.email.contains.toLowerCase());
    }
    return false;
  });
}

function selectUserRecord(
  user: UserRecord,
  select?: UserSelect,
): Partial<UserRecord> {
  if (!select) return user;
  return Object.fromEntries(
    Object.entries(select)
      .filter(([, include]) => include)
      .map(([key]) => [key, user[key as keyof UserRecord]]),
  ) as Partial<UserRecord>;
}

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
      {
        id: 4,
        name: 'Gerente Centro',
        email: 'manager.centro@superandes.test',
        passwordHash,
        role: 'MANAGER' as const,
        branchId: 2,
        isActive: true,
      },
      {
        id: 5,
        name: 'Analista de Compras Inactivo',
        email: 'buyer.inactivo@superandes.test',
        passwordHash,
        role: 'BUYER' as const,
        branchId: null,
        isActive: false,
      },
    ],
    branches: [
      { id: 1, name: 'Poblado', city: 'Medellín', isActive: true },
      { id: 2, name: 'Laureles', city: 'Medellín', isActive: true },
      { id: 3, name: 'Itagüí', city: 'Itagüí', isActive: false },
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
          async ({
            where,
            select,
          }: {
            where: { id?: number; email?: string };
            select?: UserSelect;
          }) => {
            const user = users.find(
              (item) =>
                (where.id !== undefined && item.id === where.id) ||
                (where.email !== undefined && item.email === where.email),
            );
            return user ? selectUserRecord(user, select) : null;
          },
        ),
        findMany: jest.fn(
          async ({
            where = {},
            select,
            orderBy,
            skip = 0,
            take,
          }: {
            where?: UserWhere;
            select?: UserSelect;
            orderBy?: { id?: 'asc' | 'desc' };
            skip?: number;
            take?: number;
          }) =>
            users
              .filter((user) => matchesUser(user, where))
              .sort((left, right) =>
                orderBy?.id === 'asc' ? left.id - right.id : right.id - left.id,
              )
              .slice(skip, take === undefined ? undefined : skip + take)
              .map((user) => selectUserRecord(user, select)),
        ),
        create: jest.fn(
          async ({ data }: { data: Omit<UserRecord, 'id' | 'isActive'> }) => {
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
          },
        ),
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
          async ({ where }: { where: UserWhere & { id?: { not: number } } }) =>
            users.filter(
              (user) =>
                matchesUser(user, where) &&
                (where.id?.not === undefined || user.id !== where.id.not),
            ).length,
        ),
      },
      branch: {
        findMany: jest.fn(
          async ({ where = {} }: { where?: { isActive?: boolean } } = {}) =>
            branches
              .filter(
                (branch) =>
                  where.isActive === undefined ||
                  branch.isActive === where.isActive,
              )
              .sort(
                (left, right) =>
                  left.city.localeCompare(right.city) ||
                  left.name.localeCompare(right.name),
              ),
        ),
        findUnique: jest.fn(
          async ({ where }: { where: { id: number } }) =>
            branches.find((branch) => branch.id === where.id) ?? null,
        ),
        create: jest.fn(
          async ({ data }: { data: Omit<BranchRecord, 'id' | 'isActive'> }) => {
            if (branches.some((branch) => branch.name === data.name)) {
              throw uniqueViolation(['name']);
            }
            const branch = {
              id: Math.max(0, ...branches.map((item) => item.id)) + 1,
              isActive: true,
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

  it('lets administrators list, filter and paginate users without password hashes', async () => {
    const token = await login('admin@superandes.test');
    const auth = { Authorization: `Bearer ${token}` };

    const listed = await request(app.getHttpServer())
      .get('/api/v1/users')
      .set(auth)
      .expect(200);

    expect(listed.body).toMatchObject({
      total: 5,
      page: 1,
      pageSize: 20,
      totalPages: 1,
    });
    expect(listed.body.items.map((item: { id: number }) => item.id)).toEqual([
      5, 4, 3, 2, 1,
    ]);

    const paginated = await request(app.getHttpServer())
      .get('/api/v1/users')
      .query({ page: 2, pageSize: 2 })
      .set(auth)
      .expect(200);
    expect(paginated.body).toMatchObject({
      total: 5,
      page: 2,
      pageSize: 2,
      totalPages: 3,
    });
    expect(paginated.body.items.map((item: { id: number }) => item.id)).toEqual(
      [3, 2],
    );

    const filtered = await request(app.getHttpServer())
      .get('/api/v1/users')
      .query({ q: 'GERENTE', role: 'MANAGER', isActive: 'true' })
      .set(auth)
      .expect(200);
    expect(filtered.body.items.map((item: { id: number }) => item.id)).toEqual([
      4, 2,
    ]);

    const byBranch = await request(app.getHttpServer())
      .get('/api/v1/users')
      .query({ branchId: 2, role: 'MANAGER' })
      .set(auth)
      .expect(200);
    expect(byBranch.body.items.map((item: { id: number }) => item.id)).toEqual([
      4,
    ]);

    const byEmail = await request(app.getHttpServer())
      .get('/api/v1/users')
      .query({ q: 'CASHIER@SUPERANDES.TEST' })
      .set(auth)
      .expect(200);
    expect(byEmail.body.items.map((item: { id: number }) => item.id)).toEqual([
      3,
    ]);

    const inactive = await request(app.getHttpServer())
      .get('/api/v1/users')
      .query({ isActive: 'false' })
      .set(auth)
      .expect(200);
    expect(inactive.body.items.map((item: { id: number }) => item.id)).toEqual([
      5,
    ]);

    for (const item of [
      ...listed.body.items,
      ...paginated.body.items,
      ...filtered.body.items,
      ...byBranch.body.items,
      ...byEmail.body.items,
      ...inactive.body.items,
    ] as Array<Record<string, unknown>>) {
      expect(item).not.toHaveProperty('passwordHash');
    }
  });

  it('rejects invalid user list query parameters', async () => {
    const token = await login('admin@superandes.test');
    const auth = { Authorization: `Bearer ${token}` };
    const invalidQueries = [
      { query: { page: 0 }, field: 'page' },
      { query: { pageSize: 101 }, field: 'pageSize' },
      { query: { branchId: 0 }, field: 'branchId' },
      { query: { role: 'OWNER' }, field: 'role' },
      { query: { isActive: 'yes' }, field: 'isActive' },
    ];

    for (const { query, field } of invalidQueries) {
      await request(app.getHttpServer())
        .get('/api/v1/users')
        .query(query)
        .set(auth)
        .expect(422)
        .expect(({ body }) => {
          expect(body.error).toMatchObject({
            codigo: 'VALIDACION_FALLIDA',
            campo: field,
          });
        });
    }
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

  it('prevents non-administrators from listing users', async () => {
    const managerToken = await login('manager.poblado@superandes.test');
    const cashierToken = await login('cashier@superandes.test');

    for (const token of [managerToken, cashierToken]) {
      await request(app.getHttpServer())
        .get('/api/v1/users')
        .set('Authorization', `Bearer ${token}`)
        .expect(403)
        .expect(({ body }) => {
          expect(body.error.codigo).toBe('ACCESO_DENEGADO');
        });
    }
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

  it('lets authenticated non-administrators list active branches but not mutate them', async () => {
    const token = await login('cashier@superandes.test');
    const auth = { Authorization: `Bearer ${token}` };

    const listed = await request(app.getHttpServer())
      .get('/api/v1/branches')
      .set(auth)
      .expect(200);
    expect(listed.body).toHaveLength(2);
    expect(listed.body).toEqual(
      expect.arrayContaining([
        { id: 1, name: 'Poblado', city: 'Medellín', isActive: true },
        { id: 2, name: 'Laureles', city: 'Medellín', isActive: true },
      ]),
    );

    await request(app.getHttpServer())
      .post('/api/v1/branches')
      .set(auth)
      .send({ name: 'Sede No Autorizada', city: 'Medellín' })
      .expect(403);
    await request(app.getHttpServer())
      .put('/api/v1/branches/1')
      .set(auth)
      .send({ name: 'Poblado Actualizado', city: 'Medellín' })
      .expect(403);
    await request(app.getHttpServer())
      .delete('/api/v1/branches/1')
      .set(auth)
      .expect(403);

    const unchanged = await request(app.getHttpServer())
      .get('/api/v1/branches')
      .set(auth)
      .expect(200);
    expect(unchanged.body).toEqual(listed.body);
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
