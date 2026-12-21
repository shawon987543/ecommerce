import {
  Check,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Column,
  UpdateDateColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';

import { Product } from './product.entity.js';
import { UserAccount } from '../../database/entities/user-account.entity.js';

export enum ProductReviewStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}

@Entity({ name: 'productReview' })
@Index('UQ_productReview_productId_userId', ['productId', 'userId'], {
  unique: true,
})
@Index('IDX_productReview_productId_status', ['productId', 'status'])
@Index('IDX_productReview_userId', ['userId'])
@Check('CHK_productReview_rating', '"rating" >= 1 AND "rating" <= 5')
@Check(
  'CHK_productReview_status',
  `"status" IN ('PENDING', 'APPROVED', 'REJECTED')`,
)
export class ProductReview {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  productId: string;

  @ManyToOne(() => Product, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'productId' })
  product: Relation<Product>;

  @Column({ type: 'uuid' })
  userId: string;

  @ManyToOne(() => UserAccount, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: Relation<UserAccount>;

  @Column({ type: 'smallint' })
  rating: number;

  @Column({ type: 'varchar', length: 150 })
  title: string;

  @Column({ type: 'text' })
  comment: string;

  @Column({
    type: 'varchar',
    length: 20,
    default: ProductReviewStatus.PENDING,
  })
  status: ProductReviewStatus;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
