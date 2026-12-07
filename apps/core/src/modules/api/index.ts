import type { DataSource } from 'typeorm';
import BaseModule from '../../base.module.js';
import APIService from './api.service.js';
import APIController from './api.controller.js';
import Router from '../../router.js';
import { ApiKeyRateLimiter } from './api-rate-limiter.js';
import {
  apiKeyMetadataSchema,
  createdApiKeySchema,
  createApiKeySchema,
  updateApiKeySchema,
  availableAPIModuleSchema,
  apiModuleSchema,
  registerAPIModuleSchema,
} from '@complete-web-app-boilerplate/shared/core/modules/api';
import { z } from 'zod';
import type AccessControlService from '../access-control/access-control.service.js';
import type { AppConfig } from '../../types/app.types.js';
import {
  APIEntity,
  APIModuleEntity,
  APIPermissionEntity,
} from './entities/index.js';

export default class APIModule extends BaseModule {
  public readonly name = 'api';
  public readonly entities = {
    APIEntity,
    APIModuleEntity,
    APIPermissionEntity,
  };
  public readonly service: APIService;
  public readonly controller: APIController;
  public readonly router: Router;
  public readonly schemas = {
    apiKeyMetadataSchema,
    createdApiKeySchema,
    createApiKeySchema,
    updateApiKeySchema,
    availableAPIModuleSchema,
    apiModuleSchema,
    registerAPIModuleSchema,
  };
  public readonly routePath = '/api';
  public readonly ipLimiter: ApiKeyRateLimiter;
  public readonly keyLimiter: ApiKeyRateLimiter;
  private readonly createLimiter: ApiKeyRateLimiter;

  constructor(
    dataSource: DataSource,
    accessControl: AccessControlService,
    adminRoleSlug: string,
    limit: AppConfig['apiKeyRateLimit']
  ) {
    super();
    this.ipLimiter = new ApiKeyRateLimiter(
      limit.ipMax,
      limit.ipWindowMs,
      limit.maxEntries
    );
    this.keyLimiter = new ApiKeyRateLimiter(
      limit.keyMax,
      limit.keyWindowMs,
      limit.maxEntries
    );
    this.createLimiter = new ApiKeyRateLimiter(
      limit.createMax,
      limit.createWindowMs,
      limit.maxEntries
    );
    this.service = new APIService(
      dataSource.getRepository(this.entities.APIEntity),
      accessControl
    );
    this.controller = new APIController(
      this.service,
      this.createLimiter,
      adminRoleSlug
    );
    this.router = new Router({ name: this.name, routePath: this.routePath });
    const params = z.object({ id: z.uuid() });
    const json = (schema: z.ZodType) => ({ 'application/json': { schema } });
    this.router.register({
      path: '/modules',
      method: 'get',
      handler: this.controller.listModules,
      summary: 'List registered API key modules (administrator)',
      operationId: 'api:modules:list',
      protected: true,
      responses: {
        200: {
          description: 'Registered modules',
          content: json(apiModuleSchema.array()),
        },
        ...this.router.commonErrors,
      },
    });
    this.router.register({
      path: '/modules',
      method: 'post',
      handler: this.controller.registerModule,
      summary: 'Register an API key module (administrator)',
      operationId: 'api:modules:create',
      protected: true,
      request: {
        body: { required: true, content: json(registerAPIModuleSchema) },
      },
      responses: {
        201: {
          description: 'Registered module',
          content: json(apiModuleSchema),
        },
        ...this.router.writeErrors,
      },
    });
    this.router.register({
      path: '/modules/:id',
      method: 'delete',
      handler: this.controller.unregisterModule,
      summary: 'Remove an API key module (administrator)',
      operationId: 'api:modules:delete',
      protected: true,
      request: { params },
      responses: {
        204: { description: 'Module removed' },
        ...this.router.commonErrors,
      },
    });
    this.router.register({
      path: '/available-modules',
      method: 'get',
      handler: this.controller.availableModules,
      summary: 'List available API key modules and owner permissions',
      operationId: 'api:available-modules',
      protected: true,
      responses: {
        200: {
          description: 'Available modules',
          content: json(availableAPIModuleSchema.array()),
        },
        ...this.router.commonErrors,
      },
    });
    this.router.register({
      path: '/',
      method: 'get',
      handler: this.controller.list,
      summary: 'List own API keys',
      operationId: 'api:list',
      protected: true,
      responses: {
        200: {
          description: 'API keys',
          content: json(apiKeyMetadataSchema.array()),
        },
        ...this.router.commonErrors,
      },
    });
    this.router.register({
      path: '/',
      method: 'post',
      handler: this.controller.create,
      summary: 'Create API key; secret is returned only once',
      operationId: 'api:create',
      protected: true,
      request: { body: { required: true, content: json(createApiKeySchema) } },
      responses: {
        201: {
          description: 'Created API key',
          content: json(createdApiKeySchema),
        },
        429: this.router.rateLimitError,
        ...this.router.writeErrors,
      },
    });
    this.router.register({
      path: '/:id/revoke',
      method: 'post',
      handler: this.controller.revoke,
      summary: 'Revoke own API key',
      operationId: 'api:revoke',
      protected: true,
      request: { params },
      responses: {
        204: { description: 'API key revoked' },
        404: this.router.errors.notFound,
        ...this.router.commonErrors,
      },
    });
    this.router.register({
      path: '/:id',
      method: 'get',
      handler: this.controller.get,
      summary: 'Get own API key',
      operationId: 'api:get',
      protected: true,
      request: { params },
      responses: {
        200: { description: 'API key', content: json(apiKeyMetadataSchema) },
        404: this.router.errors.notFound,
        ...this.router.commonErrors,
      },
    });
    this.router.register({
      path: '/:id',
      method: 'patch',
      handler: this.controller.update,
      summary: 'Update own API key',
      operationId: 'api:update',
      protected: true,
      request: {
        params,
        body: { required: true, content: json(updateApiKeySchema) },
      },
      responses: {
        200: {
          description: 'Updated API key',
          content: json(apiKeyMetadataSchema),
        },
        404: this.router.errors.notFound,
        ...this.router.writeErrors,
      },
    });
  }

  public close(): void {
    this.ipLimiter.close();
    this.keyLimiter.close();
    this.createLimiter.close();
  }
}
