import {
  ForbiddenException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Prisma } from '../../generated/prisma/client';
import { ApiException } from '../../shared/api-exception';
import { isWithinSalesHistory } from '../../shared/business-dates';
import { PrismaService } from '../../shared/prisma.service';
import {
  domainChannel,
  type DomainEventData,
} from '../realtime/realtime.events';
import type { AuthUser } from '../auth/auth.types';
import type { CreateSaleInput, SaleListQuery } from './dto/sales.schemas';
import type {
  SaleListResponseDto,
  SaleResponseDto,
} from './dto/sales.responses';

const saleSelect = {
  id: true,
  branchId: true,
  customerId: true,
  userId: true,
  occurredAt: true,
  total: true,
  status: true,
  branch: { select: { id: true, name: true } },
  customer: { select: { id: true, name: true } },
  user: { select: { id: true, name: true } },
  items: {
    select: {
      id: true,
      productId: true,
      quantity: true,
      unitPrice: true,
      unitCost: true,
      product: { select: { id: true, sku: true, name: true } },
    },
    orderBy: { id: 'asc' },
  },
} as const;

type SaleRow = Prisma.SaleGetPayload<{ select: typeof saleSelect }>;
const maxTotal = new Prisma.Decimal('9999999999.99');

@Injectable()
export class SalesService {
  private readonly logger = new Logger(SalesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventEmitter2,
  ) {}

  async list(
    actor: AuthUser,
    query: SaleListQuery,
  ): Promise<SaleListResponseDto> {
    const branchId = this.resolveBranchId(actor, query.branchId);
    const where: Prisma.SaleWhereInput = {
      ...(branchId !== undefined ? { branchId } : {}),
      ...(query.customerId !== undefined
        ? { customerId: query.customerId }
        : {}),
      ...(query.userId !== undefined ? { userId: query.userId } : {}),
      ...(query.from !== undefined || query.to !== undefined
        ? {
            occurredAt: {
              ...(query.from !== undefined
                ? { gte: new Date(query.from) }
                : {}),
              ...(query.to !== undefined ? { lte: new Date(query.to) } : {}),
            },
          }
        : {}),
    };
    const skip = (query.page - 1) * query.pageSize;
    const [rows, total] = await Promise.all([
      this.prisma.sale.findMany({
        where,
        select: saleSelect,
        orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
        skip,
        take: query.pageSize,
      }),
      this.prisma.sale.count({ where }),
    ]);

    return {
      items: rows.map((row) => this.toResponse(row)),
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.ceil(total / query.pageSize),
    };
  }

  async findOne(actor: AuthUser, id: number): Promise<SaleResponseDto> {
    const branchId = this.resolveBranchId(actor);
    const sale = await this.prisma.sale.findFirst({
      where: {
        id,
        ...(branchId !== undefined ? { branchId } : {}),
      },
      select: saleSelect,
    });
    if (!sale) throw new NotFoundException('La venta no existe');
    return this.toResponse(sale);
  }

