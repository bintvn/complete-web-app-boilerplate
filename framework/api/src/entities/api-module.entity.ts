import { Entity, JoinColumn, ManyToOne, Unique, type Relation } from 'typeorm';
import { BaseEntity } from '@complete-web-app-boilerplate/core';
import { ModuleEntity } from '@complete-web-app-boilerplate/access-control';

@Entity('core__api_module')
@Unique('UQ_api_module_module', ['module'])
export class APIModuleEntity extends BaseEntity {
  @ManyToOne(() => ModuleEntity, {
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
    nullable: false,
  })
  @JoinColumn({
    name: 'module_id',
    referencedColumnName: 'id',
    foreignKeyConstraintName: 'FK_api_module_module_id',
  })
  module: Relation<ModuleEntity>;
}
