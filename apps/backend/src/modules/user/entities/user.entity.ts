import { Column, Entity } from 'typeorm';
import { BaseEntity } from '@complete-web-app-boilerplate/core';

@Entity('core__user')
export class UserEntity extends BaseEntity {
  @Column({
    name: 'name',
    type: 'varchar',
    length: 255,
  })
  name: string;
}
