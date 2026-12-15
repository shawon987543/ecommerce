import {
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Column,
  UpdateDateColumn,
} from 'typeorm';

import { UserAccount } from './user-account.entity.js';

@Entity({ name: 'userAddress' })
@Index('IDX_userAddress_userId', ['userId'])
@Index('UQ_userAddress_single_default_per_user', ['userId'], {
  unique: true,
  where: '"isDefault" = true',
})
export class UserAddress {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({
    type: 'uuid',
  })
  userId: string;

  @ManyToOne(() => UserAccount, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'userId' })
  user: UserAccount;

  @Column({
    type: 'varchar',
    length: 20,
    default: 'HOME',
  })
  label: string;

  @Column({
    type: 'varchar',
    length: 150,
  })
  recipientName: string;

  @Column({
    type: 'varchar',
    length: 20,
  })
  phoneNumber: string;

  @Column({
    type: 'varchar',
    length: 255,
  })
  addressLine1: string;

  @Column({
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  addressLine2: string | null;

  @Column({
    type: 'varchar',
    length: 100,
  })
  city: string;

  @Column({
    type: 'varchar',
    length: 100,
    nullable: true,
  })
  state: string | null;

  @Column({
    type: 'varchar',
    length: 20,
  })
  postalCode: string;

  @Column({
    type: 'varchar',
    length: 100,
  })
  country: string;

  @Column({
    type: 'boolean',
    default: false,
  })
  isDefault: boolean;

  @CreateDateColumn({
    type: 'timestamptz',
  })
  createdAt: Date;

  @UpdateDateColumn({
    type: 'timestamptz',
  })
  updatedAt: Date;
}
