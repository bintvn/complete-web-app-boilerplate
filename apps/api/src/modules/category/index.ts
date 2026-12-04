import type { DataSource } from 'typeorm';
import { CategoryPostEntity, CategoryEntity } from './entities/index.js';
import CategoryService from './category.service.js';
import CategoryController from './category.controller.js';
import BaseModule, { type BaseModuleOptions } from '../../core/base.module.js';
import Router from '../../core/route.js';
import z from 'zod';
import {
  categoryBaseSchema,
  categorySchema,
  createCategorySchema,
  updateCategorySchema,
} from '@complete-web-app-boilerplate/shared/modules/category';

export interface CategoryModuleOptions extends BaseModuleOptions {
  routePath: string;
  dataSource: DataSource;
}

export default class CategoryModule extends BaseModule {
  public readonly name = 'category';
  public readonly routePath: string;
  public readonly service: CategoryService;
  public readonly controller: CategoryController;
  public readonly router: Router;
  public readonly entities = {
    CategoryEntity,
    CategoryPostEntity,
  };
  public readonly schema = {
    categoryBaseSchema,
    categorySchema,
    createCategorySchema,
    updateCategorySchema,
  };

  constructor(protected readonly options: CategoryModuleOptions) {
    super(options);

    this.routePath = options.routePath;
    this.service = new CategoryService(
      options.dataSource.getRepository(this.entities.CategoryEntity),
      options.dataSource.getRepository(this.entities.CategoryPostEntity)
    );
    this.controller = new CategoryController(this.service);
    this.router = new Router({
      name: this.name,
      routePath: this.routePath,
    });

    const id = z.object({ id: z.string() });

    this.router.register({
      path: '/',
      method: 'get',
      handler: this.controller.getAll({
        response: z.array(this.schema.categoryBaseSchema),
      }),
      summary: `Get all categories.`,
      operationId: `list:${this.name}`,
      responses: {
        200: {
          description: `Get all categories.`,
          content: {
            'application/json': {
              schema: z.array(this.schema.categoryBaseSchema),
            },
          },
        },
        ...this.router.commonErrors,
      },
      protected: true,
      auth: ['session', 'api-key'],
    });
    this.router.register({
      path: '/:id',
      method: 'get',
      handler: this.controller.get({
        response: this.schema.categorySchema,
      }),
      summary: `Get details of a category.`,
      operationId: `detail:${this.name}`,
      request: { params: id },
      protected: true,
      auth: ['session', 'api-key'],
      responses: {
        200: {
          description: `Get details of a category.`,
          content: {
            'application/json': {
              schema: this.schema.categorySchema,
            },
          },
        },
        404: this.router.errors.notFound,
        ...this.router.commonErrors,
      },
    });
    this.router.register({
      path: '/',
      method: 'post',
      handler: this.controller.create({
        input: this.schema.createCategorySchema,
        response: this.schema.categoryBaseSchema,
      }),
      summary: `Create category.`,
      operationId: `create:${this.name}`,
      request: {
        body: {
          required: true,
          content: {
            'application/json': {
              schema: this.schema.createCategorySchema,
            },
          },
        },
      },
      responses: {
        201: {
          description: `Details of a category created.`,
          content: {
            'application/json': {
              schema: this.schema.categoryBaseSchema,
            },
          },
        },
        ...this.router.writeErrors,
      },
      protected: true,
      auth: ['session', 'api-key'],
    });
    this.router.register({
      path: '/:id',
      method: 'patch',
      summary: `Update category.`,
      operationId: `update:${this.name}`,
      request: {
        params: id,
        body: {
          required: true,
          content: {
            'application/json': {
              schema: this.schema.updateCategorySchema,
            },
          },
        },
      },
      responses: {
        204: { description: 'Request completed.' },
        404: this.router.errors.notFound,
        ...this.router.writeErrors,
      },
      handler: this.controller.update({
        input: this.schema.updateCategorySchema,
        response: this.schema.categoryBaseSchema,
      }),
      protected: true,
      auth: ['session', 'api-key'],
    });
    this.router.register({
      path: '/:id',
      method: 'delete',
      summary: `Delete category.`,
      operationId: `delete:${this.name}`,
      request: {
        params: id,
      },
      handler: this.controller.delete,
      responses: {
        204: { description: 'Resource deleted.' },
        404: this.router.errors.notFound,
        409: this.router.errors.conflict,
        ...this.router.commonErrors,
      },
      protected: true,
      auth: ['session', 'api-key'],
    });
  }
}
