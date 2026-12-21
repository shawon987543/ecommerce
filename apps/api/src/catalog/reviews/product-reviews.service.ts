import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';

import { UserProfile } from '../../database/entities/user-profile.entity.js';
import { Product, ProductStatus } from '../entities/product.entity.js';
import {
  ProductReview,
  ProductReviewStatus,
} from '../entities/product-review.entity.js';

import { CreateProductReviewDto } from './dto/create-product-review.dto.js';
import { UpdateProductReviewDto } from './dto/update-product-review.dto.js';
import { ProductReviewQueryDto } from './dto/product-review-query.dto.js';
import { AdminProductReviewQueryDto } from './dto/admin-product-review-query.dto.js';

type PublicReviewRow = {
  id: string;
  rating: string | number;
  title: string;
  comment: string;
  createdAt: Date | string;
  reviewerName: string | null;
};

type AdminReviewRow = PublicReviewRow & {
  productId: string;
  productName: string;
  userId: string;
  status: ProductReviewStatus;
  updatedAt: Date | string;
};

@Injectable()
export class ProductReviewsService {
  constructor(
    @InjectRepository(ProductReview)
    private readonly reviewRepository: Repository<ProductReview>,

    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
  ) {}

  private async ensurePublishedProduct(productId: string): Promise<void> {
    const product = await this.productRepository.findOne({
      where: {
        id: productId,
        status: ProductStatus.PUBLISHED,
      },
      select: {
        id: true,
      },
    });

    if (!product) {
      throw new NotFoundException('Published product not found.');
    }
  }

