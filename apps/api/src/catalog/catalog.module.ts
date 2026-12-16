import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuthModule } from '../auth/auth.module.js';
import { UserAccount } from '../database/entities/user-account.entity.js';

import { CategoriesController } from './categories/categories.controller.js';
import { CategoriesService } from './categories/categories.service.js';
import { Brand } from './entities/brand.entity.js';
import { Category } from './entities/category.entity.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Category, Brand, UserAccount]),
    AuthModule,
  ],
  controllers: [CategoriesController],
  providers: [CategoriesService],
  exports: [TypeOrmModule],
})
export class CatalogModule {}
