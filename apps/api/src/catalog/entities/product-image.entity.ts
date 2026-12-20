import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';

import { Product } from './product.entity.js';

@Entity({ name: 'productImage' })
@Index('IDX_productImage_productId_sortOrder', ['productId', 'sortOrder'])
@Index('UQ_productImage_one_primary_per_product', ['productId'], {
  unique: true,
  where: '"isPrimary" = true',
})
export class ProductImage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  productId: string;

  @ManyToOne(() => Product, (product) => product.images, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'productId' })
  product: Relation<Product>;

  @Column({ type: 'varchar', length: 500 })
  secureUrl: string;

  @Column({ type: 'varchar', length: 255, unique: true })
  publicId: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  altText: string | null;

  @Column({ type: 'integer', default: 0 })
  sortOrder: number;

  @Column({ type: 'boolean', default: false })
  isPrimary: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
