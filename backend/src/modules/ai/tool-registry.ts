import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../shared/prisma.service';
import { KpiService } from '../kpis/kpi.service';
import type { AuthUser } from '../auth/auth.types';
import type { LlmToolDefinition } from './deepseek.client';

export interface ToolResult {
  datos: unknown;
  periodo: string | null;
  filtros: Record<string, unknown>;
  generado_en: string;
}

const ALLOWED_TOOLS = new Set([
  'top_productos_vendidos',
  'productos_en_riesgo_agotamiento',
  'productos_bajo_minimo',
  'calcular_reposicion',
  'ordenes_pendientes',
  'ventas_por_sucursal',
  'tendencia_ventas',
  'margen_por_categoria',
  'productos_baja_rotacion',
  'stock_producto',
  'consultar_kpi',
  'ventas_por_producto',
  'cobertura_dias',
]);

@Injectable()
export class ToolRegistry {
  constructor(
    private readonly prisma: PrismaService,
    private readonly kpis: KpiService,
  ) {}

  isAllowed(name: string): boolean {
    return ALLOWED_TOOLS.has(name);
  }

  getChatDefinitions(): LlmToolDefinition[] {
    return [
      this.def('top_productos_vendidos', 'Productos más vendidos en un periodo', {
        periodo: { type: 'string', description: 'Mes actual, mes pasado o YYYY-MM' },
        sucursal: { type: 'integer', description: 'Id de sucursal opcional' },
        n: { type: 'integer', description: 'Cantidad de productos' },
      }),
      this.def('productos_en_riesgo_agotamiento', 'Productos con riesgo de agotamiento', {
        sucursal: { type: 'integer', description: 'Id de sucursal opcional' },
      }),
      this.def('ordenes_pendientes', 'Órdenes de compra pendientes por proveedor', {
        proveedor: { type: 'integer', description: 'Id de proveedor opcional' },
      }),
      this.def('ventas_por_sucursal', 'Ventas totales por sucursal en un periodo', {
        periodo: { type: 'string', description: 'Mes actual, mes pasado o YYYY-MM' },
      }),
      this.def('stock_producto', 'Stock de un producto por sucursal', {
        nombre_o_sku: { type: 'string', description: 'Nombre o SKU del producto' },
        sucursal: { type: 'integer', description: 'Id de sucursal opcional' },
      }),
      this.def('consultar_kpi', 'Consulta un KPI por nombre', {
        nombre: { type: 'string', description: 'Nombre del KPI' },
        periodo: { type: 'string', description: 'Periodo opcional' },
        sucursal: { type: 'integer', description: 'Id de sucursal opcional' },
      }),
      this.def('productos_baja_rotacion', 'Productos con baja rotación', {
        umbral: { type: 'integer', description: 'Unidades máximas vendidas' },
        dias: { type: 'integer', description: 'Ventana en días' },
      }),
    ];
  }

  async execute(
    name: string,
    args: Record<string, unknown>,
    actor: AuthUser,
  ): Promise<ToolResult> {
    if (!this.isAllowed(name)) {
      throw new Error(`Tool not allowed: ${name}`);
    }
    const generatedAt = new Date().toISOString();
    const result = await this.dispatch(name, args, actor);
    return {
      datos: result.datos,
      periodo: result.periodo,
      filtros: result.filtros,
      generado_en: generatedAt,
    };
  }

  private def(
    name: string,
    description: string,
    properties: Record<string, unknown>,
  ): LlmToolDefinition {
    return {
      type: 'function',
      function: {
        name,
        description,
        parameters: {
          type: 'object',
          properties,
          additionalProperties: false,
        },
      },
    };
  }

