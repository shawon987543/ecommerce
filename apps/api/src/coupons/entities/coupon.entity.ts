import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';

import { CouponUsage } from './coupon-usage.entity.js';

export enum CouponType {
  PERCENTAGE = 'PERCENTAGE',
  FIXED_AMOUNT = 'FIXED_AMOUNT',
}

@Entity({ name: 'coupon' })
@Index('UQ_coupon_code', ['code'], { unique: true })
@Check('CHK_coupon_value', '"value" > 0')
@Check(
  'CHK_coupon_percentage_value',
  `"type" <> 'PERCENTAGE' OR "value" <= 100`,
)
@Check('CHK_coupon_minimumOrderAmount', '"minimumOrderAmount" >= 0')
@Check('CHK_coupon_usageLimit', '"usageLimit" IS NULL OR "usageLimit" > 0')
@Check(
  'CHK_coupon_perCustomerUsageLimit',
  '"perCustomerUsageLimit" IS NULL OR "perCustomerUsageLimit" > 0',
)
export class Coupon {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  code: string;

  @Column({ type: 'varchar', length: 20 })
  type: CouponType;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  value: string;

  @Column({ type: 'numeric', precision: 12, scale: 2, default: 0 })
  minimumOrderAmount: string;

  @Column({ type: 'integer', nullable: true })
  usageLimit: number | null;

  @Column({ type: 'integer', nullable: true })
  perCustomerUsageLimit: number | null;

  @Column({ type: 'timestamptz', nullable: true })
  startsAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  expiresAt: Date | null;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @OneToMany(() => CouponUsage, (usage) => usage.coupon)
  usages: Relation<CouponUsage[]>;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
