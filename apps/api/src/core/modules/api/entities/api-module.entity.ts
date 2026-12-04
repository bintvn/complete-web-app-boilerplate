import { Entity, JoinColumn, ManyToOne, Unique, type Relation } from 'typeorm';
import { BaseEntity } from '../../../base.entity.js';
import { ModuleEntity } from '../../access-control/entities/module.entity.js';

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
