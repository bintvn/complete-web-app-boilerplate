import type { DataSource } from 'typeorm';
import { BaseModule } from '@complete-web-app-boilerplate/core';
import APIService from './api.service.js';
import APIController from './api.controller.js';
import { Router } from '@complete-web-app-boilerplate/core';
import { ApiKeyRateLimiter } from './api-rate-limiter.js';
import {
  apiKeyMetadataSchema,
  createdApiKeySchema,
  createApiKeySchema,
  updateApiKeySchema,
  availableAPIModuleSchema,
  apiModuleSchema,
  registerAPIModuleSchema,
} from './api.schema.js';
import { z } from 'zod';
import type { AccessControlService } from '@complete-web-app-boilerplate/access-control';
import {
  APIEntity,
  APIModuleEntity,
  APIPermissionEntity,
} from './entities/index.js';

export type APIModuleOptions = {
  adminSlug: string;
  ipMax: number;
  ipWindowMs: number;
  keyMax: number;
  keyWindowMs: number;
  createMax: number;
  createWindowMs: number;
  maxEntries: number;
};

const defaultOptions: APIModuleOptions = {
  adminSlug: 'admin',
  ipMax: 120,
  ipWindowMs: 60_000,
  keyMax: 600,
  keyWindowMs: 60_000,
  createMax: 5,
  createWindowMs: 3_600_000,
  maxEntries: 10_000,
};

export class APIModule extends BaseModule {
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
  private readonly options: APIModuleOptions;

  constructor(
    dataSource: DataSource,
    options: Partial<APIModuleOptions>,
    accessControlService: AccessControlService,
    adminRoleSlug: string
  ) {
    super();
    this.options = { ...options, ...defaultOptions };
    this.ipLimiter = new ApiKeyRateLimiter(
      this.options.ipMax,
      this.options.ipWindowMs,
      this.options.maxEntries
    );
    this.keyLimiter = new ApiKeyRateLimiter(
      this.options.keyMax,
      this.options.keyWindowMs,
      this.options.maxEntries
    );
    this.createLimiter = new ApiKeyRateLimiter(
      this.options.createMax,
      this.options.createWindowMs,
      this.options.maxEntries
    );
    this.service = new APIService(
      dataSource,
      dataSource.getRepository(this.entities.APIEntity),
      dataSource.getRepository(this.entities.APIPermissionEntity),
      dataSource.getRepository(this.entities.APIModuleEntity),
      accessControlService
    );
    this.controller = new APIController(
      this.service,
      this.createLimiter,
      adminRoleSlug
    );
    this.router = new Router({ name: 'API', routePath: this.routePath });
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

export default APIModule;

export * from './entities/index.js';
