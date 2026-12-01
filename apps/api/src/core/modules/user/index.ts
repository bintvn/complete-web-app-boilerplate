import UserController from './user.controller.js';
import UserService from './user.service.js';
import { UserEntity } from './entities/user.entity.js';
import type RoleService from '../role/role.service.js';
import type { DataSource } from 'typeorm';
import BaseModule, { type BaseModuleOptions } from '../../base.module.js';
import Router from '../../route.js';
import z from 'zod';
import {
  createUserSchema,
  updateUserSchema,
  userBaseSchema,
  userSchema,
} from '@complete-web-app-boilerplate/shared/core/modules/user';

export interface UserModuleOptions extends BaseModuleOptions {
  routePath: string;
  dataSource: DataSource;
  roleService: RoleService;
}

export default class UserModule extends BaseModule<
  UserModuleOptions,
  UserEntity,
  UserService,
  UserController
> {
  public readonly name: string = 'user';
  public readonly routePath: string;
  public readonly entities = {
    UserEntity,
  };
  public readonly service;
  public readonly controller;
  public readonly router: Router;
  public readonly schema = {
    userSchema,
    createUserSchema,
    updateUserSchema,
    userBaseSchema,
  };

  constructor(options: UserModuleOptions) {
    super(options);
    this.routePath = options.routePath;
    this.service = new UserService(
      options.dataSource.getRepository(this.entities.UserEntity),
      {
        roleService: options.roleService,
      }
    );
    this.controller = new UserController(this.service);
    this.router = new Router({
      name: this.name,
      routePath: this.routePath,
    });

    const id = z.object({ id: z.string() });

    this.router.register({
      path: '/',
      method: 'get',
      handler: this.controller.getAll({
        response: z.array(this.schema.userBaseSchema),
      }),
      summary: `Get all ${this.name}s.`,
      operationId: `list:${this.name}`,
      responses: {
        200: {
          description: `Get all ${this.name}s.`,
          content: {
            'application/json': {
              schema: z.array(this.schema.userBaseSchema),
            },
          },
        },
        ...this.router.commonErrors,
      },
      protected: true,
    });
    this.router.register({
      path: '/:id',
      method: 'get',
      handler: this.controller.get({
        response: this.schema.userSchema,
      }),
      summary: `Get details of a ${this.name}.`,
      operationId: `detail:${this.name}`,
      request: { params: id },
      protected: true,
      responses: {
        200: {
          description: `Get details of a ${this.name}.`,
          content: {
            'application/json': {
              schema: this.schema.userSchema,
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
        input: this.schema.createUserSchema,
        response: this.schema.userSchema,
      }),
      summary: `Create ${this.name}.`,
      operationId: `create:${this.name}`,
      request: {
        body: {
          required: true,
          content: {
            'application/json': {
              schema: this.schema.userSchema,
            },
          },
        },
      },
      responses: {
        201: {
          description: `Details of a ${this.name} created.`,
          content: {
            'application/json': {
              schema: z.array(this.schema.userSchema),
            },
          },
        },
        ...this.router.writeErrors,
      },
      protected: true,
    });
    this.router.register({
      path: '/:id',
      method: 'patch',
      handler: this.controller.update({
        input: this.schema.updateUserSchema,
      }),
      summary: `Update ${this.name}.`,
      operationId: `update:${this.name}`,
      request: {
        params: id,
        body: {
          required: true,
          content: {
            'application/json': {
              schema: this.schema.updateUserSchema,
            },
          },
        },
      },
      responses: {
        204: { description: 'Request completed.' },
        404: this.router.errors.notFound,
        ...this.router.writeErrors,
      },
      protected: true,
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
    });
  }
}
