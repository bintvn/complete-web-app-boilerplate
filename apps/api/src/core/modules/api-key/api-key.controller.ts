import type { Response } from 'express';
import BaseController from '../../base.controller.js';
import type { AuthenticatedRequest } from '../../types/auth.types.js';
import { toResponse } from '../../response-serializer.js';
import {
  apiKeyMetadataSchema,
  createdApiKeySchema,
  createApiKeySchema,
  updateApiKeySchema,
  availableApiKeyModuleSchema,
  apiKeyModuleSchema,
  registerApiKeyModuleSchema,
} from '@complete-web-app-boilerplate/shared/core/modules/api-key';
import type ApiKeyService from './api-key.service.js';
import { ApiKeyRateLimiter } from './api-key-rate-limiter.js';
import { ForbiddenError, TooManyRequestsError } from '../../errors.js';

export default class ApiKeyController extends BaseController<ApiKeyService> {
  constructor(
    service: ApiKeyService,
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
      toResponse(apiKeyModuleSchema.array(), await this.service.listModules())
    );
  };

  public registerModule = async (
    request: AuthenticatedRequest,
    response: Response
  ) => {
    this.requireAdmin(request);
    const input = this.parseBody(registerApiKeyModuleSchema, request.body);
    response
      .status(201)
      .json(
        toResponse(
          apiKeyModuleSchema,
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
        await this.service.list(auth.userId)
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
        availableApiKeyModuleSchema.array(),
        await this.service.availableModules(auth.userId)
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
          auth.userId,
          this.parsePatchId(request.params.id)
        )
      )
    );
  };

  public create = async (request: AuthenticatedRequest, response: Response) => {
    const auth = this.requireAuth(request);
    const retryAfter = this.createLimiter.consume(auth.userId);
    if (retryAfter !== null) {
      response.set('Retry-After', String(retryAfter));
      throw new TooManyRequestsError('API key creation rate limit exceeded');
    }
    const input = this.parseBody(createApiKeySchema, request.body);
    const key = await this.service.create(auth.userId, input);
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
          auth.userId,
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
      auth.userId,
      this.parsePatchId(request.params.id)
    );
    response.status(204).send();
  };
}
