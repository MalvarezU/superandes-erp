import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { ApiException } from '../../shared/api-exception';
import {
  isRecordNotFound,
  isUniqueViolation,
} from '../../shared/prisma-errors';
import { PrismaService } from '../../shared/prisma.service';
import type {
  CreateSupplierInput,
  UpdateSupplierInput,
} from './dto/supplier.schemas';
import type { SupplierResponseDto } from './dto/supplier.responses';

const supplierSelect = {
  id: true,
  name: true,
  contact: true,
  leadTimeDays: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} as const;

type SupplierRow = Prisma.SupplierGetPayload<{ select: typeof supplierSelect }>;

@Injectable()
export class SuppliersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<SupplierResponseDto[]> {
    const suppliers = await this.prisma.supplier.findMany({
      where: { isActive: true },
      select: supplierSelect,
      orderBy: { name: 'asc' },
    });
    return suppliers.map((supplier) => this.toResponse(supplier));
  }

  async findOne(id: number): Promise<SupplierResponseDto> {
    const supplier = await this.prisma.supplier.findUnique({
      where: { id },
      select: supplierSelect,
    });
    if (!supplier) throw new NotFoundException('El proveedor no existe');
    return this.toResponse(supplier);
  }

  async create(input: CreateSupplierInput): Promise<SupplierResponseDto> {
    try {
      const supplier = await this.prisma.supplier.create({
        data: input,
        select: supplierSelect,
      });
      return this.toResponse(supplier);
    } catch (error) {
      if (isUniqueViolation(error)) throw this.duplicateNameError();
      throw error;
    }
  }

  async update(
    id: number,
    input: UpdateSupplierInput,
  ): Promise<SupplierResponseDto> {
    await this.findOne(id);
    try {
      const supplier = await this.prisma.supplier.update({
        where: { id },
        data: input,
        select: supplierSelect,
      });
      return this.toResponse(supplier);
    } catch (error) {
      if (isUniqueViolation(error)) throw this.duplicateNameError();
      if (isRecordNotFound(error))
        throw new NotFoundException('El proveedor no existe');
      throw error;
    }
  }

  async delete(id: number, actorId: number): Promise<SupplierResponseDto> {
    const existing = await this.findOne(id);
    if (!existing.isActive) return existing;

    const orderCount = await this.prisma.purchaseOrder.count({
      where: { supplierId: id },
    });
    if (orderCount > 0) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'PROVEEDOR_CON_ORDENES',
        'No se puede desactivar un proveedor con órdenes históricas',
        'id',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const supplier = await tx.supplier.update({
        where: { id },
        data: { isActive: false },
        select: supplierSelect,
      });
      await tx.auditLog.create({
        data: {
          userId: actorId,
          action: 'SUPPLIER_DEACTIVATED',
          entityType: 'Supplier',
          entityId: id,
          detail: { name: existing.name },
        },
      });
      return this.toResponse(supplier);
    });
  }

  private duplicateNameError(): ApiException {
    return new ApiException(
      HttpStatus.CONFLICT,
      'PROVEEDOR_DUPLICADO',
      'Ya existe un proveedor con ese nombre',
      'name',
    );
  }

  private toResponse(row: SupplierRow): SupplierResponseDto {
    return {
      id: row.id,
      name: row.name,
      contact: row.contact,
      leadTimeDays: row.leadTimeDays,
      isActive: row.isActive,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}
