import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuthModule } from '../auth/auth.module.js';
import { UserAccount } from '../database/entities/user-account.entity.js';

import { BrandsController } from './brands/brands.controller.js';
import { BrandsService } from './brands/brands.service.js';
import { CategoriesController } from './categories/categories.controller.js';
import { CategoriesService } from './categories/categories.service.js';
import { Brand } from './entities/brand.entity.js';
import { Category } from './entities/category.entity.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Category, Brand, UserAccount]),
    AuthModule,
  ],
  controllers: [CategoriesController, BrandsController],
  providers: [CategoriesService, BrandsService],
  exports: [TypeOrmModule],
})
export class CatalogModule {}
