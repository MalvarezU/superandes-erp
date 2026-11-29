import { INestApplication } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { Test } from '@nestjs/testing';
import { Prisma } from '../src/generated/prisma/client';
import type { InventoryMovementType } from '../src/generated/prisma/enums';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { PrismaService } from '../src/shared/prisma.service';
import request from 'supertest';
import type { App } from 'supertest/types';

const demoPassword = 'Demo2026!';
const fixedTimestamp = new Date('2026-01-01T00:00:00.000Z');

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

type ProductRecord = {
  id: number;
  sku: string;
  name: string;
  categoryId: number;
  salePrice: Prisma.Decimal;
  cost: Prisma.Decimal;
  minStock: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
};

type ProductWrite = Omit<
  ProductRecord,
  'id' | 'createdAt' | 'updatedAt' | 'salePrice' | 'cost'
> & {
  salePrice: number;
  cost: number;
};

type SupplierRecord = {
  id: number;
  name: string;
  contact: string;
  leadTimeDays: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
};

type InventoryRecord = {
  id: number;
  productId: number;
  branchId: number;
  quantity: number;
  updatedAt: Date;
};

type MovementRecord = {
  id: number;
  productId: number;
  branchId: number;
  type: InventoryMovementType;
  quantity: number;
  reference: string | null;
  userId: number;
  occurredAt: Date;
};

type AuditRecord = {
  id: number;
  userId: number;
  action: string;
  entityType: string;
  entityId: number | null;
  detail: unknown;
  createdAt: Date;
};

type ProductWhere = {
  categoryId?: number;
  isActive?: boolean;
  OR?: Array<{
    name?: { contains: string };
    sku?: { contains: string };
  }>;
};

type InventoryWhere = {
  branchId?: number;
  product?: { isActive?: boolean; categoryId?: number };
};

type MovementWhere = {
  branchId?: number;
  productId?: number;
};

class InMemoryPrisma {
  users: UserRecord[] = [];
  branches: BranchRecord[] = [];
  categories: CategoryRecord[] = [];
  products: ProductRecord[] = [];
  suppliers: SupplierRecord[] = [];
  inventoryRows: InventoryRecord[] = [];
  movements: MovementRecord[] = [];
  audits: AuditRecord[] = [];
  saleItems: Array<{ id: number; productId: number }> = [];
  purchaseOrderItems: Array<{ id: number; productId: number }> = [];
  purchaseOrders: Array<{ id: number; supplierId: number; status: string }> =
    [];
  failAudit = false;

  user = {
    findUnique: jest.fn(
      async ({ where }: { where: { id?: number; email?: string } }) =>
        this.users.find(
          (item) =>
            (where.id !== undefined && item.id === where.id) ||
            (where.email !== undefined && item.email === where.email),
        ) ?? null,
    ),
  };

  branch = {
    findUnique: jest.fn(
      async ({ where }: { where: { id: number } }) =>
        this.branches.find((item) => item.id === where.id) ?? null,
    ),
  };

  category = {
    findUnique: jest.fn(
      async ({ where }: { where: { id: number } }) =>
        this.categories.find((item) => item.id === where.id) ?? null,
    ),
  };

  product = {
    findUnique: jest.fn(async ({ where }: { where: { id: number } }) =>
      this.productRow(where.id),
    ),
    findMany: jest.fn(
      async ({
        where = {},
        skip = 0,
        take,
      }: {
        where?: ProductWhere;
        skip?: number;
        take?: number;
      }) =>
        this.products
          .filter((item) => this.matchesProduct(item, where))
          .sort((a, b) => a.name.localeCompare(b.name) || a.id - b.id)
          .slice(skip, take === undefined ? undefined : skip + take)
          .map((item) => this.productRow(item.id)!),
    ),
    count: jest.fn(
      async ({ where = {} }: { where?: ProductWhere }) =>
        this.products.filter((item) => this.matchesProduct(item, where)).length,
    ),
    create: jest.fn(async ({ data }: { data: ProductWrite }) => {
      if (
        this.products.some(
          (item) => item.sku.toUpperCase() === data.sku.toUpperCase(),
        )
      ) {
        throw this.uniqueViolation();
      }
      const product: ProductRecord = {
        id: this.nextId(this.products),
        sku: data.sku,
        name: data.name,
        categoryId: data.categoryId,
        salePrice: new Prisma.Decimal(data.salePrice),
        cost: new Prisma.Decimal(data.cost),
        minStock: data.minStock,
        isActive: data.isActive ?? true,
        createdAt: fixedTimestamp,
        updatedAt: fixedTimestamp,
      };
      this.products.push(product);
      return this.productRow(product.id);
    }),
    update: jest.fn(
      async ({
        where,
        data,
      }: {
        where: { id: number };
        data: Partial<ProductWrite>;
      }) => {
        const product = this.products.find((item) => item.id === where.id);
        if (!product) throw this.recordNotFound();
        if (
          data.sku &&
          this.products.some(
            (item) =>
              item.id !== product.id &&
              item.sku.toUpperCase() === data.sku!.toUpperCase(),
          )
        ) {
          throw this.uniqueViolation();
        }
        if (data.salePrice !== undefined) {
          product.salePrice = new Prisma.Decimal(data.salePrice);
        }
        if (data.cost !== undefined) {
          product.cost = new Prisma.Decimal(data.cost);
        }
        if (data.name !== undefined) product.name = data.name;
        if (data.sku !== undefined) product.sku = data.sku;
        if (data.categoryId !== undefined) product.categoryId = data.categoryId;
        if (data.minStock !== undefined) product.minStock = data.minStock;
        if (data.isActive !== undefined) product.isActive = data.isActive;
        product.updatedAt = fixedTimestamp;
        return this.productRow(product.id);
      },
    ),
  };

