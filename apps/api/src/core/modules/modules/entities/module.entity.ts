import { Column, Entity, Index, OneToMany, type Relation } from 'typeorm';
import { BaseEntity } from '../../../base.entity.js';
import { AccessControlEntity } from '../../access-control/entities/access-control.entity.js';
import type { ModuleRoute } from '../../../types/module.types.js';

@Entity('core__module')
@Index('UQ_core__module_code', ['code'], { unique: true })
export class ModuleEntity extends BaseEntity {
  @Column({
    name: 'name',
    type: 'varchar',
    length: 255,
  })
  name: string;

  @Column({
    name: 'code',
    type: 'varchar',
    length: 255,
  })
  code: string;

  @Column({
    name: 'description',
    type: 'text',
    nullable: true,
    default: null,
  })
  description: string | null;

  @Column({
    name: 'route_path',
    type: 'varchar',
    length: 255,
  })
  routePath: string;

  @Column({
    name: 'routes',
    type: 'simple-json',
  })
  routes: ModuleRoute['routes'];

  @OneToMany(() => AccessControlEntity, (accessControl) => accessControl.module)
  moduleAccesses?: Relation<AccessControlEntity[]>;
}
