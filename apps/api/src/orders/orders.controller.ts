import {
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@packages/shared';

import { Roles } from '../auth/decorators/roles.decorator.js';
import type { AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';

import { CreateOrderDto } from './dto/create-order.dto.js';
import { CreateReturnRequestDto } from './dto/create-return-request.dto.js';
import { InspectReturnDto } from './dto/inspect-return.dto.js';
import { OrdersService } from './orders.service.js';

@Controller('orders')
@UseGuards(JwtAuthGuard)
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post()
  createOrder(
    @Req() request: AuthenticatedRequest,
    @Body() dto: CreateOrderDto,
  ) {
    return this.ordersService.createOrder(request.user, dto);
  }

  // Customer: view own orders.
  @Get('mine')
  @UseGuards(RolesGuard)
  @Roles(UserRole.CUSTOMER)
  getMyOrders(
    @Req() request: AuthenticatedRequest,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
  ) {
    return this.ordersService.getMyOrders(request.user, page, limit);
  }

  // Admin: view all orders.
  @Get('admin/all')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  getAdminOrders(
    @Req() request: AuthenticatedRequest,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
  ) {
    return this.ordersService.getAdminOrders(request.user, page, limit);
  }

  // Customer: view own return requests.
  @Get('returns/mine')
  @UseGuards(RolesGuard)
  @Roles(UserRole.CUSTOMER)
  getMyReturnRequests(
    @Req() request: AuthenticatedRequest,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
  ) {
    return this.ordersService.getMyReturnRequests(request.user, page, limit);
  }

  // Admin: view all return requests.
  @Get('returns/admin/all')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  getAdminReturnRequests(
    @Req() request: AuthenticatedRequest,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
  ) {
    return this.ordersService.getAdminReturnRequests(request.user, page, limit);
  }

  @Patch(':id/cancel')
  cancelOrder(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.ordersService.cancelOrder(id, request.user);
  }

  @Patch(':id/process')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  processOrder(@Param('id', ParseUUIDPipe) id: string) {
    return this.ordersService.processOrder(id);
  }

  // Admin: mark a processing order as shipped.
  @Patch(':id/ship')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  shipOrder(@Param('id', ParseUUIDPipe) id: string) {
    return this.ordersService.shipOrder(id);
  }

  // Admin: mark a shipped order as delivered.
  @Patch(':id/deliver')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  deliverOrder(@Param('id', ParseUUIDPipe) id: string) {
    return this.ordersService.deliverOrder(id);
  }

  // Customer: submit a return request.
  @Post('returns')
  createReturnRequest(
    @Req() request: AuthenticatedRequest,
    @Body() dto: CreateReturnRequestDto,
  ) {
    return this.ordersService.createReturnRequest(request.user, dto);
  }

  // Admin: approve a requested return.
  @Patch('returns/:id/approve')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  approveReturnRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.ordersService.approveReturnRequest(id, request.user);
  }

  // Admin: reject a requested return.
  @Patch('returns/:id/reject')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  rejectReturnRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.ordersService.rejectReturnRequest(id, request.user);
  }

  // Admin: inspect returned products and determine restockable quantity.
  @Patch('returns/:id/inspect')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  inspectReturnRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: InspectReturnDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.ordersService.inspectReturnRequest(id, dto, request.user);
  }

  // Admin: add inspected, sellable quantity back to inventory.
  @Patch('returns/:id/restock')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  restockReturnRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.ordersService.restockReturnRequest(id, request.user);
  }
}