  supplier = {
    findUnique: jest.fn(
      async ({ where }: { where: { id: number } }) =>
        this.suppliers.find((item) => item.id === where.id) ?? null,
    ),
    findMany: jest.fn(async ({ where }: { where?: { isActive?: boolean } }) =>
      this.suppliers
        .filter(
          (item) =>
            where?.isActive === undefined || item.isActive === where.isActive,
        )
        .sort((a, b) => a.name.localeCompare(b.name)),
    ),
    create: jest.fn(
      async ({
        data,
      }: {
        data: Omit<
          SupplierRecord,
          'id' | 'isActive' | 'createdAt' | 'updatedAt'
        >;
      }) => {
        if (
          this.suppliers.some(
            (item) => item.name.toLowerCase() === data.name.toLowerCase(),
          )
        ) {
          throw this.uniqueViolation();
        }
        const supplier: SupplierRecord = {
          id: this.nextId(this.suppliers),
          ...data,
          isActive: true,
          createdAt: fixedTimestamp,
          updatedAt: fixedTimestamp,
        };
        this.suppliers.push(supplier);
        return { ...supplier };
      },
    ),
    update: jest.fn(
      async ({
        where,
        data,
      }: {
        where: { id: number };
        data: Partial<Omit<SupplierRecord, 'id'>>;
      }) => {
        const supplier = this.suppliers.find((item) => item.id === where.id);
        if (!supplier) throw this.recordNotFound();
        if (
          data.name &&
          this.suppliers.some(
            (item) =>
              item.id !== supplier.id &&
              item.name.toLowerCase() === data.name!.toLowerCase(),
          )
        ) {
          throw this.uniqueViolation();
        }
        Object.assign(supplier, data, { updatedAt: fixedTimestamp });
        return { ...supplier };
      },
    ),
  };

  inventory = {
    findUnique: jest.fn(
      async ({
        where,
      }: {
        where: { productId_branchId: { productId: number; branchId: number } };
      }) => {
        const item = this.inventoryRows.find(
          (row) =>
            row.productId === where.productId_branchId.productId &&
            row.branchId === where.productId_branchId.branchId,
        );
        return item ? { quantity: item.quantity } : null;
      },
    ),
    findUniqueOrThrow: jest.fn(
      async ({
        where,
      }: {
        where: { productId_branchId: { productId: number; branchId: number } };
      }) => {
        const item = this.inventoryRows.find(
          (row) =>
            row.productId === where.productId_branchId.productId &&
            row.branchId === where.productId_branchId.branchId,
        );
        if (!item) throw this.recordNotFound();
        return this.inventoryRow(item.id);
      },
    ),
    findMany: jest.fn(
      async ({
        where = {},
        skip = 0,
        take,
      }: {
        where?: InventoryWhere;
        skip?: number;
        take?: number;
      }) =>
        this.inventoryRows
          .filter((item) => this.matchesInventory(item, where))
          .sort(
            (a, b) =>
              this.products
                .find((row) => row.id === a.productId)!
                .name.localeCompare(
                  this.products.find((row) => row.id === b.productId)!.name,
                ) || a.branchId - b.branchId,
          )
          .slice(skip, take === undefined ? undefined : skip + take)
          .map((item) => this.inventoryRow(item.id)!),
    ),
    count: jest.fn(
      async ({ where = {} }: { where?: InventoryWhere }) =>
        this.inventoryRows.filter((item) => this.matchesInventory(item, where))
          .length,
    ),
    updateMany: jest.fn(
      async ({
        where,
        data,
      }: {
        where: {
          productId: number;
          branchId: number;
          quantity: { gte: number };
        };
        data: { quantity: { increment: number } };
      }) => {
        const matches = this.inventoryRows.filter(
          (item) =>
            item.productId === where.productId &&
            item.branchId === where.branchId &&
            item.quantity >= where.quantity.gte,
        );
        for (const item of matches) {
          item.quantity += data.quantity.increment;
          item.updatedAt = fixedTimestamp;
        }
        return { count: matches.length };
      },
    ),
  };

