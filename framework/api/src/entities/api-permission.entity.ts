import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  Unique,
  type Relation,
} from 'typeorm';
import { BaseEntity } from '@complete-web-app-boilerplate/core';
import { APIEntity } from './api.entity.js';
import { APIModuleEntity } from './api-module.entity.js';

@Entity('core__api_permission')
@Unique('UQ_api_permission_key_module', ['apiKey', 'apiModule'])
export class APIPermissionEntity extends BaseEntity {
  @ManyToOne(() => APIEntity, {
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
    nullable: false,
  })
  @JoinColumn({
    name: 'api_key_id',
    referencedColumnName: 'id',
    foreignKeyConstraintName: 'FK_api_permission_key_id',
  })
  apiKey: Relation<APIEntity>;

  @ManyToOne(() => APIModuleEntity, {
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
    nullable: false,
  })
  @JoinColumn({
    name: 'api_module_id',
    referencedColumnName: 'id',
    foreignKeyConstraintName: 'FK_api_permission_module_id',
  })
  apiModule: Relation<APIModuleEntity>;

  @Column({ name: 'can_create', type: 'boolean', default: false })
  canCreate: boolean;

  @Column({ name: 'can_read', type: 'boolean', default: false })
  canRead: boolean;

  @Column({ name: 'can_update', type: 'boolean', default: false })
  canUpdate: boolean;

  @Column({ name: 'can_delete', type: 'boolean', default: false })
  canDelete: boolean;
}
