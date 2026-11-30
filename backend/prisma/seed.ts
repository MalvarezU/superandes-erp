import { PasswordHasher } from '@nestjs/authentication';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { config } from 'dotenv';
import { Prisma, PrismaClient } from '../src/generated/prisma/client';
import type { Product } from '../src/generated/prisma/client';

config({ path: ['.env', '../.env'] });

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is required to run the seed');
if (
  process.env.NODE_ENV === 'production' &&
  process.env.ALLOW_PRODUCTION_SEED !== 'true'
) {
  throw new Error(
    'The demo seed is blocked in production. Set ALLOW_PRODUCTION_SEED=true only for an approved demo.',
  );
}

const prisma = new PrismaClient({ adapter: new PrismaMariaDb(databaseUrl) });
const passwordHasher = new PasswordHasher();
const seedAsOfRaw = process.env.SEED_AS_OF ? new Date(process.env.SEED_AS_OF) : new Date();
const SEED_AS_OF = new Date(
  Date.UTC(seedAsOfRaw.getUTCFullYear(), seedAsOfRaw.getUTCMonth(), seedAsOfRaw.getUTCDate()),
);
const fixedTimestamp = SEED_AS_OF;
const demoPassword = 'Demo2026!';
const randomSeed = Number(process.env.SEED_RANDOM ?? 42);
const millisecondsPerDay = 24 * 60 * 60 * 1000;

const branchData = [
  { id: 1, name: 'Poblado', city: 'Medellín' },
  { id: 2, name: 'Laureles', city: 'Medellín' },
  { id: 3, name: 'Envigado', city: 'Envigado' },
  { id: 4, name: 'Bello', city: 'Bello' },
];

const categoryNames = [
  'Lácteos',
  'Carnes',
  'Frutas y verduras',
  'Despensa',
  'Bebidas',
  'Aseo',
  'Panadería',
  'Congelados',
];
const categoryData = categoryNames.map((name, index) => ({
  id: index + 1,
  name,
}));

const productData = [
  // Lácteos
  ['Leche entera 1L', 1, '4200', '3100', 8],
  ['Queso campesino 250g', 1, '7800', '5700', 5],
  ['Yogur natural 1L', 1, '6500', '4800', 6],
  ['Mantequilla 250g', 1, '9200', '6900', 4],
  // Carnes
  ['Pechuga de pollo 1kg', 2, '15900', '12200', 10],
  ['Carne molida 500g', 2, '12500', '9400', 8],
  ['Cerdo en cubos 500g', 2, '14200', '10800', 7],
  ['Salchicha premium 500g', 2, '9800', '7300', 6],
  // Frutas y verduras
  ['Banano criollo 1kg', 3, '3200', '2100', 12],
  ['Tomate chonto 1kg', 3, '4800', '3400', 10],
  ['Manzana roja 1kg', 3, '7900', '5600', 8],
  ['Lechuga crespa unidad', 3, '4500', '3100', 6],
  // Despensa
  ['Arroz blanco 1kg', 4, '5900', '4300', 10],
  ['Aceite vegetal 1L', 4, '11200', '8600', 6],
  ['Pasta espagueti 500g', 4, '4600', '3200', 8],
  ['Frijol rojo 500g', 4, '6800', '5100', 7],
  // Bebidas
  ['Agua mineral 500ml', 5, '1800', '1100', 12],
  ['Gaseosa cola 1.5L', 5, '6500', '4700', 8],
  ['Jugo de naranja 1L', 5, '7200', '5300', 6],
  ['Café molido 250g', 5, '13500', '9800', 5],
  // Aseo
  ['Jabón de tocador 110g', 6, '3900', '2700', 6],
  ['Papel higiénico 4 rollos', 6, '14800', '10900', 5],
  ['Detergente en polvo 1kg', 6, '16500', '12200', 4],
  ['Shampoo 400ml', 6, '18900', '14100', 4],
  // Panadería
  ['Pan tajado 500g', 7, '7200', '5100', 6],
  ['Croissant de jamón', 7, '3500', '2400', 8],
  ['Baguette integral', 7, '5800', '4100', 5],
  ['Torta de chocolate porción', 7, '8500', '6200', 4],
  // Congelados
  ['Helado de vainilla 1L', 8, '13500', '9800', 4],
  ['Pizza congelada 350g', 8, '11900', '8500', 5],
  ['Nuggets de pollo 500g', 8, '12800', '9300', 5],
  ['Verduras mixtas congeladas 1kg', 8, '9400', '6900', 6],
] as const;

