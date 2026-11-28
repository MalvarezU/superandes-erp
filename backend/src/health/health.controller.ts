import { Controller, Get } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';
import { HealthService } from './health.service';

@Controller('health')
@ApiResponse({ status: 503, description: 'Database connection is unavailable' })
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Check service and database health' })
  @ApiResponse({
    status: 200,
    description: 'Service and database are available',
  })
  check() {
    return this.health.check();
  }
}
