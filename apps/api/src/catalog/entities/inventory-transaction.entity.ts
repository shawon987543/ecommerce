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
import { Order } from '../../orders/entities/order.entity.js';
import { OrderItem } from '../../orders/entities/order-item.entity.js';

@Entity({ name: 'inventoryTransaction' })
export class InventoryTransaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  variantId: string;

  @ManyToOne(() => ProductVariant, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'variantId' })
  variant: Relation<ProductVariant>;

  @Column({ type: 'uuid', nullable: true })
  orderId: string | null;

  @ManyToOne(() => Order, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'orderId' })
  order: Relation<Order> | null;

  @Column({ type: 'uuid', nullable: true })
  orderItemId: string | null;

  @ManyToOne(() => OrderItem, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'orderItemId' })
  orderItem: Relation<OrderItem> | null;

  @Column({ type: 'integer' })
  quantityBefore: number;

  @Column({ type: 'integer' })
  quantityAfter: number;

  @Column({ type: 'integer' })
  change: number;

  @Column({ type: 'integer', nullable: true })
  reservedQuantityBefore: number | null;

  @Column({ type: 'integer', nullable: true })
  reservedQuantityAfter: number | null;

  @Column({ type: 'varchar', length: 250 })
  reason: string;

  @Column({ type: 'uuid', nullable: true })
  adjustedBy: string | null;

  @Column({
    type: 'varchar',
    length: 20,
    default: 'ADJUSTMENT',
  })
  type:
    | 'ADJUSTMENT'
    | 'REPLENISHMENT'
    | 'ORDER_DEDUCTION'
    | 'RESERVATION'
    | 'RESERVATION_RELEASE'
    | 'ORDER_CANCELLATION'
    | 'RETURN_RESTOCK';

  @Column({ type: 'varchar', length: 150, nullable: true })
  movementKey: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
