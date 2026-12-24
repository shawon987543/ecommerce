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
import { OrderItem } from './order-item.entity.js';
import { UserAccount } from '../../database/entities/user-account.entity.js';

export enum ReturnRequestStatus {
  REQUESTED = 'REQUESTED',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  INSPECTED = 'INSPECTED',
  RESTOCKED = 'RESTOCKED',
  CLOSED = 'CLOSED',
}

@Entity({ name: 'returnRequest' })
@Index('IDX_returnRequest_orderId_status', ['orderId', 'status'])
@Index('IDX_returnRequest_orderItemId_status', ['orderItemId', 'status'])
@Check(
  'CHK_returnRequest_status',
  `"status" IN ('REQUESTED', 'APPROVED', 'REJECTED', 'INSPECTED', 'RESTOCKED', 'CLOSED')`,
)
@Check('CHK_returnRequest_quantity', '"quantity" > 0')
@Check(
  'CHK_returnRequest_restockable',
  '"restockableQuantity" >= 0 AND "restockableQuantity" <= "quantity"',
)
export class ReturnRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  orderId: string;

  @ManyToOne(() => Order, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'orderId' })
  order: Relation<Order>;

  @Column({ type: 'uuid' })
  orderItemId: string;

  @ManyToOne(() => OrderItem, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'orderItemId' })
  orderItem: Relation<OrderItem>;

  @Column({ type: 'uuid' })
  requestedBy: string;

  @ManyToOne(() => UserAccount, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'requestedBy' })
  requester: Relation<UserAccount>;

  @Column({ type: 'integer' })
  quantity: number;

  @Column({ type: 'integer', default: 0 })
  restockableQuantity: number;

  @Column({ type: 'varchar', length: 500 })
  reason: string;

  @Column({
    type: 'varchar',
    length: 20,
    default: ReturnRequestStatus.REQUESTED,
  })
  status: ReturnRequestStatus;

  @Column({ type: 'varchar', length: 500, nullable: true })
  inspectionNotes: string | null;

  @Column({ type: 'uuid', nullable: true })
  reviewedBy: string | null;

  @Column({ type: 'uuid', nullable: true })
  inspectedBy: string | null;

  @ManyToOne(() => UserAccount, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'reviewedBy' })
  reviewer: Relation<UserAccount> | null;

  @ManyToOne(() => UserAccount, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'inspectedBy' })
  inspector: Relation<UserAccount> | null;

  @Column({ type: 'timestamptz', nullable: true })
  reviewedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  inspectedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  restockedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
