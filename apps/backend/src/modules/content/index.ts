import type { DataSource } from '@complete-web-app-boilerplate/core/typeorm';
import type { UserService } from '../user/index.js';
import { PostEntity } from './entities/post.entity.js';
import PostService from './post.service.js';
import PostController from './post.controller.js';
import { BaseModule, Router } from '@complete-web-app-boilerplate/core';

import {
  createPostSchema,
  postBaseSchema,
  postSchema,
  updatePostSchema,
} from '../content/schemas/index.js';
import createPostRouter from './post.router.js';
import {
  categoryBaseSchema,
  categorySchema,
  createCategorySchema,
  updateCategorySchema,
} from '../content/schemas/index.js';
import { CategoryEntity } from './entities/category.entity.js';
import { CategoryPostEntity } from './entities/category-post.entity.js';
import CategoryService from './category.service.js';
import CategoryController from './category.controller.js';
import createCategoryRouter from './category.router.js';

export interface PostModuleOptions {
  dataSource: DataSource;
  userService: UserService;
}

export default class ContentModule extends BaseModule {
  public readonly name = 'content';
  declare public readonly services: {
    readonly post: PostService;
    readonly category: CategoryService;
  };
  declare protected readonly controllers: {
    readonly post: PostController;
    readonly category: CategoryController;
  };
  declare public readonly routers: {
    readonly post: Router;
    readonly category: Router;
  };
  public readonly entities = {
    PostEntity,
    CategoryEntity,
    CategoryPostEntity,
  };
  public readonly schemas = {
    postBaseSchema,
    postSchema,
    createPostSchema,
    updatePostSchema,
    categoryBaseSchema,
    categorySchema,
    createCategorySchema,
    updateCategorySchema,
  };

  constructor(options: PostModuleOptions) {
    super();

    this.services = {
      post: new PostService(
        options.dataSource,
        options.dataSource.getRepository(this.entities.PostEntity)
      ),
      category: new CategoryService(
        options.dataSource,
        options.dataSource.getRepository(this.entities.CategoryEntity),
        options.dataSource.getRepository(this.entities.CategoryPostEntity)
      ),
    };
    this.controllers = {
      post: new PostController(this.services.post, options.userService),
      category: new CategoryController(this.services.category),
    };

    this.routers = {
      post: createPostRouter({
        name: 'post',
        routePath: '/posts',
        controller: this.controllers.post,
        schemas: this.schemas,
      }),
      category: createCategoryRouter({
        name: 'category',
        routePath: '/categories',
        controller: this.controllers.category,
        schemas: this.schemas,
      }),
    };
  }
}