  inventoryMovement = {
    findMany: jest.fn(
      async ({
        where = {},
        skip = 0,
        take,
      }: {
        where?: MovementWhere;
        skip?: number;
        take?: number;
      }) =>
        this.movements
          .filter((item) => this.matchesMovement(item, where))
          .sort((a, b) => b.id - a.id)
          .slice(skip, take === undefined ? undefined : skip + take)
          .map((item) => this.movementRow(item.id)!),
    ),
    count: jest.fn(
      async ({ where = {} }: { where?: MovementWhere }) =>
        this.movements.filter((item) => this.matchesMovement(item, where))
          .length,
    ),
    create: jest.fn(
      async ({ data }: { data: Omit<MovementRecord, 'id' | 'occurredAt'> }) => {
        const movement: MovementRecord = {
          id: this.nextId(this.movements),
          ...data,
          occurredAt: fixedTimestamp,
        };
        this.movements.push(movement);
        return this.movementRow(movement.id);
      },
    ),
  };

  auditLog = {
    create: jest.fn(
      async ({ data }: { data: Omit<AuditRecord, 'id' | 'createdAt'> }) => {
        if (this.failAudit) throw new Error('Audit storage unavailable');
        const audit: AuditRecord = {
          id: this.nextId(this.audits),
          ...data,
          createdAt: fixedTimestamp,
        };
        this.audits.push(audit);
        return audit;
      },
    ),
  };

  saleItem = {
    count: jest.fn(
      async ({ where }: { where: { productId: number } }) =>
        this.saleItems.filter((item) => item.productId === where.productId)
          .length,
    ),
  };

  purchaseOrderItem = {
    count: jest.fn(
      async ({ where }: { where: { productId: number } }) =>
        this.purchaseOrderItems.filter(
          (item) => item.productId === where.productId,
        ).length,
    ),
  };

  purchaseOrder = {
    count: jest.fn(
      async ({ where }: { where: { supplierId: number } }) =>
        this.purchaseOrders.filter(
          (item) => item.supplierId === where.supplierId,
        ).length,
    ),
  };

  $queryRaw = jest.fn(async (query: unknown): Promise<unknown[]> => {
    if (Array.isArray(query)) return [{ 1: 1 }];
    return this.rawStockQuery(query as { sql: string; values: unknown[] });
  });

  async $transaction<T>(
    callback: (tx: InMemoryPrisma) => Promise<T>,
  ): Promise<T> {
    const snapshot = {
      users: this.users.map((item) => ({ ...item })),
      branches: this.branches.map((item) => ({ ...item })),
      categories: this.categories.map((item) => ({ ...item })),
      products: this.products.map((item) => ({ ...item })),
      suppliers: this.suppliers.map((item) => ({ ...item })),
      inventoryRows: this.inventoryRows.map((item) => ({ ...item })),
      movements: this.movements.map((item) => ({ ...item })),
      audits: this.audits.map((item) => ({ ...item })),
      saleItems: this.saleItems.map((item) => ({ ...item })),
      purchaseOrderItems: this.purchaseOrderItems.map((item) => ({ ...item })),
      purchaseOrders: this.purchaseOrders.map((item) => ({ ...item })),
    };
    try {
      return await callback(this);
    } catch (error) {
      Object.assign(this, snapshot);
      throw error;
    }
  }

