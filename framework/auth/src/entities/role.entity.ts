import { Entity, Column, Index, OneToMany, type Relation } from 'typeorm';
import { RoleAccountEntity } from './role-account.entity.js';
import { BaseEntity } from '@complete-web-app-boilerplate/core';

@Entity('core__role')
@Index('UQ_core__role_slug', ['slug'], { unique: true })
export class RoleEntity extends BaseEntity {
  @Column({
    name: 'name',
    type: 'varchar',
    length: 255,
  })
  name: string;

  @Column({
    name: 'slug',
    type: 'varchar',
    length: 255,
  })
  slug: string;

  @Column({
    name: 'description',
    type: 'text',
    nullable: true,
    default: null,
  })
  description: string | null;

  @OneToMany(() => RoleAccountEntity, (roleAccount) => roleAccount.role)
  accountRoles: Relation<RoleAccountEntity[]>;
}
