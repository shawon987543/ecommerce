import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';

import { UserAccount } from '../../database/entities/user-account.entity.js';
import { Order, OrderStatus } from './order.entity.js';

@Entity({ name: 'orderStatusHistory' })
@Index('IDX_orderStatusHistory_orderId_createdAt', ['orderId', 'createdAt'])
@Check(
  'CHK_orderStatusHistory_previousStatus',
  `"previousStatus" IS NULL OR "previousStatus" IN (
    'PENDING_PAYMENT', 'CONFIRMED', 'PROCESSING',
    'SHIPPED', 'DELIVERED', 'CANCELLED', 'EXPIRED'
  )`,
)
@Check(
  'CHK_orderStatusHistory_newStatus',
  `"newStatus" IN (
    'PENDING_PAYMENT', 'CONFIRMED', 'PROCESSING',
    'SHIPPED', 'DELIVERED', 'CANCELLED', 'EXPIRED'
  )`,
)
export class OrderStatusHistory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  orderId: string;

  @ManyToOne(() => Order, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'orderId' })
  order: Relation<Order>;

  @Column({ type: 'varchar', length: 30, nullable: true })
  previousStatus: OrderStatus | null;

  @Column({ type: 'varchar', length: 30 })
  newStatus: OrderStatus;

  @Column({ type: 'uuid', nullable: true })
  changedBy: string | null;

  @ManyToOne(() => UserAccount, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'changedBy' })
  actor: Relation<UserAccount> | null;

  @Column({ type: 'varchar', length: 250, nullable: true })
  note: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
