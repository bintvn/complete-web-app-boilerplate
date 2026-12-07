import { Entity, JoinColumn, ManyToOne, Unique, type Relation } from 'typeorm';
import { RoleEntity } from './role.entity.js';
import { BaseEntity } from '@complete-web-app-boilerplate/core';
import { AccountEntity } from './account.entity.js';

@Entity('core__role_account')
@Unique('UQ_core__role_account_id', ['role', 'account'])
export class RoleAccountEntity extends BaseEntity {
  @ManyToOne(() => RoleEntity, (role) => role.accountRoles, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    nullable: false,
  })
  @JoinColumn({
    name: 'role_id',
    referencedColumnName: 'id',
    foreignKeyConstraintName: 'FK_role_account_role_id',
  })
  role?: Relation<RoleEntity>;

  @ManyToOne(() => AccountEntity, (role) => role.accountRoles, {
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
    nullable: false,
  })
  @JoinColumn({
    name: 'account_id',
    referencedColumnName: 'id',
    foreignKeyConstraintName: 'FK_role_account_account_id',
  })
  account?: Relation<AccountEntity>;
}
