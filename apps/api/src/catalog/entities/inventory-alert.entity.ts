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

import { ProductVariant } from './product-variant.entity.js';

export type InventoryAlertSeverity = 'LOW_STOCK' | 'OUT_OF_STOCK';
export type InventoryAlertStatus = 'ACTIVE' | 'RESOLVED';

@Entity({ name: 'inventoryAlert' })
@Index('IDX_inventoryAlert_status_createdAt', ['status', 'createdAt'])
@Index('IDX_inventoryAlert_variantId', ['variantId'])
export class InventoryAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  variantId: string;

  @ManyToOne(() => ProductVariant, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'variantId' })
  variant: Relation<ProductVariant>;

  @Column({ type: 'varchar', length: 20 })
  severity: InventoryAlertSeverity;

  @Column({ type: 'varchar', length: 20, default: 'ACTIVE' })
  status: InventoryAlertStatus;

  @Column({ type: 'integer' })
  availableStock: number;

  @Column({ type: 'integer' })
  threshold: number;

  @Column({ type: 'timestamptz', nullable: true })
  readAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  resolvedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
