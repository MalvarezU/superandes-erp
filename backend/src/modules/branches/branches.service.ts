import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { ApiException } from '../../shared/api-exception';
import {
  isRecordNotFound,
  isUniqueViolation,
} from '../../shared/prisma-errors';
import { PrismaService } from '../../shared/prisma.service';
import type { CreateBranchDto } from './dto/create-branch.dto';
import type { UpdateBranchDto } from './dto/update-branch.dto';

const branchSelect = {
  id: true,
  name: true,
  city: true,
  isActive: true,
} as const;

@Injectable()
export class BranchesService {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.branch.findMany({
      where: { isActive: true },
      select: branchSelect,
      orderBy: [{ city: 'asc' }, { name: 'asc' }],
    });
  }

  async findOne(id: number) {
    const branch = await this.prisma.branch.findUnique({
      where: { id },
      select: branchSelect,
    });
    if (!branch) throw new NotFoundException('La sucursal no existe');
    return branch;
  }

  async create(dto: CreateBranchDto) {
    try {
      return await this.prisma.branch.create({
        data: { name: dto.name, city: dto.city },
        select: branchSelect,
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ApiException(
          HttpStatus.CONFLICT,
          'SUCURSAL_DUPLICADA',
          'Ya existe una sucursal con ese nombre',
          'name',
        );
      }
      throw error;
    }
  }

  async update(id: number, dto: UpdateBranchDto) {
    await this.findOne(id);
    try {
      return await this.prisma.branch.update({
        where: { id },
        data: { name: dto.name, city: dto.city },
        select: branchSelect,
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ApiException(
          HttpStatus.CONFLICT,
          'SUCURSAL_DUPLICADA',
          'Ya existe una sucursal con ese nombre',
          'name',
        );
      }
      if (isRecordNotFound(error))
        throw new NotFoundException('La sucursal no existe');
      throw error;
    }
  }

  async deactivate(id: number) {
    await this.findOne(id);
    try {
      return await this.prisma.branch.update({
        where: { id },
        data: { isActive: false },
        select: branchSelect,
      });
    } catch (error) {
      if (isRecordNotFound(error))
        throw new NotFoundException('La sucursal no existe');
      throw error;
    }
  }
}
