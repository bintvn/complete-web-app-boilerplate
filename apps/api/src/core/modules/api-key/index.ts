import type { DataSource } from 'typeorm';
import BaseModule from '../../base.module.js';
import ApiKeyService from './api-key.service.js';
import ApiKeyController from './api-key.controller.js';
import Router from '../../route.js';
import { ApiKeyRateLimiter } from './api-key-rate-limiter.js';
import {
  apiKeyMetadataSchema,
  createdApiKeySchema,
  createApiKeySchema,
  updateApiKeySchema,
  availableApiKeyModuleSchema,
  apiKeyModuleSchema,
  registerApiKeyModuleSchema,
} from '@complete-web-app-boilerplate/shared/core/modules/api-key';
import { z } from 'zod';
import type AccessControlService from '../access-control/access-control.service.js';
import type { AppConfig } from '../../types/app.types.js';
import {
  ApiKeyEntity,
  ApiKeyModuleEntity,
  ApiKeyPermissionEntity,
} from './entities/index.js';

export default class ApiKeyModule extends BaseModule {
  public readonly name = 'api-key';
  public readonly entities = {
    ApiKeyEntity,
    ApiKeyModuleEntity,
    ApiKeyPermissionEntity,
  };
  public readonly service: ApiKeyService;
  public readonly controller: ApiKeyController;
  public readonly router: Router;
  public readonly schema = {
    apiKeyMetadataSchema,
    createdApiKeySchema,
    createApiKeySchema,
    updateApiKeySchema,
    availableApiKeyModuleSchema,
    apiKeyModuleSchema,
    registerApiKeyModuleSchema,
  };
  public readonly routePath = '/api-key';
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
    this.service = new ApiKeyService(
      dataSource.getRepository(this.entities.ApiKeyEntity),
      accessControl
    );
    this.controller = new ApiKeyController(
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
      operationId: 'api-key:modules:list',
      protected: true,
      responses: {
        200: {
          description: 'Registered modules',
          content: json(apiKeyModuleSchema.array()),
        },
        ...this.router.commonErrors,
      },
    });
    this.router.register({
      path: '/modules',
      method: 'post',
      handler: this.controller.registerModule,
      summary: 'Register an API key module (administrator)',
      operationId: 'api-key:modules:create',
      protected: true,
      request: {
        body: { required: true, content: json(registerApiKeyModuleSchema) },
      },
      responses: {
        201: {
          description: 'Registered module',
          content: json(apiKeyModuleSchema),
        },
        ...this.router.writeErrors,
      },
    });
    this.router.register({
      path: '/modules/:id',
      method: 'delete',
      handler: this.controller.unregisterModule,
      summary: 'Remove an API key module (administrator)',
      operationId: 'api-key:modules:delete',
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
      operationId: 'api-key:available-modules',
      protected: true,
      responses: {
        200: {
          description: 'Available modules',
          content: json(availableApiKeyModuleSchema.array()),
        },
        ...this.router.commonErrors,
      },
    });
    this.router.register({
      path: '/',
      method: 'get',
      handler: this.controller.list,
      summary: 'List own API keys',
      operationId: 'api-key:list',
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
      operationId: 'api-key:create',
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
      operationId: 'api-key:revoke',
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
      operationId: 'api-key:get',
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
      operationId: 'api-key:update',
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
