import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Put,
  UsePipes,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ApiStandardSchemaValidationPipe } from '../../shared/standard-schema.pipe';
import { AccessPolicy } from '../auth/access.policy';
import type { AuthUser } from '../auth/auth.types';
import {
  createSupplierSchema,
  updateSupplierSchema,
  type CreateSupplierInput,
  type UpdateSupplierInput,
} from './dto/supplier.schemas';
import { SuppliersService } from './suppliers.service';

const supplierBodySchema = {
  type: 'object',
  required: ['name', 'contact', 'leadTimeDays'],
  properties: {
    name: { type: 'string', minLength: 2, maxLength: 160 },
    contact: { type: 'string', minLength: 3, maxLength: 180 },
    leadTimeDays: { type: 'integer', minimum: 1 },
  },
};

@ApiTags('Suppliers')
@ApiBearerAuth()
@Can(AccessPolicy, 'manageSuppliers')
@UsePipes(new ApiStandardSchemaValidationPipe(HttpStatus.UNPROCESSABLE_ENTITY))
@Controller('suppliers')
export class SuppliersController {
  constructor(private readonly suppliers: SuppliersService) {}

  @Get()
  @ApiOperation({ summary: 'List active suppliers' })
  @ApiResponse({ status: 200, description: 'Active supplier list' })
  list() {
    return this.suppliers.list();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a supplier by id' })
  @ApiResponse({ status: 200, description: 'Supplier found' })
  @ApiResponse({ status: 404, description: 'Supplier not found' })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.suppliers.findOne(id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a supplier' })
  @ApiBody({ schema: supplierBodySchema })
  @ApiResponse({ status: 201, description: 'Supplier created' })
  @ApiResponse({ status: 409, description: 'Supplier name already exists' })
  @ApiResponse({ status: 422, description: 'Invalid supplier data' })
  create(@Body({ schema: createSupplierSchema }) body: CreateSupplierInput) {
    return this.suppliers.create(body);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update a supplier' })
  @ApiBody({ schema: supplierBodySchema })
  @ApiResponse({ status: 200, description: 'Supplier updated' })
  @ApiResponse({ status: 409, description: 'Supplier name already exists' })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body({ schema: updateSupplierSchema }) body: UpdateSupplierInput,
  ) {
    return this.suppliers.update(id, body);
  }

  @Delete(':id')
  @HttpCode(200)
  @ApiOperation({ summary: 'Deactivate a supplier without purchase orders' })
  @ApiResponse({ status: 200, description: 'Supplier deactivated' })
  @ApiResponse({ status: 409, description: 'Supplier has purchase orders' })
  deactivate(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.suppliers.delete(id, actor.id);
  }
}
