import {
  Column,
  Entity,
  Index,
  OneToMany,
  type Relation,
} from '@complete-web-app-boilerplate/core/typeorm';
import { CategoryPostEntity } from './index.js';
import { BaseEntity } from '@complete-web-app-boilerplate/core';

@Entity('post')
@Index('UQ_post_slug', ['slug'], { unique: true })
export class PostEntity extends BaseEntity {
  @Column({
    name: 'title',
    type: 'varchar',
    length: 255,
  })
  title: string;

  @Column({
    name: 'slug',
    type: 'varchar',
    length: 255,
  })
  slug: string;

  @Column({
    name: 'content',
    type: 'longtext',
    nullable: true,
    default: null,
  })
  content: string | null;

  @Column({
    name: 'user_id',
    type: 'uuid',
    nullable: true,
  })
  userId?: string | null;

  @OneToMany(() => CategoryPostEntity, (categoryPost) => categoryPost.post)
  categoryPosts?: Relation<CategoryPostEntity[]>;
}
