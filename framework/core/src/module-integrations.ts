import type { NextFunction, Response } from 'express';
import type { BaseModule } from './base.module.js';
import type { RoutePermission } from './router.js';
import type {
  ApiKeyAuthContext,
  AuthenticatedRequest,
  BearerAuthLocals,
} from './types/auth.types.js';

type AuthMiddleware = (
  request: AuthenticatedRequest,
  response: Response<unknown, BearerAuthLocals>,
  next: NextFunction
) => void | Promise<void>;

export interface ApiKeyPermissionLookup {
  getKeyPermission(
    apiKeyId: string,
    moduleCode: string
  ): Promise<({ moduleId: string } & Record<RoutePermission, boolean>) | null>;
}

type RateLimiter = { consume(identifier: string): number | null };

export type AppModules = Record<string, BaseModule> & {
  authModule?: BaseModule & {
    services: { auth: { middleware: AuthMiddleware } };
  };
  accessControlModule?: BaseModule & {
    setModules(modules: Record<string, BaseModule>): void;
    service: {
      registerCacheSubscriber(): void;
      waitForCacheRefresh(): Promise<void>;
      readonly routePolicyVersion: number;
      getRoutePolicy(
        moduleCode: string,
        method: string,
        path: string
      ):
        | {
            protected: boolean;
            documented: boolean;
            sessionAllowed: boolean;
            apiKeyAllowed: boolean;
          }
        | undefined;
      middleware(
        route: {
          moduleCode: string;
          routePath: string;
          permission?: RoutePermission;
        },
        accessRole?: string,
        apiKeyService?: ApiKeyPermissionLookup
      ): AuthMiddleware;
    };
  };
  securityModule?: BaseModule & {
    service: {
      refreshCaches(): Promise<void>;
      blockedIP: { isBlocked(ip: string): Promise<boolean> };
      allowedOrigin: { isAllowed(origin: string): Promise<boolean> };
    };
  };
  apiModule?: BaseModule & {
    close(): void;
    service: ApiKeyPermissionLookup & {
      authenticate(apiKey: string): Promise<ApiKeyAuthContext>;
    };
    ipLimiter: RateLimiter;
    keyLimiter: RateLimiter;
  };
};
