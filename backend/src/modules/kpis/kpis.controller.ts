import { Controller, Get, Query, UsePipes } from '@nestjs/common';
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
import { KpiService } from './kpi.service';
import {
  kpiQuerySchema,
  kpiSeriesQuerySchema,
  type KpiQuery,
  type KpiSeriesQuery,
} from './dto/kpi.schemas';

@ApiTags('KPIs')
@ApiBearerAuth()
@Can(AccessPolicy, 'readKpi')
@UsePipes(new ApiStandardSchemaValidationPipe(HttpStatus.UNPROCESSABLE_ENTITY))
@Controller('kpis')
export class KpisController {
  constructor(private readonly kpis: KpiService) {}

  @Get()
  @ApiOperation({ summary: 'Calculate the 8 KPIs with filters' })
  @ApiResponse({ status: 200, description: 'KPI list' })
  list(
    @CurrentUser() actor: AuthUser,
    @Query({ schema: kpiQuerySchema }) query: KpiQuery,
  ) {
    return this.kpis.overview(actor, query);
  }

  @Get('series')
  @ApiOperation({ summary: 'Time series for a KPI metric' })
  @ApiResponse({ status: 200, description: 'KPI series' })
  series(
    @CurrentUser() actor: AuthUser,
    @Query({ schema: kpiSeriesQuerySchema }) query: KpiSeriesQuery,
  ) {
    return this.kpis.series(actor, query);
  }
}
