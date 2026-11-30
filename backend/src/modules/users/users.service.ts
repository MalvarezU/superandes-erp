import {
  ConflictException,
  Injectable,
  NotFoundException,
  HttpStatus,
} from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import type { Prisma } from '../../generated/prisma/client';
import type { UserRole } from '../../generated/prisma/enums';
import { ApiException } from '../../shared/api-exception';
import {
  isRecordNotFound,
  isUniqueViolation,
} from '../../shared/prisma-errors';
import { PrismaService } from '../../shared/prisma.service';
import type { AuthUser } from '../auth/auth.types';
import type { CreateUserDto } from './dto/create-user.dto';
import type { UserListQuery } from './dto/user-list.schemas';
import type { UpdateUserDto } from './dto/update-user.dto';

const safeUserSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  branchId: true,
  isActive: true,
} as const;

type UserUpdate = {
  name?: string;
  email?: string;
  passwordHash?: string;
  role?: UserRole;
  branchId?: number | null;
};

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  async list(query: UserListQuery) {
    const where: Prisma.UserWhereInput = {
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q } },
              { email: { contains: query.q } },
            ],
          }
        : {}),
      ...(query.role !== undefined ? { role: query.role } : {}),
      ...(query.branchId !== undefined ? { branchId: query.branchId } : {}),
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
    };
    const skip = (query.page - 1) * query.pageSize;
    const [rows, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: safeUserSelect,
        orderBy: { id: 'desc' },
        skip,
        take: query.pageSize,
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items: rows.map((row) => this.toResponse(row)),
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.ceil(total / query.pageSize),
    };
  }

  async findAuthUserById(id: number): Promise<AuthUser | null> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: safeUserSelect,
    });
    return user?.isActive ? user : null;
  }

  async verifyCredentials(
    email: string,
    password: string,
  ): Promise<AuthUser | null> {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { ...safeUserSelect, passwordHash: true },
    });

    const valid = await this.passwordHasher.verify(
      password,
      user?.passwordHash,
    );
    if (!valid || !user || !user.isActive) return null;

    if (this.passwordHasher.needsRehash(user.passwordHash)) {
      const passwordHash = await this.passwordHasher.hash(password);
      await this.prisma.user.update({
        where: { id: user.id },
        data: { passwordHash },
      });
    }

    return this.toResponse(user);
  }

  async create(dto: CreateUserDto) {
    await this.ensureBranch(dto.branchId ?? null, dto.role);
    const passwordHash = await this.passwordHasher.hash(dto.password);

    try {
      const user = await this.prisma.user.create({
        data: {
          name: dto.name,
          email: dto.email,
          passwordHash,
          role: dto.role,
          branchId: dto.branchId ?? null,
        },
        select: safeUserSelect,
      });
      return this.toResponse(user);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ApiException(
          HttpStatus.CONFLICT,
          'EMAIL_DUPLICADO',
          'El email ya está registrado',
          'email',
        );
      }
      throw error;
    }
  }

  async update(id: number, dto: UpdateUserDto) {
    const existing = await this.findById(id);
    const role = dto.role ?? existing.role;
    const branchId =
      dto.branchId !== undefined ? dto.branchId : existing.branchId;

    await this.ensureBranch(branchId, role);
    if (existing.role === 'ADMIN' && role !== 'ADMIN') {
      await this.ensureOtherActiveAdmin(id);
    }

    const data: UserUpdate = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.email !== undefined) data.email = dto.email;
    if (dto.role !== undefined) data.role = dto.role;
    if (dto.branchId !== undefined) data.branchId = branchId;
    if (dto.password !== undefined)
      data.passwordHash = await this.passwordHasher.hash(dto.password);

    try {
      const user = await this.prisma.user.update({
        where: { id },
        data,
        select: safeUserSelect,
      });
      return this.toResponse(user);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ApiException(
          HttpStatus.CONFLICT,
          'EMAIL_DUPLICADO',
          'El email ya está registrado',
          'email',
        );
      }
      if (isRecordNotFound(error))
        throw new NotFoundException('El usuario no existe');
      throw error;
    }
  }

  async deactivate(id: number, actorId: number) {
    const existing = await this.findById(id);
    if (id === actorId) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'AUTO_DESACTIVACION',
        'No puedes desactivar tu propio usuario',
        'id',
      );
    }
    if (existing.role === 'ADMIN') await this.ensureOtherActiveAdmin(id);

    try {
      const user = await this.prisma.user.update({
        where: { id },
        data: { isActive: false },
        select: safeUserSelect,
      });
      return this.toResponse(user);
    } catch (error) {
      if (isRecordNotFound(error))
        throw new NotFoundException('El usuario no existe');
      throw error;
    }
  }

  private async findById(id: number) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: safeUserSelect,
    });
    if (!user) throw new NotFoundException('El usuario no existe');
    return user;
  }

  private async ensureBranch(
    branchId: number | null,
    role: UserRole,
  ): Promise<void> {
    if ((role === 'MANAGER' || role === 'CASHIER') && branchId === null) {
      throw new ApiException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'SUCURSAL_REQUERIDA',
        'El gerente o cajero debe tener una sucursal asignada',
        'branchId',
      );
    }
    if (branchId === null) return;

    const branch = await this.prisma.branch.findUnique({
      where: { id: branchId },
    });
    if (!branch?.isActive) {
      throw new ApiException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'SUCURSAL_INVALIDA',
        'La sucursal no existe o está inactiva',
        'branchId',
      );
    }
  }

  private async ensureOtherActiveAdmin(excludedId: number): Promise<void> {
    const count = await this.prisma.user.count({
      where: { role: 'ADMIN', isActive: true, id: { not: excludedId } },
    });
    if (count === 0) {
      throw new ConflictException(
        'Debe existir al menos un administrador activo',
      );
    }
  }

  private toResponse(user: AuthUser) {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      branchId: user.branchId,
      isActive: user.isActive,
    };
  }
}
