import {
  CreateDateColumn,
  Entity,
  JoinColumn,
  OneToMany,
  OneToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  Column,
} from 'typeorm';
import type { Relation } from 'typeorm';

import { UserAccount } from '../../database/entities/user-account.entity.js';
import { WishlistItem } from './wishlist-item.entity.js';

@Entity({ name: 'wishlist' })
export class Wishlist {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', unique: true })
  userId: string;

  @OneToOne(() => UserAccount, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: Relation<UserAccount>;

  @OneToMany(() => WishlistItem, (item) => item.wishlist)
  items: Relation<WishlistItem[]>;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
