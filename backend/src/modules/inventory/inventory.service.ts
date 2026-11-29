import {
  ForbiddenException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import type { InventoryMovementType } from '../../generated/prisma/enums';
import { ApiException } from '../../shared/api-exception';
import { PrismaService } from '../../shared/prisma.service';
import type { AuthUser } from '../auth/auth.types';
import type {
  CriticalQuery,
  InventoryAdjustmentInput,
  MovementsQuery,
  StockQuery,
} from './dto/inventory.schemas';
import type {
  InventoryAdjustmentResponseDto,
  InventoryMovementListResponseDto,
  InventoryMovementResponseDto,
  InventoryStockListResponseDto,
  InventoryStockResponseDto,
} from './dto/inventory.responses';
import { getInventoryStatus } from './inventory-status';

const inventorySelect = {
  id: true,
  productId: true,
  branchId: true,
  quantity: true,
  updatedAt: true,
  product: {
    select: {
      id: true,
      sku: true,
      name: true,
      salePrice: true,
      cost: true,
      minStock: true,
      isActive: true,
      category: { select: { id: true, name: true } },
    },
  },
  branch: { select: { id: true, name: true } },
} as const;

const movementSelect = {
  id: true,
  productId: true,
  branchId: true,
  type: true,
  quantity: true,
  reference: true,
  userId: true,
  occurredAt: true,
  product: { select: { id: true, sku: true, name: true } },
  branch: { select: { id: true, name: true } },
  user: { select: { id: true, name: true } },
} as const;

type InventoryRow = Prisma.InventoryGetPayload<{
  select: typeof inventorySelect;
}>;
type MovementRow = Prisma.InventoryMovementGetPayload<{
  select: typeof movementSelect;
}>;

type RawStockRow = {
  id: number;
  product_id: number;
  branch_id: number;
  quantity: number;
  updated_at: Date;
  sku: string;
  product_name: string;
  sale_price: string | number;
  cost: string | number;
  min_stock: number;
  product_is_active: boolean | number;
  category_id: number;
  category_name: string;
  branch_name: string;
};

type RawCountRow = { total: number | bigint | string };

@Injectable()
export class InventoryService {
  constructor(private readonly prisma: PrismaService) {}

  async stock(
    actor: AuthUser,
    query: StockQuery,
  ): Promise<InventoryStockListResponseDto> {
    const branchId = this.resolveBranchId(actor, query.branchId);
    const skip = (query.page - 1) * query.pageSize;

    if (query.status) {
      const where = this.stockFilters(branchId, query.categoryId);
      where.push(this.statusCondition(query.status));
      const [rows, count] = await Promise.all([
        this.prisma.$queryRaw<RawStockRow[]>(Prisma.sql`
          SELECT
            i.id,
            i.product_id,
            i.branch_id,
            i.quantity,
            i.updated_at,
            p.sku,
            p.name AS product_name,
            p.sale_price,
            p.cost,
            p.min_stock,
            p.is_active AS product_is_active,
            c.id AS category_id,
            c.name AS category_name,
            b.name AS branch_name
          FROM inventory i
          JOIN products p ON p.id = i.product_id
          JOIN categories c ON c.id = p.category_id
          JOIN branches b ON b.id = i.branch_id
          WHERE ${Prisma.join(where, ' AND ')}
          ORDER BY p.name ASC, i.branch_id ASC, i.id ASC
          LIMIT ${query.pageSize} OFFSET ${skip}
        `),
        this.prisma.$queryRaw<RawCountRow[]>(Prisma.sql`
          SELECT COUNT(*) AS total
          FROM inventory i
          JOIN products p ON p.id = i.product_id
          WHERE ${Prisma.join(where, ' AND ')}
        `),
      ]);

      return {
        items: rows.map((row) => this.rawStockToResponse(row)),
        total: Number(count[0]?.total ?? 0),
        page: query.page,
        pageSize: query.pageSize,
        totalPages: Math.ceil(Number(count[0]?.total ?? 0) / query.pageSize),
      };
    }

    const where: Prisma.InventoryWhereInput = {
      ...(branchId !== undefined ? { branchId } : {}),
      product: {
        isActive: true,
        ...(query.categoryId !== undefined
          ? { categoryId: query.categoryId }
          : {}),
      },
    };
    const [rows, total] = await Promise.all([
      this.prisma.inventory.findMany({
        where,
        select: inventorySelect,
        orderBy: [{ product: { name: 'asc' } }, { branchId: 'asc' }],
        skip,
        take: query.pageSize,
      }),
      this.prisma.inventory.count({ where }),
    ]);

    return {
      items: rows.map((row) => this.stockToResponse(row)),
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.ceil(total / query.pageSize),
    };
  }

  async critical(
    actor: AuthUser,
    query: CriticalQuery,
  ): Promise<InventoryStockResponseDto[]> {
    const branchId = this.resolveBranchId(actor, query.branchId);
    const where = this.stockFilters(branchId, query.categoryId);
    where.push(
      Prisma.sql`(i.quantity = 0 OR (i.quantity > 0 AND i.quantity <= p.min_stock))`,
    );
    const rows = await this.prisma.$queryRaw<RawStockRow[]>(Prisma.sql`
      SELECT
        i.id,
        i.product_id,
        i.branch_id,
        i.quantity,
        i.updated_at,
        p.sku,
        p.name AS product_name,
        p.sale_price,
        p.cost,
        p.min_stock,
        p.is_active AS product_is_active,
        c.id AS category_id,
        c.name AS category_name,
        b.name AS branch_name
      FROM inventory i
      JOIN products p ON p.id = i.product_id
      JOIN categories c ON c.id = p.category_id
      JOIN branches b ON b.id = i.branch_id
      WHERE ${Prisma.join(where, ' AND ')}
      ORDER BY i.quantity ASC, p.min_stock ASC, p.name ASC, i.branch_id ASC
    `);
    return rows.map((row) => this.rawStockToResponse(row));
  }

  async movements(
    actor: AuthUser,
    query: MovementsQuery,
  ): Promise<InventoryMovementListResponseDto> {
    const branchId = this.resolveBranchId(actor, query.branchId);
    const where: Prisma.InventoryMovementWhereInput = {
      ...(branchId !== undefined ? { branchId } : {}),
      ...(query.productId !== undefined ? { productId: query.productId } : {}),
    };
    const skip = (query.page - 1) * query.pageSize;
    const [rows, total] = await Promise.all([
      this.prisma.inventoryMovement.findMany({
        where,
        select: movementSelect,
        orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
        skip,
        take: query.pageSize,
      }),
      this.prisma.inventoryMovement.count({ where }),
    ]);

    return {
      items: rows.map((row) => this.movementToResponse(row)),
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.ceil(total / query.pageSize),
    };
  }

  async adjust(
    actor: AuthUser,
    input: InventoryAdjustmentInput,
  ): Promise<InventoryAdjustmentResponseDto> {
    const branchId = this.resolveBranchId(actor, input.branchId);
    if (branchId === undefined) {
      throw new ForbiddenException('Debes tener una sucursal asignada');
    }

    return this.prisma.$transaction(async (tx) => {
      const product = await tx.product.findUnique({
        where: { id: input.productId },
        select: { isActive: true },
      });
      if (!product?.isActive) {
        throw new ApiException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          'PRODUCTO_INACTIVO',
          'El producto no existe o está inactivo',
          'productId',
        );
      }

      const branch = await tx.branch.findUnique({
        where: { id: branchId },
        select: { isActive: true },
      });
      if (!branch?.isActive) {
        throw new ApiException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          'SUCURSAL_INACTIVA',
          'La sucursal no existe o está inactiva',
          'branchId',
        );
      }

      const current = await tx.inventory.findUnique({
        where: {
          productId_branchId: { productId: input.productId, branchId },
        },
        select: { quantity: true },
      });
      if (!current) {
        throw new NotFoundException(
          'No existe un registro de inventario para ese producto y sucursal',
        );
      }

      const nextQuantity = current.quantity + input.delta;
      if (nextQuantity < 0) {
        throw new ApiException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          'STOCK_INSUFICIENTE',
          `Stock insuficiente: disponible ${current.quantity}`,
          'delta',
        );
      }
      if (nextQuantity > 2_147_483_647) {
        throw new ApiException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          'STOCK_FUERA_DE_RANGO',
          'El stock resultante excede el límite permitido',
          'delta',
        );
      }

      const updated = await tx.inventory.updateMany({
        where: {
          productId: input.productId,
          branchId,
          quantity: { gte: input.delta < 0 ? -input.delta : 0 },
        },
        data: { quantity: { increment: input.delta } },
      });
      if (updated.count === 0) {
        throw new ApiException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          'STOCK_INSUFICIENTE',
          'El stock cambió durante la operación. Intenta nuevamente',
          'delta',
        );
      }

      const inventory = await tx.inventory.findUniqueOrThrow({
        where: {
          productId_branchId: { productId: input.productId, branchId },
        },
        select: inventorySelect,
      });
      const movement = await tx.inventoryMovement.create({
        data: {
          productId: input.productId,
          branchId,
          type: 'ADJUSTMENT',
          quantity: input.delta,
          reference: input.reason,
          userId: actor.id,
        },
        select: movementSelect,
      });
      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: 'INVENTORY_ADJUSTED',
          entityType: 'Inventory',
          entityId: inventory.id,
          detail: {
            productId: input.productId,
            branchId,
            movementId: movement.id,
            previousQuantity: current.quantity,
            newQuantity: inventory.quantity,
            delta: input.delta,
            reason: input.reason,
          },
        },
      });

      return {
        inventory: this.stockToResponse(inventory),
        movement: this.movementToResponse(movement),
      };
    });
  }

  private resolveBranchId(
    actor: AuthUser,
    requestedBranchId?: number,
  ): number | undefined {
    if (actor.role === 'MANAGER' || actor.role === 'CASHIER') {
      if (actor.branchId === null) {
        throw new ForbiddenException('Debes tener una sucursal asignada');
      }
      if (
        requestedBranchId !== undefined &&
        requestedBranchId !== actor.branchId
      ) {
        throw new ForbiddenException(
          'No puedes operar con inventario de otra sucursal',
        );
      }
      return actor.branchId;
    }
    return requestedBranchId;
  }

  private stockFilters(
    branchId: number | undefined,
    categoryId: number | undefined,
  ): Prisma.Sql[] {
    const filters = [Prisma.sql`p.is_active = true`];
    if (branchId !== undefined) {
      filters.push(Prisma.sql`i.branch_id = ${branchId}`);
    }
    if (categoryId !== undefined) {
      filters.push(Prisma.sql`p.category_id = ${categoryId}`);
    }
    return filters;
  }

  private statusCondition(
    status: NonNullable<StockQuery['status']>,
  ): Prisma.Sql {
    if (status === 'agotado') return Prisma.sql`i.quantity = 0`;
    if (status === 'bajo') {
      return Prisma.sql`i.quantity > 0 AND i.quantity <= p.min_stock`;
    }
    return Prisma.sql`i.quantity > p.min_stock`;
  }

  private stockToResponse(row: InventoryRow): InventoryStockResponseDto {
    return {
      id: row.id,
      productId: row.productId,
      branchId: row.branchId,
      quantity: row.quantity,
      status: getInventoryStatus(row.quantity, row.product.minStock),
      minStock: row.product.minStock,
      product: {
        id: row.product.id,
        sku: row.product.sku,
        name: row.product.name,
        salePrice: row.product.salePrice.toNumber(),
        cost: row.product.cost.toNumber(),
        isActive: row.product.isActive,
      },
      category: {
        id: row.product.category.id,
        name: row.product.category.name,
      },
      branch: { id: row.branch.id, name: row.branch.name },
      updatedAt: row.updatedAt,
    };
  }

  private rawStockToResponse(row: RawStockRow): InventoryStockResponseDto {
    return {
      id: row.id,
      productId: row.product_id,
      branchId: row.branch_id,
      quantity: row.quantity,
      status: getInventoryStatus(row.quantity, row.min_stock),
      minStock: row.min_stock,
      product: {
        id: row.product_id,
        sku: row.sku,
        name: row.product_name,
        salePrice: Number(row.sale_price),
        cost: Number(row.cost),
        isActive: Boolean(row.product_is_active),
      },
      category: { id: row.category_id, name: row.category_name },
      branch: { id: row.branch_id, name: row.branch_name },
      updatedAt: row.updated_at,
    };
  }

  private movementToResponse(row: MovementRow): InventoryMovementResponseDto {
    return {
      id: row.id,
      productId: row.productId,
      branchId: row.branchId,
      type: row.type as InventoryMovementType,
      quantity: row.quantity,
      reference: row.reference,
      userId: row.userId,
      occurredAt: row.occurredAt,
      product: {
        id: row.product.id,
        sku: row.product.sku,
        name: row.product.name,
      },
      branch: { id: row.branch.id, name: row.branch.name },
      user: { id: row.user.id, name: row.user.name },
    };
  }
}