  async findOwnReview(productId: string, userId: string) {
    await this.ensurePublishedProduct(productId);

    const review = await this.reviewRepository.findOne({
      where: {
        productId,
        userId,
      },
      select: {
        id: true,
        productId: true,
        userId: true,
        rating: true,
        title: true,
        comment: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return review
      ? {
          ...review,
          rating: Number(review.rating),
        }
      : null;
  }

  async findPublicReviews(productId: string, query: ProductReviewQueryDto) {
    await this.ensurePublishedProduct(productId);

    const page = query.page ?? 1;
    const limit = query.limit ?? 10;

    const summary = await this.reviewRepository
      .createQueryBuilder('review')
      .select('COUNT(review.id)', 'reviewCount')
      .addSelect('COALESCE(AVG(review.rating), 0)', 'averageRating')
      .where('review.productId = :productId', { productId })
      .andWhere('review.status = :status', {
        status: ProductReviewStatus.APPROVED,
      })
      .getRawOne<{
        reviewCount: string;
        averageRating: string;
      }>();

    const reviewQuery = this.reviewRepository
      .createQueryBuilder('review')
      .leftJoin(UserProfile, 'profile', 'profile."userId" = review."userId"')
      .select('review.id', 'id')
      .addSelect('review.rating', 'rating')
      .addSelect('review.title', 'title')
      .addSelect('review.comment', 'comment')
      .addSelect('review.createdAt', 'createdAt')
      .addSelect('review.userId', 'userId')
      .addSelect(
        `TRIM(CONCAT(COALESCE(profile."firstName", ''), ' ', COALESCE(profile."lastName", '')))`,
        'reviewerName',
      )
      .where('review.productId = :productId', { productId })
      .andWhere('review.status = :status', {
        status: ProductReviewStatus.APPROVED,
      });

    const [reviews, total] = await Promise.all([
      reviewQuery
        .clone()
        .orderBy('review.createdAt', 'DESC')
        .skip((page - 1) * limit)
        .take(limit)
        .getRawMany<PublicReviewRow>(),
      reviewQuery.getCount(),
    ]);

    return {
      summary: {
        averageRating: Number(summary?.averageRating ?? 0),
        reviewCount: Number(summary?.reviewCount ?? 0),
      },
      data: reviews.map((review) => ({
        id: review.id,
        rating: Number(review.rating),
        title: review.title,
        comment: review.comment,
        createdAt: review.createdAt,
        reviewerName: review.reviewerName?.trim() || 'Customer',
      })),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async create(productId: string, userId: string, dto: CreateProductReviewDto) {
    await this.ensurePublishedProduct(productId);

    const existing = await this.reviewRepository.findOne({
      where: { productId, userId },
    });

    if (existing) {
      throw new ConflictException(
        'You have already reviewed this product. Update your existing review instead.',
      );
    }

    const review = this.reviewRepository.create({
      productId,
      userId,
      rating: dto.rating,
      title: dto.title.trim(),
      comment: dto.comment.trim(),
      status: ProductReviewStatus.PENDING,
    });

    try {
      const saved = await this.reviewRepository.save(review);

      return {
        message: 'Review submitted and waiting for moderation.',
        data: saved,
      };
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error as QueryFailedError & { driverError?: { code?: string } })
          .driverError?.code === '23505'
      ) {
        throw new ConflictException('You have already reviewed this product.');
      }

      throw error;
    }
  }

  async update(reviewId: string, userId: string, dto: UpdateProductReviewDto) {
    const review = await this.reviewRepository.findOne({
      where: {
        id: reviewId,
        userId,
      },
    });

    if (!review) {
      throw new NotFoundException('Review not found.');
    }

    if (
      dto.rating === undefined &&
      dto.title === undefined &&
      dto.comment === undefined
    ) {
      throw new BadRequestException('Provide at least one field to update.');
    }

    if (dto.rating !== undefined) {
      review.rating = dto.rating;
    }

    if (dto.title !== undefined) {
      review.title = dto.title.trim();
    }

    if (dto.comment !== undefined) {
      review.comment = dto.comment.trim();
    }

    // Edited reviews must be moderated again.
    review.status = ProductReviewStatus.PENDING;

    const saved = await this.reviewRepository.save(review);

    return {
      message: 'Review updated and submitted for moderation.',
      data: saved,
    };
  }

  async remove(reviewId: string, userId: string) {
    const review = await this.reviewRepository.findOne({
      where: {
        id: reviewId,
        userId,
      },
    });

    if (!review) {
      throw new NotFoundException('Review not found.');
    }

    await this.reviewRepository.remove(review);

    return { message: 'Review deleted successfully.' };
  }

  async findAllForAdmin(query: AdminProductReviewQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const queryBuilder = this.reviewRepository
      .createQueryBuilder('review')
      .leftJoin(UserProfile, 'profile', 'profile."userId" = review."userId"')
      .leftJoin('review.product', 'product')
      .select('review.id', 'id')
      .addSelect('review.productId', 'productId')
      .addSelect('product.name', 'productName')
      .addSelect('review.userId', 'userId')
      .addSelect('review.rating', 'rating')
      .addSelect('review.title', 'title')
      .addSelect('review.comment', 'comment')
      .addSelect('review.status', 'status')
      .addSelect('review.createdAt', 'createdAt')
      .addSelect('review.updatedAt', 'updatedAt')
      .addSelect(
        `TRIM(CONCAT(COALESCE(profile."firstName", ''), ' ', COALESCE(profile."lastName", '')))`,
        'reviewerName',
      );

    if (query.status) {
      queryBuilder.andWhere('review.status = :status', {
        status: query.status,
      });
    }

    const total = await queryBuilder.clone().getCount();

    const data = await queryBuilder
      .orderBy('review.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getRawMany<AdminReviewRow>();

    return {
      data: data.map((review) => ({
        ...review,
        rating: Number(review.rating),
        reviewerName: review.reviewerName?.trim() || 'Customer',
      })),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async updateStatus(reviewId: string, status: ProductReviewStatus) {
    const review = await this.reviewRepository.findOne({
      where: { id: reviewId },
    });

    if (!review) {
      throw new NotFoundException('Review not found.');
    }

    review.status = status;

    const saved = await this.reviewRepository.save(review);

    return {
      message: `Review ${status.toLowerCase()} successfully.`,
      data: saved,
    };
  }

  async removeForAdmin(reviewId: string) {
    const review = await this.reviewRepository.findOne({
      where: { id: reviewId },
    });

    if (!review) {
      throw new NotFoundException('Review not found.');
    }

    await this.reviewRepository.remove(review);

    return { message: 'Review deleted successfully.' };
  }
}
