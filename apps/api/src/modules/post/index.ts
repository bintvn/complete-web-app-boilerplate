import type { DataSource } from 'typeorm';
import { PostEntity } from './entities/post.entity.js';
import PostService from './post.service.js';
import PostController from './post.controller.js';
import BaseModule, { type BaseModuleOptions } from '../../core/base.module.js';
import Router from '../../core/route.js';
import z from 'zod';
import {
  createPostSchema,
  postBaseSchema,
  postSchema,
  updatePostSchema,
} from '@complete-web-app-boilerplate/shared/modules/post';

export interface PostModuleOptions extends BaseModuleOptions {
  routePath: string;
  dataSource: DataSource;
}
export default class PostModule extends BaseModule<
  PostModuleOptions,
  PostEntity,
  PostService,
  PostController
> {
  public readonly name = 'post';
  public readonly routePath: string;
  public readonly service: PostService;
  public readonly controller: PostController;
  public readonly router: Router;
  public readonly entities = {
    PostEntity,
  };
  public readonly schema = {
    postBaseSchema,
    postSchema,
    createPostSchema,
    updatePostSchema,
  };

  constructor(options: PostModuleOptions) {
    super(options);

    this.routePath = options.routePath;
    this.service = new PostService(
      options.dataSource.getRepository(this.entities.PostEntity)
    );
    this.controller = new PostController(this.service);
    this.router = new Router({
      name: this.name,
      routePath: options.routePath,
    });

    const id = z.object({ id: z.string() });

    this.router.register({
      path: '/',
      method: 'get',
      handler: this.controller.getAll({
        response: z.array(this.schema.postBaseSchema),
      }),
      summary: `Get all ${this.name}s.`,
      operationId: `list:${this.name}`,
      responses: {
        200: {
          description: `Get all ${this.name}s.`,
          content: {
            'application/json': {
              schema: z.array(this.schema.postBaseSchema),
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
        response: this.schema.postSchema,
      }),
      summary: `Get details of a ${this.name}.`,
      operationId: `detail:${this.name}`,
      request: { params: id },
      protected: true,
      auth: ['session', 'api-key'],
      responses: {
        200: {
          description: `Get details of a ${this.name}.`,
          content: {
            'application/json': {
              schema: this.schema.postSchema,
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
        input: this.schema.createPostSchema,
        response: this.schema.postSchema,
      }),
      summary: `Create ${this.name}.`,
      operationId: `create:${this.name}`,
      request: {
        body: {
          required: true,
          content: {
            'application/json': {
              schema: this.schema.createPostSchema,
            },
          },
        },
      },
      responses: {
        201: {
          description: `Details of a ${this.name} created.`,
          content: {
            'application/json': {
              schema: this.schema.postSchema,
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
      summary: `Update ${this.name}.`,
      operationId: `update:${this.name}`,
      request: {
        params: id,
        body: {
          required: true,
          content: {
            'application/json': {
              schema: this.schema.updatePostSchema,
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
        input: this.schema.updatePostSchema,
      }),
      protected: true,
      auth: ['session', 'api-key'],
    });
    this.router.register({
      path: '/:id',
      method: 'delete',
      summary: `Delete ${this.name}.`,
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
