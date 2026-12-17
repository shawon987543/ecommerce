import {
  CreateDateColumn,
  Entity,
  JoinColumn,
  OneToOne,
  PrimaryColumn,
  Column,
  UpdateDateColumn,
} from 'typeorm';

import { UserAccount } from './user-account.entity.js';

@Entity({ name: 'userProfile' })
export class UserProfile {
  @PrimaryColumn({
    type: 'uuid',
  })
  userId: string;

  @OneToOne(() => UserAccount, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'userId' })
  user: UserAccount;

  @Column({
    type: 'varchar',
    length: 100,
    nullable: true,
  })
  firstName: string | null;

  @Column({
    type: 'varchar',
    length: 100,
    nullable: true,
  })
  lastName: string | null;

  @Column({
    type: 'varchar',
    length: 20,
    nullable: true,
  })
  phoneNumber: string | null;

  @Column({
    type: 'varchar',
    length: 500,
    nullable: true,
  })
  profileImageUrl: string | null;

  @Column({
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  profileImagePublicId: string | null;

  @CreateDateColumn({
    type: 'timestamptz',
  })
  createdAt: Date;

  @UpdateDateColumn({
    type: 'timestamptz',
  })
  updatedAt: Date;
}
