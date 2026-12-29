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

import { Order } from './order.entity.js';
import { ReturnRequest } from './return-request.entity.js';
import { UserAccount } from '../../database/entities/user-account.entity.js';

export enum RefundStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
}

@Entity({ name: 'refund' })
@Index('IDX_refund_orderId_status', ['orderId', 'status'])
@Index('UQ_refund_returnRequestId', ['returnRequestId'], {
  unique: true,
  where: '"returnRequestId" IS NOT NULL',
})
@Check(
  'CHK_refund_status',
  `"status" IN ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED')`,
)
@Check('CHK_refund_amount', '"amount" > 0')
export class Refund {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  orderId: string;

  @ManyToOne(() => Order, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'orderId' })
  order: Relation<Order>;

  @Column({ type: 'uuid', nullable: true })
  returnRequestId: string | null;

  @ManyToOne(() => ReturnRequest, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'returnRequestId' })
  returnRequest: Relation<ReturnRequest> | null;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  amount: string;

  @Column({ type: 'varchar', length: 500 })
  reason: string;

  @Column({ type: 'varchar', length: 20, default: RefundStatus.PENDING })
  status: RefundStatus;

  @Column({ type: 'varchar', length: 30, nullable: true })
  refundMethod: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  transactionReference: string | null;

  @Column({ type: 'uuid', nullable: true })
  processedBy: string | null;

  @ManyToOne(() => UserAccount, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'processedBy' })
  processor: Relation<UserAccount> | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  failureReason: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  processedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  completedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
