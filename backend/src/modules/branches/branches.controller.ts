import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Put,
} from '@nestjs/common';
import { Can } from '@nestjs/authorization';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { AccessPolicy } from '../auth/access.policy';
import { BranchesService } from './branches.service';
import { CreateBranchDto } from './dto/create-branch.dto';
import { UpdateBranchDto } from './dto/update-branch.dto';

@ApiTags('Branches')
@ApiBearerAuth()
@Can(AccessPolicy, 'manage')
@Controller('branches')
export class BranchesController {
  constructor(private readonly branches: BranchesService) {}

  @Get()
  @Can.Anyone()
  @ApiOperation({ summary: 'List active branches' })
  @ApiResponse({ status: 200, description: 'Active branches' })
  list() {
    return this.branches.list();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a branch by id' })
  @ApiResponse({ status: 200, description: 'Branch found' })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.branches.findOne(id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a branch' })
  @ApiBody({ type: CreateBranchDto })
  @ApiResponse({ status: 201, description: 'Branch created' })
  create(@Body() body: CreateBranchDto) {
    return this.branches.create(body);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update a branch' })
  @ApiBody({ type: UpdateBranchDto })
  @ApiResponse({ status: 200, description: 'Branch updated' })
  update(@Param('id', ParseIntPipe) id: number, @Body() body: UpdateBranchDto) {
    return this.branches.update(id, body);
  }

  @Delete(':id')
  @HttpCode(200)
  @ApiOperation({ summary: 'Deactivate a branch' })
  @ApiResponse({ status: 200, description: 'Branch deactivated' })
  deactivate(@Param('id', ParseIntPipe) id: number) {
    return this.branches.deactivate(id);
  }
}
