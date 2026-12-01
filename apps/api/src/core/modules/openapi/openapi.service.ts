import {
  OpenApiGeneratorV31,
  OpenAPIRegistry,
} from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';
import { patchIdSchema } from '@complete-web-app-boilerplate/shared/core/validation';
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
        if (route.documented === false) continue;

        route.routeConfig.path = route.routeConfig.path.replace(
          /:([a-zA-Z0-9_-]+)/g,
          '{$1}'
        );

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

  /** Registers the contract for authenticated administrative CRUD operations. */
  public registerCrudOpenApi(options: OpenapiRegisterOptions) {
    const {
      routePath,
      resource,
      tag,
      createSchema,
      updateSchema,
      responseBaseSchema,
      responseSchema,
      detailReturnsNotFound = true,
    } = options;
    const path = `/${routePath}`;
    const itemPath = `${path}/{id}`;
    const id = z.object({ id: z.string() });
    const tags = [tag];
    const security = this.bearerSecurity;
    const errors = this.errors;
    const commonErrors = {
      400: errors.badRequest,
      401: errors.unauthorized,
      403: errors.forbidden,
      500: errors.internal,
    };
    const writeErrors = {
      ...commonErrors,
      409: errors.conflict,
      413: errors.payloadTooLarge,
      422: errors.validation,
    };

    this.registry.registerPath({
      method: 'get',
      path,
      operationId: `list:${routePath}`,
      summary: `List ${tag.toLowerCase()}`,
      tags,
      security,
      responses: {
        200: {
          description: `List of ${tag.toLowerCase()}.`,
          content: {
            'application/json': { schema: z.array(responseBaseSchema) },
          },
        },
        ...commonErrors,
      },
    });
    this.registry.registerPath({
      method: 'get',
      path: itemPath,
      operationId: `get:${routePath}`,
      summary: `Get ${resource}`,
      tags,
      security,
      request: { params: id },
      responses: {
        200: {
          description: `Details of ${resource}.`,
          content: {
            'application/json': {
              schema: responseSchema ?? responseBaseSchema,
            },
          },
        },
        ...(detailReturnsNotFound && { 404: errors.notFound }),
        ...commonErrors,
      },
    });
    this.registry.registerPath({
      method: 'post',
      path,
      operationId: `create:${routePath}`,
      summary: `Create ${resource}`,
      tags,
      security,
      request: {
        body: {
          required: true,
          content: { 'application/json': { schema: createSchema } },
        },
      },
      responses: {
        201: {
          description: `Created ${resource}.`,
          content: {
            'application/json': {
              schema: responseSchema ?? responseBaseSchema,
            },
          },
        },
        ...writeErrors,
      },
    });
    this.registry.registerPath({
      method: 'patch',
      path: itemPath,
      operationId: `update:${routePath}`,
      summary: `Update ${resource}`,
      tags,
      security,
      request: {
        params: z.object({ id: patchIdSchema }),
        body: {
          required: true,
          content: { 'application/json': { schema: updateSchema } },
        },
      },
      responses: { 204: { description: 'Request completed.' }, ...writeErrors },
    });
    this.registry.registerPath({
      method: 'delete',
      path: itemPath,
      operationId: `delete:${routePath}`,
      summary: `Delete ${resource}`,
      tags,
      security,
      request: { params: id },
      responses: {
        204: { description: 'Resource deleted.' },
        404: errors.notFound,
        409: errors.conflict,
        ...commonErrors,
      },
    });
  }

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
