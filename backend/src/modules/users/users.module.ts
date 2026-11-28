import { Module } from '@nestjs/common';
import { SharedModule } from '../../shared/shared.module';
import { AccessPolicy } from '../auth/access.policy';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  imports: [SharedModule],
  controllers: [UsersController],
  providers: [AccessPolicy, UsersService],
  exports: [UsersService],
})
export class UsersModule {}
