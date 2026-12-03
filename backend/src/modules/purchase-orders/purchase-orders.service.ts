import {
  ForbiddenException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Prisma } from '../../generated/prisma/client';
import type { PurchaseOrderStatus } from '../../generated/prisma/enums';
import { ApiException } from '../../shared/api-exception';
import { PrismaService } from '../../shared/prisma.service';
import {
  domainChannel,
  type DomainEventData,
} from '../realtime/realtime.events';
import type { AuthUser } from '../auth/auth.types';
import type {
  CreatePurchaseOrderInput,
  PurchaseOrderListQuery,
  UpdatePurchaseOrderStatusInput,
} from './dto/purchase-order.schemas';
import type {
  PurchaseOrderListResponseDto,
  PurchaseOrderResponseDto,
} from './dto/purchase-order.responses';

const purchaseOrderSelect = {
  id: true,
  supplierId: true,
  branchId: true,
  status: true,
  createdAt: true,
  expectedDate: true,
  receivedDate: true,
  total: true,
  supplier: { select: { id: true, name: true } },
  branch: { select: { id: true, name: true } },
  items: {
    select: {
      id: true,
      productId: true,
      quantity: true,
      unitCost: true,
      product: { select: { id: true, sku: true, name: true } },
    },
    orderBy: { id: 'asc' },
  },
} as const;

type PurchaseOrderRow = Prisma.PurchaseOrderGetPayload<{
  select: typeof purchaseOrderSelect;
}>;
const maxTotal = new Prisma.Decimal('9999999999.99');

@Injectable()
export class PurchaseOrdersService {
  private readonly logger = new Logger(PurchaseOrdersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventEmitter2,
  ) {}

