import express, {
  type Express,
  type Request,
  type Response,
  type NextFunction,
  type Router as ExpressRouter,
  type RequestHandler,
} from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import { Scalar } from '@scalar/express-api-reference';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { type Server } from 'node:http';
import {
  AppError,
  AuthError,
  BadRequestError,
  ConflictError,
  ForbiddenError,
  InternalServerError,
  UnauthorizedError,
  isAppError,
  ValidationError,
  TooManyRequestsError,
  ServiceUnavailableError,
} from './errors.js';
import { QueryFailedError } from 'typeorm';
import type {
  AuthenticatedRequest,
  BearerAuthLocals,
} from './types/auth.types.js';
import { ZodError } from 'zod';
import {
  routeSecurity,
  type Route,
  type RouteAuth,
  type default as Router,
} from './router.js';
import {
  OpenApiGeneratorV31,
  OpenAPIRegistry,
} from '@asteasolutions/zod-to-openapi';
import type AuthModule from './modules/auth/index.js';
import type AccessControlModule from './modules/access-control/index.js';
import type SecurityModule from './modules/security/index.js';
import type APIModule from './modules/api/index.js';
import type BaseModule from './base.module.js';
import type { OpenAPIObjectConfigV31 } from '@asteasolutions/zod-to-openapi/dist/v3.1/openapi-generator.js';
import cookieParser from 'cookie-parser';
import type { AppConfig } from './types/app.types.js';

const safeRequestPath = (url: string) =>
  (url.split('?')[0] ?? '').replace(
    /sk_[0-9a-f]{32}_[0-9a-f]{64}/gi,
    '[REDACTED]'
  );
morgan.token<Request>('safe-path', (request) =>
  safeRequestPath(request.originalUrl)
);

export interface HTTPServerOptions {
  port: number;
  host: string;
  trustedProxies?: string[];
  cors?: cors.CorsOptions;
  cookiesOptions: AppConfig['auth']['cookie'];
  /**
   * Endpoint for OpenAPI document
   * @default '/openapi.json'
   */
  openapiPath?: string;
  /**
   * Endpoint for Scalar UI
   * @default '/docs'
   */
  scalarPath?: string;
  openapiGenerateDocumentConfig: OpenAPIObjectConfigV31;
  authModule?: AuthModule;
  accessControlModule?: AccessControlModule;
  securityModule?: SecurityModule;
  apiModule?: APIModule;
}

export default class HTTPServer {
  private modules = new Set<{ name: string; module: BaseModule }>();
  private express?: Express;
  private openApiRegistry?: OpenAPIRegistry;
  private routers: ExpressRouter = express.Router();
  private readonly expressRouters = new Set<ExpressRouter>();
  private isListening = false;
  public isStarting = false;
  public isStopping = false;
  public initialized = false;
  public server?: Server;
  private authModule?: AuthModule;
  private accessControlModule?: AccessControlModule;
  private document?: ReturnType<OpenApiGeneratorV31['generateDocument']>;
  private openApiRoutePolicyVersion?: number;

  constructor(private readonly options: HTTPServerOptions) {
    this.authModule = options.authModule;
    this.accessControlModule = options.accessControlModule;
    this.openApiRegistry = new OpenAPIRegistry();
  }

  async start(): Promise<void> {
    if (this.isListening || this.isStarting) return;

    this.isStarting = true;

    try {
      this.rebuildApp();

      await new Promise<void>((resolve, reject) => {
        if (!this.express) {
          reject(new HTTPServerStartUpFailed('Express is not initialized'));

          return;
        }

        const onError = (error: Error) => {
          reject(new HTTPServerStartUpFailed(error.message));
        };

        const server = this.express.listen(
          this.options.port,
          this.options.host,
          (error?: Error) => {
            server.off('error', onError);

            if (error) {
              reject(new HTTPServerStartUpFailed(error.message));

              return;
            }

            resolve();
          }
        );

        server.once('error', onError);

        server.on('close', () => {
          console.log('HTTP server closed');
        });

        this.server = server;
      });

      this.isListening = true;

      await this.serverInfo();
    } finally {
      this.isStarting = false;
    }
  }

