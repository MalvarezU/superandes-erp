import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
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
  createPurchaseOrderSchema,
  purchaseOrderListQuerySchema,
  updatePurchaseOrderStatusSchema,
  type CreatePurchaseOrderInput,
  type PurchaseOrderListQuery,
  type UpdatePurchaseOrderStatusInput,
} from './dto/purchase-order.schemas';
import { PurchaseOrdersService } from './purchase-orders.service';

@ApiTags('Purchase Orders')
@ApiBearerAuth()
@Can(AccessPolicy, 'managePurchases')
@UsePipes(new ApiStandardSchemaValidationPipe(HttpStatus.UNPROCESSABLE_ENTITY))
@Controller('purchase-orders')
export class PurchaseOrdersController {
  constructor(private readonly purchaseOrders: PurchaseOrdersService) {}

  @Get()
  @ApiOperation({ summary: 'List purchase orders with filters and pagination' })
  @ApiResponse({ status: 200, description: 'Paginated purchase order list' })
  list(
    @CurrentUser() actor: AuthUser,
    @Query({ schema: purchaseOrderListQuerySchema })
    query: PurchaseOrderListQuery,
  ) {
    return this.purchaseOrders.list(actor, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a purchase order by id' })
  @ApiResponse({ status: 200, description: 'Purchase order found' })
  @ApiResponse({ status: 404, description: 'Purchase order not found' })
  findOne(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.purchaseOrders.findOne(actor, id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a purchase order' })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['supplierId', 'branchId', 'expectedDate', 'items'],
      properties: {
        supplierId: { type: 'integer', minimum: 1 },
        branchId: { type: 'integer', minimum: 1 },
        expectedDate: { type: 'string', format: 'date-time' },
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
            required: ['productId', 'quantity', 'unitCost'],
            properties: {
              productId: { type: 'integer', minimum: 1 },
              quantity: { type: 'integer', minimum: 1 },
              unitCost: { type: 'number', minimum: 0 },
            },
          },
        },
      },
    },
  })
  @ApiResponse({ status: 201, description: 'Purchase order created' })
  @ApiResponse({ status: 422, description: 'Invalid purchase order data' })
  create(
    @CurrentUser() actor: AuthUser,
    @Body({ schema: createPurchaseOrderSchema }) body: CreatePurchaseOrderInput,
  ) {
    return this.purchaseOrders.create(actor, body);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Send or cancel a purchase order' })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['status'],
      properties: {
        status: {
          type: 'string',
          enum: ['PENDING', 'SENT', 'RECEIVED', 'CANCELLED'],
        },
      },
    },
  })
  @ApiResponse({ status: 200, description: 'Purchase order status updated' })
  @ApiResponse({ status: 409, description: 'Invalid status transition' })
  updateStatus(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body({ schema: updatePurchaseOrderStatusSchema })
    body: UpdatePurchaseOrderStatusInput,
  ) {
    return this.purchaseOrders.updateStatus(actor, id, body);
  }

  @Post(':id/receive')
  @HttpCode(200)
  @ApiOperation({ summary: 'Receive a sent purchase order once' })
  @ApiResponse({ status: 200, description: 'Purchase order received' })
  @ApiResponse({ status: 409, description: 'Order cannot be received' })
  receive(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.purchaseOrders.receive(actor, id);
  }
}
