import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';

import { Brand } from './brand.entity.js';
import { Category } from './category.entity.js';
import { ProductImage } from './product-image.entity.js';
import { ProductOption } from './product-option.entity.js';
import { ProductReview } from './product-review.entity.js';
import { ProductSpecification } from './product-specification.entity.js';
import { ProductVariant } from './product-variant.entity.js';

export enum ProductStatus {
  DRAFT = 'DRAFT',
  PUBLISHED = 'PUBLISHED',
  ARCHIVED = 'ARCHIVED',
}

@Entity({ name: 'product' })
@Index('UQ_product_slug', ['slug'], { unique: true })
@Index('UQ_product_sku', ['sku'], { unique: true })
@Index('IDX_product_categoryId', ['categoryId'])
@Index('IDX_product_brandId', ['brandId'])
@Index('IDX_product_status', ['status'])
export class Product {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  sku: string;

  @Column({ type: 'varchar', length: 180 })
  name: string;

  @Column({ type: 'varchar', length: 200 })
  slug: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'uuid' })
  categoryId: string;

  @ManyToOne(() => Category, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'categoryId' })
  category: Relation<Category>;

  @Column({ type: 'uuid', nullable: true })
  brandId: string | null;

  @ManyToOne(() => Brand, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'brandId' })
  brand: Relation<Brand> | null;

  @Column({
    type: 'varchar',
    length: 20,
    default: ProductStatus.DRAFT,
  })
  status: ProductStatus;

  @Column({ type: 'boolean', default: false })
  isFeatured: boolean;

  @OneToMany(() => ProductVariant, (variant) => variant.product, {
    cascade: false,
  })
  variants: Relation<ProductVariant[]>;

  @OneToMany(() => ProductOption, (option) => option.product)
  options: Relation<ProductOption[]>;

  @OneToMany(
    () => ProductSpecification,
    (specification) => specification.product,
  )
  specifications: Relation<ProductSpecification[]>;

  @OneToMany(() => ProductImage, (image) => image.product, {
    cascade: false,
  })
  images: Relation<ProductImage[]>;

  @OneToMany(() => ProductReview, (review) => review.product, {
    cascade: false,
  })
  reviews: Relation<ProductReview[]>;

  @DeleteDateColumn({ type: 'timestamptz', nullable: true })
  deletedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
