import type { DataSource, EntityManager } from 'typeorm';
import SecurityService from './security.service.js';
import SecurityController from './security.controller.js';
import { BaseModule } from '@complete-web-app-boilerplate/core';
import z from 'zod';
import {
  allowedOriginSchema,
  blockedIPBaseSchema,
  allowedOriginBaseSchema,
  updateAllowedOriginSchema,
  createAllowedOriginSchema,
  blockedIPSchema,
  createBlockedIPSchema,
  updateBlockedIPSchema,
  lookupAllowedOriginSchema,
  lookupBlockedIPSchema,
} from './schemas/index.js';
import { AllowedOriginEntity, BlockedIPEntity } from './entities/index.js';
import { Router } from '@complete-web-app-boilerplate/core';
import type { AppConfig } from '@complete-web-app-boilerplate/core';

export interface SecurityModuleOptions {
  dataSource: DataSource;
  appConfig: AppConfig;
}

export class SecurityModule extends BaseModule {
  public readonly name = 'security';
  public readonly routePath: string;
  public readonly service: SecurityService;
  public readonly controller: SecurityController;
  public readonly router: Router;
  public readonly entities = {
    AllowedOriginEntity,
    BlockedIPEntity,
  };
  public readonly schema = {
    allowedOriginSchema,
    blockedIPBaseSchema,
    allowedOriginBaseSchema,
    updateAllowedOriginSchema,
    createAllowedOriginSchema,
    blockedIPSchema,
    createBlockedIPSchema,
    updateBlockedIPSchema,
    lookupAllowedOriginSchema,
    lookupBlockedIPSchema,
  };

