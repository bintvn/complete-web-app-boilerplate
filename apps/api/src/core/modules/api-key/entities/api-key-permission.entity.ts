import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  Unique,
  type Relation,
} from 'typeorm';
import { BaseEntity } from '../../../base.entity.js';
import { ApiKeyEntity } from './api-key.entity.js';
import { ApiKeyModuleEntity } from './api-key-module.entity.js';

@Entity('core__api_key_permission')
@Unique('UQ_api_key_permission_key_module', ['apiKey', 'apiKeyModule'])
export class ApiKeyPermissionEntity extends BaseEntity {
  @ManyToOne(() => ApiKeyEntity, {
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
    nullable: false,
  })
  @JoinColumn({
    name: 'api_key_id',
    referencedColumnName: 'id',
    foreignKeyConstraintName: 'FK_api_key_permission_key_id',
  })
  apiKey: Relation<ApiKeyEntity>;

  @ManyToOne(() => ApiKeyModuleEntity, {
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
    nullable: false,
  })
  @JoinColumn({
    name: 'api_key_module_id',
    referencedColumnName: 'id',
    foreignKeyConstraintName: 'FK_api_key_permission_module_id',
  })
  apiKeyModule: Relation<ApiKeyModuleEntity>;

  @Column({ name: 'can_create', type: 'boolean', default: false })
  canCreate: boolean;

  @Column({ name: 'can_read', type: 'boolean', default: false })
  canRead: boolean;

  @Column({ name: 'can_update', type: 'boolean', default: false })
  canUpdate: boolean;

  @Column({ name: 'can_delete', type: 'boolean', default: false })
  canDelete: boolean;
}
