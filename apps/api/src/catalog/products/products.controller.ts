import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { UserRole } from '@packages/shared';

import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../auth/guards/roles.guard.js';
import { Roles } from '../../auth/decorators/roles.decorator.js';

import { CreateProductDto } from '../dto/create-product.dto.js';
import { ProductQueryDto } from '../dto/product-query.dto.js';
import { UpdateProductDto } from '../dto/update-product.dto.js';

import { ProductsService } from './products.service.js';
import { AdminProductQueryDto } from '../dto/admin-product-query.dto.js';
import { AdjustStockDto } from '../dto/adjust-stock.dto.js';
import { ReserveStockDto } from '../dto/reserve-stock.dto.js';
import { ReplenishStockDto } from '../dto/replenish-stock.dto.js';
import { UpdateLowStockThresholdDto } from '../dto/update-low-stock-threshold.dto.js';
import type { AuthenticatedRequest } from '../../auth/guards/jwt-auth.guard.js';

@ApiTags('Products')
@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a product (Admin)' })
  @ApiResponse({ status: 201, description: 'Product created.' })
  create(@Body() dto: CreateProductDto) {
    return this.productsService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Get published products' })
  @ApiResponse({ status: 200, description: 'Paginated product list.' })
  findAll(@Query() query: ProductQueryDto) {
    return this.productsService.findAll(query);
  }

  // Keep admin routes before the dynamic :slug route.
  @Get('admin/all')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get all products (Admin)' })
  findAllForAdmin(@Query() query: AdminProductQueryDto) {
    return this.productsService.findAllForAdmin(query);
  }

  @Get('admin/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get a product by ID (Admin)' })
  findOneForAdmin(@Param('id', ParseUUIDPipe) id: string) {
    return this.productsService.findOneForAdmin(id);
  }

  @Get('inventory/transactions')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get inventory adjustment history (Admin)' })
  findInventoryTransactions(
    @Query('variantId') variantId?: string,
    @Query('limit') limit?: string,
  ) {
    return this.productsService.findInventoryTransactions(variantId, limit);
  }

  @Get('inventory/alerts/summary')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get inventory alert summary (Admin)' })
  getInventoryAlertSummary() {
    return this.productsService.getInventoryAlertSummary();
  }

  @Get('inventory/alerts')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get active inventory alerts (Admin)' })
  findInventoryAlerts(@Query('limit') limit?: string) {
    return this.productsService.findInventoryAlerts(limit);
  }

  @Patch('inventory/alerts/:id/read')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Mark inventory alert as read (Admin)' })
  markInventoryAlertAsRead(@Param('id', ParseUUIDPipe) id: string) {
    return this.productsService.markInventoryAlertAsRead(id);
  }

  @Get(':slug/related')
  @ApiOperation({ summary: 'Get related published products by category' })
  @ApiResponse({ status: 200, description: 'Related products.' })
  findRelated(@Param('slug') slug: string, @Query('limit') limit?: string) {
    return this.productsService.findRelated(slug, limit);
  }

  @Get(':slug')
  @ApiOperation({ summary: 'Get a published product by slug' })
  findOne(@Param('slug') slug: string) {
    return this.productsService.findOne(slug);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update a product (Admin)' })
  @ApiResponse({ status: 200, description: 'Product updated.' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductDto,
  ) {
    return this.productsService.update(id, dto);
  }

  @Post('variants/:variantId/reservations')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Reserve variant stock (Admin)' })
  reserveStock(
    @Param('variantId', ParseUUIDPipe) variantId: string,
    @Body() dto: ReserveStockDto,
  ) {
    return this.productsService.reserveStock(variantId, dto.quantity);
  }

  @Post('variants/:variantId/stock-replenishments')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Replenish variant stock (Admin)' })
  @ApiResponse({ status: 201, description: 'Stock replenished.' })
  replenishStock(
    @Param('variantId', ParseUUIDPipe) variantId: string,
    @Body() dto: ReplenishStockDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.productsService.replenishStock(
      variantId,
      dto.quantity,
      dto.reason,
      request.user.id,
    );
  }

  @Patch('variants/:variantId/low-stock-threshold')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update variant low-stock threshold (Admin)' })
  @ApiResponse({ status: 200, description: 'Low-stock threshold updated.' })
  updateLowStockThreshold(
    @Param('variantId', ParseUUIDPipe) variantId: string,
    @Body() dto: UpdateLowStockThresholdDto,
  ) {
    return this.productsService.updateLowStockThreshold(
      variantId,
      dto.threshold,
    );
  }

  @Post('variants/:variantId/reservations/release')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Release reserved variant stock (Admin)' })
  releaseReservedStock(
    @Param('variantId', ParseUUIDPipe) variantId: string,
    @Body() dto: ReserveStockDto,
  ) {
    return this.productsService.releaseReservedStock(variantId, dto.quantity);
  }

  @Post('variants/:variantId/stock-adjustments')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Adjust variant stock (Admin)' })
  adjustStock(
    @Param('variantId', ParseUUIDPipe) variantId: string,
    @Body() dto: AdjustStockDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.productsService.adjustStock(
      variantId,
      dto.change,
      dto.reason,
      request.user.id,
    );
  }

  @Patch(':id/restore')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Restore an archived product (Admin)' })
  @ApiResponse({ status: 200, description: 'Product restored as draft.' })
  restore(@Param('id', ParseUUIDPipe) id: string) {
    return this.productsService.restore(id);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Archive a product (Admin)' })
  @ApiResponse({ status: 200, description: 'Product archived.' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.productsService.remove(id);
  }
}
