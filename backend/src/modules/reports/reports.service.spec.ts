import { ReportsService } from './reports.service';

const adminActor = { id: 1, role: 'ADMIN', branchId: null } as any;

function saleItem(
  productId: number,
  categoryId: number,
  categoryName: string,
  quantity: number,
  unitPrice: number,
  unitCost: number,
  branchId = 1,
  saleId = 1,
) {
  return {
    productId,
    quantity,
    unitPrice,
    unitCost,
    product: {
      sku: `SKU-${productId}`,
      name: `Product ${productId}`,
      categoryId,
      category: { id: categoryId, name: categoryName },
    },
    sale: {
      id: saleId,
      branchId,
      occurredAt: new Date(),
      branch: { name: `Branch ${branchId}` },
    },
  };
}

function inventoryRow(
  productId: number,
  categoryId: number,
  categoryName: string,
  quantity: number,
  cost: number,
  branchId = 1,
) {
  return {
    quantity,
    product: {
      id: productId,
      sku: `SKU-${productId}`,
      name: `Product ${productId}`,
      minStock: 5,
      cost,
      categoryId,
      category: { id: categoryId, name: categoryName },
    },
    branch: { id: branchId, name: `Branch ${branchId}` },
  };
}

function createService(saleItems: unknown[], inventoryRows: unknown[]) {
  const prisma = {
    saleItem: { findMany: jest.fn().mockResolvedValue(saleItems) },
    inventory: { findMany: jest.fn().mockResolvedValue(inventoryRows) },
    purchaseOrder: { findMany: jest.fn().mockResolvedValue([]) },
  } as any;
  return { service: new ReportsService(prisma), prisma };
}

describe('ReportsService.overview category turnover (KPI-8 breakdown)', () => {
  it('computes turnover as cost of goods sold / inventory cost per category', async () => {
    const { service } = createService(
      [
        saleItem(10, 1, 'Beverages', 5, 100, 60),
        saleItem(20, 2, 'Snacks', 2, 50, 10, 1, 2),
      ],
      [
        inventoryRow(10, 1, 'Beverages', 10, 60),
        inventoryRow(20, 2, 'Snacks', 2, 10),
      ],
    );

    const result = await service.overview(adminActor, {});
    const byCategory = new Map(
      result.categoryPerformance.map((entry) => [entry.categoryId, entry]),
    );

    // Beverages: cost sold 5*60=300, inventory 10*60=600 -> turnover 0.5
    expect(byCategory.get(1)).toMatchObject({
      categoryId: 1,
      categoryName: 'Beverages',
      revenue: 500,
      cost: 300,
      margin: 200,
      quantity: 5,
      inventoryCost: 600,
      turnover: 0.5,
    });
    // Snacks: cost sold 2*10=20, inventory 2*10=20 -> turnover 1
    expect(byCategory.get(2)).toMatchObject({
      categoryId: 2,
      categoryName: 'Snacks',
      revenue: 100,
      cost: 20,
      inventoryCost: 20,
      turnover: 1,
    });
    // Existing order (by revenue desc) is preserved
    expect(result.categoryPerformance.map((entry) => entry.categoryId)).toEqual(
      [1, 2],
    );
  });

  it('returns turnover 0 when inventory cost is zero', async () => {
    const { service } = createService(
      [saleItem(10, 1, 'Beverages', 5, 100, 60)],
      [inventoryRow(10, 1, 'Beverages', 0, 60)],
    );

    const result = await service.overview(adminActor, {});

    expect(result.categoryPerformance).toHaveLength(1);
    expect(result.categoryPerformance[0]).toMatchObject({
      categoryId: 1,
      revenue: 500,
      cost: 300,
      inventoryCost: 0,
      turnover: 0,
    });
  });

  it('respects the branch filter when valuing inventory', async () => {
    const { service, prisma } = createService(
      [saleItem(10, 1, 'Beverages', 5, 100, 60, 2)],
      [inventoryRow(10, 1, 'Beverages', 10, 60, 2)],
    );

    const result = await service.overview(adminActor, { branchId: 2 });

    expect(prisma.inventory.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ branchId: 2 }) }),
    );
    expect(prisma.saleItem.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          sale: expect.objectContaining({ branchId: 2 }),
        }),
      }),
    );
    expect(result.categoryPerformance[0]).toMatchObject({
      inventoryCost: 600,
      turnover: 0.5,
    });
  });

  it('respects the category filter when valuing inventory', async () => {
    const { service, prisma } = createService(
      [saleItem(10, 1, 'Beverages', 5, 100, 60)],
      [inventoryRow(10, 1, 'Beverages', 10, 60)],
    );

    await service.overview(adminActor, { categoryId: 1 });

    expect(prisma.inventory.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          product: expect.objectContaining({ categoryId: 1 }),
        }),
      }),
    );
  });
});