  async stop(): Promise<void> {
    if (!this.isListening || this.isStopping) return;

    this.isStopping = true;

    try {
      await new Promise<void>((resolve, reject) => {
        if (!this.server) {
          resolve();
          return;
        }

        const forceCloseTimer = setTimeout(() => {
          this.server?.closeAllConnections();
        }, 5000);
        forceCloseTimer.unref();

        this.server.closeIdleConnections();

        this.server.close((err) => {
          clearTimeout(forceCloseTimer);
          if (err) {
            reject(err);
            return;
          }
          resolve();
        });
      });
    } finally {
      this.express = undefined;
      this.server = undefined;
      this.isStopping = false;
      this.isListening = false;
      this.initialized = false;
    }
  }

  async restart(): Promise<void> {
    await this.stop();
    await this.start();
  }

  private rebuildApp(): void {
    this.rebuildOpenapiRegistry();

    const app = express();

    app.set('trust proxy', this.options.trustedProxies ?? []);
    app.use(helmet());
    app.use(this.blockedIPMiddleware.bind(this));
    app.use(this.corsMiddleware.bind(this));
    app.use(compression());
    app.use(cookieParser(this.options.cookiesOptions.secret));
    app.use(
      morgan(
        ':date[iso] :remote-addr :remote-user ":method :safe-path HTTP/:http-version" :status :res[content-length] ":user-agent"'
      )
    );
    app.use(express.json());
    app.use(express.urlencoded({ extended: true }));
    app.use(this.middleware.bind(this));

    const openapiPath = this.options.openapiPath ?? '/openapi.json';
    const scalarPath = this.options.scalarPath ?? '/docs';
    const scalarAssetPath = `${scalarPath.replace(/\/$/, '')}/assets`;
    const title = this.options.openapiGenerateDocumentConfig.info.title;
    const scalarDist = path.dirname(
      fileURLToPath(import.meta.resolve('@scalar/api-reference'))
    );

    app.get(openapiPath, (_req, res) => {
      res.json(this.generateDocument());
    });
    app.use(scalarAssetPath, express.static(path.join(scalarDist, 'browser')));
    app.use(scalarPath, (_req, res, next) => {
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self';"
      );
      next();
    });
    app.use(
      scalarPath,
      Scalar({
        title,
        pageTitle: title,
        metaData: {
          title,
          description: `${title} API Reference and Documentation`,
        },
        url: openapiPath,
        cdn: `${scalarAssetPath}/standalone.js`,
        showDeveloperTools: 'localhost',
        withDefaultFonts: false,
      })
    );

    app.use((req, res, next) => {
      this.routers(req, res, next);
    });

    app.use(this.notFoundHandler.bind(this));
    app.use(this.errorHandler.bind(this));

