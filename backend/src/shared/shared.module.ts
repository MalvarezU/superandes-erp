import { Module } from '@nestjs/common';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { HttpErrorFilter } from './http-error.filter';
import { PrismaService } from './prisma.service';
import { AppValidationPipe } from './validation.pipe';

@Module({
  providers: [
    PrismaService,
    { provide: APP_FILTER, useClass: HttpErrorFilter },
    { provide: APP_PIPE, useClass: AppValidationPipe },
  ],
  exports: [PrismaService],
})
export class SharedModule {}
