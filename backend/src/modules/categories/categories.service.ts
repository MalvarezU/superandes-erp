import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { ApiException } from '../../shared/api-exception';
import {
  isRecordNotFound,
  isUniqueViolation,
} from '../../shared/prisma-errors';
import { PrismaService } from '../../shared/prisma.service';
import type { CreateCategoryDto } from './dto/create-category.dto';
import type { UpdateCategoryDto } from './dto/update-category.dto';

const categorySelect = { id: true, name: true, isActive: true } as const;

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.category.findMany({
      where: { isActive: true },
      select: categorySelect,
      orderBy: { name: 'asc' },
    });
  }

  async findOne(id: number) {
    const category = await this.prisma.category.findUnique({
      where: { id },
      select: categorySelect,
    });
    if (!category) throw new NotFoundException('La categoría no existe');
    return category;
  }

  async create(dto: CreateCategoryDto) {
    try {
      return await this.prisma.category.create({
        data: { name: dto.name },
        select: categorySelect,
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ApiException(
          HttpStatus.CONFLICT,
          'CATEGORIA_DUPLICADA',
          'Ya existe una categoría con ese nombre',
          'name',
        );
      }
      throw error;
    }
  }

  async update(id: number, dto: UpdateCategoryDto) {
    await this.findOne(id);
    try {
      return await this.prisma.category.update({
        where: { id },
        data: { name: dto.name },
        select: categorySelect,
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ApiException(
          HttpStatus.CONFLICT,
          'CATEGORIA_DUPLICADA',
          'Ya existe una categoría con ese nombre',
          'name',
        );
      }
      if (isRecordNotFound(error))
        throw new NotFoundException('La categoría no existe');
      throw error;
    }
  }

  async deactivate(id: number) {
    await this.findOne(id);
    try {
      return await this.prisma.category.update({
        where: { id },
        data: { isActive: false },
        select: categorySelect,
      });
    } catch (error) {
      if (isRecordNotFound(error))
        throw new NotFoundException('La categoría no existe');
      throw error;
    }
  }
}
