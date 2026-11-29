import { PasswordHasher } from '@nestjs/authentication';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { config } from 'dotenv';
import { PrismaClient } from '../src/generated/prisma/client';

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
const fixedTimestamp = new Date('2026-01-01T00:00:00.000Z');
const demoPassword = 'Demo2026!';
const randomSeed = Number(process.env.SEED_RANDOM ?? 42);

const branchData = [
  { id: 1, name: 'Poblado', city: 'Medellín' },
  { id: 2, name: 'Laureles', city: 'Medellín' },
  { id: 3, name: 'Envigado', city: 'Envigado' },
  { id: 4, name: 'Bello', city: 'Bello' },
];

const categoryData = [
  'Lácteos',
  'Carnes',
  'Frutas y verduras',
  'Despensa',
  'Bebidas',
  'Aseo',
  'Panadería',
  'Congelados',
].map((name, index) => ({ id: index + 1, name }));

const productData = [
  ['Leche entera 1L', '4200', '3100', 8],
  ['Queso campesino 250g', '7800', '5700', 5],
  ['Pechuga de pollo 1kg', '15900', '12200', 10],
  ['Carne molida 500g', '12500', '9400', 8],
  ['Banano criollo 1kg', '3200', '2100', 12],
  ['Tomate chonto 1kg', '4800', '3400', 10],
  ['Arroz blanco 1kg', '5900', '4300', 10],
  ['Aceite vegetal 1L', '11200', '8600', 6],
  ['Agua mineral 500ml', '1800', '1100', 12],
  ['Gaseosa cola 1.5L', '6500', '4700', 8],
  ['Jabón de tocador 110g', '3900', '2700', 6],
  ['Papel higiénico 4 rollos', '14800', '10900', 5],
  ['Pan tajado 500g', '7200', '5100', 6],
  ['Croissant de jamón', '3500', '2400', 8],
  ['Helado de vainilla 1L', '13500', '9800', 4],
  ['Pizza congelada 350g', '11900', '8500', 5],
] as const;

const supplierData = [
  {
    id: 1,
    name: 'Lácteos del Norte',
    contact: 'compras@lacteosnorte.test',
    leadTimeDays: 2,
  },
  {
    id: 2,
    name: 'Carnes La Frontera',
    contact: 'ventas@carnesfrontera.test',
    leadTimeDays: 1,
  },
  {
    id: 3,
    name: 'Huerta del Valle',
    contact: 'pedidos@huertavalle.test',
    leadTimeDays: 3,
  },
  {
    id: 4,
    name: 'Despensa Mayorista',
    contact: 'servicio@despensamayorista.test',
    leadTimeDays: 4,
  },
  {
    id: 5,
    name: 'Bebidas Andinas',
    contact: 'distribucion@bebidasandinas.test',
    leadTimeDays: 2,
  },
  {
    id: 6,
    name: 'Aseo Total',
    contact: 'empresas@aseototal.test',
    leadTimeDays: 5,
  },
  {
    id: 7,
    name: 'Panadería Central',
    contact: 'pedidos@panaderiacentral.test',
    leadTimeDays: 1,
  },
  {
    id: 8,
    name: 'Congelados del Sur',
    contact: 'logistica@congeladossur.test',
    leadTimeDays: 6,
  },
];

