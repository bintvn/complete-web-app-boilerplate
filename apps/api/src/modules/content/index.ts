import type { DataSource } from 'typeorm';
import { PostEntity } from './entities/post.entity.js';
import PostService from './post.service.js';
import PostController from './post.controller.js';
import { BaseModule, Router } from '@complete-web-app-boilerplate/core';

import {
  createPostSchema,
  postBaseSchema,
  postSchema,
  updatePostSchema,
} from '@complete-web-app-boilerplate/shared/modules/post';
import createPostRouter from './post.router.js';
import {
  categoryBaseSchema,
  categorySchema,
  createCategorySchema,
  updateCategorySchema,
} from '@complete-web-app-boilerplate/shared/modules/category';
import { CategoryEntity } from './entities/category.entity.js';
import { CategoryPostEntity } from './entities/category-post.entity.js';
import CategoryService from './category.service.js';
import CategoryController from './category.controller.js';
import createCategoryRouter from './category.router.js';

export interface PostModuleOptions {
  dataSource: DataSource;
}

export default class ContentModule extends BaseModule {
  public readonly name = 'content';
  declare public readonly service: PostService;
  declare public readonly services: {
    readonly category: CategoryService;
  };
  declare protected readonly controller: PostController;
  declare protected readonly controllers: {
    readonly category: CategoryController;
  };
  declare public readonly router: Router;
  declare public readonly routers: {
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

    this.service = new PostService(
      options.dataSource,
      options.dataSource.getRepository(this.entities.PostEntity)
    );
    this.controller = new PostController(this.service);

    this.services = {
      category: new CategoryService(
        this.dataSource,
        options.dataSource.getRepository(this.entities.CategoryEntity),
        options.dataSource.getRepository(this.entities.CategoryPostEntity)
      ),
    };
    this.controllers = {
      category: new CategoryController(this.services.category),
    };

    this.router = createPostRouter({
      name: this.name,
      routePath: '/posts',
      controller: this.controller,
      schemas: this.schemas,
    });

    this.routers = {
      category: createCategoryRouter({
        name: 'category',
        routePath: '/categories',
        controller: this.controllers.category,
        schemas: this.schemas,
      }),
    };
  }
}
