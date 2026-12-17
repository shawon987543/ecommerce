import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';

import { ProductOption } from './product-option.entity.js';
import { ProductOptionValue } from './product-option-value.entity.js';
import { ProductVariant } from './product-variant.entity.js';

@Entity({ name: 'productVariantOption' })
export class ProductVariantOption {
  @PrimaryColumn('uuid')
  variantId: string;

  @PrimaryColumn('uuid')
  optionId: string;

  @Column({ type: 'uuid' })
  productId: string;

  @Column({ type: 'uuid' })
  optionValueId: string;

  @ManyToOne(() => ProductVariant, (variant) => variant.optionSelections, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'variantId' })
  variant: Relation<ProductVariant>;

  @ManyToOne(() => ProductOption, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'optionId' })
  option: Relation<ProductOption>;

  @ManyToOne(() => ProductOptionValue, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'optionValueId' })
  optionValue: Relation<ProductOptionValue>;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
