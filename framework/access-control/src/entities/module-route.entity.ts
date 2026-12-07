import { Column, Entity, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { BaseEntity } from '@complete-web-app-boilerplate/core';
import { ModuleEntity } from './module.entity.js';

export enum RouteMethod {
  GET = 'GET',
  POST = 'POST',
  PUT = 'PUT',
  PATCH = 'PATCH',
  DELETE = 'DELETE',
  HEAD = 'HEAD',
  OPTIONS = 'OPTIONS',
  TRACE = 'TRACE',
}

@Entity('core__module_route')
export class ModuleRouteEntity extends BaseEntity {
  @Column({
    name: 'protected',
    type: 'boolean',
    default: true,
  })
  protected: boolean;

  @Column({ name: 'api_key_allowed', type: 'boolean', default: false })
  apiKeyAllowed: boolean;

  @Column({ name: 'session_allowed', type: 'boolean', default: true })
  sessionAllowed: boolean;

  @Column({
    name: 'documented',
    type: 'boolean',
    default: true,
  })
  documented: boolean;

  @Column({
    name: 'method',
    type: 'enum',
    enum: RouteMethod,
    default: RouteMethod.GET,
  })
  method: string;

  @Column({
    name: 'path',
    type: 'varchar',
    length: 255,
  })
  path: string;

  @ManyToOne(() => ModuleEntity, (module) => module.routes, {
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
    nullable: false,
  })
  @JoinColumn({
    name: 'module_id',
    referencedColumnName: 'id',
    foreignKeyConstraintName: 'FK_module_route_module_id',
  })
  module?: Relation<ModuleEntity>;
}