  reset(passwordHash: string): void {
    this.failAudit = false;
    this.users = [
      {
        id: 1,
        name: 'Administrador General',
        email: 'admin@superandes.test',
        passwordHash,
        role: 'ADMIN',
        branchId: null,
        isActive: true,
      },
      {
        id: 2,
        name: 'Gerente Poblado',
        email: 'manager.poblado@superandes.test',
        passwordHash,
        role: 'MANAGER',
        branchId: 1,
        isActive: true,
      },
      {
        id: 3,
        name: 'Gerente Laureles',
        email: 'manager.laureles@superandes.test',
        passwordHash,
        role: 'MANAGER',
        branchId: 2,
        isActive: true,
      },
      {
        id: 4,
        name: 'Cajero Poblado',
        email: 'cashier@superandes.test',
        passwordHash,
        role: 'CASHIER',
        branchId: 1,
        isActive: true,
      },
      {
        id: 5,
        name: 'Analista de Compras',
        email: 'buyer@superandes.test',
        passwordHash,
        role: 'BUYER',
        branchId: null,
        isActive: true,
      },
    ];
    this.branches = [
      { id: 1, name: 'Poblado', city: 'Medellín', isActive: true },
      { id: 2, name: 'Laureles', city: 'Medellín', isActive: true },
    ];
    this.categories = [
      { id: 1, name: 'Lácteos', isActive: true },
      { id: 2, name: 'Despensa', isActive: true },
    ];
    this.products = [
      this.productFixture(1, 'SA-01-01', 'Leche entera 1L', 1, 4200, 3100, 8),
      this.productFixture(
        2,
        'SA-01-02',
        'Queso campesino 250g',
        1,
        7800,
        5700,
        5,
      ),
      this.productFixture(3, 'SA-02-01', 'Arroz blanco 1kg', 2, 5900, 4300, 10),
      this.productFixture(
        4,
        'SA-02-02',
        'Aceite vegetal 1L',
        2,
        11200,
        8600,
        6,
      ),
    ];
    this.suppliers = [
      {
        id: 1,
        name: 'Lácteos del Norte',
        contact: 'compras@lacteosnorte.test',
        leadTimeDays: 2,
        isActive: true,
        createdAt: fixedTimestamp,
        updatedAt: fixedTimestamp,
      },
      {
        id: 2,
        name: 'Despensa Mayorista',
        contact: 'servicio@despensamayorista.test',
        leadTimeDays: 4,
        isActive: true,
        createdAt: fixedTimestamp,
        updatedAt: fixedTimestamp,
      },
    ];
    this.inventoryRows = [
      {
        id: 1,
        productId: 1,
        branchId: 1,
        quantity: 0,
        updatedAt: fixedTimestamp,
      },
      {
        id: 2,
        productId: 2,
        branchId: 1,
        quantity: 5,
        updatedAt: fixedTimestamp,
      },
      {
        id: 3,
        productId: 3,
        branchId: 1,
        quantity: 20,
        updatedAt: fixedTimestamp,
      },
      {
        id: 4,
        productId: 4,
        branchId: 1,
        quantity: 3,
        updatedAt: fixedTimestamp,
      },
      {
        id: 5,
        productId: 1,
        branchId: 2,
        quantity: 12,
        updatedAt: fixedTimestamp,
      },
      {
        id: 6,
        productId: 2,
        branchId: 2,
        quantity: 0,
        updatedAt: fixedTimestamp,
      },
      {
        id: 7,
        productId: 3,
        branchId: 2,
        quantity: 8,
        updatedAt: fixedTimestamp,
      },
      {
        id: 8,
        productId: 4,
        branchId: 2,
        quantity: 10,
        updatedAt: fixedTimestamp,
      },
    ];
    this.movements = [
      {
        id: 1,
        productId: 3,
        branchId: 1,
        type: 'INITIAL',
        quantity: 20,
        reference: 'SEED-INITIAL',
        userId: 1,
        occurredAt: fixedTimestamp,
      },
    ];
    this.audits = [];
    this.saleItems = [];
    this.purchaseOrderItems = [];
    this.purchaseOrders = [];
  }

  private productFixture(
    id: number,
    sku: string,
    name: string,
    categoryId: number,
    salePrice: number,
    cost: number,
    minStock: number,
  ): ProductRecord {
    return {
      id,
      sku,
      name,
      categoryId,
      salePrice: new Prisma.Decimal(salePrice),
      cost: new Prisma.Decimal(cost),
      minStock,
      isActive: true,
      createdAt: fixedTimestamp,
      updatedAt: fixedTimestamp,
    };
  }

  private productRow(id: number) {
    const product = this.products.find((item) => item.id === id);
    if (!product) return null;
    const category = this.categories.find(
      (item) => item.id === product.categoryId,
    );
    return {
      ...product,
      category: category
        ? { id: category.id, name: category.name }
        : { id: product.categoryId, name: '' },
    };
  }

  private inventoryRow(id: number) {
    const inventory = this.inventoryRows.find((item) => item.id === id);
    if (!inventory) return null;
    const product = this.productRow(inventory.productId)!;
    const branch = this.branches.find(
      (item) => item.id === inventory.branchId,
    )!;
    return {
      ...inventory,
      product: {
        id: product.id,
        sku: product.sku,
        name: product.name,
        salePrice: product.salePrice,
        cost: product.cost,
        minStock: product.minStock,
        isActive: product.isActive,
        category: product.category,
      },
      branch: { id: branch.id, name: branch.name },
    };
  }

  private movementRow(id: number) {
    const movement = this.movements.find((item) => item.id === id);
    if (!movement) return null;
    const product = this.products.find(
      (item) => item.id === movement.productId,
    )!;
    const branch = this.branches.find((item) => item.id === movement.branchId)!;
    const user = this.users.find((item) => item.id === movement.userId)!;
    return {
      ...movement,
      product: { id: product.id, sku: product.sku, name: product.name },
      branch: { id: branch.id, name: branch.name },
      user: { id: user.id, name: user.name },
    };
  }

  private matchesProduct(product: ProductRecord, where: ProductWhere): boolean {
    if (
      where.categoryId !== undefined &&
      product.categoryId !== where.categoryId
    ) {
      return false;
    }
    if (where.isActive !== undefined && product.isActive !== where.isActive) {
      return false;
    }
    if (where.OR) {
      return where.OR.some((condition) => {
        if (condition.name?.contains) {
          return product.name
            .toLowerCase()
            .includes(condition.name.contains.toLowerCase());
        }
        if (condition.sku?.contains) {
          return product.sku
            .toUpperCase()
            .includes(condition.sku.contains.toUpperCase());
        }
        return true;
      });
    }
    return true;
  }