  constructor(options: SecurityModuleOptions) {
    super();

    this.service = new SecurityService(
      options.dataSource,
      {
        appConfig: options.appConfig,
      },
      options.dataSource.getRepository(this.entities.AllowedOriginEntity),
      options.dataSource.getRepository(this.entities.BlockedIPEntity)
    );
    this.controller = new SecurityController(this.service);
    this.router = new Router({
      name: this.name,
      routePath: '/security',
    });

    const id = z.object({ id: z.string() });

    this.router.register({
      path: '/allowed-origins',
      method: 'get',
      handler: this.controller.allowedOrigin.getAll({
        response: this.schema.allowedOriginBaseSchema,
      }),
      summary: 'List allowed origins.',
      operationId: 'list:allowed-origins',
      responses: {
        200: {
          description: 'List allowed origins.',
          content: {
            'application/json': {
              schema: z.array(this.schema.allowedOriginBaseSchema),
            },
          },
        },
        ...this.router.commonErrors,
      },
      protected: true,
      documented: true,
    });
    this.router.register({
      path: '/allowed-origins/:id',
      method: 'get',
      handler: this.controller.allowedOrigin.get({
        response: this.schema.allowedOriginSchema,
      }),
      summary: 'Get details of an allowed origin.',
      operationId: 'detail:allowed-origins',
      request: { params: id },
      protected: true,
      documented: true,
      responses: {
        200: {
          description: 'Get details of an allowed origin.',
          content: {
            'application/json': {
              schema: this.schema.allowedOriginSchema,
            },
          },
        },
        404: this.router.errors.notFound,
        ...this.router.commonErrors,
      },
    });
    this.router.register({
      path: '/allowed-origins',
      method: 'post',
      handler: this.controller.allowedOrigin.create({
        input: this.schema.createAllowedOriginSchema,
        response: this.schema.allowedOriginSchema,
      }),
      summary: 'Create an allowed origin.',
      operationId: 'create:allowed-origins',
      request: {
        body: {
          required: true,
          content: {
            'application/json': {
              schema: this.schema.createAllowedOriginSchema,
            },
          },
        },
      },
      responses: {
        201: {
          description: 'Created allowed origin.',
          content: {
            'application/json': {
              schema: this.schema.allowedOriginSchema,
            },
          },
        },
        ...this.router.writeErrors,
      },
      protected: true,
      documented: true,
    });
    this.router.register({
      path: '/allowed-origins/:id',
      method: 'patch',
      summary: 'Update an allowed origin.',
      operationId: 'update:allowed-origins',
      request: {
        params: id,
        body: {
          required: true,
          content: {
            'application/json': {
              schema: this.schema.updateAllowedOriginSchema,
            },
          },
        },
      },
      responses: {
        204: { description: 'Request completed.' },
        404: this.router.errors.notFound,
        ...this.router.writeErrors,
      },
      handler: this.controller.allowedOrigin.update({
        input: this.schema.updateAllowedOriginSchema,
      }),
      protected: true,
      documented: true,
    });
    this.router.register({
      path: '/allowed-origins/:id',
      method: 'delete',
      summary: 'Delete an allowed origin.',
      operationId: 'delete:allowed-origins',
      request: {
        params: id,
      },
      handler: this.controller.allowedOrigin.delete,
      responses: {
        204: { description: 'Resource deleted.' },
        404: this.router.errors.notFound,
        409: this.router.errors.conflict,
        ...this.router.commonErrors,
      },
      protected: true,
      documented: true,
    });

    this.router.register({
      path: '/blocked-ips',
      method: 'get',
      handler: this.controller.blockedIP.getAll({
        response: this.schema.blockedIPBaseSchema,
      }),
      summary: 'List blocked IPs.',
      operationId: 'list:blocked-ips',
      responses: {
        200: {
          description: 'List blocked IPs.',
          content: {
            'application/json': {
              schema: z.array(this.schema.blockedIPBaseSchema),
            },
          },
        },
        ...this.router.commonErrors,
      },
      protected: true,
      documented: true,
    });
    this.router.register({
      path: '/blocked-ips/:id',
      method: 'get',
      handler: this.controller.blockedIP.get({
        response: this.schema.blockedIPSchema,
      }),
      summary: 'Get details of a blocked IP.',
      operationId: 'detail:blocked-ips',
      request: { params: id },
      protected: true,
      documented: true,
      responses: {
        200: {
          description: 'Get details of a blocked IP.',
          content: {
            'application/json': {
              schema: this.schema.blockedIPSchema,
            },
          },
        },
        404: this.router.errors.notFound,
        ...this.router.commonErrors,
      },
    });

    this.router.register({
      path: '/allowed-origin',
      method: 'post',
      handler: this.controller.allowedOrigin.getByOrigin({
        input: this.schema.lookupAllowedOriginSchema,
        response: this.schema.allowedOriginSchema,
      }),
      summary: 'Find an allowed origin.',
      operationId: 'lookup:allowed-origin',
      request: {
        body: {
          required: true,
          content: {
            'application/json': {
              schema: this.schema.lookupAllowedOriginSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Allowed origin.',
          content: {
            'application/json': { schema: this.schema.allowedOriginSchema },
          },
        },
        404: this.router.errors.notFound,
        ...this.router.writeErrors,
      },
      protected: true,
      documented: true,
    });
    this.router.register({
      path: '/blocked-ip',
      method: 'post',
      handler: this.controller.blockedIP.getByIP({
        input: this.schema.lookupBlockedIPSchema,
        response: this.schema.blockedIPSchema,
      }),
      summary: 'Find a blocked IP.',
      operationId: 'lookup:blocked-ip',
      request: {
        body: {
          required: true,
          content: {
            'application/json': { schema: this.schema.lookupBlockedIPSchema },
          },
        },
      },
      responses: {
        200: {
          description: 'Blocked IP.',
          content: {
            'application/json': { schema: this.schema.blockedIPSchema },
          },
        },
        404: this.router.errors.notFound,
        ...this.router.writeErrors,
      },
      protected: true,
      documented: true,
    });
    this.router.register({
      path: '/blocked-ips',
      method: 'post',
      handler: this.controller.blockedIP.create({
        input: this.schema.createBlockedIPSchema,
        response: this.schema.blockedIPSchema,
      }),
      summary: 'Create a blocked IP.',
      operationId: 'create:blocked-ips',
      request: {
        body: {
          required: true,
          content: {
            'application/json': { schema: this.schema.createBlockedIPSchema },
          },
        },
      },
      responses: {
        201: {
          description: 'Created blocked IP.',
          content: {
            'application/json': { schema: this.schema.blockedIPSchema },
          },
        },
        ...this.router.writeErrors,
      },
      protected: true,
      documented: true,
    });
    this.router.register({
      path: '/blocked-ips/:id',
      method: 'patch',
      handler: this.controller.blockedIP.update({
        input: this.schema.updateBlockedIPSchema,
      }),
      summary: 'Update a blocked IP.',
      operationId: 'update:blocked-ips',
      request: {
        params: id,
        body: {
          required: true,
          content: {
            'application/json': { schema: this.schema.updateBlockedIPSchema },
          },
        },
      },
      responses: {
        204: { description: 'Request completed.' },
        404: this.router.errors.notFound,
        ...this.router.writeErrors,
      },
      protected: true,
      documented: true,
    });
    this.router.register({
      path: '/blocked-ips/:id',
      method: 'delete',
      handler: this.controller.blockedIP.delete,
      summary: 'Delete a blocked IP.',
      operationId: 'delete:blocked-ips',
      request: { params: id },
      responses: {
        204: { description: 'Resource deleted.' },
        404: this.router.errors.notFound,
        409: this.router.errors.conflict,
        ...this.router.commonErrors,
      },
      protected: true,
      documented: true,
    });
  }

  protected async initialize(manager?: EntityManager): Promise<void> {
    await this.service.allowedOrigin.seed(manager);
  }
}

export default SecurityModule;

export * from './entities/index.js';
