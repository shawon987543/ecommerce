import {
  Check,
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

import { Cart } from './cart.entity.js';
import { ProductVariant } from '../../catalog/entities/product-variant.entity.js';

@Entity({ name: 'cartItem' })
@Index('UQ_cartItem_cartId_variantId', ['cartId', 'variantId'], {
  unique: true,
})
@Check('CHK_cartItem_quantity_positive', '"quantity" > 0')
export class CartItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Cart, (cart) => cart.items, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'cartId' })
  cart: Relation<Cart>;

  @Column({ type: 'uuid' })
  cartId: string;

  @ManyToOne(() => ProductVariant, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'variantId' })
  variant: Relation<ProductVariant>;

  @Column({ type: 'uuid' })
  variantId: string;

  @Column({ type: 'integer' })
  quantity: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
