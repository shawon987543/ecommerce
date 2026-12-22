import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';

import { ProductVariant } from './product-variant.entity.js';

@Entity({ name: 'inventoryTransaction' })
export class InventoryTransaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  variantId: string;

  @ManyToOne(() => ProductVariant, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'variantId' })
  variant: Relation<ProductVariant>;

  @Column({ type: 'integer' })
  quantityBefore: number;

  @Column({ type: 'integer' })
  quantityAfter: number;

  @Column({ type: 'integer' })
  change: number;

  @Column({ type: 'varchar', length: 250 })
  reason: string;

  @Column({ type: 'uuid' })
  adjustedBy: string;

  @Column({
    type: 'varchar',
    length: 20,
    default: 'ADJUSTMENT',
  })
  type: 'ADJUSTMENT' | 'REPLENISHMENT';

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