    this.express = app;
    this.initialized = true;
  }

  private async blockedIPMiddleware(
    request: Request,
    _response: Response,
    next: NextFunction
  ): Promise<void> {
    const security = this.options.securityModule?.service;

    if (!security || !request.ip) {
      next();

      return;
    }

    try {
      const ip = request.ip;
      const normalized = ip.replace(/^::ffff:(?=\d+\.\d+\.\d+\.\d+$)/i, '');

      if (
        (await security.blockedIP.isBlocked(ip)) ||
        (normalized !== ip && (await security.blockedIP.isBlocked(normalized)))
      ) {
        throw new ForbiddenError('IP address is blocked', 'IP_BLOCKED');
      }

      next();
    } catch (error) {
      next(error);
    }
  }

  private async corsMiddleware(
    request: Request,
    response: Response,
    next: NextFunction
  ): Promise<void> {
    const security = this.options.securityModule?.service;

    if (!security) {
      response.locals.securityOriginAllowed = false;
      cors({ ...this.options.cors, origin: false })(request, response, next);

      return;
    }

    try {
      const origin = request.get('origin');
      const allowed = origin
        ? await security.allowedOrigin.isAllowed(origin)
        : false;

      response.locals.securityOriginAllowed = allowed;

      cors({ ...this.options.cors, origin: allowed ? origin : false })(
        request,
        response,
        next
      );
    } catch (error) {
      next(error);
    }
  }

  private getEffectiveRoutePolicy(
    router: Router,
    route: Pick<Route, 'method' | 'path' | 'auth' | 'documented'>
  ): { auth: RouteAuth; documented: boolean } | undefined {
    if (!this.accessControlModule)
      return {
        auth: route.auth ?? false,
        documented: route.documented ?? true,
      };

    const policy = this.accessControlModule.service.getRoutePolicy(
      router.name,
      route.method,
      route.path
    );

    if (!policy) return;

    const auth: RouteAuth = policy.protected ? [] : false;

    if (auth !== false) {
      if (policy.sessionAllowed) auth.push('session');
      if (policy.apiKeyAllowed) auth.push('api-key');
    }

    return { auth, documented: policy.documented };
  }

  private routerToExpressRouter(router: Router): ExpressRouter {
    const expressRouter = express.Router();
    const routePath = this.normalizePath(router.routePath);
    const moduleRouter = express.Router();

    for (const entry of router.entries) {
      if (entry.type === 'middleware') {
        moduleRouter.use(this.normalizePath(entry.path), entry.handler);
      } else {
        const { route } = entry;
        const path = this.normalizePath(route.path).replace(
          /\{([A-Za-z_][A-Za-z0-9_]*)\}/g,
          ':$1'
        );

        const authMiddleware = this.authModule?.service.middleware;
        const accessMiddleware = this.accessControlModule?.service.middleware(
          {
            moduleCode: router.name,
            routePath: route.path,
            permission: route.permission,
          },
          undefined,
          this.options.apiModule?.service
        );
        const resolveProtection: RequestHandler = (request, response, next) => {
          const policy = this.getEffectiveRoutePolicy(router, route);
          if (!policy) {
            next(
              new ServiceUnavailableError('Route configuration is unavailable')
            );
            return;
          }

          const { auth } = policy;

          response.locals.routeAuth = auth;

          if (auth !== false) {
            if (auth.length === 0) {
              next(new ForbiddenError('No authentication methods are enabled'));
              return;
            }

            const authorization = request.headersDistinct.authorization ?? [];
            const apiKeys = request.headersDistinct['x-api-key'] ?? [];

            if (authorization.length > 0 && apiKeys.length > 0) {
              next(
                new BadRequestError(
                  'Multiple authentication credentials',
                  undefined,
                  'AMBIGUOUS_CREDENTIALS'
                )
              );

              return;
            }

            if (
              apiKeys.length > 1 ||
              (apiKeys.length === 1 &&
                (!apiKeys[0]?.trim() || apiKeys[0].includes(',')))
            ) {
              next(
                new BadRequestError(
                  'Malformed API key header',
                  undefined,
                  'API_KEY_HEADER_INVALID'
                )
              );

              return;
            }
          }

          next();
        };
        const authenticate: RequestHandler = async (
          request: AuthenticatedRequest,
          response,
          next
        ) => {
          const auth = response.locals.routeAuth as RouteAuth;

          if (auth === false) {
            next();

            return;
          }

          const apiKey = request.headersDistinct['x-api-key']?.[0];

          if (apiKey !== undefined) {
            if (
              !auth.includes('api-key') ||
              !this.options.apiModule ||
              !accessMiddleware
            ) {
              next(new UnauthorizedError('Invalid API key', 'API_KEY_INVALID'));

              return;
            }

            const apiModule = this.options.apiModule;
            const ipRetry = apiModule.ipLimiter.consume(
              request.ip ?? 'unknown'
            );

            if (ipRetry !== null) {
              response.set('Retry-After', String(ipRetry));

              next(new TooManyRequestsError());

              return;
            }

            try {
              const identity = await apiModule.service.authenticate(apiKey);
              const retry = apiModule.keyLimiter.consume(identity.apiKeyId);

              if (retry !== null) {
                response.set('Retry-After', String(retry));

                next(new TooManyRequestsError());

                return;
              }

              request.auth = identity;

              next();
            } catch (error) {
              next(error);
            }

            return;
          }

          if (!auth.includes('session')) {
            next(new UnauthorizedError('Invalid API key', 'API_KEY_INVALID'));

            return;
          }

          if (!authMiddleware) {
            next(new UnauthorizedError('Authentication is unavailable'));

            return;
          }

          return authMiddleware(request, response, next);
        };
        const conditional =
          (middleware?: RequestHandler): RequestHandler =>
          (request, response, next) => {
            if (response.locals.routeAuth === false || !middleware) {
              next();
              return;
            }
            return middleware(request, response, next);
          };

        moduleRouter[route.method](
          path,
          resolveProtection,
          authenticate,
          conditional(accessMiddleware),
          route.handler
        );
      }
    }

    expressRouter.use(routePath, moduleRouter);

    return expressRouter;
  }

  public module = {
    add: (modules: Record<string, BaseModule>): void => {
      for (const module of Object.entries(modules)) {
        this.modules.add({ name: module[0], module: module[1] });

        if (module[1].router) {
          this.router.add(module[1].router);
        }

        if (module[1].routers) {
          for (const router of Object.values(module[1].routers)) {
            this.router.add(router);
          }
        }
      }

      this.rebuildOpenapiRegistry();
    },
    delete: (modules: Record<string, BaseModule>): void => {
      const moduleNotFound: { name: string; module: BaseModule }[] = [];

      for (const module of Object.entries(modules)) {
        if (!this.modules.has({ name: module[0], module: module[1] })) {
          moduleNotFound.push({ name: module[0], module: module[1] });
        }
      }

      if (moduleNotFound.length > 0) {
        throw new InternalServerError(
          `Module(s) not found: ${moduleNotFound.map((m) => m.name).join(', ')}`
        );
      }

      for (const module of Object.entries(modules)) {
        this.modules.delete({ name: module[0], module: module[1] });

        if (module[1].router) {
          this.router.delete(module[1].router);
        }

        if (module[1].routers) {
          for (const router of Object.values(module[1].routers)) {
            this.router.delete(router);
          }
        }
      }

      this.rebuildOpenapiRegistry();
    },
  };

  private router = {
    add: (router: Router): void => {
      const expressRouter = this.routerToExpressRouter(router);

      if (this.expressRouters.has(expressRouter)) return;

      this.expressRouters.add(expressRouter);
      this.routers.use(expressRouter);
    },
    delete: (router: Router): void => {
      const expressRouter = this.routerToExpressRouter(router);

      if (!this.expressRouters.delete(expressRouter)) return;

      const freshRoot = express.Router();

      for (const r of this.expressRouters) {
        freshRoot.use(r);
      }

      this.routers = freshRoot;
    },
  };

  public generateDocument(): ReturnType<
    OpenApiGeneratorV31['generateDocument']
  > {
    if (
      this.openApiRoutePolicyVersion !==
      this.accessControlModule?.service.routePolicyVersion
    )
      this.rebuildOpenapiRegistry();

    if (!this.openApiRegistry)
      throw new InternalServerError('OpenAPI registry is not initialized');

    this.document ??= new OpenApiGeneratorV31(
      this.openApiRegistry.definitions
    ).generateDocument(this.options.openapiGenerateDocumentConfig);
    return this.document;
  }

  private rebuildOpenapiRegistry() {
    const registry = new OpenAPIRegistry();

    registry.registerComponent('securitySchemes', 'bearerAuth', {
      type: 'http',
      scheme: 'bearer',
      bearerFormat: 'JWT',
    });
    registry.registerComponent('securitySchemes', 'apiKeyAuth', {
      type: 'apiKey',
      in: 'header',
      name: 'X-API-Key',
    });

    for (const { module } of this.modules) {
      const routers = new Set(Object.values(module.routers ?? {}));
      if (module.router) routers.add(module.router);
      this.registerOpenapiRoutes(registry, routers);
    }

    this.openApiRegistry = registry;
    this.openApiRoutePolicyVersion =
      this.accessControlModule?.service.routePolicyVersion;
    this.document = undefined;
  }

  private registerOpenapiRoutes(
    registry: OpenAPIRegistry,
    routers: Iterable<Router>
  ) {
    for (const router of routers) {
      for (const route of router.routes) {
        const policy = this.getEffectiveRoutePolicy(router, route);

        if (!policy?.documented) continue;

        const { auth } = policy;
        const accessDenied = auth !== false && auth.length === 0;
        const responses =
          auth !== false && auth.includes('api-key')
            ? { ...route.responses, 429: router.rateLimitError }
            : route.responses;
        registry.registerPath({
          ...route.routeConfig,
          security: accessDenied ? undefined : routeSecurity(auth),
          responses: accessDenied
            ? {
                403: {
                  ...router.errors.forbidden,
                  description:
                    'Access is denied because no authentication methods are enabled.',
                },
              }
            : responses,
          path: route.routeConfig.path.replace(/:([a-zA-Z0-9_-]+)/g, '{$1}'),
        });
      }
    }
  }

  private middleware(request: Request, response: Response, next: NextFunction) {
    response.setHeader('X-Powered-By', 'bintvn.com');

    if (
      process.env.REDIRECT_TRAILING_SLASH === 'true' &&
      request.path.endsWith('/') &&
      request.path.length > 1
    ) {
      const queryIndex = request.originalUrl.indexOf('?');
      const query =
        queryIndex !== -1 ? request.originalUrl.slice(queryIndex) : '';
      const safePath =
        request.path.replace(/[\\/]+/g, '/').replace(/\/$/, '') || '/';

      response.redirect(308, safePath + query);

      return;
    }

    next();
  }

  private notFoundHandler(request: Request, response: Response) {
    response.status(404).json({
      success: false,
      code: 'ROUTE_NOT_FOUND',
      message: `Route ${request.method} ${safeRequestPath(request.path)} not found`,
    });
  }

  private errorHandler(
    caughtError: unknown,
    _req: Request,
    res: Response<unknown, BearerAuthLocals>,
    next: NextFunction
  ) {
    if (res.headersSent) {
      next(caughtError);
      return;
    }

    const error = this.normalizeError(caughtError);

    if (isAppError(error) || error instanceof AuthError) {
      const { bearerCredentials } = res.locals;

      if (error.statusCode === 401 && bearerCredentials) {
        res.set(
          'WWW-Authenticate',
          bearerCredentials === 'provided' && error.code !== 'TOKEN_MISSING'
            ? 'Bearer error="invalid_token"'
            : 'Bearer'
        );
      } else if (
        error.statusCode === 400 &&
        bearerCredentials === 'malformed'
      ) {
        res.set('WWW-Authenticate', 'Bearer error="invalid_request"');
      }

      res.status(error.statusCode).json({
        error: error.message,
        code: error.code,
        ...(isAppError(error) &&
          error.details !== undefined && { details: error.details }),
      });

      return;
    }

    if (error instanceof ZodError) {
      res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        errors: error.issues,
      });

      return;
    }

    if (error instanceof QueryFailedError) {
      // Driver errors can contain SQL parameters, including credential hashes.
      const driverError: unknown = error.driverError;
      const code =
        driverError &&
        typeof driverError === 'object' &&
        'code' in driverError &&
        typeof driverError.code === 'string' &&
        /^[A-Z0-9_]+$/.test(driverError.code)
          ? driverError.code
          : 'QUERY_FAILED';
      console.error('Unhandled database error:', code);
    } else {
      console.error('Unhandled error:', error);
    }

    res.status(500).json({
      success: false,
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Internal server error',
    });
  }

  private async serverInfo(print = true) {
    let messageInfo = `\nServer started. Your host is available at:\n\n`;

    if (this.options.host === '0.0.0.0' || this.options.host === '*') {
      const { networkInterfaces } = await import('node:os');

      for (const network of Object.entries(networkInterfaces())) {
        const addresses = network[1];

        if (!addresses) continue;

        for (const info of addresses) {
          if (info.family === 'IPv4') {
            if (this.options.port === 80 || this.options.port === 443) {
              messageInfo += ` - http://${info.address}\n`;
            } else {
              messageInfo += ` - http://${info.address}:${this.options.port.toString()}\n`;
            }
          }
        }
      }

      return;
    }

    if (this.options.port === 80 || this.options.port === 443) {
      messageInfo += ` - http://${this.options.host}\n`;
    } else {
      messageInfo += ` - http://${this.options.host}:${this.options.port.toString()}\n`;
    }

    if (print) console.log(messageInfo);

    return messageInfo;
  }

  private normalizeError(error: unknown) {
    if (
      error instanceof SyntaxError &&
      'type' in error &&
      error.type === 'entity.parse.failed'
    ) {
      return new BadRequestError('Malformed JSON');
    }

    if (
      error instanceof Error &&
      'status' in error &&
      error.status === 413 &&
      'type' in error &&
      (error.type === 'entity.too.large' ||
        error.type === 'parameters.too.many')
    ) {
      return new AppError('Request body is too large', 413, {
        code: 'PAYLOAD_TOO_LARGE',
      });
    }

    const driverError: unknown =
      error instanceof QueryFailedError ? error.driverError : undefined;
    if (
      driverError &&
      typeof driverError === 'object' &&
      'code' in driverError
    ) {
      switch (driverError.code) {
        case 'ER_DUP_ENTRY':
          return new ConflictError(
            'A record with the same unique value already exists'
          );
        case 'ER_ROW_IS_REFERENCED_2':
          return new ConflictError('This record is still referenced');
        case 'ER_NO_REFERENCED_ROW_2':
          return new ValidationError('A referenced record does not exist');
      }
    }

    return error;
  }

  private normalizePath = (path: string) =>
    `/${path.split('/').filter(Boolean).join('/')}`;
}

export class HTTPServerStartUpFailed extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'HTTPServerStartUpFailed';

    Object.setPrototypeOf(this, HTTPServerStartUpFailed.prototype);
    Error.captureStackTrace(this, HTTPServerStartUpFailed);
  }
}
