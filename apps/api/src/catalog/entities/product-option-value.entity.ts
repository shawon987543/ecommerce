import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';

import { ProductOption } from './product-option.entity.js';

@Entity({ name: 'productOptionValue' })
@Index('UQ_productOptionValue_optionId_value', ['optionId', 'value'], {
  unique: true,
})
export class ProductOptionValue {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  optionId: string;

  @ManyToOne(() => ProductOption, (option) => option.values, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'optionId' })
  option: Relation<ProductOption>;

  @Column({ type: 'varchar', length: 100 })
  value: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
