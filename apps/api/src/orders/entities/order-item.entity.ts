import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';

import { Product } from '../../catalog/entities/product.entity.js';
import { ProductVariant } from '../../catalog/entities/product-variant.entity.js';
import { Order } from './order.entity.js';

@Entity({ name: 'orderItem' })
@Index('IDX_orderItem_orderId', ['orderId'])
@Index('IDX_orderItem_variantId', ['variantId'])
@Check('CHK_orderItem_quantity', '"quantity" > 0')
@Check('CHK_orderItem_unitPrice', '"unitPrice" >= 0')
@Check('CHK_orderItem_subtotal', '"subtotal" >= 0')
export class OrderItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  orderId: string;

  @ManyToOne(() => Order, (order) => order.items, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'orderId' })
  order: Relation<Order>;

  @Column({ type: 'uuid' })
  productId: string;

  @ManyToOne(() => Product, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'productId' })
  product: Relation<Product>;

  @Column({ type: 'uuid' })
  variantId: string;

  @ManyToOne(() => ProductVariant, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'variantId' })
  variant: Relation<ProductVariant>;

  // Product details snapshot
  @Column({ type: 'varchar', length: 180 })
  productName: string;

  @Column({ type: 'varchar', length: 100 })
  variantName: string;

  @Column({ type: 'varchar', length: 100 })
  sku: string;

  @Column({ type: 'integer' })
  quantity: number;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  unitPrice: string;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  subtotal: string;
}