async function seed(): Promise<void> {
  for (const branch of branchData) {
    await prisma.branch.upsert({
      where: { id: branch.id },
      update: { ...branch, isActive: true, updatedAt: fixedTimestamp },
      create: {
        ...branch,
        isActive: true,
        createdAt: fixedTimestamp,
        updatedAt: fixedTimestamp,
      },
    });
  }

  for (const category of categoryData) {
    await prisma.category.upsert({
      where: { id: category.id },
      update: { ...category, isActive: true, updatedAt: fixedTimestamp },
      create: {
        ...category,
        isActive: true,
        createdAt: fixedTimestamp,
        updatedAt: fixedTimestamp,
      },
    });
  }

  const passwordHash = await passwordHasher.hash(demoPassword);
  const users = [
    {
      id: 1,
      name: 'Administrador General',
      email: 'admin@superandes.test',
      role: 'ADMIN' as const,
      branchId: null,
    },
    {
      id: 2,
      name: 'Gerente Poblado',
      email: 'manager.poblado@superandes.test',
      role: 'MANAGER' as const,
      branchId: 1,
    },
    {
      id: 3,
      name: 'Gerente Laureles',
      email: 'manager.laureles@superandes.test',
      role: 'MANAGER' as const,
      branchId: 2,
    },
    {
      id: 4,
      name: 'Cajero Poblado',
      email: 'cashier@superandes.test',
      role: 'CASHIER' as const,
      branchId: 1,
    },
    {
      id: 5,
      name: 'Analista de Compras',
      email: 'buyer@superandes.test',
      role: 'BUYER' as const,
      branchId: null,
    },
  ];

  for (const user of users) {
    await prisma.user.upsert({
      where: { email: user.email },
      update: {
        ...user,
        passwordHash,
        isActive: true,
        updatedAt: fixedTimestamp,
      },
      create: {
        ...user,
        passwordHash,
        isActive: true,
        createdAt: fixedTimestamp,
        updatedAt: fixedTimestamp,
      },
    });
  }

  for (const supplier of supplierData) {
    await prisma.supplier.upsert({
      where: { id: supplier.id },
      update: { ...supplier, isActive: true, updatedAt: fixedTimestamp },
      create: {
        ...supplier,
        isActive: true,
        createdAt: fixedTimestamp,
        updatedAt: fixedTimestamp,
      },
    });
  }

  const products = [];
  for (let index = 0; index < productData.length; index += 1) {
    const [name, salePrice, cost, minStock] = productData[index];
    const category = categoryData[Math.floor(index / 2)];
    const sku = `SA-${String(category.id).padStart(2, '0')}-${String((index % 2) + 1).padStart(2, '0')}`;
    const product = await prisma.product.upsert({
      where: { sku },
      update: {
        name,
        salePrice,
        cost,
        minStock,
        categoryId: category.id,
        isActive: true,
        updatedAt: fixedTimestamp,
      },
      create: {
        sku,
        name,
        salePrice,
        cost,
        minStock,
        categoryId: category.id,
        isActive: true,
        createdAt: fixedTimestamp,
        updatedAt: fixedTimestamp,
      },
    });
    products.push(product);
  }

  for (const [productIndex, product] of products.entries()) {
    for (const branch of branchData) {
      const baseQuantity =
        ((product.id * 7 + branch.id * 3 + randomSeed) % 24) + 4;
      const scenario = (productIndex + branch.id) % 12;
      const quantity =
        scenario === 0
          ? 0
          : scenario <= 2
            ? Math.max(1, product.minStock - 1)
            : Math.max(product.minStock + 1, baseQuantity);
      await prisma.inventory.upsert({
        where: {
          productId_branchId: { productId: product.id, branchId: branch.id },
        },
        update: { quantity, updatedAt: fixedTimestamp },
        create: {
          productId: product.id,
          branchId: branch.id,
          quantity,
          updatedAt: fixedTimestamp,
        },
      });
    }
  }

  const customers = [
    { id: 1, name: 'Cliente Demo Uno', email: 'cliente1@superandes.test' },
    { id: 2, name: 'Cliente Demo Dos', email: 'cliente2@superandes.test' },
    { id: 3, name: 'Cliente Demo Tres', email: 'cliente3@superandes.test' },
    { id: 4, name: 'Cliente Demo Cuatro', email: 'cliente4@superandes.test' },
  ];
  for (const customer of customers) {
    await prisma.customer.upsert({
      where: { id: customer.id },
      update: customer,
      create: { ...customer, registeredAt: fixedTimestamp },
    });
  }

  const [branchCount, categoryCount, userCount, productCount, inventoryCount] =
    await Promise.all([
      prisma.branch.count(),
      prisma.category.count(),
      prisma.user.count(),
      prisma.product.count(),
      prisma.inventory.count(),
    ]);

  if (
    branchCount < 4 ||
    categoryCount < 8 ||
    userCount < 5 ||
    productCount < 16 ||
    inventoryCount < 64
  ) {
    throw new Error(
      'Seed validation failed: required master data or inventory is missing',
    );
  }

  console.log(
    `Seed ready: ${branchCount} branches, ${categoryCount} categories, ${userCount} users, ${productCount} products, ${inventoryCount} inventory rows.`,
  );
}

/*
 * TODO(seed-scenario-1): Seed eight high-demand products below minimum stock and three stocked-out products.
 * TODO(seed-scenario-2): Seed ten low-rotation products with high stock and supporting sales history.
 * TODO(seed-scenario-3): Seed five star products that account for more than 30% of sales.
 * TODO(seed-scenario-4): Seed one branch with clearly lower sales than the others.
 * TODO(seed-scenario-5): Seed one supplier with 40% late deliveries and another with 100% on-time deliveries.
 * TODO(seed-scenario-6): Seed a below-minimum product with a pending purchase order that covers the shortage.
 * TODO(seed-scenario-7): Seed a low-rotation product with low stock for the commercial agent warning.
 */

seed()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
