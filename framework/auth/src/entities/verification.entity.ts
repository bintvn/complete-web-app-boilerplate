import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  type Relation,
} from 'typeorm';
import { BaseEntity } from '@complete-web-app-boilerplate/core';
import { AccountEntity } from './account.entity.js';

@Entity('core__verification')
@Index('UQ_core__verification_account_purpose', ['account', 'purpose'], {
  unique: true,
})
export class VerificationEntity extends BaseEntity {
  @Column({ type: 'varchar', length: 64 })
  purpose: string;

  @Column({ type: 'varchar', length: 255 })
  destination: string;

  @Column({ name: 'code_digest', type: 'char', length: 64 })
  codeDigest: string;

  @Column({ name: 'expires_at', type: 'datetime', precision: 6 })
  expiresAt: Date;

  @Column({
    name: 'consumed_at',
    type: 'datetime',
    precision: 6,
    nullable: true,
  })
  consumedAt: Date | null;

  @Column({ name: 'failed_attempts', type: 'int' })
  failedAttempts: number;

  @Column({ name: 'issued_at_history', type: 'simple-json' })
  issuedAtHistory: number[];

  @ManyToOne(() => AccountEntity, {
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
    nullable: false,
  })
  @JoinColumn({
    name: 'account_id',
    referencedColumnName: 'id',
    foreignKeyConstraintName: 'FK_verification_account_id',
  })
  account: Relation<AccountEntity>;
}
