import {
  Column,
  Entity,
  Index,
  OneToMany,
  type Relation,
} from '@complete-web-app-boilerplate/core/typeorm';
import { BaseEntity } from '@complete-web-app-boilerplate/core';
import { CategoryPostEntity } from './index.js';

@Entity('category')
@Index('UQ_category_slug', ['slug'], { unique: true })
export class CategoryEntity extends BaseEntity {
  @Column({
    name: 'name',
    type: 'varchar',
    length: 255,
  })
  name: string;

  @Column({
    name: 'email',
    type: 'varchar',
    length: 255,
  })
  slug: string;

  @OneToMany(() => CategoryPostEntity, (categoryPost) => categoryPost.category)
  categoryPosts?: Relation<CategoryPostEntity[]>;
}
