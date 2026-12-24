import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuthModule } from '../auth/auth.module.js';
import { CloudinaryModule } from '../cloudinary/cloudinary.module.js';
import { UserAccount } from '../database/entities/user-account.entity.js';
import { UserProfile } from '../database/entities/user-profile.entity.js';

import { BrandsController } from './brands/brands.controller.js';
import { BrandsService } from './brands/brands.service.js';
import { CategoriesController } from './categories/categories.controller.js';
import { CategoriesService } from './categories/categories.service.js';

import { ProductReviewsController } from './reviews/product-reviews.controller.js';
import { ProductReviewsService } from './reviews/product-reviews.service.js';

import { ProductsController } from './products/products.controller.js';
import { ProductImagesController } from './products/product-images.controller.js';
import { ProductsService } from './products/products.service.js';
import { ProductImagesService } from './products/product-images.service.js';

import { Brand } from './entities/brand.entity.js';
import { Category } from './entities/category.entity.js';
import { ProductImage } from './entities/product-image.entity.js';
import { InventoryTransaction } from './entities/inventory-transaction.entity.js';
import { InventoryAlert } from './entities/inventory-alert.entity.js';
import { ProductOptionValue } from './entities/product-option-value.entity.js';
import { ProductOption } from './entities/product-option.entity.js';
import { ProductReview } from './entities/product-review.entity.js';
import { ProductSpecification } from './entities/product-specification.entity.js';
import { ProductVariantOption } from './entities/product-variant-option.entity.js';
import { ProductVariant } from './entities/product-variant.entity.js';
import { Product } from './entities/product.entity.js';
import { InventoryAlertsService } from './products/inventory-alerts.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Category,
      Brand,
      Product,
      ProductImage,
      InventoryTransaction,
      InventoryAlert,
      ProductVariant,
      ProductOption,
      ProductOptionValue,
      ProductVariantOption,
      ProductSpecification,
      UserAccount,
      UserProfile,
      ProductReview,
    ]),
    AuthModule,
    CloudinaryModule,
  ],
  controllers: [
    CategoriesController,
    BrandsController,
    ProductsController,
    ProductImagesController,
    ProductReviewsController,
  ],
  providers: [
    CategoriesService,
    BrandsService,
    ProductsService,
    ProductImagesService,
    ProductReviewsService,
    InventoryAlertsService,
  ],
  exports: [TypeOrmModule, InventoryAlertsService],
})
export class CatalogModule {}
