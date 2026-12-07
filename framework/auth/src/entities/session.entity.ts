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

@Entity('core__session')
@Index('UQ_core__session_refresh_token_hash', ['refreshTokenHash'], {
  unique: true,
})
export class SessionEntity extends BaseEntity {
  @Column({
    name: 'expires_at',
    type: 'datetime',
    precision: 6,
  })
  expiresAt: Date;

  @Column({
    name: 'last_used_at',
    type: 'datetime',
    nullable: true,
  })
  lastUsedAt: Date | null;

  @Column({
    name: 'revoked_at',
    type: 'datetime',
    nullable: true,
  })
  revokedAt: Date | null;

  @Column({
    name: 'refresh_token_hash',
    type: 'varchar',
    length: 64,
  })
  refreshTokenHash: string;

  @Column({
    name: 'user_agent',
    type: 'varchar',
    length: 512,
    nullable: true,
  })
  userAgent: string | null;

  @Column({
    name: 'ip_address',
    type: 'varchar',
    length: 45,
    nullable: true,
  })
  ipAddress: string | null;

  @ManyToOne(() => AccountEntity, {
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
    nullable: false,
  })
  @JoinColumn({
    name: 'account_id',
    referencedColumnName: 'id',
    foreignKeyConstraintName: 'FK_session_account_id',
  })
  account: Relation<AccountEntity>;
}
