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
import { AuditService } from './audit.service';
import { auditLogQuerySchema, type AuditLogQuery } from './dto/audit.schemas';

@ApiTags('Audit')
@ApiBearerAuth()
@Can(AccessPolicy, 'readAuditLog')
@UsePipes(new ApiStandardSchemaValidationPipe(HttpStatus.UNPROCESSABLE_ENTITY))
@Controller('audit-log')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  @ApiOperation({ summary: 'List audit log entries with filters' })
  @ApiResponse({ status: 200, description: 'Paginated audit log' })
  list(
    @CurrentUser() actor: AuthUser,
    @Query({ schema: auditLogQuerySchema }) query: AuditLogQuery,
  ) {
    return this.audit.list(query);
  }
}
