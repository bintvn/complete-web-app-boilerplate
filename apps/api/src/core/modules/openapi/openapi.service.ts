import {
  OpenApiGeneratorV31,
  OpenAPIRegistry,
} from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';
import { apiErrorSchema } from '@complete-web-app-boilerplate/shared/core/modules/openapi';
import { CoreBaseService } from '../../core-base.service.js';
import type BaseModule from '../../base.module.js';

const documentedApiErrorSchema = apiErrorSchema.meta({ id: 'ApiError' });

export type OpenapiServiceOptions = {
  openapi: string;
  info: {
    title: string;
    version: string;
    description?: string;
    contact?: { name?: string; email?: string; url?: string };
    license?: {
      name: string;
      identifier?: string;
      url?: string;
    };
    termsOfService?: string;
  };
  servers?: {
    url: string;
    description?: string;
    variables?: {
      [v: string]: {
        default: string | number | boolean;
        description?: string | undefined;
        enum?: string[] | boolean[] | number[] | undefined;
      };
    };
  }[];
};

export type OpenapiRegisterOptions = {
  routePath: string;
  resource: string;
  tag: string;
  createSchema: z.ZodType;
  updateSchema: z.ZodType;
  responseBaseSchema: z.ZodType;
  responseSchema?: z.ZodType;
  detailReturnsNotFound?: boolean;
};

export default class OpenapiService extends CoreBaseService {
  name = 'openapi';
  private readonly registryInstance: OpenAPIRegistry;

  constructor(private readonly options: OpenapiServiceOptions) {
    super();

    this.registryInstance = new OpenAPIRegistry();
    this.registryInstance.registerComponent('securitySchemes', 'bearerAuth', {
      type: 'http',
      scheme: 'bearer',
      bearerFormat: 'JWT',
    });
  }

  get registry() {
    return this.registryInstance;
  }

  get bearerSecurity() {
    return [{ bearerAuth: [] }];
  }

  public register(modules: BaseModule[]) {
    for (const module of modules) {
      if (!module.routePath || !module.router) continue;
      if (!module.schema) continue;

      for (const route of module.router.routes) {
        this.registryInstance.registerPath(route.routeConfig);
      }
    }
  }

  public jsonResponse(description: string, schema: z.ZodType) {
    return { description, content: { 'application/json': { schema } } };
  }

  public generateDocument = () => {
    return new OpenApiGeneratorV31(
      this.registryInstance.definitions
    ).generateDocument(this.options);
  };

  /** Returns the shared response descriptions for API errors. */
  get errors() {
    return {
      badRequest: {
        ...this.jsonResponse('Malformed request.', documentedApiErrorSchema),
        headers: this.authenticateHeader,
      },
      unauthorized: {
        ...this.jsonResponse(
          'A valid Bearer access token is required.',
          documentedApiErrorSchema
        ),
        headers: this.authenticateHeader,
      },
      forbidden: this.jsonResponse(
        'The account lacks permission for this operation.',
        documentedApiErrorSchema
      ),
      notFound: this.jsonResponse(
        'Resource not found.',
        documentedApiErrorSchema
      ),
      conflict: this.jsonResponse(
        'Resource conflicts with an existing record or reference.',
        documentedApiErrorSchema
      ),
      payloadTooLarge: this.jsonResponse(
        'The request body is too large.',
        documentedApiErrorSchema
      ),
      validation: this.jsonResponse(
        'The request failed validation.',
        documentedApiErrorSchema
      ),
      internal: this.jsonResponse(
        'Internal server error.',
        documentedApiErrorSchema
      ),
    };
  }

  private authenticateHeader = {
    'WWW-Authenticate': { schema: { type: 'string' as const } },
  };
}
