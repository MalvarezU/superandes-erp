import {
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { SALES_HISTORY_END, SALES_HISTORY_START } from '../../shared/business-dates';
import { PrismaService } from '../../shared/prisma.service';
import type { AuthUser } from '../auth/auth.types';
import { grossMarginPercent, percent, safeDivide } from './kpi-formulas';
import type { KpiQuery, KpiSeriesQuery } from './dto/kpi.schemas';

export interface KpiResult {
  name: string;
  code: string;
  id: string;
  key: string;
  label: string;
  title: string;
  value: number;
  formula: string;
  period: { from: string | null; to: string | null };
  filters: Record<string, unknown>;
  generatedAt: string;
  sinDatos: boolean;
}

interface PeriodAggregation {
  period: string;
  totalSales: number;
  costSold: number;
  saleIds: Set<number>;
  customerCounts: Map<number, number>;
  lowRotationCount: number;
}

@Injectable()
export class KpiService {
  constructor(private readonly prisma: PrismaService) {}

  async overview(actor: AuthUser, query: KpiQuery): Promise<KpiResult[]> {
    const branchId = await this.resolveBranchId(actor, query.branchId);
    const from = query.dateFrom ? new Date(query.dateFrom) : null;
    const to = query.dateTo ? new Date(query.dateTo) : null;
    const generatedAt = new Date().toISOString();
    const period = { from: query.dateFrom ?? null, to: query.dateTo ?? null };
    const filters = this.filtersObject(query, branchId);

    const [salesItems, activeProducts, inventoryRows, purchaseOrders] =
      await Promise.all([
        this.loadSaleItems(branchId, query.categoryId, from, to),
        this.prisma.product.findMany({
          where: {
            isActive: true,
            ...(query.categoryId !== undefined
              ? { categoryId: query.categoryId }
              : {}),
          },
          select: { id: true },
        }),
        this.prisma.inventory.findMany({
          where: {
            ...(branchId !== undefined ? { branchId } : {}),
            ...(query.categoryId !== undefined
              ? { product: { categoryId: query.categoryId } }
              : {}),
            product: { isActive: true },
          },
          select: {
            productId: true,
            quantity: true,
            product: { select: { cost: true, isActive: true } },
          },
        }),
        this.prisma.purchaseOrder.findMany({
          where: {
            ...(branchId !== undefined ? { branchId } : {}),
            expectedDate: {
              ...(from !== null ? { gte: from } : {}),
              lte: to ?? new Date(),
            },
            ...(query.categoryId !== undefined
              ? { items: { some: { product: { categoryId: query.categoryId } } } }
              : {}),
          },
          select: { status: true, expectedDate: true, receivedDate: true },
        }),
      ]);

    const totalSales = salesItems.reduce(
      (sum, item) => sum + Number(item.unitPrice) * item.quantity,
      0,
    );
    const costSold = salesItems.reduce(
      (sum, item) => sum + Number(item.unitCost) * item.quantity,
      0,
    );
    const saleIds = new Set(salesItems.map((item) => item.saleId));
    const salesCount = saleIds.size;

    const stockByProduct = new Map<number, number>();
    for (const row of inventoryRows) {
      if (!row.product.isActive) continue;
      stockByProduct.set(
        row.productId,
        (stockByProduct.get(row.productId) ?? 0) + row.quantity,
      );
    }
    const agotados = activeProducts.filter(
      (product) => (stockByProduct.get(product.id) ?? 0) === 0,
    ).length;
// Simplification (documented): KPI-8 uses the current inventory as the average inventory cost for the MVP.
    const inventoryCost = inventoryRows.reduce((sum, row) => {
      if (!row.product.isActive) return sum;
      return sum + row.quantity * Number(row.product.cost);
    }, 0);

    const customerSaleCounts = new Map<number, number>();
    const salesWithCustomers = await this.prisma.sale.findMany({
      where: {
        ...(branchId !== undefined ? { branchId } : {}),
        ...(from !== null || to !== null
          ? {
              occurredAt: {
                ...(from !== null ? { gte: from } : {}),
                ...(to !== null ? { lte: to } : {}),
              },
            }
          : {}),
        ...(query.categoryId !== undefined
          ? { items: { some: { product: { categoryId: query.categoryId } } } }
          : {}),
      },
      select: { customerId: true },
    });
    for (const sale of salesWithCustomers) {
      if (sale.customerId === null) continue;
      customerSaleCounts.set(
        sale.customerId,
        (customerSaleCounts.get(sale.customerId) ?? 0) + 1,
      );
    }
    const recurrentCustomers = [...customerSaleCounts.values()].filter(
      (count) => count > 1,
    ).length;

    const kpi1Division = safeDivide(totalSales, 1);
    const kpi2Division = safeDivide(totalSales, salesCount);
    const kpi3Division = grossMarginPercent(totalSales, costSold);
    const kpi4Division = percent(agotados, activeProducts.length);
    const kpi6Denominator = purchaseOrders.length;
    const kpi6Numerator = purchaseOrders.filter(
      (order) =>
        order.status === 'RECEIVED' &&
        order.receivedDate !== null &&
        order.receivedDate <= order.expectedDate,
    ).length;
    const kpi6Division = percent(kpi6Numerator, kpi6Denominator);
    const kpi8Division = safeDivide(costSold, inventoryCost);

    const lowRotationThresholdDate = to ?? new Date();
    const lowRotationStart =
      from ?? new Date(lowRotationThresholdDate.getTime() - 30 * 24 * 60 * 60 * 1000);
    const soldLast30 = await this.loadSaleItems(
      branchId,
      query.categoryId,
      lowRotationStart,
      lowRotationThresholdDate,
    );
    const soldByProduct = new Map<number, number>();
    for (const item of soldLast30) {
      soldByProduct.set(
        item.productId,
        (soldByProduct.get(item.productId) ?? 0) + item.quantity,
      );
    }
    const lowRotationCount = activeProducts.filter((product) => {
      const sold = soldByProduct.get(product.id) ?? 0;
      const stock = stockByProduct.get(product.id) ?? 0;
      return sold < 10 && stock > 0;
    }).length;

    const make = (
      code: string,
      name: string,
      key: string,
      value: number,
      formula: string,
      sinDatos: boolean,
    ): KpiResult => ({
      name,
      code,
      id: code,
      key,
      label: name,
      title: name,
      value,
      formula,
      period,
      filters,
      generatedAt,
      sinDatos,
    });

    return [
      make(
        'KPI-1',
        'Ventas totales',
        'totalSales',
        totalSales,
        'SUM(sale_items.unit_price * quantity)',
        kpi1Division.sinDatos,
      ),
      make(
        'KPI-2',
        'Ticket promedio',
        'averageTicket',
        kpi2Division.value,
        'Ventas totales / numero de ventas',
        kpi2Division.sinDatos,
      ),
      make(
        'KPI-3',
        'Margen bruto %',
        'grossMarginPercent',
        kpi3Division.value,
        '(Ventas - costo vendido) / ventas * 100',
        kpi3Division.sinDatos,
      ),
      make(
        'KPI-4',
        'Nivel de agotamiento %',
        'stockoutLevel',
        kpi4Division.value,
        'Productos agotados / productos activos * 100',
        kpi4Division.sinDatos,
      ),
      make(
        'KPI-5',
        'Productos de baja rotacion',
        'lowRotationProducts',
        lowRotationCount,
        'Productos con menos de 10 unidades vendidas en 30 dias y stock > 0',
        false,
      ),
      make(
        'KPI-6',
        'Cumplimiento de pedidos %',
        'orderCompliance',
        kpi6Division.value,
        'Recibidas a tiempo / pedidos con fecha esperada vencida en el corte * 100',
        kpi6Division.sinDatos,
      ),
      make(
        'KPI-7',
        'Clientes recurrentes',
        'recurrentCustomers',
        recurrentCustomers,
        'Clientes con mas de una compra en el periodo',
        false,
      ),
      make(
        'KPI-8',
        'Rotacion de inventario',
        'inventoryTurnover',
        kpi8Division.value,
        'Costo de productos vendidos / inventario promedio a costo',
        kpi8Division.sinDatos,
      ),
    ];
  }

  async series(actor: AuthUser, query: KpiSeriesQuery) {
    const branchId = await this.resolveBranchId(actor, query.branchId);
    const from = query.dateFrom
      ? new Date(query.dateFrom)
      : SALES_HISTORY_START;
    const to = query.dateTo ? new Date(query.dateTo) : SALES_HISTORY_END;
    const metric = this.normalizeMetric(query.metric);
    const granularity = query.granularity;

    const items = await this.loadSaleItems(
      branchId,
      query.categoryId,
      from,
      to,
    );

    const inventoryCost = await this.currentInventoryCost(
      branchId,
      query.categoryId,
    );

    const pointsMap = new Map<string, PeriodAggregation>();
    const cursor = new Date(from);
    while (cursor.getTime() <= to.getTime()) {
      const key = this.periodKey(cursor, granularity);
      if (!pointsMap.has(key)) {
        pointsMap.set(key, {
          period: key,
          totalSales: 0,
          costSold: 0,
          saleIds: new Set<number>(),
          customerCounts: new Map<number, number>(),
          lowRotationCount: 0,
        });
      }
      this.advanceCursor(cursor, granularity);
    }

    for (const item of items) {
      const key = this.periodKey(item.sale.occurredAt, granularity);
      const point = pointsMap.get(key);
      if (!point) continue;
      point.totalSales += Number(item.unitPrice) * item.quantity;
      point.costSold += Number(item.unitCost) * item.quantity;
      point.saleIds.add(item.saleId);
      if (item.sale.customerId !== null) {
        point.customerCounts.set(
          item.sale.customerId,
          (point.customerCounts.get(item.sale.customerId) ?? 0) + 1,
        );
      }
    }

    const points = [...pointsMap.values()].map((point) => {
      let value = 0;
      if (metric === 'totalSales') value = point.totalSales;
      else if (metric === 'averageTicket')
        value =
          point.saleIds.size > 0 ? point.totalSales / point.saleIds.size : 0;
      else if (metric === 'grossMarginPercent')
        value =
          point.totalSales > 0
            ? ((point.totalSales - point.costSold) / point.totalSales) * 100
            : 0;
      else if (metric === 'inventoryTurnover')
        value = inventoryCost > 0 ? point.costSold / inventoryCost : 0;
      else if (metric === 'recurrentCustomers')
        value = [...point.customerCounts.values()].filter((c) => c > 1).length;
      else value = 0;
      return { period: point.period, value };
    });

    const filters = this.filtersObject(
      {
        dateFrom: query.dateFrom,
        dateTo: query.dateTo,
        branchId: query.branchId,
        categoryId: query.categoryId,
      },
      branchId,
    );

    const response = {
      metric: query.metric,
      normalizedMetric: metric,
      granularity,
      points,
      data: points,
      series: points,
      items: points,
      filters,
      generatedAt: new Date().toISOString(),
    };
    return response;
  }

  private async loadSaleItems(
    branchId: number | undefined,
    categoryId: number | undefined,
    from: Date | null,
    to: Date | null,
  ) {
    return this.prisma.saleItem.findMany({
      where: {
        ...(categoryId !== undefined
          ? { product: { categoryId } }
          : {}),
        sale: {
          ...(branchId !== undefined ? { branchId } : {}),
          ...(from !== null || to !== null
            ? {
                occurredAt: {
                  ...(from !== null ? { gte: from } : {}),
                  ...(to !== null ? { lte: to } : {}),
                },
              }
            : {}),
          ...(categoryId !== undefined
            ? { items: { some: { product: { categoryId } } } }
            : {}),
        },
      },
      select: {
        id: true,
        saleId: true,
        productId: true,
        quantity: true,
        unitPrice: true,
        unitCost: true,
        sale: { select: { id: true, occurredAt: true, customerId: true } },
      },
    });
  }

  private async currentInventoryCost(
    branchId: number | undefined,
    categoryId: number | undefined,
  ): Promise<number> {
// Simplification (documented): uses current inventory as the average inventory cost for the MVP.
    const rows = await this.prisma.inventory.findMany({
      where: {
        ...(branchId !== undefined ? { branchId } : {}),
        ...(categoryId !== undefined
          ? { product: { categoryId } }
          : {}),
        product: { isActive: true },
      },
      select: {
        quantity: true,
        product: { select: { cost: true, isActive: true } },
      },
    });
    return rows.reduce((sum, row) => {
      if (!row.product.isActive) return sum;
      return sum + row.quantity * Number(row.product.cost);
    }, 0);
  }

  private filtersObject(
    query: {
      dateFrom?: string;
      dateTo?: string;
      branchId?: number;
      categoryId?: number;
    },
    branchId: number | undefined,
  ): Record<string, unknown> {
    return {
      dateFrom: query.dateFrom ?? null,
      dateTo: query.dateTo ?? null,
      branchId: branchId ?? null,
      categoryId: query.categoryId ?? null,
    };
  }

  private normalizeMetric(metric: string): string {
    const value = metric.trim().toLowerCase();
    const map: Record<string, string> = {
      'kpi-1': 'totalSales',
      kpi1: 'totalSales',
      'ventas totales': 'totalSales',
      ventastotales: 'totalSales',
      ventastotal: 'totalSales',
      totalsales: 'totalSales',
      sales: 'totalSales',
      ventas: 'totalSales',
      'kpi-2': 'averageTicket',
      kpi2: 'averageTicket',
      'ticket promedio': 'averageTicket',
      ticketpromedio: 'averageTicket',
      averageticket: 'averageTicket',
      ticket: 'averageTicket',
      'kpi-3': 'grossMarginPercent',
      kpi3: 'grossMarginPercent',
      'margen bruto': 'grossMarginPercent',
      'margen bruto %': 'grossMarginPercent',
      margenbruto: 'grossMarginPercent',
      grossmargin: 'grossMarginPercent',
      grossmarginpercent: 'grossMarginPercent',
      margin: 'grossMarginPercent',
      'kpi-4': 'stockoutLevel',
      kpi4: 'stockoutLevel',
      'nivel de agotamiento': 'stockoutLevel',
      agotamiento: 'stockoutLevel',
      stockout: 'stockoutLevel',
      'kpi-5': 'lowRotationProducts',
      kpi5: 'lowRotationProducts',
      'baja rotacion': 'lowRotationProducts',
      'kpi-6': 'orderCompliance',
      kpi6: 'orderCompliance',
      'cumplimiento de pedidos': 'orderCompliance',
      cumplimiento: 'orderCompliance',
      'kpi-7': 'recurrentCustomers',
      kpi7: 'recurrentCustomers',
      'clientes recurrentes': 'recurrentCustomers',
      'kpi-8': 'inventoryTurnover',
      kpi8: 'inventoryTurnover',
      'rotacion de inventario': 'inventoryTurnover',
      rotacion: 'inventoryTurnover',
    };
    return map[value] ?? value;
  }

  private async resolveBranchId(
    actor: AuthUser,
    requestedBranchId?: number,
  ): Promise<number | undefined> {
    if (actor.role === 'MANAGER') {
      if (actor.branchId === null) {
        throw new ForbiddenException('Debes tener una sucursal asignada');
      }
      if (
        requestedBranchId !== undefined &&
        requestedBranchId !== actor.branchId
      ) {
        await this.prisma.auditLog.create({
          data: {
            userId: actor.id,
            action: 'KPI_BRANCH_SCOPE_DENIED',
            entityType: 'Kpi',
            entityId: null,
            detail: {
              requestedBranchId,
              actualBranchId: actor.branchId,
            },
          },
        });
        throw new ForbiddenException(
          'No puedes consultar KPI de otra sucursal',
        );
      }
      return actor.branchId;
    }
    return requestedBranchId;
  }

  private periodKey(date: Date, granularity: 'day' | 'week' | 'month'): string {
    const d = new Date(date);
    if (granularity === 'month') {
      return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    }
    if (granularity === 'week') {
      const day = d.getUTCDay();
      const diff = (day + 6) % 7;
      const monday = new Date(d);
      monday.setUTCDate(d.getUTCDate() - diff);
      return monday.toISOString().slice(0, 10);
    }
    return d.toISOString().slice(0, 10);
  }

  private advanceCursor(
    cursor: Date,
    granularity: 'day' | 'week' | 'month',
  ): void {
    if (granularity === 'day') {
      cursor.setUTCDate(cursor.getUTCDate() + 1);
      return;
    }
    if (granularity === 'week') {
      cursor.setUTCDate(cursor.getUTCDate() + 7);
      return;
    }
    cursor.setUTCMonth(cursor.getUTCMonth() + 1, 1);
  }
}
