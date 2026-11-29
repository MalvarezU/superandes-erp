import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { ApiException } from '../../shared/api-exception';
import {
  isRecordNotFound,
  isUniqueViolation,
} from '../../shared/prisma-errors';
import { PrismaService } from '../../shared/prisma.service';
import type {
  CreateProductInput,
  ProductListQuery,
  UpdateProductInput,
} from './dto/product.schemas';
import type {
  ProductListResponseDto,
  ProductResponseDto,
} from './dto/product.responses';

const productSelect = {
  id: true,
  sku: true,
  name: true,
  categoryId: true,
  salePrice: true,
  cost: true,
  minStock: true,
  isActive: true,
  category: { select: { id: true, name: true } },
  createdAt: true,
  updatedAt: true,
} as const;

type ProductRow = Prisma.ProductGetPayload<{ select: typeof productSelect }>;

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ProductListQuery): Promise<ProductListResponseDto> {
    const where: Prisma.ProductWhereInput = {
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q } },
              { sku: { contains: query.q.toUpperCase() } },
            ],
          }
        : {}),
      ...(query.categoryId !== undefined
        ? { categoryId: query.categoryId }
        : {}),
      ...(query.active !== undefined ? { isActive: query.active } : {}),
    };
    const skip = (query.page - 1) * query.pageSize;
    const [rows, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        select: productSelect,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        skip,
        take: query.pageSize,
      }),
      this.prisma.product.count({ where }),
    ]);

    return {
      items: rows.map((row) => this.toResponse(row)),
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.ceil(total / query.pageSize),
    };
  }

  async findOne(id: number): Promise<ProductResponseDto> {
    const product = await this.prisma.product.findUnique({
      where: { id },
      select: productSelect,
    });
    if (!product) throw new NotFoundException('El producto no existe');
    return this.toResponse(product);
  }

  async create(input: CreateProductInput): Promise<ProductResponseDto> {
    await this.ensureActiveCategory(input.categoryId);
    this.ensurePricing(input.salePrice, input.cost);

    try {
      const product = await this.prisma.product.create({
        data: input,
        select: productSelect,
      });
      return this.toResponse(product);
    } catch (error) {
      if (isUniqueViolation(error)) throw this.duplicateSkuError();
      throw error;
    }
  }

  async update(
    id: number,
    input: UpdateProductInput,
  ): Promise<ProductResponseDto> {
    await this.findOne(id);
    await this.ensureActiveCategory(input.categoryId);
    this.ensurePricing(input.salePrice, input.cost);

    try {
      const product = await this.prisma.product.update({
        where: { id },
        data: input,
        select: productSelect,
      });
      return this.toResponse(product);
    } catch (error) {
      if (isUniqueViolation(error)) throw this.duplicateSkuError();
      if (isRecordNotFound(error))
        throw new NotFoundException('El producto no existe');
      throw error;
    }
  }

  async delete(id: number, actorId: number): Promise<ProductResponseDto> {
    await this.findOne(id);
    await this.ensureNoHistory(id);
    return this.deactivate(id, actorId, 'soft_delete');
  }

  async deactivate(
    id: number,
    actorId: number,
    reason: 'explicit_deactivation' | 'soft_delete' = 'explicit_deactivation',
  ): Promise<ProductResponseDto> {
    const existing = await this.findOne(id);
    if (!existing.isActive) return existing;

    return this.prisma.$transaction(async (tx) => {
      const product = await tx.product.update({
        where: { id },
        data: { isActive: false },
        select: productSelect,
      });
      await tx.auditLog.create({
        data: {
          userId: actorId,
          action: 'PRODUCT_DEACTIVATED',
          entityType: 'Product',
          entityId: id,
          detail: { sku: existing.sku, reason },
        },
      });
      return this.toResponse(product);
    });
  }

  private async ensureActiveCategory(categoryId: number): Promise<void> {
    const category = await this.prisma.category.findUnique({
      where: { id: categoryId },
      select: { isActive: true },
    });
    if (!category?.isActive) {
      throw new ApiException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'CATEGORIA_INACTIVA',
        'La categoría no existe o está inactiva',
        'categoryId',
      );
    }
  }

  private ensurePricing(salePrice: number, cost: number): void {
    if (salePrice < cost) {
      throw new ApiException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'PRECIO_MENOR_QUE_COSTO',
        'El precio de venta no puede ser menor al costo en este MVP',
        'salePrice',
      );
    }
  }

  private async ensureNoHistory(id: number): Promise<void> {
    const [movements, saleItems, purchaseItems] = await Promise.all([
      this.prisma.inventoryMovement.count({ where: { productId: id } }),
      this.prisma.saleItem.count({ where: { productId: id } }),
      this.prisma.purchaseOrderItem.count({ where: { productId: id } }),
    ]);
    if (movements + saleItems + purchaseItems > 0) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'PRODUCTO_CON_HISTORIAL',
        'El producto tiene historial. Desactívelo con PATCH /products/:id/deactivate',
        'id',
      );
    }
  }

  private duplicateSkuError(): ApiException {
    return new ApiException(
      HttpStatus.CONFLICT,
      'SKU_DUPLICADO',
      'Ya existe un producto con ese SKU',
      'sku',
    );
  }

  private toResponse(row: ProductRow): ProductResponseDto {
    return {
      id: row.id,
      sku: row.sku,
      name: row.name,
      categoryId: row.categoryId,
      salePrice: row.salePrice.toNumber(),
      cost: row.cost.toNumber(),
      minStock: row.minStock,
      isActive: row.isActive,
      category: { id: row.category.id, name: row.category.name },
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}