  private async dispatch(
    name: string,
    args: Record<string, unknown>,
    actor: AuthUser,
  ): Promise<{ datos: unknown; periodo: string | null; filtros: Record<string, unknown> }> {
    switch (name) {
      case 'top_productos_vendidos':
      case 'ventas_por_producto':
        return this.topProducts(args, actor);
      case 'productos_en_riesgo_agotamiento':
        return this.riskProducts(args, actor, false);
      case 'productos_bajo_minimo':
        return this.belowMinimum(args, actor);
      case 'calcular_reposicion':
        return this.replenishment(args, actor);
      case 'cobertura_dias':
        return this.coverage(args, actor);
      case 'ordenes_pendientes':
        return this.pendingOrders(args, actor);
      case 'ventas_por_sucursal':
        return this.salesByBranch(args, actor);
      case 'tendencia_ventas':
        return this.salesTrend(args, actor);
      case 'margen_por_categoria':
        return this.marginByCategory(args, actor);
      case 'productos_baja_rotacion':
        return this.lowRotation(args, actor);
      case 'stock_producto':
        return this.stockProduct(args, actor);
      case 'consultar_kpi':
        return this.consultKpi(args, actor);
      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  }

  private branchFor(actor: AuthUser, requested?: unknown): number | undefined {
    if (actor.role === 'MANAGER' || actor.role === 'CASHIER') {
      return actor.branchId ?? undefined;
    }
    if (typeof requested === 'number') return requested;
    if (typeof requested === 'string' && requested.trim() !== '') {
      const n = Number(requested);
      if (Number.isFinite(n)) return n;
    }
    return undefined;
  }

  private parsePeriod(periodo?: unknown): { from: Date; to: Date; label: string } {
    const now = new Date();
    const text = typeof periodo === 'string' ? periodo.trim().toLowerCase() : '';
    if (!text || text === 'mes actual' || text === 'current_month' || text === 'mes_actual') {
      const from = new Date(now.getFullYear(), now.getMonth(), 1);
      const to = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
      return { from, to, label: 'mes actual' };
    }
    if (text === 'mes pasado' || text === 'last_month' || text === 'mes_anterior') {
      const from = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const to = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
      return { from, to, label: 'mes pasado' };
    }
    const ym = text.match(/^(\d{4})-(\d{2})$/);
    if (ym) {
      const y = Number(ym[1]);
      const m = Number(ym[2]) - 1;
      const from = new Date(y, m, 1);
      const to = new Date(y, m + 1, 0, 23, 59, 59, 999);
      return { from, to, label: `${ym[1]}-${ym[2]}` };
    }
    const parsed = new Date(text);
    if (!Number.isNaN(parsed.getTime())) {
      const from = new Date(parsed.getFullYear(), parsed.getMonth(), 1);
      const to = new Date(parsed.getFullYear(), parsed.getMonth() + 1, 0, 23, 59, 59, 999);
      return { from, to, label: text };
    }
    const from = new Date(now.getFullYear(), now.getMonth(), 1);
    const to = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    return { from, to, label: 'mes actual' };
  }

  private async topProducts(args: Record<string, unknown>, actor: AuthUser) {
    const period = this.parsePeriod(args.periodo);
    const branchId = this.branchFor(actor, args.sucursal);
    const n = typeof args.n === 'number' ? args.n : Number(args.n ?? 5) || 5;
    const items = await this.prisma.saleItem.findMany({
      where: {
        sale: {
          occurredAt: { gte: period.from, lte: period.to },
          ...(branchId !== undefined ? { branchId } : {}),
        },
      },
      select: {
        productId: true,
        quantity: true,
        unitPrice: true,
        product: { select: { sku: true, name: true } },
      },
    });
    const agg = new Map<number, { sku: string; name: string; units: number; revenue: number }>();
    for (const item of items) {
      const cur = agg.get(item.productId) ?? {
        sku: item.product.sku,
        name: item.product.name,
        units: 0,
        revenue: 0,
      };
      cur.units += item.quantity;
      cur.revenue += Number(item.unitPrice) * item.quantity;
      agg.set(item.productId, cur);
    }
    const datos = [...agg.entries()]
      .map(([productId, v]) => ({ productId, ...v }))
      .sort((a, b) => b.units - a.units)
      .slice(0, n);
    return {
      datos,
      periodo: period.label,
      filtros: { sucursal: branchId ?? null, n },
    };
  }

  private async riskProducts(args: Record<string, unknown>, actor: AuthUser, _below: boolean) {
    const branchId = this.branchFor(actor, args.sucursal);
    const rows = await this.prisma.inventory.findMany({
      where: {
        ...(branchId !== undefined ? { branchId } : {}),
        product: { isActive: true },
      },
      select: {
        productId: true,
        branchId: true,
        quantity: true,
        product: { select: { sku: true, name: true, minStock: true } },
        branch: { select: { name: true } },
      },
    });
    const datos = rows
      .filter((r) => r.quantity === 0 || r.quantity <= r.product.minStock)
      .map((r) => ({
        productId: r.productId,
        sku: r.product.sku,
        producto: r.product.name,
        sucursalId: r.branchId,
        sucursal: r.branch.name,
        stock: r.quantity,
        minimo: r.product.minStock,
        estado: r.quantity === 0 ? 'agotado' : 'bajo',
      }));
    return { datos, periodo: null, filtros: { sucursal: branchId ?? null } };
  }

  private async belowMinimum(args: Record<string, unknown>, actor: AuthUser) {
    const branchId = this.branchFor(actor, args.sucursal);
    const categoryId =
      typeof args.categoria === 'number'
        ? args.categoria
        : args.categoria !== undefined
          ? Number(args.categoria)
          : undefined;
    const rows = await this.prisma.inventory.findMany({
      where: {
        ...(branchId !== undefined ? { branchId } : {}),
        product: {
          isActive: true,
          ...(categoryId !== undefined && Number.isFinite(categoryId)
            ? { categoryId }
            : {}),
        },
      },
      select: {
        productId: true,
        branchId: true,
        quantity: true,
        product: { select: { sku: true, name: true, minStock: true, categoryId: true } },
        branch: { select: { name: true } },
      },
    });
    const datos = rows
      .filter((r) => r.quantity <= r.product.minStock)
      .map((r) => ({
        productId: r.productId,
        sku: r.product.sku,
        producto: r.product.name,
        sucursalId: r.branchId,
        sucursal: r.branch.name,
        stock: r.quantity,
        minimo: r.product.minStock,
        categoriaId: r.product.categoryId,
      }));
    return { datos, periodo: null, filtros: { sucursal: branchId ?? null, categoria: categoryId ?? null } };
  }

  private async replenishment(args: Record<string, unknown>, actor: AuthUser) {
    const productId = Number(args.producto);
    const branchId = this.branchFor(actor, args.sucursal) ?? (typeof args.sucursal === 'number' ? args.sucursal : Number(args.sucursal));
    const targetDays = typeof args.dias_objetivo === 'number' ? args.dias_objetivo : Number(args.dias_objetivo ?? 30) || 30;
    const result = await this.calculateReplenishment(productId, branchId, targetDays, actor);
    return { datos: result, periodo: null, filtros: { producto: productId, sucursal: branchId } };
  }

  async calculateReplenishment(
    productId: number,
    branchId: number,
    targetDays: number,
    _actor?: AuthUser,
  ): Promise<Record<string, unknown>> {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      select: { id: true, sku: true, name: true, cost: true, minStock: true, isActive: true },
    });
    const inventory = await this.prisma.inventory.findUnique({
      where: { productId_branchId: { productId, branchId } },
      select: { quantity: true },
    });
    const since = new Date(Date.now() - 30 * 86_400_000);
    const sold = await this.prisma.saleItem.aggregate({
      where: {
        productId,
        sale: { branchId, occurredAt: { gte: since } },
      },
      _sum: { quantity: true },
    });
    const units30 = sold._sum.quantity ?? 0;
    const demandDaily = units30 / 30;
    const stock = inventory?.quantity ?? 0;
    const coverageDays = demandDaily > 0 ? stock / demandDaily : Infinity;
    const leadTimeDays = 7;
    const safetyDays = 3;
    const reorderPoint = demandDaily * (leadTimeDays + safetyDays);
    const suggestedQty = Math.max(0, Math.ceil(demandDaily * targetDays - stock));
    let priority = 'Media';
    if (demandDaily === 0) priority = 'Revisión humana';
    else if (coverageDays < leadTimeDays) priority = 'Crítica';
    else if (coverageDays < leadTimeDays + 3) priority = 'Alta';

