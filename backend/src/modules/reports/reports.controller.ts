import { Controller, Get, Header, Query, UsePipes } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { HttpStatus } from '@nestjs/common';
import { ApiStandardSchemaValidationPipe } from '../../shared/standard-schema.pipe';
import { AccessPolicy } from '../auth/access.policy';
import type { AuthUser } from '../auth/auth.types';
import { ReportsService } from './reports.service';
import {
  criticalInventoryReportQuerySchema,
  reportsOverviewQuerySchema,
  salesReportQuerySchema,
  type CriticalInventoryReportQuery,
  type ReportsOverviewQuery,
  type SalesReportQuery,
} from './dto/reports.schemas';

@ApiTags('Reports')
@ApiBearerAuth()
@UsePipes(new ApiStandardSchemaValidationPipe(HttpStatus.UNPROCESSABLE_ENTITY))
@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('overview')
  @Can(AccessPolicy, 'readReportsOverview')
  @ApiOperation({ summary: 'Get overview charts and reports' })
  @ApiResponse({ status: 200, description: 'Overview report' })
  overview(
    @CurrentUser() actor: AuthUser,
    @Query({ schema: reportsOverviewQuerySchema }) query: ReportsOverviewQuery,
  ) {
    return this.reports.overview(actor, query);
  }

  @Get('critical-inventory.csv')
  @Can(AccessPolicy, 'readCriticalInventoryReport')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header(
    'Content-Disposition',
    'attachment; filename="critical-inventory.csv"',
  )
  @ApiOperation({ summary: 'Export critical inventory as CSV' })
  @ApiResponse({ status: 200, description: 'CSV file' })
  criticalInventory(
    @CurrentUser() actor: AuthUser,
    @Query({ schema: criticalInventoryReportQuerySchema })
    query: CriticalInventoryReportQuery,
  ) {
    return this.reports.criticalInventoryCsv(actor, query);
  }

  @Get('sales.csv')
  @Can(AccessPolicy, 'readSalesReport')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="sales.csv"')
  @ApiOperation({ summary: 'Export sales as CSV' })
  @ApiResponse({ status: 200, description: 'CSV file' })
  sales(
    @CurrentUser() actor: AuthUser,
    @Query({ schema: salesReportQuerySchema }) query: SalesReportQuery,
  ) {
    return this.reports.salesCsv(actor, query);
  }
}
