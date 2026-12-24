import {
  Body,
  Controller,
  Delete,
  Get,
  ForbiddenException,
  Param,
  ParseUUIDPipe,
  Put,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import type { AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';

import { CartService } from './cart.service.js';
import { CartItemDto } from './dto/cart-item.dto.js';
import { SyncCartDto } from './dto/sync-cart.dto.js';

@Controller('cart')
@UseGuards(JwtAuthGuard)
export class CartController {
  constructor(private readonly cartService: CartService) {}

  private assertCustomer(request: AuthenticatedRequest): void {
    if (request.user.role !== 'CUSTOMER') {
      throw new ForbiddenException('Only customer accounts can use the shopping cart.');
    }
  }

  @Get()
  getCart(@Req() request: AuthenticatedRequest) {
    this.assertCustomer(request);
    return this.cartService.getCart(request.user.id);
  }

  @Post('items')
  addItem(
    @Req() request: AuthenticatedRequest,
    @Body() dto: CartItemDto,
  ) {
    this.assertCustomer(request);
    return this.cartService.addItem(request.user.id, dto);
  }

  @Put('items')
  setItem(
    @Req() request: AuthenticatedRequest,
    @Body() dto: CartItemDto,
  ) {
    this.assertCustomer(request);
    return this.cartService.setItem(request.user.id, dto);
  }

  @Delete('items/:variantId')
  removeItem(
    @Req() request: AuthenticatedRequest,
    @Param('variantId', new ParseUUIDPipe()) variantId: string,
  ) {
    this.assertCustomer(request);
    return this.cartService.removeItem(request.user.id, variantId);
  }

  @Post('sync')
  syncCart(
    @Req() request: AuthenticatedRequest,
    @Body() dto: SyncCartDto,
  ) {
    this.assertCustomer(request);
    return this.cartService.syncCart(request.user.id, dto.items);
  }

  @Delete()
  clearCart(@Req() request: AuthenticatedRequest) {
    this.assertCustomer(request);
    return this.cartService.clearCart(request.user.id);
  }
}
