import { Module } from '@nestjs/common';
import { SharedModule } from '../../shared/shared.module';
import { BranchesController } from './branches.controller';
import { BranchesService } from './branches.service';

@Module({
  imports: [SharedModule],
  controllers: [BranchesController],
  providers: [BranchesService],
})
export class BranchesModule {}
