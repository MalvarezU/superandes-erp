import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Query,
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
  createSaleSchema,
  saleListQuerySchema,
  type CreateSaleInput,
  type SaleListQuery,
} from './dto/sales.schemas';
import { SalesService } from './sales.service';

@ApiTags('Sales')
@ApiBearerAuth()
@Can(AccessPolicy, 'manageSales')
@UsePipes(new ApiStandardSchemaValidationPipe(HttpStatus.UNPROCESSABLE_ENTITY))
@Controller('sales')
export class SalesController {
  constructor(private readonly sales: SalesService) {}

  @Get()
  @ApiOperation({ summary: 'List sales with filters and pagination' })
  @ApiResponse({ status: 200, description: 'Paginated sale list' })
  list(
    @CurrentUser() actor: AuthUser,
    @Query({ schema: saleListQuerySchema }) query: SaleListQuery,
  ) {
    return this.sales.list(actor, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a sale by id' })
  @ApiResponse({ status: 200, description: 'Sale found' })
  @ApiResponse({ status: 404, description: 'Sale not found' })
  findOne(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.sales.findOne(actor, id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a transactional sale' })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['branchId', 'items'],
      properties: {
        branchId: { type: 'integer', minimum: 1 },
        customerId: { type: 'integer', minimum: 1 },
        occurredAt: { type: 'string', format: 'date-time' },
        total: {
          type: 'number',
          minimum: 0,
          deprecated: true,
          description: 'Ignored. The server calculates the total.',
        },
        items: {
          type: 'array',
          minItems: 1,
          maxItems: 100,
          items: {
            type: 'object',
            required: ['productId', 'quantity'],
            properties: {
              productId: { type: 'integer', minimum: 1 },
              quantity: { type: 'integer', minimum: 1 },
            },
          },
        },
      },
    },
  })
  @ApiResponse({ status: 201, description: 'Sale created' })
  @ApiResponse({
    status: 422,
    description: 'Invalid sale or insufficient stock',
  })
  create(
    @CurrentUser() actor: AuthUser,
    @Body({ schema: createSaleSchema }) body: CreateSaleInput,
  ) {
    return this.sales.create(actor, body);
  }
}
