import { Column, Entity } from 'typeorm';
import { BaseEntity } from '@complete-web-app-boilerplate/core';

@Entity('core__allowed_origin')
export class AllowedOriginEntity extends BaseEntity {
  @Column({
    name: 'allowed',
    type: 'boolean',
    default: false,
  })
  allowed: boolean;

  @Column({
    name: 'origin',
    type: 'varchar',
    length: 255,
  })
  origin: string;
}
