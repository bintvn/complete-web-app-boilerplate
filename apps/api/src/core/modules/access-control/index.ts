import type { DataSource, Repository } from 'typeorm';
import AccessControlController from './access-control.controller.js';
import AccessControlService from './access-control.service.js';
import type RoleService from '../role/role.service.js';
import BaseModule, { type BaseModuleOptions } from '../../base.module.js';
import {
  AccessControlEntity,
  ModuleEntity,
  ModuleRouteEntity,
} from './entities/index.js';
import Router from '../../route.js';
import {
  accessControlBaseSchema,
  accessControlResponseSchema,
  createAccessControlSchema,
  updateAccessControlSchema,
} from '@complete-web-app-boilerplate/shared/core/modules/access-control';
import z from 'zod';

export interface AccessControlOptions extends BaseModuleOptions {
  adminRoleSlug: string;
  dataSource: DataSource;
  roleService: RoleService;
  routePath?: string;
}

class AccessControlModule extends BaseModule {
  public readonly name = 'access-control';
  public readonly routePath?: string;
  public readonly entities = {
    AccessControlEntity,
    ModuleEntity,
    ModuleRouteEntity,
  };
  public readonly service: AccessControlService;
  public readonly controller: AccessControlController;
  public readonly router: Router;
  public readonly schema = {
    createAccessControlSchema,
    updateAccessControlSchema,
    accessControlBaseSchema,
    accessControlResponseSchema,
  };
  private readonly accessControlRepository: Repository<AccessControlEntity>;

  constructor(protected readonly options: AccessControlOptions) {
    super(options);

    this.routePath = options.routePath ?? '/role';
    this.accessControlRepository = this.options.dataSource.getRepository(
      this.entities.AccessControlEntity
    );

    this.service = new AccessControlService(
      this.accessControlRepository,
      {
        adminRoleSlug: this.options.adminRoleSlug,
      },
      {
        roleService: this.options.roleService,
        entities: this.entities,
      }
    );
    this.controller = new AccessControlController(this.service);
    this.router = new Router({
      name: this.name,
      routePath: this.routePath,
    });

    const id = z.object({ id: z.string() });

    this.router.register({
      path: '/',
      method: 'get',
      handler: this.controller.getAll,
      summary: `Get all access controls.`,
      operationId: `list:${this.name}`,
      responses: {
        200: {
          description: `Get all access controls.`,
          content: {
            'application/json': {
              schema: z.array(this.schema.accessControlBaseSchema),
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
      summary: `Get details of an access control.`,
      operationId: `detail:${this.name}`,
      request: { params: id },
      protected: true,
      responses: {
        200: {
          description: `Get details of an access control.`,
          content: {
            'application/json': {
              schema: z.array(this.schema.accessControlResponseSchema),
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
      handler: this.controller.create(this.schema.createAccessControlSchema),
      summary: `Create access control.`,
      operationId: `create:${this.name}`,
      request: {
        body: {
          required: true,
          content: {
            'application/json': {
              schema: this.schema.createAccessControlSchema,
            },
          },
        },
      },
      responses: {
        201: {
          description: `Details of an access control created.`,
          content: {
            'application/json': {
              schema: z.array(this.schema.accessControlResponseSchema),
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
      summary: `Update access control.`,
      operationId: `update:${this.name}`,
      request: {
        params: id,
        body: {
          required: true,
          content: {
            'application/json': {
              schema: this.schema.updateAccessControlSchema,
            },
          },
        },
      },
      responses: {
        204: { description: 'Request completed.' },
        404: this.router.errors.notFound,
        ...this.router.writeErrors,
      },
      handler: this.controller.update(this.schema.updateAccessControlSchema),
      protected: true,
    });
    this.router.register({
      path: '/:id',
      method: 'delete',
      summary: `Delete access control.`,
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

export default AccessControlModule;
