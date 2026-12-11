import {
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
  Column,
} from 'typeorm';

@Entity({ name: 'passwordResetToken' })
@Index('IDX_passwordResetToken_userId', ['userId'])
export class PasswordResetToken {
  @PrimaryColumn({
    type: 'uuid',
    default: () => 'gen_random_uuid()',
  })
  id: string;

  @Column({
    type: 'uuid',
  })
  userId: string;

  @Column({
    type: 'varchar',
    length: 64,
    unique: true,
  })
  tokenHash: string;

  @Column({
    type: 'timestamptz',
  })
  expiresAt: Date;

  @Column({
    type: 'timestamptz',
    nullable: true,
  })
  usedAt: Date | null;

  @CreateDateColumn({
    type: 'timestamptz',
  })
  createdAt: Date;
}
