import {
  CreateDateColumn,
  Entity,
  PrimaryColumn,
  Column,
  UpdateDateColumn,
} from 'typeorm';

@Entity({ name: 'userAccount' })
export class UserAccount {
  @PrimaryColumn({
    type: 'uuid',
    default: () => 'gen_random_uuid()',
  })
  id: string;

  @Column({
    type: 'varchar',
    length: 255,
    unique: true,
  })
  email: string;

  @Column({
    type: 'varchar',
    length: 255,
  })
  passwordHash: string;

  @Column({
    type: 'varchar',
    length: 30,
  })
  role: string;

  @Column({
    type: 'varchar',
    length: 30,
  })
  status: string;

  @Column({
    type: 'integer',
    default: 0,
  })
  authVersion: number;

  @Column({
    type: 'timestamptz',
    nullable: true,
  })
  emailVerifiedAt: Date | null;

  @CreateDateColumn({
    type: 'timestamptz',
  })
  createdAt: Date;

  @UpdateDateColumn({
    type: 'timestamptz',
  })
  updatedAt: Date;
}
