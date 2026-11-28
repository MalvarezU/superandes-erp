import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../shared/prisma.service';

@Injectable()
export class HealthService {
  constructor(private readonly prisma: PrismaService) {}

  async check(): Promise<{ status: 'ok'; database: 'connected' }> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { status: 'ok', database: 'connected' };
    } catch {
      throw new ServiceUnavailableException(
        'Database connection is unavailable',
      );
    }
  }
}
