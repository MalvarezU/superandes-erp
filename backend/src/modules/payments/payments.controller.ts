import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UsePipes,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ApiStandardSchemaValidationPipe } from '../../shared/standard-schema.pipe';
import { AccessPolicy } from '../auth/access.policy';
import type { AuthUser } from '../auth/auth.types';
import { PaymentsService } from './payments.service';

@ApiTags('Payments')
@ApiBearerAuth()
@Can(AccessPolicy, 'managePayments')
@UsePipes(new ApiStandardSchemaValidationPipe(HttpStatus.UNPROCESSABLE_ENTITY))
@Controller('sales')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Post(':id/payments/order')
  @ApiOperation({ summary: 'Create a PayPal order for a pending sale' })
  @ApiResponse({ status: 201, description: 'Order created' })
  createOrder(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.payments.createOrder(actor, id);
  }

  @Post(':id/payments/capture')
  @HttpCode(200)
  @ApiOperation({ summary: 'Capture a PayPal order for a pending sale' })
  @ApiResponse({ status: 200, description: 'Payment captured' })
  capture(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    ) {
    return this.payments.capture(actor, id);
  }

  @Post(':id/payments/cash')
  @HttpCode(200)
  @ApiOperation({ summary: 'Settle a pending sale in cash' })
  @ApiResponse({ status: 200, description: 'Sale paid in cash' })
  cash(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    ) {
    return this.payments.cash(actor, id);
  }

  @Patch(':id/cancel')
  @ApiOperation({ summary: 'Cancel a pending sale and restore stock' })
  @ApiResponse({ status: 200, description: 'Sale cancelled' })
  cancel(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    ) {
    return this.payments.cancel(actor, id);
  }

  @Get(':id/payment')
  @ApiOperation({ summary: 'Get payment status for a sale' })
  @ApiResponse({ status: 200, description: 'Payment status' })
  getPayment(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.payments.getPayment(actor, id);
  }
}
