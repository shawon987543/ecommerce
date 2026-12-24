import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';

import { Coupon } from './coupon.entity.js';
import { Order } from '../../orders/entities/order.entity.js';
import { UserAccount } from '../../database/entities/user-account.entity.js';

export enum CouponUsageStatus {
  RESERVED = 'RESERVED',
  REDEEMED = 'REDEEMED',
  RELEASED = 'RELEASED',
}

@Entity({ name: 'couponUsage' })
@Index('UQ_couponUsage_orderId', ['orderId'], {
  unique: true,
})
@Index('IDX_couponUsage_couponId_status', ['couponId', 'status'])
@Index('IDX_couponUsage_couponId_userId_status', [
  'couponId',
  'userId',
  'status',
])
export class CouponUsage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  couponId: string;

  @ManyToOne(() => Coupon, (coupon) => coupon.usages, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'couponId' })
  coupon: Relation<Coupon>;

  @Column({ type: 'uuid' })
  orderId: string;

  @ManyToOne(() => Order, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'orderId' })
  order: Relation<Order>;

  @Column({ type: 'uuid' })
  userId: string;

  @ManyToOne(() => UserAccount, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'userId' })
  user: Relation<UserAccount>;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  discountAmount: string;

  @Column({ type: 'varchar', length: 20, default: CouponUsageStatus.RESERVED })
  status: CouponUsageStatus;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
