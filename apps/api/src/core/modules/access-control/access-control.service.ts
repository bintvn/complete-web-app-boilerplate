import { BaseService } from '../../base.service.js';
import { EntityManager, In, IsNull, type Repository } from 'typeorm';
import { ModuleEntity, type AccessControlEntity } from './entities/index.js';
import type RoleService from '../role/role.service.js';
import type { MainContainer } from '../../types/app.types.js';
import type { Response, NextFunction } from 'express';
import type { CreateAccessControl } from '@complete-web-app-boilerplate/shared/core/modules/access-control';
import { AuthError, ForbiddenError } from '../../errors.js';
import type {
  AuthenticatedRequest,
  BearerAuthLocals,
} from '../../types/auth.types.js';
import { kebabCaseToTitle } from '../../utils/helper.js';

export type AccessControlOptions = {
  adminRoleSlug: string;
};

export type AccessControlServiceDependencies = {
  roleService: RoleService;
};

type ExpressRouteInfo = {
  path: string;
  methods?: Record<string, boolean>;
};

export default class AccessControlService extends BaseService<AccessControlEntity> {
  name = 'access-control';

  constructor(
    readonly repository: Repository<AccessControlEntity>,
    protected readonly options: AccessControlOptions,
    protected readonly dependencies: AccessControlServiceDependencies
  ) {
    super(repository);
  }

  create(data: CreateAccessControl, manager?: EntityManager) {
    manager = manager || this.manager;

    return manager.transaction(async (manager) => {
      const accessControlRepository = manager.getRepository(
        this.repository.target
      );

      const accessControl = accessControlRepository.create({
        role: {
          id: data.roleId,
        },
        module: {
          id: data.moduleId,
        },
        canCreate: data.canCreate,
        canRead: data.canRead,
        canUpdate: data.canUpdate,
        canDelete: data.canDelete,
      });

      return await accessControlRepository.save(accessControl);
    });
  }

  seed(manager?: EntityManager) {
    manager = manager || this.manager;

    return manager.transaction(async (manager) => {
      const accessControlRepository = manager.getRepository(
        this.repository.target
      );
      const moduleRepository = manager.getRepository(ModuleEntity);
      const [accessControls, roles, modules] = await Promise.all([
        accessControlRepository.find({
          relations: {
            role: true,
            module: true,
          },
        }),
        this.dependencies.roleService.getAll(),
        moduleRepository.find(),
      ]);
      const validRoleIds = new Set(roles.map((role) => role.id));
      const validModuleIds = new Set(modules.map((mod) => mod.id));
      const existingKeys = new Set<string>();
      const orphanIds: string[] = [];

      for (const ac of accessControls) {
        const roleId = ac.role?.id;
        const moduleId = ac.module?.id;

        if (
          !roleId ||
          !moduleId ||
          !validRoleIds.has(roleId) ||
          !validModuleIds.has(moduleId)
        ) {
          orphanIds.push(ac.id);
          continue;
        }

        existingKeys.add(`${roleId}:${moduleId}`);
      }

      if (orphanIds.length > 0) {
        await accessControlRepository.delete({ id: In(orphanIds) });
      }

      const newAccessControls: AccessControlEntity[] = [];

      for (const role of roles) {
        for (const mod of modules) {
          const key = `${role.id}:${mod.id}`;

          if (!existingKeys.has(key)) {
            newAccessControls.push(
              accessControlRepository.create({
                role,
                module: mod,
                canRead: role.slug === this.options.adminRoleSlug,
                canCreate: role.slug === this.options.adminRoleSlug,
                canUpdate: role.slug === this.options.adminRoleSlug,
                canDelete: role.slug === this.options.adminRoleSlug,
              })
            );
          }
        }
      }

      if (newAccessControls.length > 0) {
        const result = await accessControlRepository.save(newAccessControls);

        console.log(`Access controls seeded: ${result.length.toString()}`);
      }
    });
  }