  private matchesInventory(
    item: InventoryRecord,
    where: InventoryWhere,
  ): boolean {
    if (where.branchId !== undefined && item.branchId !== where.branchId)
      return false;
    const product = this.products.find((row) => row.id === item.productId);
    if (!product) return false;
    if (
      where.product?.isActive !== undefined &&
      product.isActive !== where.product.isActive
    ) {
      return false;
    }
    if (
      where.product?.categoryId !== undefined &&
      product.categoryId !== where.product.categoryId
    ) {
      return false;
    }
    return true;
  }

  private matchesMovement(item: MovementRecord, where: MovementWhere): boolean {
    if (where.branchId !== undefined && item.branchId !== where.branchId)
      return false;
    if (where.productId !== undefined && item.productId !== where.productId)
      return false;
    return true;
  }

  private rawStockQuery(query: { sql: string; values: unknown[] }): unknown[] {
    let valueIndex = 0;
    const branchId = query.sql.includes('i.branch_id = ?')
      ? Number(query.values[valueIndex++])
      : undefined;
    const categoryId = query.sql.includes('p.category_id = ?')
      ? Number(query.values[valueIndex++])
      : undefined;
    const where: InventoryWhere = {
      ...(branchId !== undefined ? { branchId } : {}),
      product: {
        isActive: true,
        ...(categoryId !== undefined ? { categoryId } : {}),
      },
    };
    let rows = this.inventoryRows
      .filter((item) => this.matchesInventory(item, where))
      .map((item) => this.inventoryRow(item.id)!)
      .map((item) => ({
        id: item.id,
        product_id: item.productId,
        branch_id: item.branchId,
        quantity: item.quantity,
        updated_at: item.updatedAt,
        sku: item.product.sku,
        product_name: item.product.name,
        sale_price: item.product.salePrice.toString(),
        cost: item.product.cost.toString(),
        min_stock: item.product.minStock,
        product_is_active: item.product.isActive,
        category_id: item.product.category.id,
        category_name: item.product.category.name,
        branch_name: item.branch.name,
      }));

    const isCount = query.sql.includes('COUNT(*) AS total');
    const isCritical = query.sql.includes('i.quantity = 0 OR');
    const isOut = !isCritical && query.sql.includes('i.quantity = 0');
    const isLow = query.sql.includes('i.quantity <= p.min_stock');
    const isNormal = query.sql.includes('i.quantity > p.min_stock');
    const status = (quantity: number, minStock: number) => {
      if (quantity === 0) return 'agotado';
      if (quantity <= minStock) return 'bajo';
      return 'normal';
    };
    if (isCritical) {
      rows = rows.filter(
        (item) => status(item.quantity, item.min_stock) !== 'normal',
      );
      rows.sort(
        (a, b) =>
          a.quantity - b.quantity ||
          a.min_stock - b.min_stock ||
          a.product_name.localeCompare(b.product_name) ||
          a.branch_id - b.branch_id,
      );
    } else if (isOut || isLow || isNormal) {
      const expected = isOut ? 'agotado' : isLow ? 'bajo' : 'normal';
      rows = rows.filter(
        (item) => status(item.quantity, item.min_stock) === expected,
      );
      rows.sort(
        (a, b) =>
          a.product_name.localeCompare(b.product_name) ||
          a.branch_id - b.branch_id ||
          a.id - b.id,
      );
    }

    if (isCount) return [{ total: rows.length }];
    if (query.sql.includes('LIMIT ? OFFSET ?')) {
      const pageSize = Number(query.values[valueIndex++]);
      const offset = Number(query.values[valueIndex++]);
      rows = rows.slice(offset, offset + pageSize);
    }
    return rows;
  }

  private nextId<T extends { id: number }>(items: T[]): number {
    return Math.max(0, ...items.map((item) => item.id)) + 1;
  }

  private uniqueViolation(): Error {
    return Object.assign(new Error('Unique constraint failed'), {
      code: 'P2002',
    });
  }

  private recordNotFound(): Error {
    return Object.assign(new Error('Record not found'), { code: 'P2025' });
  }
}