  async list(
    actor: AuthUser,
    query: PurchaseOrderListQuery,
  ): Promise<PurchaseOrderListResponseDto> {
    const branchId = this.resolveBranchId(actor, query.branchId);
    const where: Prisma.PurchaseOrderWhereInput = {
      ...(branchId !== undefined ? { branchId } : {}),
      ...(query.supplierId !== undefined
        ? { supplierId: query.supplierId }
        : {}),
      ...(query.status !== undefined ? { status: query.status } : {}),
      ...(query.from !== undefined || query.to !== undefined
        ? {
            createdAt: {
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
      this.prisma.purchaseOrder.findMany({
        where,
        select: purchaseOrderSelect,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take: query.pageSize,
      }),
      this.prisma.purchaseOrder.count({ where }),
    ]);

    return {
      items: rows.map((row) => this.toResponse(row)),
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.ceil(total / query.pageSize),
    };
  }

  async findOne(
    actor: AuthUser,
    id: number,
  ): Promise<PurchaseOrderResponseDto> {
    const branchId = this.resolveBranchId(actor);
    const order = await this.prisma.purchaseOrder.findFirst({
      where: {
        id,
        ...(branchId !== undefined ? { branchId } : {}),
      },
      select: purchaseOrderSelect,
    });
    if (!order) throw new NotFoundException('La orden de compra no existe');
    return this.toResponse(order);
  }

  async create(
    actor: AuthUser,
    input: CreatePurchaseOrderInput,
  ): Promise<PurchaseOrderResponseDto> {
    const branchId = this.resolveBranchId(actor, input.branchId);
    if (branchId === undefined) {
      throw new ForbiddenException('Debes tener una sucursal asignada');
    }
    this.ensureUniqueProducts(input);

    const result = await this.prisma.$transaction(async (tx) => {
      const [branch, supplier] = await Promise.all([
        tx.branch.findUnique({
          where: { id: branchId },
          select: { isActive: true },
        }),
        tx.supplier.findUnique({
          where: { id: input.supplierId },
          select: { isActive: true },
        }),
      ]);
      if (!branch?.isActive) {
        throw new ApiException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          'SUCURSAL_INACTIVA',
          'La sucursal no existe o está inactiva',
          'branchId',
        );
      }
      if (!supplier?.isActive) {
        throw new ApiException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          'PROVEEDOR_INACTIVO',
          'El proveedor no existe o está inactivo',
          'supplierId',
        );
      }

      const productIds = input.items.map((item) => item.productId);
      const products = await tx.product.findMany({
        where: { id: { in: productIds } },
        select: { id: true, isActive: true },
      });
      const activeProductIds = new Set(
        products
          .filter((product) => product.isActive)
          .map((product) => product.id),
      );
      for (const item of input.items) {
        if (!activeProductIds.has(item.productId)) {
          throw new ApiException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            'PRODUCTO_INACTIVO',
            'El producto no existe o está inactivo',
            'productId',
          );
        }
      }

      const total = input.items.reduce(
        (sum, item) =>
          sum.plus(new Prisma.Decimal(item.unitCost).mul(item.quantity)),
        new Prisma.Decimal(0),
      );
      this.ensureTotal(total);

      const order = await tx.purchaseOrder.create({
        data: {
          supplierId: input.supplierId,
          branchId,
          expectedDate: new Date(input.expectedDate),
          total,
          items: {
            create: input.items.map((item) => ({
              productId: item.productId,
              quantity: item.quantity,
              unitCost: item.unitCost,
            })),
          },
        },
        select: purchaseOrderSelect,
      });
      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: 'PURCHASE_ORDER_CREATED',
          entityType: 'PurchaseOrder',
          entityId: order.id,
          detail: {
            supplierId: order.supplierId,
            branchId: order.branchId,
            total: order.total.toFixed(2),
            itemCount: order.items.length,
          },
        },
      });
      return this.toResponse(order);
    });

    this.emitDomainEvent('purchase-order.created', {
      name: 'purchase-order.created',
      branchId: result.branchId,
      payload: {
        id: result.id,
        status: result.status,
        branchName: result.branch?.name,
        expectedDate: result.expectedDate,
      },
    });

    return result;
  }

  async updateStatus(
    actor: AuthUser,
    id: number,
    input: UpdatePurchaseOrderStatusInput,
  ): Promise<PurchaseOrderResponseDto> {
    const existing = await this.findOne(actor, id);
    const allowedCurrentStatuses = this.allowedCurrentStatuses(input.status);
    if (
      allowedCurrentStatuses.length === 0 ||
      !allowedCurrentStatuses.includes(existing.status)
    ) {
      throw this.invalidTransitionError();
    }

    const updateResult = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.purchaseOrder.updateMany({
        where: {
          id,
          branchId: existing.branchId,
          status: { in: allowedCurrentStatuses },
        },
        data: { status: input.status },
      });
      if (updated.count !== 1) throw this.invalidTransitionError();

      const order = await tx.purchaseOrder.findUniqueOrThrow({
        where: { id },
        select: purchaseOrderSelect,
      });
      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: 'PURCHASE_ORDER_STATUS_CHANGED',
          entityType: 'PurchaseOrder',
          entityId: id,
          detail: {
            previousStatus: existing.status,
            status: order.status,
          },
        },
      });
      return this.toResponse(order);
    });

    const statusEventName =
      input.status === 'SENT'
        ? ('purchase-order.sent' as const)
        : ('purchase-order.cancelled' as const);
    this.emitDomainEvent(statusEventName, {
      name: statusEventName,
      branchId: updateResult.branchId,
      payload: {
        id: updateResult.id,
        status: updateResult.status,
        branchName: updateResult.branch?.name,
        expectedDate: updateResult.expectedDate,
      },
    });

    return updateResult;
  }

  async receive(
    actor: AuthUser,
    id: number,
  ): Promise<PurchaseOrderResponseDto> {
    const existing = await this.findOne(actor, id);
    if (existing.status !== 'SENT') {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'ORDEN_NO_RECIBIBLE',
        'La orden debe estar en estado SENT para poder recibirse',
        'status',
      );
    }

    const receivedDate = new Date();
    const isLate = receivedDate > existing.expectedDate;

    const receiveResult = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.purchaseOrder.updateMany({
        where: { id, branchId: existing.branchId, status: 'SENT' },
        data: { status: 'RECEIVED', receivedDate },
      });
      if (updated.count !== 1) {
        throw new ApiException(
          HttpStatus.CONFLICT,
          'ORDEN_NO_RECIBIBLE',
          'La orden ya fue recibida o su estado cambió durante la operación',
          'status',
        );
      }

      const movementIds: number[] = [];
      const items = [...existing.items].sort(
        (left, right) => left.productId - right.productId,
      );
      for (const item of items) {
        await tx.inventory.upsert({
          where: {
            productId_branchId: {
              productId: item.productId,
              branchId: existing.branchId,
            },
          },
          update: { quantity: { increment: item.quantity } },
          create: {
            productId: item.productId,
            branchId: existing.branchId,
            quantity: item.quantity,
          },
        });
        const movement = await tx.inventoryMovement.create({
          data: {
            productId: item.productId,
            branchId: existing.branchId,
            type: 'PURCHASE',
            quantity: item.quantity,
            reference: `PURCHASE-ORDER-${id}`,
            userId: actor.id,
            occurredAt: receivedDate,
          },
          select: { id: true },
        });
        movementIds.push(movement.id);
      }

      const order = await tx.purchaseOrder.findUniqueOrThrow({
        where: { id },
        select: purchaseOrderSelect,
      });
      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: 'PURCHASE_ORDER_RECEIVED',
          entityType: 'PurchaseOrder',
          entityId: id,
          detail: {
            receivedDate,
            expectedDate: existing.expectedDate,
            isLate,
            movementIds,
          },
        },
      });
      return this.toResponse(order);
    });

    this.emitDomainEvent('purchase-order.received', {
      name: 'purchase-order.received',
      branchId: receiveResult.branchId,
      payload: {
        id: receiveResult.id,
        status: receiveResult.status,
        branchName: receiveResult.branch?.name,
        expectedDate: receiveResult.expectedDate,
      },
    });

    return receiveResult;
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
    if (actor.role === 'MANAGER') {
      if (actor.branchId === null) {
        throw new ForbiddenException('Debes tener una sucursal asignada');
      }
      if (
        requestedBranchId !== undefined &&
        requestedBranchId !== actor.branchId
      ) {
        throw new ForbiddenException(
          'No puedes operar con compras de otra sucursal',
        );
      }
      return actor.branchId;
    }
    return requestedBranchId;
  }

  private ensureUniqueProducts(input: CreatePurchaseOrderInput): void {
    const productIds = input.items.map((item) => item.productId);
    if (new Set(productIds).size !== productIds.length) {
      throw new ApiException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'PRODUCTO_DUPLICADO',
        'No se puede repetir un producto en la misma orden',
        'items',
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

  private allowedCurrentStatuses(
    target: PurchaseOrderStatus,
  ): PurchaseOrderStatus[] {
    if (target === 'SENT') return ['PENDING'];
    if (target === 'CANCELLED') return ['PENDING', 'SENT'];
    return [];
  }

  private invalidTransitionError(): ApiException {
    return new ApiException(
      HttpStatus.CONFLICT,
      'TRANSICION_ESTADO_INVALIDA',
      'La transición de estado no es válida',
      'status',
    );
  }

  private toResponse(row: PurchaseOrderRow): PurchaseOrderResponseDto {
    return {
      id: row.id,
      supplierId: row.supplierId,
      branchId: row.branchId,
      status: row.status,
      createdAt: row.createdAt,
      expectedDate: row.expectedDate,
      receivedDate: row.receivedDate,
      total: row.total.toNumber(),
      isLate: row.receivedDate !== null && row.receivedDate > row.expectedDate,
      supplier: row.supplier,
      branch: row.branch,
      items: row.items.map((item) => ({
        id: item.id,
        productId: item.productId,
        quantity: item.quantity,
        unitCost: item.unitCost.toNumber(),
        product: item.product,
      })),
    };
  }
}