  seedModules(container: MainContainer, manager?: EntityManager) {
    manager = manager || this.manager;

    return manager.transaction(async (manager) => {
      const modules = Object.values(container);
      const moduleCodes = modules.map((module) => module.name);
      const moduleCodesSet = new Set(moduleCodes);

      if (moduleCodesSet.size !== moduleCodes.length) {
        throw new Error('Duplicate module code in registered routes');
      }

      const moduleRepository = manager.getRepository(ModuleEntity);
      const existingModules = await moduleRepository.find();
      const existingByCode = new Map(existingModules.map((m) => [m.code, m]));

      const codesToDelete = existingModules
        .filter((m) => !moduleCodesSet.has(m.code))
        .map((m) => m.code);

      if (codesToDelete.length > 0) {
        const result = await moduleRepository.delete({
          code: In(codesToDelete),
        });

        if (result.affected) {
          console.log(`Modules deleted: ${result.affected.toString()}`);
        }
      }

      const modulesToSave = modules
        .filter((module) => module.routePath)
        .map((module) => {
          const existing = existingByCode.get(module.name);

          if (existing) {
            return moduleRepository.merge(existing, {
              code: module.name,
              routePath: module.routePath,
              name: kebabCaseToTitle(module.name),
            });
          }

          return moduleRepository.create({
            code: module.name,
            routePath: module.routePath,
            name: kebabCaseToTitle(module.name),
          });
        });

      if (modulesToSave.length > 0) {
        const results = await moduleRepository.save(modulesToSave);

        console.log(`Modules seeded: ${results.length.toString()}`);
      }
    });
  }

  middleware(accessRole?: string) {
    return async (
      request: AuthenticatedRequest,
      response: Response<unknown, BearerAuthLocals>,
      next: NextFunction
    ) => {
      try {
        if (!request.auth) {
          response.locals.bearerCredentials = 'malformed';
          next(new AuthError('Access token is empty', 400, 'TOKEN_MISSING'));

          return;
        }

        const roleSlugs = request.auth.roles;

        if (
          accessRole &&
          !roleSlugs.some((roleSlug) => roleSlug === accessRole)
        ) {
          next(
            new ForbiddenError(
              'Access denied. You do not have access to this resource.'
            )
          );

          return;
        }

        if (this.isOwnAccountRoute(request)) {
          next();

          return;
        }

        const permission = this.permissionForMethod(request.method);
        const matchedRoute = this.extractRouteInfo(request.route);

        if (!permission || !matchedRoute || roleSlugs.length === 0) {
          next(
            new ForbiddenError(
              'Access denied. You do not have access to this resource.'
            )
          );

          return;
        }

        const modules = await this.repository.manager
          .getRepository(ModuleEntity)
          .find({
            where: {
              routePath: request.baseUrl,
              disabled: false,
              deletedAt: IsNull(),
            },
          });

        const module = modules.length === 1 ? modules[0] : undefined;
        const normalizedMethod =
          request.method.toUpperCase() === 'HEAD'
            ? 'get'
            : request.method.toLowerCase();

        const isMethodRegistered = Boolean(
          matchedRoute.methods?.[normalizedMethod] || matchedRoute.methods?._all
        );

        if (!module || !isMethodRegistered) {
          next(
            new ForbiddenError(
              'Access denied. You do not have access to this resource.'
            )
          );

          return;
        }

        const accessControls = await this.repository.find({
          where: {
            module: { id: module.id },
            role: { slug: In(roleSlugs) },
            disabled: false,
            deletedAt: IsNull(),
          },
        });

        if (!accessControls.some((ac) => ac[permission])) {
          next(
            new ForbiddenError(
              'Access denied. You do not have access to this resource.'
            )
          );

          return;
        }

        next();

        return;
      } catch (error) {
        next(error);

        return;
      }
    };
  }

  private extractRouteInfo(route: unknown): ExpressRouteInfo | null {
    if (
      typeof route !== 'object' ||
      route === null ||
      !('path' in route) ||
      typeof route.path !== 'string'
    ) {
      return null;
    }

    const methods =
      'methods' in route &&
      typeof route.methods === 'object' &&
      route.methods !== null
        ? (route.methods as Record<string, boolean>)
        : undefined;

    return {
      path: route.path,
      methods,
    };
  }

  private isOwnAccountRoute(req: AuthenticatedRequest): boolean {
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

  private permissionForMethod(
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
}
