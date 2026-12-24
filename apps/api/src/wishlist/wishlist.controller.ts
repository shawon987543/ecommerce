import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { AddWishlistItemDto } from './dto/add-wishlist-item.dto.js';
import { WishlistService } from './wishlist.service.js';

type AuthenticatedRequest = Request & {
  user: {
    id: string;
    role: string;
  };
};

@Controller('wishlist')
@UseGuards(JwtAuthGuard)
export class WishlistController {
  constructor(private readonly wishlistService: WishlistService) {}

  private getCustomerId(request: AuthenticatedRequest): string {
    if (request.user.role !== 'CUSTOMER') {
      throw new ForbiddenException('Only customers can use wishlist.');
    }

    return request.user.id;
  }

  @Get()
  getWishlist(@Req() request: AuthenticatedRequest) {
    return this.wishlistService.getWishlist(this.getCustomerId(request));
  }

  @Post('items')
  addItem(
    @Req() request: AuthenticatedRequest,
    @Body() dto: AddWishlistItemDto,
  ) {
    return this.wishlistService.addItem(
      this.getCustomerId(request),
      dto.productId,
    );
  }

  @Delete('items/:productId')
  removeItem(
    @Req() request: AuthenticatedRequest,
    @Param('productId', new ParseUUIDPipe()) productId: string,
  ) {
    return this.wishlistService.removeItem(
      this.getCustomerId(request),
      productId,
    );
  }
}
