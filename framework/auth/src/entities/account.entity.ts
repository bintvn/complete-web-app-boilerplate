import { Column, Entity, Index, OneToMany, type Relation } from 'typeorm';
import { BaseEntity } from '@complete-web-app-boilerplate/core';
import { SessionEntity } from './session.entity.js';
import { VerificationEntity } from './verification.entity.js';
import { RoleAccountEntity } from './role-account.entity.js';

@Entity('core__account')
@Index('UQ_core__account_email', ['email'], { unique: true })
@Index('UQ_core__account_user_id', ['userId'], {
  unique: true,
})
export class AccountEntity extends BaseEntity {
  @Column({
    name: 'is_email_verified',
    type: 'boolean',
    default: false,
  })
  isEmailVerified: boolean;

  @Column({
    name: 'email',
    type: 'varchar',
    length: 255,
  })
  email: string;

  @Column({
    name: 'password_hash',
    type: 'varchar',
    length: 255,
  })
  passwordHash: string;

  @Column({
    name: 'user_id',
    type: 'uuid',
  })
  userId: string;

  @OneToMany(() => SessionEntity, (session) => session.account)
  sessions?: Relation<SessionEntity[]>;

  @OneToMany(() => VerificationEntity, (session) => session.account)
  verifications?: Relation<VerificationEntity[]>;

  @OneToMany(() => RoleAccountEntity, (roleUser) => roleUser.account)
  accountRoles?: Relation<RoleAccountEntity[]>;
}
