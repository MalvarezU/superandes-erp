import {
  Body,
  Controller,
  Get,
  HttpStatus,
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
  criticalQuerySchema,
  inventoryAdjustmentSchema,
  movementsQuerySchema,
  stockQuerySchema,
  type CriticalQuery,
  type InventoryAdjustmentInput,
  type MovementsQuery,
  type StockQuery,
} from './dto/inventory.schemas';
import { InventoryService } from './inventory.service';

@ApiTags('Inventory')
@ApiBearerAuth()
@Can(AccessPolicy, 'readInventory')
@UsePipes(new ApiStandardSchemaValidationPipe(HttpStatus.UNPROCESSABLE_ENTITY))
@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get()
  @ApiOperation({
    summary: 'List stock with branch, category and status filters',
  })
  @ApiResponse({ status: 200, description: 'Paginated stock list' })
  stock(
    @CurrentUser() actor: AuthUser,
    @Query({ schema: stockQuerySchema }) query: StockQuery,
  ) {
    return this.inventory.stock(actor, query);
  }

  @Get('critical')
  @ApiOperation({ summary: 'List stock-out and low-stock inventory' })
  @ApiResponse({ status: 200, description: 'Critical inventory list' })
  critical(
    @CurrentUser() actor: AuthUser,
    @Query({ schema: criticalQuerySchema }) query: CriticalQuery,
  ) {
    return this.inventory.critical(actor, query);
  }

  @Get('movements')
  @Can(AccessPolicy, 'readInventoryHistory')
  @ApiOperation({ summary: 'List inventory movements' })
  @ApiResponse({ status: 200, description: 'Paginated movement list' })
  movements(
    @CurrentUser() actor: AuthUser,
    @Query({ schema: movementsQuerySchema }) query: MovementsQuery,
  ) {
    return this.inventory.movements(actor, query);
  }

  @Post('adjustments')
  @Can(AccessPolicy, 'adjustInventory')
  @ApiOperation({ summary: 'Apply a transactional inventory adjustment' })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['productId', 'branchId', 'delta', 'reason'],
      properties: {
        productId: { type: 'integer', minimum: 1 },
        branchId: { type: 'integer', minimum: 1 },
        delta: { type: 'integer', not: { enum: [0] } },
        reason: { type: 'string', minLength: 10, maxLength: 180 },
      },
    },
  })
  @ApiResponse({ status: 201, description: 'Inventory adjusted' })
  @ApiResponse({ status: 422, description: 'Invalid adjustment or stock' })
  adjust(
    @CurrentUser() actor: AuthUser,
    @Body({ schema: inventoryAdjustmentSchema }) body: InventoryAdjustmentInput,
  ) {
    return this.inventory.adjust(actor, body);
  }
}
