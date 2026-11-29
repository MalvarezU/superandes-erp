import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  UsePipes,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ApiStandardSchemaValidationPipe } from '../../shared/standard-schema.pipe';
import { AccessPolicy } from '../auth/access.policy';
import type { AuthUser } from '../auth/auth.types';
import {
  createProductSchema,
  productListQuerySchema,
  updateProductSchema,
  type CreateProductInput,
  type ProductListQuery,
  type UpdateProductInput,
} from './dto/product.schemas';
import { ProductsService } from './products.service';

const productBodySchema = {
  type: 'object',
  required: ['sku', 'name', 'categoryId', 'salePrice', 'cost', 'minStock'],
  properties: {
    sku: { type: 'string', minLength: 1, maxLength: 60 },
    name: { type: 'string', minLength: 2, maxLength: 180 },
    categoryId: { type: 'integer', minimum: 1 },
    salePrice: { type: 'number', minimum: 0 },
    cost: { type: 'number', minimum: 0 },
    minStock: { type: 'integer', minimum: 0 },
  },
};

@ApiTags('Products')
@ApiBearerAuth()
@Can(AccessPolicy, 'manage')
@UsePipes(new ApiStandardSchemaValidationPipe(HttpStatus.UNPROCESSABLE_ENTITY))
@Controller('products')
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @Get()
  @Can.Anyone()
  @ApiOperation({ summary: 'List products with filters and pagination' })
  @ApiResponse({ status: 200, description: 'Paginated product list' })
  list(@Query({ schema: productListQuerySchema }) query: ProductListQuery) {
    return this.products.list(query);
  }

  @Get(':id')
  @Can.Anyone()
  @ApiOperation({ summary: 'Get a product by id' })
  @ApiResponse({ status: 200, description: 'Product found' })
  @ApiResponse({ status: 404, description: 'Product not found' })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.products.findOne(id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a product' })
  @ApiBody({ schema: productBodySchema })
  @ApiResponse({ status: 201, description: 'Product created' })
  @ApiResponse({ status: 409, description: 'SKU already exists' })
  @ApiResponse({ status: 422, description: 'Invalid product data' })
  create(@Body({ schema: createProductSchema }) body: CreateProductInput) {
    return this.products.create(body);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update a product' })
  @ApiBody({ schema: productBodySchema })
  @ApiResponse({ status: 200, description: 'Product updated' })
  @ApiResponse({ status: 409, description: 'SKU already exists' })
  @ApiResponse({ status: 422, description: 'Invalid product data' })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body({ schema: updateProductSchema }) body: UpdateProductInput,
  ) {
    return this.products.update(id, body);
  }

  @Delete(':id')
  @HttpCode(200)
  @ApiOperation({ summary: 'Soft-delete a product without history' })
  @ApiResponse({ status: 200, description: 'Product deactivated' })
  @ApiResponse({ status: 409, description: 'Product has historical records' })
  delete(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.products.delete(id, actor.id);
  }

  @Patch(':id/deactivate')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Deactivate a product, including products with history',
  })
  @ApiResponse({ status: 200, description: 'Product deactivated' })
  deactivate(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.products.deactivate(id, actor.id);
  }
}
