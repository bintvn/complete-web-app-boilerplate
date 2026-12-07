import type {
  ResponseConfig,
  RouteConfig,
  ZodRequestBody,
} from '@asteasolutions/zod-to-openapi';
import type {
  OpenAPIRegistry,
  RouteParameter,
} from '@asteasolutions/zod-to-openapi/dist/openapi-registry.js';
import type { ReferenceObject } from '@asteasolutions/zod-to-openapi/dist/types.js';
import { apiErrorSchema } from '@complete-web-app-boilerplate/shared/core/modules/openapi';
import { patchIdSchema } from '@complete-web-app-boilerplate/shared/core/validation';
import type { Request, Response, NextFunction, RequestHandler } from 'express';
import z from 'zod';
import type { AuthenticatedRequest } from './types/auth.types.js';

type DefaultParams = Request['params'];

export type AuthMethod = 'session' | 'api-key';
export type RouteAuth = false | AuthMethod[];
export type RoutePermission =
  'canCreate' | 'canRead' | 'canUpdate' | 'canDelete';

export function normalizeRouteAuth(route: {
  auth?: RouteAuth;
  protected?: boolean;
}): RouteAuth {
  if (route.auth !== undefined) {
    if (
      route.auth !== false &&
      (route.auth.length === 0 ||
        new Set(route.auth).size !== route.auth.length ||
        route.auth.some(
          (method) => !new Set<string>(['session', 'api-key']).has(method)
        ))
    ) {
      throw new Error('Invalid route authentication methods');
    }
    if (
      route.protected !== undefined &&
      route.protected !== (route.auth !== false)
    ) {
      throw new Error('Conflicting route auth and protected settings');
    }
    return route.auth;
  }
  return route.protected ? ['session'] : false;
}

export function routeSecurity(auth: RouteAuth): Record<string, string[]>[] {
  return auth === false
    ? []
    : auth.map((method) => ({
        [method === 'session' ? 'bearerAuth' : 'apiKeyAuth']: [],
      }));
}

export type Route<P = DefaultParams> = {
  path: string;
  method:
    'get' | 'post' | 'put' | 'patch' | 'delete' | 'head' | 'options' | 'trace';
  handler: RouteHandler<P>;
  routeConfig: RouteConfig;
  protected?: boolean;
  auth?: RouteAuth;
  permission?: RoutePermission;
  documented?: boolean;
  summary: string;
  description?: string;
  operationId: string;
  request?: {
    body?: ZodRequestBody;
    params?: RouteParameter;
    query?: RouteParameter;
    cookies?: RouteParameter;
    headers?: RouteParameter;
  };
  responses: {
    [statusCode: string]: ResponseConfig | ReferenceObject;
  };
};

const documentedApiErrorSchema = apiErrorSchema.meta({ id: 'ApiError' });

export type RouteHandler<P = DefaultParams> = (
  request: AuthenticatedRequest<P>,
  response: Response,
  next?: NextFunction
) => void | Promise<void>;

export type RouterOptions = {
  name: string;
  routePath: string;
};

type RegisterDocsOptions = {
  protected?: boolean;
  routePath: string;
  resource: string;
  tag: string;
  createSchema: z.ZodType;
  updateSchema: z.ZodType;
  responseBaseSchema: z.ZodType;
  responseSchema?: z.ZodType;
  detailReturnsNotFound?: boolean;
};

export class Router {
  public readonly name: string;
  public readonly routePath: string;
  public readonly routes: Route<never>[] = [];
  public readonly entries: (
    | { type: 'route'; route: Route<never> }
    | { type: 'middleware'; path: string; handler: RequestHandler }
  )[] = [];

  constructor(public readonly options: RouterOptions) {
    this.name = options.name;
    this.routePath = options.routePath;
  }

  public register<P = DefaultParams>(route: Omit<Route<P>, 'routeConfig'>) {
    const auth = normalizeRouteAuth(route);
    const responses =
      auth !== false && auth.includes('api-key')
        ? { ...route.responses, 429: this.rateLimitError }
        : route.responses;
    const path =
      route.path === '/'
        ? this.options.routePath
        : `${this.options.routePath}${route.path}`;
    const tags = [
      this.options.name.charAt(0).toUpperCase() + this.options.name.slice(1),
    ];

    const newRoute: Route<P> = {
      ...route,
      auth,
      documented: route.documented ?? true,
      routeConfig: {
        tags,
        method: route.method,
        path,
        summary: route.summary,
        description: route.description,
        operationId: route.operationId,
        security: routeSecurity(auth),
        request: route.request,
        responses,
      },
    };

    this.routes.push(newRoute);
    this.entries.push({ type: 'route', route: newRoute });
  }

  public use<P>(path: string, handler: RequestHandler<P>) {
    this.entries.push({
      type: 'middleware',
      path,
      handler: handler as unknown as RequestHandler,
    });
  }

  public delete(path: string) {
    const index = this.routes.findIndex((route) => route.path === path);
    if (index === -1) return;
    const [route] = this.routes.splice(index, 1);
    const entryIndex = this.entries.findIndex(
      (entry) => entry.type === 'route' && entry.route === route
    );
    if (entryIndex !== -1) this.entries.splice(entryIndex, 1);
  }

  public registerDocs(
    options: RegisterDocsOptions,
    openapiRegisterPath: OpenAPIRegistry['registerPath']
  ) {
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
    const security = options.protected ? [{ bearerAuth: [] }] : [];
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

    openapiRegisterPath({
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
    openapiRegisterPath({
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
    openapiRegisterPath({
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
    openapiRegisterPath({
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
    openapiRegisterPath({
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

  private jsonResponse(description: string, schema: z.ZodType) {
    return { description, content: { 'application/json': { schema } } };
  }

  public get rateLimitError(): ResponseConfig {
    return {
      ...this.jsonResponse('Rate limit exceeded.', documentedApiErrorSchema),
      headers: { 'Retry-After': { schema: { type: 'integer', minimum: 1 } } },
    };
  }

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

  public get commonErrors() {
    return {
      400: this.errors.badRequest,
      401: this.errors.unauthorized,
      403: this.errors.forbidden,
      500: this.errors.internal,
    };
  }

  public get writeErrors() {
    return {
      ...this.commonErrors,
      409: this.errors.conflict,
      413: this.errors.payloadTooLarge,
      422: this.errors.validation,
    };
  }

  private authenticateHeader = {
    'WWW-Authenticate': { schema: { type: 'string' as const } },
  };
}

export default Router;