describe('Catalog and inventory MVP (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: InMemoryPrisma;
  let passwordHash: string;
  let tokens: Record<Role, string>;

  const productPayload = (overrides: Partial<ProductWrite> = {}) => ({
    sku: 'SA-NEW-01',
    name: 'Producto de prueba',
    categoryId: 1,
    salePrice: 5000,
    cost: 3000,
    minStock: 4,
    ...overrides,
  });

  beforeAll(async () => {
    const passwordHasher = new PasswordHasher({ logN: 10 });
    passwordHash = await passwordHasher.hash(demoPassword);
    prisma = new InMemoryPrisma();
    prisma.reset(passwordHash);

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

    const login = async (email: string) => {
      const response = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email, password: demoPassword })
        .expect(200);
      return response.body.accessToken as string;
    };
    tokens = {
      ADMIN: await login('admin@superandes.test'),
      MANAGER: await login('manager.poblado@superandes.test'),
      CASHIER: await login('cashier@superandes.test'),
      BUYER: await login('buyer@superandes.test'),
    };
  });

  beforeEach(() => {
    prisma.reset(passwordHash);
  });

  afterAll(async () => {
    await app.close();
  });

  const authorization = (token: string) => `Bearer ${token}`;

  it('CP-01 creates a valid product and returns it in the filtered list', async () => {
    const created = await request(app.getHttpServer())
      .post('/api/v1/products')
      .set('Authorization', authorization(tokens.ADMIN))
      .send(productPayload({ name: 'Yogur natural 1L', sku: 'SA-01-03' }))
      .expect(201);

    expect(created.body).toMatchObject({
      sku: 'SA-01-03',
      name: 'Yogur natural 1L',
      salePrice: 5000,
      cost: 3000,
      minStock: 4,
      isActive: true,
      category: { id: 1, name: 'Lácteos' },
    });
    expect(created.body).not.toHaveProperty('passwordHash');

    const listed = await request(app.getHttpServer())
      .get('/api/v1/products')
      .query({
        q: 'yogur',
        categoryId: 1,
        active: 'true',
        page: 1,
        pageSize: 10,
      })
      .set('Authorization', authorization(tokens.CASHIER))
      .expect(200);
    expect(listed.body).toMatchObject({
      total: 1,
      page: 1,
      pageSize: 10,
      totalPages: 1,
    });
    expect(listed.body.items).toEqual([
      expect.objectContaining({ id: created.body.id, sku: 'SA-01-03' }),
    ]);
  });

  it('CP-02 maps a duplicate SKU to 409, including case-insensitive input', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/products')
      .set('Authorization', authorization(tokens.ADMIN))
      .send(productPayload({ sku: 'sa-01-01' }))
      .expect(409)
      .expect(({ body }) => {
        expect(body.error).toMatchObject({
          codigo: 'SKU_DUPLICADO',
          campo: 'sku',
        });
      });
  });

  it('CP-03 rejects negative prices with 422 and enforces price and category rules', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/products')
      .set('Authorization', authorization(tokens.ADMIN))
      .send(productPayload({ salePrice: -100 }))
      .expect(422)
      .expect(({ body }) => {
        expect(body.error).toMatchObject({
          codigo: 'VALIDACION_FALLIDA',
          campo: 'salePrice',
        });
      });

    await request(app.getHttpServer())
      .post('/api/v1/products')
      .set('Authorization', authorization(tokens.ADMIN))
      .send(productPayload({ salePrice: 1000, cost: 2000 }))
      .expect(422)
      .expect(({ body }) => {
        expect(body.error.codigo).toBe('PRECIO_MENOR_QUE_COSTO');
      });

    prisma.categories[1].isActive = false;
    await request(app.getHttpServer())
      .post('/api/v1/products')
      .set('Authorization', authorization(tokens.ADMIN))
      .send(productPayload({ categoryId: 2 }))
      .expect(422)
      .expect(({ body }) => {
        expect(body.error.codigo).toBe('CATEGORIA_INACTIVA');
      });
  });

  it('CP-08 blocks DELETE with history and supports explicit soft-deactivation', async () => {
    await request(app.getHttpServer())
      .delete('/api/v1/products/3')
      .set('Authorization', authorization(tokens.ADMIN))
      .expect(409)
      .expect(({ body }) => {
        expect(body.error.codigo).toBe('PRODUCTO_CON_HISTORIAL');
      });

    await request(app.getHttpServer())
      .patch('/api/v1/products/3/deactivate')
      .set('Authorization', authorization(tokens.ADMIN))
      .expect(200)
      .expect(({ body }) => {
        expect(body.isActive).toBe(false);
      });
    expect(prisma.audits).toEqual([
      expect.objectContaining({
        action: 'PRODUCT_DEACTIVATED',
        entityType: 'Product',
        entityId: 3,
      }),
    ]);

    const created = await request(app.getHttpServer())
      .post('/api/v1/products')
      .set('Authorization', authorization(tokens.ADMIN))
      .send(productPayload())
      .expect(201);
    await request(app.getHttpServer())
      .delete(`/api/v1/products/${created.body.id}`)
      .set('Authorization', authorization(tokens.ADMIN))
      .expect(200)
      .expect(({ body }) => {
        expect(body.isActive).toBe(false);
      });
  });

  it('keeps product mutations admin-only and supports inactive filtering', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/products')
      .set('Authorization', authorization(tokens.MANAGER))
      .send(productPayload())
      .expect(403);

    const created = await request(app.getHttpServer())
      .post('/api/v1/products')
      .set('Authorization', authorization(tokens.ADMIN))
      .send(productPayload())
      .expect(201);
    await request(app.getHttpServer())
      .delete(`/api/v1/products/${created.body.id}`)
      .set('Authorization', authorization(tokens.ADMIN))
      .expect(200);

    const response = await request(app.getHttpServer())
      .get('/api/v1/products')
      .query({ active: 'false', page: 1, pageSize: 1 })
      .set('Authorization', authorization(tokens.ADMIN))
      .expect(200);
    expect(response.body).toMatchObject({ total: 1, totalPages: 1 });
    expect(response.body.items[0]).toMatchObject({
      id: created.body.id,
      isActive: false,
    });
  });

  it('requires authentication for product reads', async () => {
    await request(app.getHttpServer()).get('/api/v1/products').expect(401);
  });

  it('manages suppliers, validates lead time and blocks historical orders', async () => {
    const created = await request(app.getHttpServer())
      .post('/api/v1/suppliers')
      .set('Authorization', authorization(tokens.BUYER))
      .send({
        name: 'Proveedor de prueba',
        contact: 'compras@proveedor.test',
        leadTimeDays: 2,
      })
      .expect(201);
    expect(created.body).not.toHaveProperty('passwordHash');

    await request(app.getHttpServer())
      .put(`/api/v1/suppliers/${created.body.id}`)
      .set('Authorization', authorization(tokens.BUYER))
      .send({
        name: 'Proveedor actualizado',
        contact: 'ventas@proveedor.test',
        leadTimeDays: 3,
      })
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          name: 'Proveedor actualizado',
          leadTimeDays: 3,
        });
      });

    await request(app.getHttpServer())
      .post('/api/v1/suppliers')
      .set('Authorization', authorization(tokens.BUYER))
      .send({
        name: 'Proveedor inválido',
        contact: 'compras@invalido.test',
        leadTimeDays: 0,
      })
      .expect(422)
      .expect(({ body }) => {
        expect(body.error.campo).toBe('leadTimeDays');
      });

    await request(app.getHttpServer())
      .delete(`/api/v1/suppliers/${created.body.id}`)
      .set('Authorization', authorization(tokens.BUYER))
      .expect(200)
      .expect(({ body }) => {
        expect(body.isActive).toBe(false);
      });

    prisma.purchaseOrders.push({ id: 1, supplierId: 2, status: 'RECEIVED' });
    await request(app.getHttpServer())
      .delete('/api/v1/suppliers/2')
      .set('Authorization', authorization(tokens.ADMIN))
      .expect(409)
      .expect(({ body }) => {
        expect(body.error.codigo).toBe('PROVEEDOR_CON_ORDENES');
      });

    await request(app.getHttpServer())
      .get('/api/v1/suppliers')
      .set('Authorization', authorization(tokens.MANAGER))
      .expect(403);
  });

  it('filters stock by status and category and returns critical items', async () => {
    const out = await request(app.getHttpServer())
      .get('/api/v1/inventory')
      .query({ status: 'agotado' })
      .set('Authorization', authorization(tokens.ADMIN))
      .expect(200);
    expect(out.body.total).toBe(2);
    expect(
      out.body.items.map((item: { status: string }) => item.status),
    ).toEqual(['agotado', 'agotado']);

    const low = await request(app.getHttpServer())
      .get('/api/v1/inventory')
      .query({ status: 'bajo', branchId: 1, categoryId: 1 })
      .set('Authorization', authorization(tokens.ADMIN))
      .expect(200);
    expect(low.body.total).toBe(1);
    expect(low.body.items[0]).toMatchObject({
      productId: 2,
      branchId: 1,
      quantity: 5,
      minStock: 5,
      status: 'bajo',
    });

    const critical = await request(app.getHttpServer())
      .get('/api/v1/inventory/critical')
      .set('Authorization', authorization(tokens.ADMIN))
      .expect(200);
    expect(critical.body).toHaveLength(5);
    expect(
      critical.body.every(
        (item: { status: string }) => item.status !== 'normal',
      ),
    ).toBe(true);
  });

  it('applies inventory adjustments with movement and audit records atomically', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/inventory/adjustments')
      .set('Authorization', authorization(tokens.MANAGER))
      .send({
        productId: 3,
        branchId: 1,
        delta: -2,
        reason: 'Conteo físico corregido',
      })
      .expect(201);

    expect(response.body.inventory).toMatchObject({
      productId: 3,
      branchId: 1,
      quantity: 18,
    });
    expect(response.body.movement).toMatchObject({
      type: 'ADJUSTMENT',
      quantity: -2,
      reference: 'Conteo físico corregido',
      userId: 2,
    });
    expect(prisma.audits).toEqual([
      expect.objectContaining({
        action: 'INVENTORY_ADJUSTED',
        entityType: 'Inventory',
        detail: expect.objectContaining({
          productId: 3,
          branchId: 1,
          previousQuantity: 20,
          newQuantity: 18,
          delta: -2,
        }),
      }),
    ]);
  });

  it('CP-13 rejects a missing or short reason with 422', async () => {
    for (const reason of ['', 'corto']) {
      await request(app.getHttpServer())
        .post('/api/v1/inventory/adjustments')
        .set('Authorization', authorization(tokens.MANAGER))
        .send({ productId: 3, branchId: 1, delta: 1, reason })
        .expect(422)
        .expect(({ body }) => {
          expect(body.error).toMatchObject({
            codigo: 'VALIDACION_FALLIDA',
            campo: 'reason',
          });
        });
    }
    expect(prisma.movements).toHaveLength(1);
    expect(prisma.audits).toHaveLength(0);
  });

  it('rejects negative stock and rolls back when audit logging fails', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/inventory/adjustments')
      .set('Authorization', authorization(tokens.MANAGER))
      .send({
        productId: 1,
        branchId: 1,
        delta: -1,
        reason: 'Ajuste sin stock',
      })
      .expect(422)
      .expect(({ body }) => {
        expect(body.error.codigo).toBe('STOCK_INSUFICIENTE');
      });
    expect(
      prisma.inventoryRows.find(
        (item) => item.productId === 1 && item.branchId === 1,
      )?.quantity,
    ).toBe(0);

    prisma.failAudit = true;
    await request(app.getHttpServer())
      .post('/api/v1/inventory/adjustments')
      .set('Authorization', authorization(tokens.ADMIN))
      .send({
        productId: 4,
        branchId: 2,
        delta: 1,
        reason: 'Ajuste con auditoría',
      })
      .expect(500);
    expect(
      prisma.inventoryRows.find(
        (item) => item.productId === 4 && item.branchId === 2,
      )?.quantity,
    ).toBe(10);
    expect(prisma.movements).toHaveLength(1);
    expect(prisma.audits).toHaveLength(0);
  });

  it('enforces branch scope for managers and cashiers', async () => {
    const managerStock = await request(app.getHttpServer())
      .get('/api/v1/inventory')
      .set('Authorization', authorization(tokens.MANAGER))
      .expect(200);
    expect(managerStock.body.items).toHaveLength(4);
    expect(
      managerStock.body.items.every(
        (item: { branchId: number }) => item.branchId === 1,
      ),
    ).toBe(true);

    await request(app.getHttpServer())
      .get('/api/v1/inventory')
      .query({ branchId: 2 })
      .set('Authorization', authorization(tokens.MANAGER))
      .expect(403);
    await request(app.getHttpServer())
      .post('/api/v1/inventory/adjustments')
      .set('Authorization', authorization(tokens.MANAGER))
      .send({
        productId: 3,
        branchId: 2,
        delta: 1,
        reason: 'Ajuste en otra sucursal',
      })
      .expect(403);

    const cashierStock = await request(app.getHttpServer())
      .get('/api/v1/inventory')
      .set('Authorization', authorization(tokens.CASHIER))
      .expect(200);
    expect(
      cashierStock.body.items.every(
        (item: { branchId: number }) => item.branchId === 1,
      ),
    ).toBe(true);
    await request(app.getHttpServer())
      .get('/api/v1/inventory/critical')
      .query({ branchId: 2 })
      .set('Authorization', authorization(tokens.CASHIER))
      .expect(403);
    await request(app.getHttpServer())
      .post('/api/v1/inventory/adjustments')
      .set('Authorization', authorization(tokens.CASHIER))
      .send({ productId: 3, branchId: 1, delta: 1, reason: 'Ajuste de cajero' })
      .expect(403);

    const cashierMovements = await request(app.getHttpServer())
      .get('/api/v1/inventory/movements')
      .set('Authorization', authorization(tokens.CASHIER))
      .expect(200);
    expect(cashierMovements.body.items).toHaveLength(1);
    expect(cashierMovements.body.items[0].branchId).toBe(1);
  });

  it('allows administrators and buyers to read all inventory but only administrators to adjust', async () => {
    const buyerStock = await request(app.getHttpServer())
      .get('/api/v1/inventory')
      .query({ branchId: 2 })
      .set('Authorization', authorization(tokens.BUYER))
      .expect(200);
    expect(buyerStock.body.items).toHaveLength(4);
    expect(
      buyerStock.body.items.every(
        (item: { branchId: number }) => item.branchId === 2,
      ),
    ).toBe(true);
    await request(app.getHttpServer())
      .get('/api/v1/inventory/critical')
      .set('Authorization', authorization(tokens.BUYER))
      .expect(200);
    await request(app.getHttpServer())
      .get('/api/v1/inventory/movements')
      .set('Authorization', authorization(tokens.BUYER))
      .expect(403);
    await request(app.getHttpServer())
      .post('/api/v1/inventory/adjustments')
      .set('Authorization', authorization(tokens.BUYER))
      .send({
        productId: 3,
        branchId: 2,
        delta: 1,
        reason: 'Ajuste de compras',
      })
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/v1/inventory/adjustments')
      .set('Authorization', authorization(tokens.ADMIN))
      .send({
        productId: 3,
        branchId: 2,
        delta: 1,
        reason: 'Ajuste administrativo',
      })
      .expect(201)
      .expect(({ body }) => {
        expect(body.inventory).toMatchObject({ branchId: 2, quantity: 9 });
      });
  });
});
