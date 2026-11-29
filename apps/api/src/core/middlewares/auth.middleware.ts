import type { NextFunction, Request, Response } from 'express';
import { AuthError, ForbiddenError } from '../errors.js';
import type { AccessTokenPayload } from '../types/auth.types.js';
import { verifyAccessToken } from '../utils/verify-access-token.util.js';
import type { AppConfig } from '../types/app.types.js';
import type { DataSource } from 'typeorm';
import { SessionEntity } from '../modules/session/entities/session.entity.js';
import { ModuleEntity } from '../modules/modules/entities/module.entity.js';
import { AccessControlEntity } from '../modules/access-control/entities/access-control.entity.js';
import { In, IsNull } from 'typeorm';

export interface AuthenticatedRequest extends Request {
  auth?: AccessTokenPayload;
}

export interface BearerAuthLocals {
  bearerCredentials?: 'missing' | 'malformed' | 'provided';
}

export type AuthMiddleware = ReturnType<typeof createAuthMiddleware>;

export function requireAuth(req: AuthenticatedRequest): AccessTokenPayload {
  if (!req.auth) throw new AuthError('Unauthorized', 401, 'TOKEN_MISSING');

  return req.auth;
}

/** Maps supported HTTP methods to their corresponding module permission. */
function permissionForMethod(
  method: string
): 'canRead' | 'canCreate' | 'canUpdate' | 'canDelete' | null {
  switch (method.toUpperCase()) {
    case 'GET':
    case 'HEAD':
      return 'canRead';
    case 'POST':
      return 'canCreate';
    case 'PUT':
    case 'PATCH':
      return 'canUpdate';
    case 'DELETE':
      return 'canDelete';
    default:
      return null;
  }
}

/** Matches the route prefix stored by the existing module seed. */
function seededRoutePath(path: string): string {
  const prefix = path.includes(':') ? (path.split(':')[0] ?? '') : path;
  return path.includes(':') && prefix.endsWith('/')
    ? prefix.slice(0, -1)
    : prefix;
}

/** Identifies authenticated operations that only manage the caller's own account. */
function isOwnAccountRoute(req: AuthenticatedRequest): boolean {
  if (req.baseUrl !== '/auth') return false;
  const route: unknown = req.route;
  if (
    typeof route !== 'object' ||
    route === null ||
    !('path' in route) ||
    typeof route.path !== 'string'
  )
    return false;
  const routes = new Set([
    'GET /me',
    'GET /session',
    'GET /sessions',
    'POST /sign-out',
    'POST /sign-out-all',
    'DELETE /sessions/:sessionId',
    'POST /change-password',
    'POST /change-email',
    'POST /change-email/verify',
  ]);
  const method =
    req.method.toUpperCase() === 'HEAD' ? 'GET' : req.method.toUpperCase();
  return routes.has(`${method} ${route.path}`);
}

/** Authenticates the session and checks current role and module permissions. */
export default function createAuthMiddleware(
  appConfig: AppConfig,
  dataSource: DataSource
) {
  return (accessRole?: string) => {
    return async (
      req: AuthenticatedRequest,
      res: Response<unknown, BearerAuthLocals>,
      next: NextFunction
    ): Promise<void> => {
      const [authorization, duplicateAuthorization] =
        req.headersDistinct.authorization ?? [];
      const [scheme, token, extra] =
        authorization?.trim().split(/\s+/, 3) ?? [];

      if (scheme?.toLowerCase() !== 'bearer') {
        res.locals.bearerCredentials = 'missing';
        next(
          new AuthError(
            'Authorization Bearer header is required',
            401,
            'TOKEN_MISSING'
          )
        );
        return;
      }

      if (
        !token ||
        extra ||
        token.includes(',') ||
        duplicateAuthorization !== undefined
      ) {
        res.locals.bearerCredentials = 'malformed';
        next(
          new AuthError(
            token
              ? 'Authorization Bearer header is malformed'
              : 'Access token is empty',
            400,
            token ? 'TOKEN_INVALID' : 'TOKEN_MISSING'
          )
        );

        return;
      }

      res.locals.bearerCredentials = 'provided';

      try {
        const auth = verifyAccessToken(token, appConfig);
        const session = await dataSource.getRepository(SessionEntity).findOne({
          where: { id: auth.sid, user: { id: auth.sub } },
          relations: { user: { roleUsers: { role: true } } },
        });

        if (
          !session ||
          session.revokedAt !== null ||
          session.expiresAt.getTime() <= Date.now()
        ) {
          throw new AuthError(
            'Session has been ended or revoked',
            401,
            'SESSION_REVOKED'
          );
        }

        if (session.user.disabled) {
          throw new ForbiddenError('account is disabled');
        }

        const roleUsers = (session.user.roleUsers ?? []).filter(
          (item) =>
            !item.disabled &&
            !item.deletedAt &&
            item.role &&
            !item.role.disabled &&
            !item.role.deletedAt
        );

        if (
          accessRole &&
          !roleUsers.some((roleUser) => roleUser.role?.slug === accessRole)
        ) {
          throw new ForbiddenError(
            'Access denied. You do not have access to this resource.'
          );
        }

        if (!isOwnAccountRoute(req)) {
          const permission = permissionForMethod(req.method);
          const matchedRoute: unknown = req.route;
          const routePath =
            typeof matchedRoute === 'object' &&
            matchedRoute !== null &&
            'path' in matchedRoute &&
            typeof matchedRoute.path === 'string'
              ? seededRoutePath(matchedRoute.path)
              : null;
          const modules = await dataSource.getRepository(ModuleEntity).find({
            where: {
              routePath: req.baseUrl,
              disabled: false,
              deletedAt: IsNull(),
            },
          });
          const module = modules.length === 1 ? modules[0] : undefined;
          const registered =
            module &&
            Array.isArray(module.routes) &&
            module.routes.some(
              (route) =>
                route.routePath === routePath &&
                Array.isArray(route.methods) &&
                route.methods.some(
                  (method) =>
                    typeof method === 'string' &&
                    method.toUpperCase() ===
                      (req.method.toUpperCase() === 'HEAD'
                        ? 'GET'
                        : req.method.toUpperCase())
                )
            );
          const roleIds = roleUsers.flatMap((item) =>
            item.role ? [item.role.id] : []
          );
          if (!permission || !registered || roleIds.length === 0)
            throw new ForbiddenError(
              'Access denied. You do not have access to this resource.'
            );
          const rules = await dataSource
            .getRepository(AccessControlEntity)
            .find({
              where: {
                module: { id: module.id },
                role: { id: In(roleIds) },
                disabled: false,
                deletedAt: IsNull(),
              },
            });
          if (!rules.some((rule) => rule[permission]))
            throw new ForbiddenError(
              'Access denied. You do not have access to this resource.'
            );
        }

        req.auth = {
          ...auth,
          roles: roleUsers
            .map((item) => item.role?.slug)
            .filter((role): role is string => role !== undefined),
        };

        next();
      } catch (error: unknown) {
        next(error);
      }
    };
  };
}