    const suppliers = await this.prisma.supplier.findMany({
      where: { isActive: true },
      select: { id: true, name: true, leadTimeDays: true },
      take: 1,
    });
    const supplier = suppliers[0];

    return {
      productId,
      sku: product?.sku,
      producto: product?.name,
      branchId,
      stock,
      demandaDiaria: Number(demandDaily.toFixed(4)),
      diasCobertura: Number.isFinite(coverageDays) ? Number(coverageDays.toFixed(2)) : null,
      puntoReorden: Number(reorderPoint.toFixed(2)),
      cantidadSugerida: suggestedQty,
      prioridad: priority,
      proveedorSugerido: supplier ? { id: supplier.id, nombre: supplier.name, leadTimeDays: supplier.leadTimeDays } : null,
      costoUnitario: product ? Number(product.cost) : null,
    };
  }

  private async coverage(args: Record<string, unknown>, actor: AuthUser) {
    const productId = Number(args.producto);
    const branchId = this.branchFor(actor, args.sucursal) ?? Number(args.sucursal);
    const data = await this.calculateReplenishment(productId, branchId, 30, actor);
    return { datos: data, periodo: null, filtros: { producto: productId, sucursal: branchId } };
  }

  private async pendingOrders(args: Record<string, unknown>, actor: AuthUser) {
    const branchId = this.branchFor(actor, undefined);
    const supplierId =
      typeof args.proveedor === 'number' ? args.proveedor : args.proveedor !== undefined ? Number(args.proveedor) : undefined;
    const orders = await this.prisma.purchaseOrder.findMany({
      where: {
        status: { in: ['PENDING', 'SENT'] },
        ...(branchId !== undefined ? { branchId } : {}),
        ...(supplierId !== undefined && Number.isFinite(supplierId) ? { supplierId } : {}),
      },
      select: {
        id: true,
        status: true,
        expectedDate: true,
        total: true,
        supplier: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    const datos = orders.map((o) => ({
      ordenId: o.id,
      proveedorId: o.supplier.id,
      proveedor: o.supplier.name,
      sucursalId: o.branch.id,
      sucursal: o.branch.name,
      estado: o.status,
      fechaEsperada: o.expectedDate,
      total: Number(o.total),
    }));
    return { datos, periodo: null, filtros: { proveedor: supplierId ?? null, sucursal: branchId ?? null } };
  }

  private async salesByBranch(args: Record<string, unknown>, actor: AuthUser) {
    const period = this.parsePeriod(args.periodo);
    const branchId = this.branchFor(actor, undefined);
    const sales = await this.prisma.sale.findMany({
      where: {
        occurredAt: { gte: period.from, lte: period.to },
        ...(branchId !== undefined ? { branchId } : {}),
      },
      select: { branchId: true, branch: { select: { name: true } }, total: true },
    });
    const agg = new Map<number, { sucursal: string; ventas: number; numero: number }>();
    for (const s of sales) {
      const cur = agg.get(s.branchId) ?? { sucursal: s.branch.name, ventas: 0, numero: 0 };
      cur.ventas += Number(s.total);
      cur.numero += 1;
      agg.set(s.branchId, cur);
    }
    const datos = [...agg.entries()].map(([id, v]) => ({ sucursalId: id, ...v }));
    return { datos, periodo: period.label, filtros: { sucursal: branchId ?? null } };
  }

  private async salesTrend(args: Record<string, unknown>, actor: AuthUser) {
    const days = typeof args.dias === 'number' ? args.dias : Number(args.dias ?? 30) || 30;
    const since = new Date(Date.now() - days * 86_400_000);
    const branchId = this.branchFor(actor, args.sucursal);
    const productId = args.producto !== undefined ? Number(args.producto) : undefined;
    const sales = await this.prisma.saleItem.findMany({
      where: {
        ...(productId !== undefined && Number.isFinite(productId) ? { productId } : {}),
        sale: {
          occurredAt: { gte: since },
          ...(branchId !== undefined ? { branchId } : {}),
        },
      },
      select: { quantity: true, sale: { select: { occurredAt: true } } },
    });
    const byDay = new Map<string, number>();
    for (const s of sales) {
      const key = s.sale.occurredAt.toISOString().slice(0, 10);
      byDay.set(key, (byDay.get(key) ?? 0) + s.quantity);
    }
    const series = [...byDay.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([fecha, unidades]) => ({ fecha, unidades }));
    const total = series.reduce((sum, x) => sum + x.unidades, 0);
    const prev = series.slice(0, Math.floor(series.length / 2)).reduce((s, x) => s + x.unidades, 0);
    const recent = series.slice(Math.floor(series.length / 2)).reduce((s, x) => s + x.unidades, 0);
    const variacion = prev > 0 ? ((recent - prev) / prev) * 100 : 0;
    return {
      datos: { serie: series, total, variacionPorcentaje: Number(variacion.toFixed(2)) },
      periodo: `${days} días`,
      filtros: { producto: productId ?? null, sucursal: branchId ?? null, dias: days },
    };
  }

  private async marginByCategory(args: Record<string, unknown>, actor: AuthUser) {
    const period = this.parsePeriod(args.periodo);
    const branchId = this.branchFor(actor, undefined);
    const items = await this.prisma.saleItem.findMany({
      where: {
        sale: {
          occurredAt: { gte: period.from, lte: period.to },
          ...(branchId !== undefined ? { branchId } : {}),
        },
      },
      select: {
        quantity: true,
        unitPrice: true,
        unitCost: true,
        product: { select: { category: { select: { id: true, name: true } } } },
      },
    });
    const agg = new Map<number, { categoria: string; ventas: number; costo: number }>();
    for (const it of items) {
      const cat = it.product.category;
      const cur = agg.get(cat.id) ?? { categoria: cat.name, ventas: 0, costo: 0 };
      cur.ventas += Number(it.unitPrice) * it.quantity;
      cur.costo += Number(it.unitCost) * it.quantity;
      agg.set(cat.id, cur);
    }
    const datos = [...agg.entries()].map(([id, v]) => ({
      categoriaId: id,
      categoria: v.categoria,
      ventas: Number(v.ventas.toFixed(2)),
      costo: Number(v.costo.toFixed(2)),
      margen: Number((v.ventas - v.costo).toFixed(2)),
      margenPorcentaje: v.ventas > 0 ? Number((((v.ventas - v.costo) / v.ventas) * 100).toFixed(2)) : 0,
    }));
    return { datos, periodo: period.label, filtros: { sucursal: branchId ?? null } };
  }

  private async lowRotation(args: Record<string, unknown>, actor: AuthUser) {
    const umbral = typeof args.umbral === 'number' ? args.umbral : Number(args.umbral ?? 5) || 5;
    const days = typeof args.dias === 'number' ? args.dias : Number(args.dias ?? 30) || 30;
    const since = new Date(Date.now() - days * 86_400_000);
    const branchId = this.branchFor(actor, undefined);
    const sold = await this.prisma.saleItem.groupBy({
      by: ['productId'],
      where: { sale: { occurredAt: { gte: since }, ...(branchId !== undefined ? { branchId } : {}) } },
      _sum: { quantity: true },
    });
    const soldMap = new Map(sold.map((s) => [s.productId, s._sum.quantity ?? 0]));
    const products = await this.prisma.product.findMany({
      where: { isActive: true },
      select: { id: true, sku: true, name: true },
    });
    const inventory = await this.prisma.inventory.findMany({
      where: { ...(branchId !== undefined ? { branchId } : {}) },
      select: { productId: true, quantity: true, branch: { select: { name: true } } },
    });
    const invMap = new Map(inventory.map((i) => [i.productId, i]));
    const datos = products
      .map((p) => {
        const units = soldMap.get(p.id) ?? 0;
        const inv = invMap.get(p.id);
        return {
          productId: p.id,
          sku: p.sku,
          producto: p.name,
          unidadesVendidas: units,
          stock: inv?.quantity ?? 0,
          sucursal: inv?.branch.name ?? null,
        };
      })
      .filter((p) => p.unidadesVendidas <= umbral);
    return { datos, periodo: `${days} días`, filtros: { umbral, dias: days, sucursal: branchId ?? null } };
  }

  private async stockProduct(args: Record<string, unknown>, actor: AuthUser) {
    const text = String(args.nombre_o_sku ?? '').trim();
    const branchId = this.branchFor(actor, args.sucursal);
    const products = await this.prisma.product.findMany({
      where: {
        OR: [
          { sku: { equals: text } },
          { name: { contains: text } },
        ],
        isActive: true,
      },
      select: { id: true, sku: true, name: true },
    });
    const ids = products.map((p) => p.id);
    const rows = await this.prisma.inventory.findMany({
      where: {
        productId: { in: ids },
        ...(branchId !== undefined ? { branchId } : {}),
      },
      select: {
        productId: true,
        branchId: true,
        quantity: true,
        product: { select: { sku: true, name: true } },
        branch: { select: { name: true } },
      },
    });
    const datos = rows.map((r) => ({
      productId: r.productId,
      sku: r.product.sku,
      producto: r.product.name,
      sucursalId: r.branchId,
      sucursal: r.branch.name,
      stock: r.quantity,
    }));
    if (datos.length === 0 && products.length > 0) {
      return { datos: products.map((p) => ({ productId: p.id, sku: p.sku, producto: p.name, stock: 0 })), periodo: null, filtros: { busqueda: text, sucursal: branchId ?? null } };
    }
    return { datos, periodo: null, filtros: { busqueda: text, sucursal: branchId ?? null } };
  }

  private async consultKpi(args: Record<string, unknown>, actor: AuthUser) {
    const name = String(args.nombre ?? '').trim().toLowerCase();
    const period = this.parsePeriod(args.periodo);
    const branchId = this.branchFor(actor, args.sucursal);
    const result = await this.kpis.overview(actor, {
      branchId,
      dateFrom: period.from.toISOString(),
      dateTo: period.to.toISOString(),
    } as any);
    const found = (result as any[]).find((k) => {
      const keys = [k.key, k.code, k.id, k.name, k.label, k.title].filter(Boolean).map((x: string) => String(x).toLowerCase());
      return keys.some((key) => key.includes(name) || name.includes(key));
    });
    return {
      datos: found ?? result,
      periodo: period.label,
      filtros: { nombre: args.nombre, sucursal: branchId ?? null },
    };
  }
}