const supplierData = [
  { id: 1, name: 'Lácteos del Norte', contact: 'compras@lacteosnorte.test', leadTimeDays: 2 },
  { id: 2, name: 'Carnes La Frontera', contact: 'ventas@carnesfrontera.test', leadTimeDays: 1 },
  { id: 3, name: 'Huerta del Valle', contact: 'pedidos@huertavalle.test', leadTimeDays: 3 },
  { id: 4, name: 'Despensa Mayorista', contact: 'servicio@despensamayorista.test', leadTimeDays: 4 },
  { id: 5, name: 'Bebidas Andinas', contact: 'distribucion@bebidasandinas.test', leadTimeDays: 2 },
  { id: 6, name: 'Aseo Total', contact: 'empresas@aseototal.test', leadTimeDays: 5 },
  { id: 7, name: 'Panadería Central', contact: 'pedidos@panaderiacentral.test', leadTimeDays: 1 },
  { id: 8, name: 'Congelados del Sur', contact: 'logistica@congeladossur.test', leadTimeDays: 6 },
];

function dateFromOffset(days: number, hour = 10, minute = 0): Date {
  const date = new Date(SEED_AS_OF.getTime() - days * millisecondsPerDay);
  date.setUTCHours(hour, minute, 0, 0);
  return date;
}

