import type { Response } from 'express';
import type { AuthenticatedRequest } from '@complete-web-app-boilerplate/core';
import { toResponse } from '@complete-web-app-boilerplate/core';
import {
  apiKeyMetadataSchema,
  createdApiKeySchema,
  createApiKeySchema,
  updateApiKeySchema,
  availableAPIModuleSchema,
  apiModuleSchema,
  registerAPIModuleSchema,
} from './api.schema.js';
import type APIService from './api.service.js';
import { ApiKeyRateLimiter } from './api-rate-limiter.js';
import {
  ForbiddenError,
  TooManyRequestsError,
} from '@complete-web-app-boilerplate/core';
import { BaseController } from '@complete-web-app-boilerplate/core';

export default class APIController extends BaseController<APIService> {
  public readonly name = 'api';

  constructor(
    service: APIService,
    private readonly createLimiter: ApiKeyRateLimiter,
    private readonly adminRoleSlug: string
  ) {
    super(service);
  }
  private requireAdmin(request: AuthenticatedRequest) {
    const auth = this.requireAuth(request);
    if (!auth.roles.includes(this.adminRoleSlug))
      throw new ForbiddenError('Administrator role required');
  }

  public listModules = async (
    request: AuthenticatedRequest,
    response: Response
  ) => {
    this.requireAdmin(request);
    response.json(
      toResponse(apiModuleSchema.array(), await this.service.listModules())
    );
  };

  public registerModule = async (
    request: AuthenticatedRequest,
    response: Response
  ) => {
    this.requireAdmin(request);
    const input = this.parseBody(registerAPIModuleSchema, request.body);
    response
      .status(201)
      .json(
        toResponse(
          apiModuleSchema,
          await this.service.registerModule(input.moduleId)
        )
      );
  };

  public unregisterModule = async (
    request: AuthenticatedRequest<{ id: string }>,
    response: Response
  ) => {
    this.requireAdmin(request);
    await this.service.unregisterModule(this.parsePatchId(request.params.id));
    response.status(204).send();
  };
  public list = async (request: AuthenticatedRequest, response: Response) => {
    const auth = this.requireAuth(request);
    response.json(
      toResponse(
        apiKeyMetadataSchema.array(),
        await this.service.list(auth.accountId)
      )
    );
  };

  public availableModules = async (
    request: AuthenticatedRequest,
    response: Response
  ) => {
    const auth = this.requireAuth(request);
    response.json(
      toResponse(
        availableAPIModuleSchema.array(),
        await this.service.availableModules(auth.accountId)
      )
    );
  };

  public get = async (
    request: AuthenticatedRequest<{ id: string }>,
    response: Response
  ) => {
    const auth = this.requireAuth(request);
    response.json(
      toResponse(
        apiKeyMetadataSchema,
        await this.service.get(
          auth.accountId,
          this.parsePatchId(request.params.id)
        )
      )
    );
  };

  public create = async (request: AuthenticatedRequest, response: Response) => {
    const auth = this.requireAuth(request);
    const retryAfter = this.createLimiter.consume(auth.accountId);
    if (retryAfter !== null) {
      response.set('Retry-After', String(retryAfter));
      throw new TooManyRequestsError('API key creation rate limit exceeded');
    }
    const input = this.parseBody(createApiKeySchema, request.body);
    const key = await this.service.create(auth.accountId, input);
    response
      .set('Cache-Control', 'no-store')
      .status(201)
      .json(toResponse(createdApiKeySchema, key));
  };

  public update = async (
    request: AuthenticatedRequest<{ id: string }>,
    response: Response
  ) => {
    const auth = this.requireAuth(request);
    const input = this.parseBody(updateApiKeySchema, request.body);
    response.json(
      toResponse(
        apiKeyMetadataSchema,
        await this.service.update(
          auth.accountId,
          this.parsePatchId(request.params.id),
          input
        )
      )
    );
  };

  public revoke = async (
    request: AuthenticatedRequest<{ id: string }>,
    response: Response
  ) => {
    const auth = this.requireAuth(request);
    await this.service.revoke(
      auth.accountId,
      this.parsePatchId(request.params.id)
    );
    response.status(204).send();
  };
}
