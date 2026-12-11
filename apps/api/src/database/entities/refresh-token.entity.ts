import {
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
  Column,
} from 'typeorm';

@Entity({ name: 'refreshToken' })
@Index('IDX_refreshToken_userId', ['userId'])
@Index('IDX_refreshToken_familyId', ['familyId'])
export class RefreshToken {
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
    type: 'uuid',
  })
  familyId: string;

  @Column({
    type: 'boolean',
    default: false,
  })
  isPersistent: boolean;

  @Column({
    type: 'timestamptz',
  })
  expiresAt: Date;

  @Column({
    type: 'timestamptz',
    nullable: true,
  })
  usedAt: Date | null;

  @Column({
    type: 'timestamptz',
    nullable: true,
  })
  revokedAt: Date | null;

  @CreateDateColumn({
    type: 'timestamptz',
  })
  createdAt: Date;
}