  async create(
    actor: AuthUser,
    input: CreateSaleInput,
  ): Promise<SaleResponseDto> {
    const branchId = this.resolveBranchId(actor, input.branchId);
    if (branchId === undefined) {
      throw new ForbiddenException('Debes tener una sucursal asignada');
    }
    this.ensureUniqueProducts(input);
    this.ensureSaleDate(input.occurredAt);
    const occurredAt = input.occurredAt
      ? new Date(input.occurredAt)
      : undefined;

    const result = await this.prisma.$transaction(async (tx) => {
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

      if (input.customerId !== undefined) {
        const customer = await tx.customer.findUnique({
          where: { id: input.customerId },
          select: { id: true },
        });
        if (!customer) {
          throw new ApiException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            'CLIENTE_INEXISTENTE',
            'El cliente no existe',
            'customerId',
          );
        }
      }

      const productIds = input.items.map((item) => item.productId);
      const products = await tx.product.findMany({
        where: { id: { in: productIds } },
        select: { id: true, salePrice: true, cost: true, isActive: true },
      });
      const productsById = new Map(
        products.map((product) => [product.id, product]),
      );
      for (const item of input.items) {
        const product = productsById.get(item.productId);
        if (!product?.isActive) {
          throw new ApiException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            'PRODUCTO_INACTIVO',
            'El producto no existe o está inactivo',
            'productId',
          );
        }
      }

      const inventory = await tx.inventory.findMany({
        where: { branchId, productId: { in: productIds } },
        select: { productId: true, quantity: true },
      });
      const inventoryByProduct = new Map(
        inventory.map((row) => [row.productId, row]),
      );
      for (const item of input.items) {
        const current = inventoryByProduct.get(item.productId);
        if (!current) {
          throw new ApiException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            'INVENTARIO_INEXISTENTE',
            'No existe inventario para ese producto y sucursal',
            'productId',
          );
        }
        if (current.quantity < item.quantity) {
          throw new ApiException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            'STOCK_INSUFICIENTE',
            `Stock insuficiente: disponible ${current.quantity}`,
            'productId',
          );
        }
      }

      const total = input.items.reduce((sum, item) => {
        const product = productsById.get(item.productId)!;
        return sum.plus(product.salePrice.mul(item.quantity));
      }, new Prisma.Decimal(0));
      this.ensureTotal(total);

      const sale = await tx.sale.create({
        data: {
          branchId,
          customerId: input.customerId,
          userId: actor.id,
          occurredAt,
          total,
          status: input.paymentMethod === 'TARJETA' ? 'PENDING_PAYMENT' : 'PAID',
          items: {
            create: input.items.map((item) => {
              const product = productsById.get(item.productId)!;
              return {
                productId: item.productId,
                quantity: item.quantity,
                unitPrice: product.salePrice,
                unitCost: product.cost,
              };
            }),
          },
        },
        select: saleSelect,
      });

      const movementIds: number[] = [];
      const stockUpdates = [...input.items].sort(
        (left, right) => left.productId - right.productId,
      );
      for (const item of stockUpdates) {
        let updated: { count: number };
        try {
          updated = await tx.inventory.updateMany({
            where: {
              productId: item.productId,
              branchId,
              quantity: { gte: item.quantity },
            },
            data: { quantity: { decrement: item.quantity } },
          });
        } catch (error) {
          const code = (error as any)?.code ?? (error as any)?.cause?.code;
          const message = String((error as any)?.message ?? '');
          if (code === 1020 || code === '1020' || message.includes('Record has changed')) {
            throw new ApiException(
              HttpStatus.UNPROCESSABLE_ENTITY,
              'STOCK_INSUFICIENTE',
              'El stock cambió durante la operación. Intenta nuevamente',
              'productId',
            );
          }
          throw error;
        }
        if (updated.count !== 1) {
          throw new ApiException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            'STOCK_INSUFICIENTE',
            'El stock cambió durante la operación. Intenta nuevamente',
            'productId',
          );
        }

        const movement = await tx.inventoryMovement.create({
          data: {
            productId: item.productId,
            branchId,
            type: 'SALE',
            quantity: -item.quantity,
            reference: `SALE-${sale.id}`,
            userId: actor.id,
            occurredAt: sale.occurredAt,
          },
          select: { id: true },
        });
        movementIds.push(movement.id);
      }

      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: 'SALE_CREATED',
          entityType: 'Sale',
          entityId: sale.id,
          detail: {
            branchId,
            customerId: sale.customerId,
            total: sale.total.toFixed(2),
            itemCount: sale.items.length,
            movementIds,
          },
        },
      });

      return this.toResponse(sale);
    });

    this.emitDomainEvent('sale.created', {
      name: 'sale.created',
      branchId: result.branchId,
      payload: {
        id: result.id,
        status: result.status,
        total: result.total,
        branchName: result.branch?.name,
        occurredAt: result.occurredAt,
      },
    });

    return result;
  }

  private emitDomainEvent(
    name: DomainEventData['name'],
    data: DomainEventData,
  ): void {
    try {
      this.events.emit(domainChannel(name), data);
    } catch (error) {
      this.logger.warn(
        `Realtime broadcast failed for ${name}: ${(error as Error)?.message ?? error}`,
      );
    }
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
          'No puedes operar con ventas de otra sucursal',
        );
      }
      return actor.branchId;
    }
    return requestedBranchId;
  }

  private ensureUniqueProducts(input: CreateSaleInput): void {
    const productIds = input.items.map((item) => item.productId);
    if (new Set(productIds).size !== productIds.length) {
      throw new ApiException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'PRODUCTO_DUPLICADO',
        'No se puede repetir un producto en la misma venta',
        'items',
      );
    }
  }

  private ensureSaleDate(occurredAt: string | undefined): void {
    const date = occurredAt ? new Date(occurredAt) : undefined;
    if (
      date !== undefined &&
      (!Number.isFinite(date.getTime()) ||
        date.getTime() > Date.now() ||
        !isWithinSalesHistory(date))
    ) {
      throw new ApiException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'FECHA_VENTA_INVALIDA',
        'La fecha de venta debe estar dentro del rango histórico de la semilla',
        'occurredAt',
      );
    }
  }

  private ensureTotal(total: Prisma.Decimal): void {
    if (total.gt(maxTotal)) {
      throw new ApiException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'TOTAL_FUERA_DE_RANGO',
        'El total excede el límite permitido',
        'items',
      );
    }
  }

  private toResponse(row: SaleRow): SaleResponseDto {
    return {
      id: row.id,
      branchId: row.branchId,
      customerId: row.customerId,
      userId: row.userId,
      occurredAt: row.occurredAt,
      total: row.total.toNumber(),
      status: row.status,
      branch: row.branch,
      customer: row.customer,
      user: row.user,
      items: row.items.map((item) => ({
        id: item.id,
        productId: item.productId,
        quantity: item.quantity,
        unitPrice: item.unitPrice.toNumber(),
        unitCost: item.unitCost.toNumber(),
        product: item.product,
      })),
    };
  }
}
