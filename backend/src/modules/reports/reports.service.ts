import { ForbiddenException, Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../shared/prisma.service';
import type { AuthUser } from '../auth/auth.types';

type StockRisk = 'critical' | 'low' | 'healthy';

export type ReportsOverviewResponse = {
  salesByBranch: Array<{
    branchId: number;
    branchName: string;
    total: number;
    salesCount: number;
  }>;
  salesByCategory: Array<{
    categoryId: number;
    categoryName: string;
    total: number;
    quantity: number;
  }>;
  categoryPerformance: Array<{
    categoryId: number;
    categoryName: string;
    revenue: number;
    cost: number;
    margin: number;
    marginPercent: number;
    quantity: number;
    inventoryCost: number;
    turnover: number;
  }>;
  branchPerformance: Array<{
    branchId: number;
    branchName: string;
    revenue: number;
    cost: number;
    margin: number;
    marginPercent: number;
    salesCount: number;
    stockoutCount: number;
  }>;
  stockCoverage: Array<{
    productId: number;
    sku: string;
    name: string;
    branchId: number;
    branchName: string;
    quantity: number;
    minStock: number;
    averageDailySales: number;
    daysOfCover: number | null;
    risk: StockRisk;
  }>;
  salesByHour: Array<{
    hour: number;
    total: number;
    salesCount: number;
  }>;
  purchasePerformance: {
    total: number;
    received: number;
    late: number;
    onTimeRate: number;
    averageLeadDays: number;
  };
  inventoryStatus: Array<{
    status: 'normal' | 'bajo' | 'agotado';
    count: number;
  }>;
  purchaseOrdersByStatus: Array<{ status: string; count: number }>;
  topProducts: Array<{
    productId: number;
    sku: string;
    name: string;
    revenue: number;
    quantity: number;
  }>;
  criticalInventoryCount: number;
};

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async criticalInventoryCsv(
    actor: AuthUser,
    query: {
      branchId?: number;
      categoryId?: number;
    },
  ): Promise<string> {
    const branchId = this.resolveBranchId(actor, query.branchId);

    const where = [Prisma.sql`p.is_active = true`];
    if (branchId !== undefined)
      where.push(Prisma.sql`i.branch_id = ${branchId}`);
    if (query.categoryId !== undefined)
      where.push(Prisma.sql`p.category_id = ${query.categoryId}`);
    where.push(
      Prisma.sql`(i.quantity = 0 OR (i.quantity > 0 AND i.quantity <= p.min_stock))`,
    );

    const rows = await this.prisma.$queryRaw<
      Array<{
        branch_id: number;
        branch_name: string;
        product_id: number;
        sku: string;
        product_name: string;
        category_id: number;
        category_name: string;
        quantity: number;
        min_stock: number;
      }>
    >(Prisma.sql`
      SELECT
        i.branch_id,
        b.name AS branch_name,
        p.id AS product_id,
        p.sku,
        p.name AS product_name,
        c.id AS category_id,
        c.name AS category_name,
        i.quantity,
        p.min_stock
      FROM inventory i
      JOIN products p ON p.id = i.product_id
      JOIN categories c ON c.id = p.category_id
      JOIN branches b ON b.id = i.branch_id
      WHERE ${Prisma.join(where, ' AND ')}
      ORDER BY i.quantity ASC, p.name ASC, i.branch_id ASC
    `);

    const headers = [
      'branchId',
      'branch',
      'productId',
      'sku',
      'productName',
      'categoryId',
      'categoryName',
      'quantity',
      'minStock',
      'status',
    ];
    const lines = [headers.join(',')];
    for (const row of rows) {
      const status =
        row.quantity === 0
          ? 'agotado'
          : row.quantity <= row.min_stock
            ? 'bajo'
            : 'normal';
      lines.push(
        [
          row.branch_id,
          this.csvEscape(row.branch_name),
          row.product_id,
          this.csvEscape(row.sku),
          this.csvEscape(row.product_name),
          row.category_id,
          this.csvEscape(row.category_name),
          row.quantity,
          row.min_stock,
          status,
        ].join(','),
      );
    }
    return lines.join('\n') + '\n';
  }

  async salesCsv(
    actor: AuthUser,
    query: {
      branchId?: number;
      categoryId?: number;
      customerId?: number;
      userId?: number;
      dateFrom?: string;
      dateTo?: string;
    },
  ): Promise<string> {
    const branchId = this.resolveBranchId(actor, query.branchId);

    const where: Prisma.SaleWhereInput = {
      ...(branchId !== undefined ? { branchId } : {}),
      ...(query.customerId !== undefined
        ? { customerId: query.customerId }
        : {}),
      ...(query.userId !== undefined ? { userId: query.userId } : {}),
      ...(query.dateFrom !== undefined || query.dateTo !== undefined
        ? {
            occurredAt: {
              ...(query.dateFrom !== undefined
                ? { gte: new Date(query.dateFrom) }
                : {}),
              ...(query.dateTo !== undefined
                ? { lte: new Date(query.dateTo) }
                : {}),
            },
          }
        : {}),
      ...(query.categoryId !== undefined
        ? { items: { some: { product: { categoryId: query.categoryId } } } }
        : {}),
    };

    const sales = await this.prisma.sale.findMany({
      where,
      select: {
        id: true,
        occurredAt: true,
        branchId: true,
        branch: { select: { name: true } },
        customerId: true,
        customer: { select: { name: true } },
        userId: true,
        user: { select: { name: true } },
        total: true,
        items: { select: { quantity: true } },
      },
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
    });

    const headers = [
      'saleId',
      'occurredAt',
      'branchId',
      'branch',
      'customerId',
      'customer',
      'userId',
      'user',
      'itemsCount',
      'total',
    ];
    const lines = [headers.join(',')];
    for (const sale of sales) {
      const itemsCount = sale.items.reduce(
        (sum, item) => sum + item.quantity,
        0,
      );
      lines.push(
        [
          sale.id,
          sale.occurredAt.toISOString(),
          sale.branchId,
          this.csvEscape(sale.branch.name),
          sale.customerId ?? '',
          this.csvEscape(sale.customer?.name ?? ''),
          sale.userId,
          this.csvEscape(sale.user.name),
          itemsCount,
          Number(sale.total),
        ].join(','),
      );
    }
    return lines.join('\n') + '\n';
  }

  async overview(
    actor: AuthUser,
    query: {
      branchId?: number;
      categoryId?: number;
      dateFrom?: string;
      dateTo?: string;
    },
  ): Promise<ReportsOverviewResponse> {
    const branchId = this.resolveBranchId(actor, query.branchId);
    const from = query.dateFrom ? new Date(query.dateFrom) : undefined;
    const to = query.dateTo ? new Date(query.dateTo) : undefined;
    const coveragePeriod = this.resolveCoveragePeriod(from, to, new Date());

    const itemWhere: Prisma.SaleItemWhereInput = {
      ...(query.categoryId !== undefined
        ? { product: { categoryId: query.categoryId } }
        : {}),
      sale: {
        ...(branchId !== undefined ? { branchId } : {}),
        ...(from !== undefined || to !== undefined
          ? {
              occurredAt: {
                ...(from !== undefined ? { gte: from } : {}),
                ...(to !== undefined ? { lte: to } : {}),
              },
            }
          : {}),
      },
    };

    const saleItems = await this.prisma.saleItem.findMany({
      where: itemWhere,
      select: {
        productId: true,
        quantity: true,
        unitPrice: true,
        unitCost: true,
        product: {
          select: {
            sku: true,
            name: true,
            categoryId: true,
            category: { select: { id: true, name: true } },
          },
        },
        sale: {
          select: {
            id: true,
            branchId: true,
            occurredAt: true,
            branch: { select: { name: true } },
          },
        },
      },
    });

    const branchMap = new Map<
      number,
      {
        branchName: string;
        total: number;
        cost: number;
        saleIds: Set<number>;
      }
    >();
    const categoryMap = new Map<
      number,
      { categoryName: string; total: number; cost: number; quantity: number }
    >();
    const productMap = new Map<
      number,
      { sku: string; name: string; revenue: number; quantity: number }
    >();
    const coverageSales = new Map<string, number>();
    const hourlySales = Array.from({ length: 24 }, () => ({
      total: 0,
      saleIds: new Set<number>(),
    }));

    for (const item of saleItems) {
      const revenue = Number(item.unitPrice) * item.quantity;
      const cost = Number(item.unitCost) * item.quantity;

      const branchEntry = branchMap.get(item.sale.branchId) ?? {
        branchName: item.sale.branch.name,
        total: 0,
        cost: 0,
        saleIds: new Set<number>(),
      };
      branchEntry.total += revenue;
      branchEntry.cost += cost;
      branchEntry.saleIds.add(item.sale.id);
      branchMap.set(item.sale.branchId, branchEntry);

      const categoryEntry = categoryMap.get(item.product.category.id) ?? {
        categoryName: item.product.category.name,
        total: 0,
        cost: 0,
        quantity: 0,
      };
      categoryEntry.total += revenue;
      categoryEntry.cost += cost;
      categoryEntry.quantity += item.quantity;
      categoryMap.set(item.product.category.id, categoryEntry);

      const productEntry = productMap.get(item.productId) ?? {
        sku: item.product.sku,
        name: item.product.name,
        revenue: 0,
        quantity: 0,
      };
      productEntry.revenue += revenue;
      productEntry.quantity += item.quantity;
      productMap.set(item.productId, productEntry);

      const hour = item.sale.occurredAt.getUTCHours();
      hourlySales[hour].total += revenue;
      hourlySales[hour].saleIds.add(item.sale.id);

      if (
        item.sale.occurredAt >= coveragePeriod.from &&
        item.sale.occurredAt <= coveragePeriod.to
      ) {
        const coverageKey = `${item.productId}:${item.sale.branchId}`;
        coverageSales.set(
          coverageKey,
          (coverageSales.get(coverageKey) ?? 0) + item.quantity,
        );
      }
    }

    const salesByBranch = [...branchMap.entries()]
      .map(([branchId, entry]) => ({
        branchId,
        branchName: entry.branchName,
        total: entry.total,
        salesCount: entry.saleIds.size,
      }))
      .sort((a, b) => a.branchId - b.branchId);

    const salesByCategory = [...categoryMap.entries()]
      .map(([categoryId, entry]) => ({
        categoryId,
        categoryName: entry.categoryName,
        total: entry.total,
        quantity: entry.quantity,
      }))
      .sort((a, b) => b.total - a.total || a.categoryId - b.categoryId);

    const categoryPerformance = [...categoryMap.entries()]
      .map(([categoryId, entry]) => {
        const margin = entry.total - entry.cost;
        return {
          categoryId,
          categoryName: entry.categoryName,
          revenue: entry.total,
          cost: entry.cost,
          margin,
          marginPercent: entry.total === 0 ? 0 : (margin / entry.total) * 100,
          quantity: entry.quantity,
          inventoryCost: 0,
          turnover: 0,
        };
      })
      .sort((a, b) => b.revenue - a.revenue || a.categoryId - b.categoryId);

    const topProducts = [...productMap.entries()]
      .map(([productId, entry]) => ({
        productId,
        sku: entry.sku,
        name: entry.name,
        revenue: entry.revenue,
        quantity: entry.quantity,
      }))
      .sort((a, b) => b.revenue - a.revenue || a.productId - b.productId)
      .slice(0, 5);

    // inventory
    const inventoryWhere: Prisma.InventoryWhereInput = {
      product: {
        isActive: true,
        ...(query.categoryId !== undefined
          ? { categoryId: query.categoryId }
          : {}),
      },
      ...(branchId !== undefined ? { branchId } : {}),
    };

    const inventoryRows = await this.prisma.inventory.findMany({
      where: inventoryWhere,
      select: {
        quantity: true,
        product: {
          select: {
            id: true,
            sku: true,
            name: true,
            minStock: true,
            cost: true,
            categoryId: true,
            category: { select: { id: true, name: true } },
          },
        },
        branch: { select: { id: true, name: true } },
      },
    });

    // KPI-8 breakdown by category (MVP: current inventory valued at cost
    // is used as the average inventory, same simplification as KpiService).
    // inventoryWhere already applies the branch/category filters, so the
    // rows below respect them without extra queries (no N+1).
    const inventoryCostByCategory = new Map<
      number,
      { categoryName: string; cost: number }
    >();
    for (const row of inventoryRows) {
      const categoryId = row.product.categoryId;
      const inventoryEntry = inventoryCostByCategory.get(categoryId) ?? {
        categoryName: row.product.category.name,
        cost: 0,
      };
      inventoryEntry.cost += row.quantity * Number(row.product.cost);
      inventoryCostByCategory.set(categoryId, inventoryEntry);
    }

    for (const entry of categoryPerformance) {
      const inventoryCost =
        inventoryCostByCategory.get(entry.categoryId)?.cost ?? 0;
      entry.inventoryCost = inventoryCost;
      entry.turnover = inventoryCost > 0 ? entry.cost / inventoryCost : 0;
    }

    const statusOrder = ['normal', 'bajo', 'agotado'] as const;
    const statusCounts = new Map<string, number>();
    const stockoutCounts = new Map<number, number>();
    let criticalInventoryCount = 0;
    for (const row of inventoryRows) {
      const status =
        row.quantity === 0
          ? 'agotado'
          : row.quantity <= row.product.minStock
            ? 'bajo'
            : 'normal';
      statusCounts.set(status, (statusCounts.get(status) ?? 0) + 1);
      if (row.quantity === 0) {
        stockoutCounts.set(
          row.branch.id,
          (stockoutCounts.get(row.branch.id) ?? 0) + 1,
        );
      }
      if (row.quantity <= row.product.minStock) {
        criticalInventoryCount += 1;
      }
    }

    const inventoryStatus = statusOrder
      .filter((status) => statusCounts.has(status))
      .map((status) => ({
        status,
        count: statusCounts.get(status) ?? 0,
      }));

    const branchPerformance = [...branchMap.entries()]
      .map(([branchId, entry]) => {
        const margin = entry.total - entry.cost;
        return {
          branchId,
          branchName: entry.branchName,
          revenue: entry.total,
          cost: entry.cost,
          margin,
          marginPercent: entry.total === 0 ? 0 : (margin / entry.total) * 100,
          salesCount: entry.saleIds.size,
          stockoutCount: stockoutCounts.get(branchId) ?? 0,
        };
      })
      .sort((a, b) => b.revenue - a.revenue || a.branchId - b.branchId);

    const riskOrder: Record<StockRisk, number> = {
      critical: 0,
      low: 1,
      healthy: 2,
    };
    const stockCoverage = inventoryRows
      .map((row): ReportsOverviewResponse['stockCoverage'][number] => {
        const unitsSold =
          coverageSales.get(`${row.product.id}:${row.branch.id}`) ?? 0;
        const averageDailySales = unitsSold / coveragePeriod.days;
        const daysOfCover =
          averageDailySales > 0 ? row.quantity / averageDailySales : null;
        const risk: StockRisk =
          averageDailySales === 0
            ? row.quantity <= row.product.minStock
              ? 'critical'
              : 'healthy'
            : row.quantity <= row.product.minStock ||
                (daysOfCover !== null && daysOfCover < 7)
              ? 'critical'
              : daysOfCover !== null && daysOfCover < 30
                ? 'low'
                : 'healthy';

        return {
          productId: row.product.id,
          sku: row.product.sku,
          name: row.product.name,
          branchId: row.branch.id,
          branchName: row.branch.name,
          quantity: row.quantity,
          minStock: row.product.minStock,
          averageDailySales,
          daysOfCover,
          risk,
        };
      })
      .sort((a, b) => {
        const riskDifference = riskOrder[a.risk] - riskOrder[b.risk];
        const daysDifference =
          a.daysOfCover === null
            ? b.daysOfCover === null
              ? 0
              : 1
            : b.daysOfCover === null
              ? -1
              : a.daysOfCover - b.daysOfCover;
        return (
          riskDifference ||
          daysDifference ||
          a.quantity - b.quantity ||
          a.productId - b.productId ||
          a.branchId - b.branchId
        );
      })
      .slice(0, 20);

    const salesByHour = hourlySales.map((entry, hour) => ({
      hour,
      total: entry.total,
      salesCount: entry.saleIds.size,
    }));

    // purchase orders
    const poWhere: Prisma.PurchaseOrderWhereInput = {
      ...(branchId !== undefined ? { branchId } : {}),
      ...(query.categoryId !== undefined
        ? { items: { some: { product: { categoryId: query.categoryId } } } }
        : {}),
      ...(from !== undefined || to !== undefined
        ? {
            createdAt: {
              ...(from !== undefined ? { gte: from } : {}),
              ...(to !== undefined ? { lte: to } : {}),
            },
          }
        : {}),
    };

    const purchaseOrders = await this.prisma.purchaseOrder.findMany({
      where: poWhere,
      select: {
        status: true,
        createdAt: true,
        expectedDate: true,
        receivedDate: true,
      },
    });

    const purchaseStatusCounts = new Map<string, number>();
    for (const order of purchaseOrders) {
      purchaseStatusCounts.set(
        order.status,
        (purchaseStatusCounts.get(order.status) ?? 0) + 1,
      );
    }
    const purchaseOrdersByStatus = [...purchaseStatusCounts.entries()]
      .map(([status, count]) => ({ status, count }))
      .sort((a, b) => a.status.localeCompare(b.status));

    const receivedOrders = purchaseOrders.filter(
      (order): order is typeof order & { receivedDate: Date } =>
        order.status === 'RECEIVED' && order.receivedDate !== null,
    );
    const lateOrders = receivedOrders.filter(
      (order) => order.receivedDate > order.expectedDate,
    );
    const totalLeadDays = receivedOrders.reduce(
      (sum, order) =>
        sum +
        (order.receivedDate.getTime() - order.createdAt.getTime()) /
          (24 * 60 * 60 * 1000),
      0,
    );
    const purchasePerformance = {
      total: purchaseOrders.length,
      received: receivedOrders.length,
      late: lateOrders.length,
      onTimeRate:
        receivedOrders.length === 0
          ? 0
          : ((receivedOrders.length - lateOrders.length) /
              receivedOrders.length) *
            100,
      averageLeadDays:
        receivedOrders.length === 0 ? 0 : totalLeadDays / receivedOrders.length,
    };

    return {
      salesByBranch,
      salesByCategory,
      categoryPerformance,
      branchPerformance,
      stockCoverage,
      salesByHour,
      purchasePerformance,
      inventoryStatus,
      purchaseOrdersByStatus,
      topProducts,
      criticalInventoryCount,
    };
  }

  private resolveCoveragePeriod(
    from: Date | undefined,
    to: Date | undefined,
    now: Date,
  ): { from: Date; to: Date; days: number } {
    const millisecondsPerDay = 24 * 60 * 60 * 1000;
    if (from === undefined && to === undefined) {
      return {
        from: new Date(now.getTime() - 30 * millisecondsPerDay),
        to: now,
        days: 30,
      };
    }
    if (from !== undefined && to !== undefined) {
      return {
        from,
        to,
        days: Math.max(
          1,
          Math.ceil((to.getTime() - from.getTime()) / millisecondsPerDay),
        ),
      };
    }
    if (from !== undefined) {
      return {
        from,
        to: now,
        days: Math.max(
          1,
          Math.ceil((now.getTime() - from.getTime()) / millisecondsPerDay),
        ),
      };
    }

    const coverageTo = to!;
    return {
      from: new Date(coverageTo.getTime() - 30 * millisecondsPerDay),
      to: coverageTo,
      days: 30,
    };
  }

  private resolveBranchId(
    actor: AuthUser,
    requestedBranchId?: number,
  ): number | undefined {
    if (actor.role === 'MANAGER') {
      if (actor.branchId === null) {
        throw new ForbiddenException('Debes tener una sucursal asignada');
      }
      if (
        requestedBranchId !== undefined &&
        requestedBranchId !== actor.branchId
      ) {
        throw new ForbiddenException(
          'No puedes consultar reportes de otra sucursal',
        );
      }
      return actor.branchId;
    }
    return requestedBranchId;
  }

  private csvEscape(value: string): string {
    if (/[",\n\r]/.test(value)) {
      return `"${value.replace(/"/g, '""')}"`;
    }
    return value;
  }
}
