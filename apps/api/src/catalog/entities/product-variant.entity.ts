import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';

import { Product } from './product.entity.js';
import { ProductVariantOption } from './product-variant-option.entity.js';

@Entity({ name: 'productVariant' })
@Index('UQ_productVariant_sku', ['sku'], { unique: true })
@Index('IDX_productVariant_productId', ['productId'])
@Index(
  'UQ_productVariant_productId_combinationHash',
  ['productId', 'combinationHash'],
  { unique: true },
)
@Check('CHK_productVariant_regularPrice_positive', '"regularPrice" > 0')
@Check(
  'CHK_productVariant_discountPrice_valid',
  '"discountPrice" IS NULL OR ("discountPrice" > 0 AND "discountPrice" < "regularPrice")',
)
@Check('CHK_productVariant_stockQuantity_non_negative', '"stockQuantity" >= 0')
@Check(
  'CHK_productVariant_lowStockThreshold_non_negative',
  '"lowStockThreshold" >= 0',
)
@Check(
  'CHK_productVariant_reservedStockQuantity_non_negative',
  '"reservedStockQuantity" >= 0',
)
@Check(
  'CHK_productVariant_reservedStockQuantity_not_exceed_stock',
  '"reservedStockQuantity" <= "stockQuantity"',
)
export class ProductVariant {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  productId: string;

  @ManyToOne(() => Product, (product) => product.variants, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'productId' })
  product: Relation<Product>;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 100 })
  sku: string;

  @Column({ type: 'varchar', length: 64 })
  combinationHash: string;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  regularPrice: string;

  @Column({
    type: 'numeric',
    precision: 12,
    scale: 2,
    nullable: true,
  })
  discountPrice: string | null;

  @Column({ type: 'boolean', default: false })
  isDefault: boolean;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'integer', default: 0 })
  stockQuantity: number;

  @Column({ type: 'integer', default: 0 })
  reservedStockQuantity: number;

  @Column({ type: 'integer', default: 5 })
  lowStockThreshold: number;

  @OneToMany(() => ProductVariantOption, (selection) => selection.variant)
  optionSelections: Relation<ProductVariantOption[]>;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
