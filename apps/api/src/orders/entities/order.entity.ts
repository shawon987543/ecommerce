import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';

import { UserAccount } from '../../database/entities/user-account.entity.js';
import { OrderItem } from './order-item.entity.js';

export enum OrderStatus {
  PENDING_PAYMENT = 'PENDING_PAYMENT',
  CONFIRMED = 'CONFIRMED',
  PROCESSING = 'PROCESSING',
  SHIPPED = 'SHIPPED',
  DELIVERED = 'DELIVERED',
  CANCELLED = 'CANCELLED',
  EXPIRED = 'EXPIRED',
}

export enum PaymentStatus {
  PENDING = 'PENDING',
  PAID = 'PAID',
  FAILED = 'FAILED',
  REFUND_PENDING = 'REFUND_PENDING',
  PARTIALLY_REFUNDED = 'PARTIALLY_REFUNDED',
  REFUNDED = 'REFUNDED',
}

export enum PaymentMethod {
  COD = 'COD',
  ONLINE = 'ONLINE',
}

@Entity({ name: 'order' })
@Index('UQ_order_orderNumber', ['orderNumber'], { unique: true })
@Index('IDX_order_userId_createdAt', ['userId', 'createdAt'])
@Index(
  'IDX_order_status_reservationExpiresAt',
  ['status', 'reservationExpiresAt'],
  { where: '"reservationExpiresAt" IS NOT NULL' },
)
@Index('UQ_order_userId_checkoutKey', ['userId', 'checkoutKey'], {
  unique: true,
})
@Check(
  'CHK_order_status',
  `"status" IN (
    'PENDING_PAYMENT', 'CONFIRMED', 'PROCESSING',
    'SHIPPED', 'DELIVERED', 'CANCELLED', 'EXPIRED'
  )`,
)
@Check(
  'CHK_order_paymentStatus',
  `"paymentStatus" IN (
    'PENDING', 'PAID', 'FAILED', 'REFUND_PENDING', 'PARTIALLY_REFUNDED', 'REFUNDED'
  )`,
)
@Check('CHK_order_paymentMethod', `"paymentMethod" IN ('COD', 'ONLINE')`)
@Check('CHK_order_subtotal', '"subtotal" >= 0')
@Check('CHK_order_shippingCost', '"shippingCost" >= 0')
@Check('CHK_order_total', '"total" >= 0')
export class Order {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 40 })
  orderNumber: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  checkoutKey: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  checkoutFingerprint: string | null;

  @Column({ type: 'uuid' })
  userId: string;

  @ManyToOne(() => UserAccount, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'userId' })
  user: Relation<UserAccount>;

  @Column({ type: 'varchar', length: 30, default: OrderStatus.PENDING_PAYMENT })
  status: OrderStatus;

  @Column({ type: 'varchar', length: 20, default: PaymentStatus.PENDING })
  paymentStatus: PaymentStatus;

  @Column({ type: 'varchar', length: 20 })
  paymentMethod: PaymentMethod;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  subtotal: string;

  @Column({ type: 'numeric', precision: 12, scale: 2, default: 0 })
  shippingCost: string;

  @Column({ type: 'numeric', precision: 12, scale: 2, default: 0 })
  discountAmount: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  couponCode: string | null;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  total: string;

  @Column({ type: 'timestamptz', nullable: true })
  reservationExpiresAt: Date | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  paymentGatewaySessionKey: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  paymentGatewayUrl: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  paidAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  cancelledAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  shippedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  deliveredAt: Date | null;

  // Immutable delivery address snapshot
  @Column({ type: 'varchar', length: 150 })
  recipientName: string;

  @Column({ type: 'varchar', length: 20 })
  phoneNumber: string;

  @Column({ type: 'varchar', length: 255 })
  addressLine1: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  addressLine2: string | null;

  @Column({ type: 'varchar', length: 100 })
  city: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  state: string | null;

  @Column({ type: 'varchar', length: 20 })
  postalCode: string;

  @Column({ type: 'varchar', length: 100 })
  country: string;

  @OneToMany(() => OrderItem, (item) => item.order)
  items: Relation<OrderItem[]>;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