async function seed(): Promise<void> {
  for (const branch of branchData) {
    await prisma.branch.upsert({
      where: { id: branch.id },
      update: { ...branch, isActive: true, updatedAt: fixedTimestamp },
      create: { ...branch, isActive: true, createdAt: fixedTimestamp, updatedAt: fixedTimestamp },
    });
  }

  for (const category of categoryData) {
    await prisma.category.upsert({
      where: { id: category.id },
      update: { ...category, isActive: true, updatedAt: fixedTimestamp },
      create: { ...category, isActive: true, createdAt: fixedTimestamp, updatedAt: fixedTimestamp },
    });
  }

  const passwordHash = await passwordHasher.hash(demoPassword);
  const users = [
    { id: 1, name: 'Administrador General', email: 'admin@superandes.test', role: 'ADMIN' as const, branchId: null, isActive: true },
    { id: 2, name: 'Gerente Poblado', email: 'manager.poblado@superandes.test', role: 'MANAGER' as const, branchId: 1, isActive: true },
    { id: 3, name: 'Gerente Laureles', email: 'manager.laureles@superandes.test', role: 'MANAGER' as const, branchId: 2, isActive: true },
    { id: 4, name: 'Cajero Poblado', email: 'cashier@superandes.test', role: 'CASHIER' as const, branchId: 1, isActive: true },
    { id: 5, name: 'Analista de Compras', email: 'buyer@superandes.test', role: 'BUYER' as const, branchId: null, isActive: true },
    { id: 6, name: 'Gerente Envigado', email: 'manager.envigado@superandes.test', role: 'MANAGER' as const, branchId: 3, isActive: true },
    { id: 7, name: 'Cajero Laureles', email: 'cashier.laureles@superandes.test', role: 'CASHIER' as const, branchId: 2, isActive: true },
    { id: 8, name: 'Cajero Envigado', email: 'cashier.envigado@superandes.test', role: 'CASHIER' as const, branchId: 3, isActive: true },
    { id: 9, name: 'Gerente Bello', email: 'manager.bello@superandes.test', role: 'MANAGER' as const, branchId: 4, isActive: true },
    { id: 10, name: 'Cajero Bello', email: 'cashier.bello@superandes.test', role: 'CASHIER' as const, branchId: 4, isActive: true },
    { id: 11, name: 'Auditor Inactivo', email: 'auditor.inactive@superandes.test', role: 'MANAGER' as const, branchId: 2, isActive: false },
    { id: 12, name: 'Comprador Inactivo', email: 'buyer.inactive@superandes.test', role: 'BUYER' as const, branchId: null, isActive: false },
  ];

  for (const user of users) {
    await prisma.user.upsert({
      where: { email: user.email },
      update: {
        name: user.name,
        role: user.role,
        branchId: user.branchId,
        passwordHash,
        isActive: user.isActive,
        updatedAt: fixedTimestamp,
      },
      create: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        branchId: user.branchId,
        passwordHash,
        isActive: user.isActive,
        createdAt: fixedTimestamp,
        updatedAt: fixedTimestamp,
      },
    });
  }

  for (const supplier of supplierData) {
    await prisma.supplier.upsert({
      where: { id: supplier.id },
      update: { ...supplier, isActive: true, updatedAt: fixedTimestamp },
      create: { ...supplier, isActive: true, createdAt: fixedTimestamp, updatedAt: fixedTimestamp },
    });
  }

  const products: Product[] = [];
  const categoryCounters = new Map<number, number>();
  for (let index = 0; index < productData.length; index += 1) {
    const [name, categoryId, salePrice, cost, minStock] = productData[index];
    const seq = (categoryCounters.get(categoryId as number) ?? 0) + 1;
    categoryCounters.set(categoryId as number, seq);
    const sku = `SA-${String(categoryId).padStart(2, '0')}-${String(seq).padStart(2, '0')}`;
    const product = await prisma.product.upsert({
      where: { sku },
      update: {
        name,
        salePrice,
        cost,
        minStock,
        categoryId: categoryId as number,
        isActive: true,
        updatedAt: fixedTimestamp,
      },
      create: {
        sku,
        name,
        salePrice,
        cost,
        minStock,
        categoryId: categoryId as number,
        isActive: true,
        createdAt: fixedTimestamp,
        updatedAt: fixedTimestamp,
      },
    });
    products.push(product);
  }

  for (let productIndex = 0; productIndex < products.length; productIndex += 1) {
    const product = products[productIndex];
    const minStock = productData[productIndex][4] as number;
    for (const branch of branchData) {
      const baseQuantity = ((product.id * 7 + branch.id * 3 + randomSeed) % 24) + 4;
      const scenario = (productIndex * 3 + branch.id * 5 + randomSeed) % 13;
      const quantity =
        scenario === 0
          ? 0
          : scenario <= 2
            ? Math.max(1, minStock - 1)
            : Math.max(minStock + 1, baseQuantity);
      await prisma.inventory.upsert({
        where: { productId_branchId: { productId: product.id, branchId: branch.id } },
        update: { quantity, updatedAt: fixedTimestamp },
        create: { productId: product.id, branchId: branch.id, quantity, updatedAt: fixedTimestamp },
      });
    }
  }

  const customers = Array.from({ length: 15 }, (_, index) => ({
    id: index + 1,
    name: `Cliente Demo ${index + 1}`,
    email: `cliente${index + 1}@superandes.test`,
  }));
  for (const customer of customers) {
    await prisma.customer.upsert({
      where: { id: customer.id },
      update: { name: customer.name, email: customer.email },
      create: { ...customer, registeredAt: fixedTimestamp },
    });
  }

  // Sales generation
  const branchSaleCounts = [45, 25, 20, 10];
  const salesUsersByBranch: Record<number, number[]> = {
    1: [4, 2],
    2: [7, 3],
    3: [8, 6],
    4: [10, 9],
  };

  let saleIdCounter = 1;
  let saleItemIdCounter = 1;
  const saleRecords: Array<{
    id: number;
    branchId: number;
    customerId: number | null;
    userId: number;
    occurredAt: Date;
    items: Array<{ id: number; productId: number; quantity: number; unitPrice: string; unitCost: string }>;
  }> = [];

  let cursor = 0;
  for (let branchIndex = 0; branchIndex < branchData.length; branchIndex += 1) {
    const branchId = branchIndex + 1;
    const count = branchSaleCounts[branchIndex];
    for (let s = 0; s < count; s += 1) {
      const dayOffset = (cursor * 7 + branchId * 3 + randomSeed) % 90;
      const hour = 8 + ((cursor * 13 + branchId * 5) % 14);
      const minute = (cursor * 17 + branchId * 11) % 60;
      const occurredAt = dateFromOffset(dayOffset, hour, minute);
      const customerId = (cursor % 15) + 1;
      const userIds = salesUsersByBranch[branchId];
      const userId = userIds[cursor % userIds.length];

      const itemCount = 1 + (cursor % 3);
      const items: Array<{ id: number; productId: number; quantity: number; unitPrice: string; unitCost: string }> = [];
      for (let it = 0; it < itemCount; it += 1) {
        let productIndex: number;
        if (cursor % 5 === 0) {
          const topIndices = [0, 2, 6, 8, 12];
          productIndex = topIndices[(cursor + it) % topIndices.length];
        } else {
          productIndex = (cursor * 11 + it * 7 + branchId * 3) % products.length;
        }
        const product = products[productIndex];
        const productInfo = productData[productIndex];
        const isTop = productIndex < 5;
        const quantity = isTop
          ? 3 + ((cursor + it) % 4)
          : 1 + ((cursor + it) % 3);
        items.push({
          id: saleItemIdCounter++,
          productId: product.id,
          quantity,
          unitPrice: productInfo[2] as string,
          unitCost: productInfo[3] as string,
        });
      }

      saleRecords.push({
        id: saleIdCounter++,
        branchId,
        customerId,
        userId,
        occurredAt,
        items,
      });
      cursor += 1;
    }
  }

  for (const sale of saleRecords) {
    const items = sale.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      unitCost: item.unitCost,
    }));
    const total = items.reduce(
      (sum, item) => sum.plus(new Prisma.Decimal(item.unitPrice).mul(item.quantity)),
      new Prisma.Decimal(0),
    );
    await prisma.$transaction(async (tx) => {
      const data = {
        branchId: sale.branchId,
        customerId: sale.customerId,
        userId: sale.userId,
        occurredAt: sale.occurredAt,
        total,
      };
      await tx.sale.upsert({
        where: { id: sale.id },
        update: data,
        create: { id: sale.id, ...data },
      });
      for (const item of items) {
        const itemData = {
          saleId: sale.id,
          productId: item.productId,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          unitCost: item.unitCost,
        };
        await tx.saleItem.upsert({
          where: { id: item.id },
          update: itemData,
          create: { id: item.id, ...itemData },
        });
      }
      await tx.saleItem.deleteMany({
        where: { saleId: sale.id, id: { notIn: items.map((item) => item.id) } },
      });
    });
  }

  // Purchase orders generation
  const poStatuses: Array<'RECEIVED' | 'RECEIVED' | 'RECEIVED' | 'RECEIVED' | 'PENDING' | 'SENT' | 'CANCELLED'> = [];
  // Build 24 statuses: 8 received (4 on-time, 4 late handled by dates), 6 pending, 6 sent, 4 cancelled
  const statusPlan: Array<'RECEIVED' | 'PENDING' | 'SENT' | 'CANCELLED'> = [
    'RECEIVED',
    'RECEIVED',
    'PENDING',
    'SENT',
    'CANCELLED',
  ];
  for (let i = 0; i < 6; i += 1) statusPlan.push('RECEIVED');
  for (let i = 0; i < 5; i += 1) statusPlan.push('PENDING');
  for (let i = 0; i < 5; i += 1) statusPlan.push('SENT');
  for (let i = 0; i < 3; i += 1) statusPlan.push('CANCELLED');

  let poIdCounter = 1;
  let poItemIdCounter = 1;
  for (let i = 0; i < statusPlan.length; i += 1) {
    const status = statusPlan[i];
    const supplierId = (i % supplierData.length) + 1;
    const branchId = (i % branchData.length) + 1;
    const supplier = supplierData[supplierId - 1];
    const dayOffset = (i * 5 + randomSeed) % 60;
    const createdAt = dateFromOffset(dayOffset, 9, 0);
    const expectedDate = new Date(
      createdAt.getTime() + (supplier.leadTimeDays + (i % 3)) * millisecondsPerDay,
    );
    let receivedDate: Date | null = null;
    if (status === 'RECEIVED') {
      const late = i % 2 === 1; // alternate late
      receivedDate = late
        ? new Date(createdAt.getTime() + (supplier.leadTimeDays + 4) * millisecondsPerDay)
        : new Date(createdAt.getTime() + (supplier.leadTimeDays - 1) * millisecondsPerDay);
      // ensure receivedDate after expected for late
      if (late && receivedDate <= expectedDate) {
        receivedDate = new Date(expectedDate.getTime() + 2 * 24 * 60 * 60 * 1000);
      }
      if (!late && receivedDate > expectedDate) {
        receivedDate = new Date(expectedDate.getTime() - 1 * 24 * 60 * 60 * 1000);
      }
    }

    const productIndex = (i * 3 + branchId) % products.length;
    const product = products[productIndex];
    const productInfo = productData[productIndex];
    const quantity = 5 + (i % 6);
    const unitCost = productInfo[3] as string;
    const items = [
      {
        id: poItemIdCounter++,
        productId: product.id,
        quantity,
        unitCost,
      },
    ];
    const total = items.reduce(
      (sum, item) => sum.plus(new Prisma.Decimal(item.unitCost).mul(item.quantity)),
      new Prisma.Decimal(0),
    );

    const poId = poIdCounter++;
    await prisma.$transaction(async (tx) => {
      const data = {
        supplierId,
        branchId,
        status: status as any,
        createdAt,
        expectedDate,
        receivedDate,
        total,
      };
      await tx.purchaseOrder.upsert({
        where: { id: poId },
        update: data,
        create: { id: poId, ...data },
      });
      for (const item of items) {
        const itemData = {
          purchaseOrderId: poId,
          productId: item.productId,
          quantity: item.quantity,
          unitCost: item.unitCost,
        };
        await tx.purchaseOrderItem.upsert({
          where: { id: item.id },
          update: itemData,
          create: { id: item.id, ...itemData },
        });
      }
      await tx.purchaseOrderItem.deleteMany({
        where: { purchaseOrderId: poId, id: { notIn: items.map((item) => item.id) } },
      });
    });
  }

  // Audit logs (40+)
  const auditActions = [
    'USER_LOGIN',
    'SALE_CREATED',
    'PURCHASE_ORDER_CREATED',
    'INVENTORY_ADJUSTED',
    'PRODUCT_UPDATED',
    'REPORT_EXPORTED',
    'KPI_VIEWED',
    'AGENT_RUN_TRIGGERED',
  ];
  const entityTypes = ['User', 'Sale', 'PurchaseOrder', 'Inventory', 'Product', 'Report'];
  for (let i = 0; i < 45; i += 1) {
    const id = i + 1;
    const userId = (i % 10) + 1;
    const action = auditActions[i % auditActions.length];
    const entityType = entityTypes[i % entityTypes.length];
    const entityId = (i % 20) + 1;
    const createdAt = dateFromOffset((i * 2) % 90, 8 + (i % 10), (i * 7) % 60);
    await prisma.auditLog.upsert({
      where: { id },
      update: {
        userId,
        action,
        entityType,
        entityId,
        detail: { note: `seeded audit ${id}`, index: i },
        createdAt,
      },
      create: {
        id,
        userId,
        action,
        entityType,
        entityId,
        detail: { note: `seeded audit ${id}`, index: i },
        createdAt,
      },
    });
  }

  // Agent runs (20+)
  const agentTypes: Array<'INVENTORY' | 'COMMERCIAL' | 'CONSOLIDATED'> = [
    'INVENTORY',
    'COMMERCIAL',
    'CONSOLIDATED',
  ];
  const agentStatuses: Array<'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'APPROVED' | 'REJECTED'> = [
    'PENDING',
    'RUNNING',
    'COMPLETED',
    'FAILED',
    'APPROVED',
    'REJECTED',
  ];
  for (let i = 0; i < 25; i += 1) {
    const id = i + 1;
    const userId = ((i % 6) + 1);
    const agentType = agentTypes[i % agentTypes.length];
    const status = agentStatuses[i % agentStatuses.length];
    const createdAt = dateFromOffset((i * 3) % 90, 9 + (i % 8), (i * 11) % 60);
    await prisma.agentRun.upsert({
      where: { id },
      update: {
        agentType: agentType as any,
        userId,
        parameters: { branchId: (i % 4) + 1, period: '2026-Q1' },
        dataUsed: { salesCount: 10 + i, productCount: products.length },
        output: status === 'COMPLETED' || status === 'APPROVED' ? { summary: `run ${id}` } : Prisma.DbNull,
        approved: status === 'APPROVED',
        status: status as any,
        promptVersion: 'v1.0',
        model: 'gpt-4o-mini',
        createdAt,
      },
      create: {
        id,
        agentType: agentType as any,
        userId,
        parameters: { branchId: (i % 4) + 1, period: '2026-Q1' },
        dataUsed: { salesCount: 10 + i, productCount: products.length },
        output: status === 'COMPLETED' || status === 'APPROVED' ? { summary: `run ${id}` } : Prisma.DbNull,
        approved: status === 'APPROVED',
        status: status as any,
        promptVersion: 'v1.0',
        model: 'gpt-4o-mini',
        createdAt,
      },
    });
  }

  // Chat logs and AI usage (richness)
  const chatStatuses: Array<'COMPLETED' | 'FAILED' | 'INSUFFICIENT_DATA'> = [
    'COMPLETED',
    'FAILED',
    'INSUFFICIENT_DATA',
  ];
  for (let i = 0; i < 15; i += 1) {
    const id = i + 1;
    const userId = (i % 6) + 1;
    const status = chatStatuses[i % chatStatuses.length];
    const createdAt = dateFromOffset((i * 4) % 90, 10 + (i % 6), (i * 13) % 60);
    await prisma.chatLog.upsert({
      where: { id },
      update: {
        userId,
        question: `Pregunta demo ${id}`,
        toolsInvoked: ['kpis.overview'],
        response: status === 'COMPLETED' ? `Respuesta demo ${id}` : null,
        status: status as any,
        totalTokens: 100 + i * 10,
        latencyMs: 200 + i * 5,
        model: 'gpt-4o-mini',
        createdAt,
      },
      create: {
        id,
        userId,
        question: `Pregunta demo ${id}`,
        toolsInvoked: ['kpis.overview'],
        response: status === 'COMPLETED' ? `Respuesta demo ${id}` : null,
        status: status as any,
        totalTokens: 100 + i * 10,
        latencyMs: 200 + i * 5,
        model: 'gpt-4o-mini',
        createdAt,
      },
    });
  }

  for (let i = 0; i < 15; i += 1) {
    const id = i + 1;
    const userId = (i % 6) + 1;
    const createdAt = dateFromOffset((i * 5) % 90, 11 + (i % 5), (i * 17) % 60);
    await prisma.aiUsage.upsert({
      where: { id },
      update: {
        userId,
        feature: i % 2 === 0 ? 'chat' : 'agent',
        model: 'gpt-4o-mini',
        promptTokens: 80 + i * 5,
        completionTokens: 40 + i * 3,
        totalTokens: 120 + i * 8,
        costUsd: 0.001 + i * 0.0001,
        createdAt,
      },
      create: {
        id,
        userId,
        feature: i % 2 === 0 ? 'chat' : 'agent',
        model: 'gpt-4o-mini',
        promptTokens: 80 + i * 5,
        completionTokens: 40 + i * 3,
        totalTokens: 120 + i * 8,
        costUsd: 0.001 + i * 0.0001,
        createdAt,
      },
    });
  }

  const [
    branchCount,
    categoryCount,
    userCount,
    productCount,
    inventoryCount,
    saleCount,
    purchaseOrderCount,
    auditLogCount,
    agentRunCount,
  ] = await Promise.all([
    prisma.branch.count(),
    prisma.category.count(),
    prisma.user.count(),
    prisma.product.count(),
    prisma.inventory.count(),
    prisma.sale.count(),
    prisma.purchaseOrder.count(),
    prisma.auditLog.count(),
    prisma.agentRun.count(),
  ]);

  if (
    branchCount < 4 ||
    categoryCount < 8 ||
    userCount < 5 ||
    productCount < 32 ||
    inventoryCount < 128 ||
    saleCount < 100 ||
    purchaseOrderCount < 20 ||
    auditLogCount < 40 ||
    agentRunCount < 20
  ) {
    throw new Error('Seed validation failed: required demo data is missing');
  }

  console.log(
    `Seed ready: ${branchCount} branches, ${categoryCount} categories, ${userCount} users, ${productCount} products, ${inventoryCount} inventory rows, ${saleCount} sales, ${purchaseOrderCount} purchase orders, ${auditLogCount} audit logs, ${agentRunCount} agent runs.`,
  );
}

seed()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });