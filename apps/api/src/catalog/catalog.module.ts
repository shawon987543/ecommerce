import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuthModule } from '../auth/auth.module.js';
import { UserAccount } from '../database/entities/user-account.entity.js';

import { BrandsController } from './brands/brands.controller.js';
import { BrandsService } from './brands/brands.service.js';
import { CategoriesController } from './categories/categories.controller.js';
import { CategoriesService } from './categories/categories.service.js';
import { ProductsController } from './products/products.controller.js';
import { ProductsService } from './products/products.service.js';

import { Brand } from './entities/brand.entity.js';
import { Category } from './entities/category.entity.js';
import { ProductOptionValue } from './entities/product-option-value.entity.js';
import { ProductOption } from './entities/product-option.entity.js';
import { ProductSpecification } from './entities/product-specification.entity.js';
import { ProductVariantOption } from './entities/product-variant-option.entity.js';
import { ProductVariant } from './entities/product-variant.entity.js';
import { Product } from './entities/product.entity.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Category,
      Brand,
      Product,
      ProductVariant,
      ProductOption,
      ProductOptionValue,
      ProductVariantOption,
      ProductSpecification,
      UserAccount,
    ]),
    AuthModule,
  ],
  controllers: [CategoriesController, BrandsController, ProductsController],
  providers: [CategoriesService, BrandsService, ProductsService],
  exports: [TypeOrmModule],
})
export class CatalogModule {}
