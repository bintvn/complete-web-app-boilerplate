import RoleController from './role.controller.js';
import RoleService from './role.service.js';
import { RoleEntity } from './entities/role.entity.js';
import { RoleUserEntity } from './entities/role-user.entity.js';
import BaseModule from '../../base.module.js';
import type { DataSource, Repository } from 'typeorm';
import {
  createRoleSchema,
  updateRoleSchema,
  roleBaseSchema,
  roleResponseSchema,
} from '@complete-web-app-boilerplate/shared/core/modules/role';
import Router from '../../route.js';
import z from 'zod';

export type RoleModuleOptions = {
  dataSource: DataSource;
  routePath?: string;
};

export class RoleModule extends BaseModule<
  RoleModuleOptions,
  RoleEntity,
  RoleService,
  RoleController
> {
  public readonly name = 'role';
  public readonly routePath?: string;
  public readonly entities = {
    RoleEntity,
    RoleUserEntity,
  };
  public readonly service: RoleService;
  public readonly controller: RoleController;
  public readonly router: Router;
  public readonly schema = {
    createRoleSchema,
    updateRoleSchema,
    roleBaseSchema,
    roleResponseSchema,
  };
  private readonly roleRepository: Repository<RoleEntity>;

  constructor(options: RoleModuleOptions) {
    super(options);

    this.routePath = options.routePath ?? '/role';
    this.roleRepository = options.dataSource.getRepository(
      this.entities.RoleEntity
    );

    this.service = new RoleService(this.roleRepository, this.entities);
    this.controller = new RoleController(this.service);
    this.router = new Router({
      name: this.name,
      routePath: this.routePath,
    });

    const id = z.object({ id: z.string() });

    this.router.register({
      path: '/',
      method: 'get',
      handler: this.controller.getAll,
      summary: `Get all ${this.name}s.`,
      operationId: `list:${this.name}`,
      responses: {
        200: {
          description: `Get all ${this.name}s.`,
          content: {
            'application/json': {
              schema: z.array(this.schema.roleBaseSchema),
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
      handler: this.controller.get,
      summary: `Get details of a ${this.name}.`,
      operationId: `detail:${this.name}`,
      request: { params: id },
      protected: true,
      responses: {
        200: {
          description: `Get details of a ${this.name}.`,
          content: {
            'application/json': {
              schema: this.schema.roleBaseSchema,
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
      handler: this.controller.create(this.schema.createRoleSchema),
      summary: `Create ${this.name}.`,
      operationId: `create:${this.name}`,
      request: {
        body: {
          required: true,
          content: {
            'application/json': {
              schema: this.schema.roleBaseSchema,
            },
          },
        },
      },
      responses: {
        201: {
          description: `Details of a ${this.name} created.`,
          content: {
            'application/json': {
              schema: z.array(this.schema.roleBaseSchema),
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
      summary: `Update ${this.name}.`,
      operationId: `update:${this.name}`,
      request: {
        params: id,
        body: {
          required: true,
          content: {
            'application/json': {
              schema: this.schema.updateRoleSchema,
            },
          },
        },
      },
      responses: {
        204: { description: 'Request completed.' },
        404: this.router.errors.notFound,
        ...this.router.writeErrors,
      },
      handler: this.controller.update(this.schema.updateRoleSchema),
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

  async initialize() {
    this.initialized = true;

    await this.service.seed();

    this.initialized = true;
  }
}

export default RoleModule;
