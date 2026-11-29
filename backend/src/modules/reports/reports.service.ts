import {
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../shared/prisma.service';
import type { AuthUser } from '../auth/auth.types';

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
    if (branchId !== undefined) where.push(Prisma.sql`i.branch_id = ${branchId}`);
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
      ...(query.customerId !== undefined ? { customerId: query.customerId } : {}),
      ...(query.userId !== undefined ? { userId: query.userId } : {}),
      ...(query.dateFrom !== undefined || query.dateTo !== undefined
        ? {
            occurredAt: {
              ...(query.dateFrom !== undefined
                ? { gte: new Date(query.dateFrom) }
                : {}),
              ...(query.dateTo !== undefined ? { lte: new Date(query.dateTo) } : {}),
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
      const itemsCount = sale.items.reduce((sum, item) => sum + item.quantity, 0);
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
