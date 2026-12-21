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

import { Roles } from '../../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard.js';
import type { AuthenticatedRequest } from '../../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../auth/guards/roles.guard.js';

import { ProductReviewsService } from './product-reviews.service.js';
import { CreateProductReviewDto } from './dto/create-product-review.dto.js';
import { UpdateProductReviewDto } from './dto/update-product-review.dto.js';
import { ProductReviewQueryDto } from './dto/product-review-query.dto.js';
import { AdminProductReviewQueryDto } from './dto/admin-product-review-query.dto.js';
import { UpdateProductReviewStatusDto } from './dto/update-product-review-status.dto.js';

@ApiTags('Product Reviews')
@Controller()
export class ProductReviewsController {
  constructor(private readonly productReviewsService: ProductReviewsService) {}

  // Public: approved reviews and rating summary.
  @Get('products/:productId/reviews')
  @ApiOperation({ summary: 'Get approved reviews for a product' })
  @ApiResponse({
    status: 200,
    description: 'Approved reviews and rating summary.',
  })
  findPublicReviews(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Query() query: ProductReviewQueryDto,
  ) {
    return this.productReviewsService.findPublicReviews(productId, query);
  }

  // Customer: get own review for a product.
  @Get('products/:productId/reviews/me')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.CUSTOMER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get own product review (Customer)' })
  @ApiResponse({
    status: 200,
    description: 'Returns the customer review or null.',
  })
  findOwnReview(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.productReviewsService.findOwnReview(productId, request.user.id);
  }

  // Customer: submit a review.
  @Post('products/:productId/reviews')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.CUSTOMER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Submit a product review (Customer)' })
  @ApiResponse({
    status: 201,
    description: 'Review submitted for moderation.',
  })
  create(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Req() request: AuthenticatedRequest,
    @Body() dto: CreateProductReviewDto,
  ) {
    return this.productReviewsService.create(productId, request.user.id, dto);
  }

  // Customer: edit own review.
  @Patch('reviews/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.CUSTOMER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update own product review (Customer)' })
  @ApiResponse({
    status: 200,
    description: 'Review updated and submitted for moderation.',
  })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
    @Body() dto: UpdateProductReviewDto,
  ) {
    return this.productReviewsService.update(id, request.user.id, dto);
  }

  // Customer: delete own review.
  @Delete('reviews/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.CUSTOMER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete own product review (Customer)' })
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.productReviewsService.remove(id, request.user.id);
  }

  // Admin: list reviews.
  @Get('reviews/admin')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List product reviews (Admin)' })
  findAllForAdmin(@Query() query: AdminProductReviewQueryDto) {
    return this.productReviewsService.findAllForAdmin(query);
  }

  // Admin: approve or reject a review.
  @Patch('reviews/admin/:id/status')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Moderate a product review (Admin)' })
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductReviewStatusDto,
  ) {
    return this.productReviewsService.updateStatus(id, dto.status);
  }

  // Admin: delete any review.
  @Delete('reviews/admin/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete a product review (Admin)' })
  removeForAdmin(@Param('id', ParseUUIDPipe) id: string) {
    return this.productReviewsService.removeForAdmin(id);
  }
}
