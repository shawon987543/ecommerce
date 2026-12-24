
import {
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Column,
} from 'typeorm';
import type { Relation } from 'typeorm';

import { Product } from '../../catalog/entities/product.entity.js';
import { Wishlist } from './wishlist.entity.js';

@Entity({ name: 'wishlistItem' })
@Index('UQ_wishlistItem_wishlistId_productId', ['wishlistId', 'productId'], {
  unique: true,
})
export class WishlistItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  wishlistId: string;

  @ManyToOne(() => Wishlist, (wishlist) => wishlist.items, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'wishlistId' })
  wishlist: Relation<Wishlist>;

  @Column({ type: 'uuid' })
  productId: string;

  @ManyToOne(() => Product, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'productId' })
  product: Relation<Product>;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}