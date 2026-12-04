import { BaseService } from '../../base.service.js';
import {
  EntityManager,
  In,
  type FindManyOptions,
  type Repository,
  type EntitySubscriberInterface,
  type QueryRunner,
} from 'typeorm';
import type RoleService from '../role/role.service.js';
import type { MainContainer } from '../../types/app.types.js';
import type { Response, NextFunction } from 'express';
import type {
  CreateAccessControl,
  UpdateAccessControl,
} from '@complete-web-app-boilerplate/shared/core/modules/access-control';
import { AuthError, ForbiddenError } from '../../errors.js';
import type {
  AuthenticatedRequest,
  BearerAuthLocals,
} from '../../types/auth.types.js';
import { kebabCaseToTitle } from '../../utils/helper.js';
import type AccessControlModule from './index.js';
import type { AccessControlEntity } from './entities/access-control.entity.js';
import type { ModuleEntity } from './entities/module.entity.js';
import type { ModuleRouteEntity } from './entities/module-route.entity.js';
import type { RoleEntity } from '../role/entities/index.js';
import type ApiKeyService from '../api-key/api-key.service.js';
import type { RoutePermission } from '../../route.js';

export type AccessControlOptions = {
  adminRoleSlug: string;
};

export type AccessControlServiceDependencies = {
  roleService: RoleService;
  entities: AccessControlModule['entities'];
};

export type ModulePermissions = {
  canCreate: boolean;
  canRead: boolean;
  canUpdate: boolean;
  canDelete: boolean;
};

export default class AccessControlService extends BaseService<AccessControlEntity> {
  name = 'access-control';
  public modules: (ModuleEntity & { routes: ModuleRouteEntity[] })[] = [];
  public accessControls: (AccessControlEntity & {
    role: RoleEntity;
    module: ModuleEntity;
  })[] = [];
  private apiKeyEligibleModules = new Set<string>();

  public isApiKeyEligibleModule(code: string): boolean {
    return this.apiKeyEligibleModules.has(code);
  }

  public findModuleForUpdate(id: string, manager: EntityManager) {
    return manager
      .getRepository(this.dependencies.entities.ModuleEntity)
      .findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
  }
  private readonly pendingRefresh = new WeakMap<
    QueryRunner,
    { modules: boolean; accessControls: boolean }
  >();
  private refreshSubscriber?: EntitySubscriberInterface;
  private cacheRefresh: Promise<void> = Promise.resolve();

  constructor(
    readonly repository: Repository<AccessControlEntity>,
    protected readonly options: AccessControlOptions,
    protected readonly dependencies: AccessControlServiceDependencies
  ) {
    super(repository);
  }

  public async getCurrentUserPermissions(
    userId: string,
    moduleId: string,
    manager = this.manager
  ): Promise<ModulePermissions> {
    const rows = await manager
      .getRepository(this.repository.target)
      .createQueryBuilder('access')
      .innerJoin('access.role', 'role')
      .innerJoin('role.userRoles', 'roleUser')
      .innerJoin('roleUser.user', 'user')
      .innerJoin('access.module', 'module')
      .where('user.id = :userId AND module.id = :moduleId', {
        userId,
        moduleId,
      })
      .andWhere('access.disabled = :disabled AND access.deletedAt IS NULL', {
        disabled: false,
      })
      .andWhere('role.disabled = :disabled AND role.deletedAt IS NULL')
      .andWhere('roleUser.disabled = :disabled AND roleUser.deletedAt IS NULL')
      .andWhere('user.disabled = :disabled AND user.deletedAt IS NULL')
      .andWhere('module.disabled = :disabled AND module.deletedAt IS NULL')
      .getMany();

    return {
      canCreate: rows.some((row) => row.canCreate),
      canRead: rows.some((row) => row.canRead),
      canUpdate: rows.some((row) => row.canUpdate),
      canDelete: rows.some((row) => row.canDelete),
    };
  }

  async create(data: CreateAccessControl, manager?: EntityManager) {
    manager = manager || this.manager;

    const result = await manager.transaction(async (manager) => {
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
    await this.refreshAfterWrite(manager, false, true);
    return result;
  }

  async update(id: string, data: UpdateAccessControl, manager?: EntityManager) {
    manager = manager || this.manager;

    const { roleId, moduleId, ...permissions } = data;
    const result = await manager
      .getRepository(this.repository.target)
      .update(id, {
        ...permissions,
        ...(roleId !== undefined && { role: { id: roleId } }),
        ...(moduleId !== undefined && { module: { id: moduleId } }),
      });

    await this.refreshAfterWrite(manager, false, true);

    return result;
  }

  async delete(id: string, manager?: EntityManager) {
    manager = manager || this.manager;

    const result = await manager
      .getRepository(this.repository.target)
      .delete(id);

    await this.refreshAfterWrite(manager, false, true);

    return typeof result.affected === 'number'
      ? result.affected > 0
        ? true
        : false
      : false;
  }

  async getModules(entityManager?: EntityManager) {
    entityManager = entityManager || this.manager;

    const moduleRepository = entityManager.getRepository(
      this.dependencies.entities.ModuleEntity
    );

    const modules = await moduleRepository.find({
      relations: { routes: true },
    });

    const result = modules as (ModuleEntity & {
      routes: ModuleRouteEntity[];
    })[];
    if (entityManager.queryRunner?.isTransactionActive) {
      this.scheduleRefresh(entityManager.queryRunner, true, false);
    } else {
      this.modules = result;
    }
    return result;
  }

  async getAll(
    options?: FindManyOptions<AccessControlEntity>,
    entityManager?: EntityManager
  ): Promise<
    (AccessControlEntity & {
      role: RoleEntity;
      module: ModuleEntity;
    })[]
  > {
    const manager = entityManager || this.manager;

    const accessControlRepository = manager.getRepository(
      this.repository.target
    );

    const accessControls = await accessControlRepository.find({
      ...options,
      relations: {
        role: true,
        module: true,
        ...(typeof options?.relations === 'object' &&
        !Array.isArray(options.relations)
          ? options.relations
          : {}),
      },
    });

    return accessControls as (AccessControlEntity & {
      role: RoleEntity;
      module: ModuleEntity;
    })[];
  }

  private scheduleRefresh(
    runner: QueryRunner,
    modules: boolean,
    accessControls: boolean
  ) {
    const pending = this.pendingRefresh.get(runner) ?? {
      modules: false,
      accessControls: false,
    };
    pending.modules ||= modules;
    pending.accessControls ||= accessControls;
    this.pendingRefresh.set(runner, pending);
    if (!this.refreshSubscriber) {
      this.refreshSubscriber = {
        afterTransactionCommit: async ({ queryRunner }) => {
          if (queryRunner.isTransactionActive) return;
          const refresh = this.pendingRefresh.get(queryRunner);
          if (!refresh) return;
          this.pendingRefresh.delete(queryRunner);
          await this.refreshCaches(
            queryRunner.manager,
            refresh.modules,
            refresh.accessControls
          );
        },
        afterTransactionRollback: ({ queryRunner }) => {
          if (!queryRunner.isTransactionActive)
            this.pendingRefresh.delete(queryRunner);
        },
      };
      this.manager.dataSource.subscribers.push(this.refreshSubscriber);
    }
  }

  private async refreshCaches(
    manager: EntityManager,
    modules: boolean,
    accessControls: boolean
  ) {
    const refresh = this.cacheRefresh.then(async () => {
      try {
        if (modules) await this.getModules(manager);
        if (accessControls)
          this.accessControls = await this.getAll(undefined, manager);
      } catch (error) {
        if (modules) this.modules = [];
        if (accessControls) this.accessControls = [];
        throw error;
      }
    });
    this.cacheRefresh = refresh.catch(() => {});
    await refresh;
  }

  private async refreshAfterWrite(
    manager: EntityManager,
    modules: boolean,
    accessControls: boolean
  ) {
    if (manager.queryRunner?.isTransactionActive) {
      this.scheduleRefresh(manager.queryRunner, modules, accessControls);
      return;
    }
    await this.refreshCaches(manager, modules, accessControls);
  }

  async seed(entityManager?: EntityManager) {
    entityManager = entityManager || this.manager;

    await entityManager.transaction(async (entityManager) => {
      const accessControlRepository = entityManager.getRepository(
        this.repository.target
      );
      const moduleRepository = entityManager.getRepository(
        this.dependencies.entities.ModuleEntity
      );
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
    await this.refreshAfterWrite(entityManager, true, true);
  }

  seedModules(container: MainContainer, manager?: EntityManager) {
    manager = manager || this.manager;
    this.apiKeyEligibleModules = new Set(
      Object.values(container)
        .filter((module) =>
          module.router?.routes.some(
            (route) => route.auth !== false && route.auth?.includes('api-key')
          )
        )
        .map((module) => module.name)
    );

    return manager.transaction(async (manager) => {
      const modules = Object.values(container);
      const moduleCodes = modules.map((module) => module.name);
      const moduleCodesSet = new Set(moduleCodes);

      if (moduleCodesSet.size !== moduleCodes.length) {
        throw new Error('Duplicate module code in registered routes');
      }

      for (const module of modules) {
        const routeKeys = new Set<string>();
        for (const route of module.router?.routes ?? []) {
          const key = JSON.stringify([route.method.toUpperCase(), route.path]);
          if (routeKeys.has(key)) {
            throw new Error(
              `Duplicate route in module ${module.name}: ${route.method.toUpperCase()} ${route.path}`
            );
          }
          routeKeys.add(key);
        }
      }

      const moduleRepository = manager.getRepository(
        this.dependencies.entities.ModuleEntity
      );
      const moduleRouteRepository = manager.getRepository(
        this.dependencies.entities.ModuleRouteEntity
      );
      const existingModules = await moduleRepository.find({
        withDeleted: true,
      });
      const existingByCode = new Map(existingModules.map((m) => [m.code, m]));

      const codesToDelete = existingModules
        .filter((m) => !m.deletedAt && !moduleCodesSet.has(m.code))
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
        .filter(
          (module) => module.routePath && !existingByCode.has(module.name)
        )
        .map((module) =>
          moduleRepository.create({
            code: module.name,
            routePath: module.routePath,
            name: kebabCaseToTitle(module.name),
          })
        );

      if (modulesToSave.length > 0) {
        const results = await moduleRepository.save(modulesToSave);

        for (const module of results) existingByCode.set(module.code, module);

        console.log(`Modules seeded: ${results.length.toString()}`);
      }

      const existingRoutes = await moduleRouteRepository.find({
        relations: { module: true },
        withDeleted: true,
      });
      const routesToSave = [];
      const routeIdsToDelete: string[] = [];

      for (const module of modules) {
        if (!module.routePath) continue;
        const storedModule = existingByCode.get(module.name);
        if (!storedModule) continue;

        const registeredRoutes = module.router?.routes ?? [];
        const routeKey = (method: string, path: string) =>
          JSON.stringify([method.toUpperCase(), path]);
        const registeredKeys = new Set(
          registeredRoutes.map((route) => routeKey(route.method, route.path))
        );
        const storedRoutes = existingRoutes.filter(
          (route) => route.module?.id === storedModule.id
        );
        const storedKeys = new Set(
          storedRoutes.map((route) => routeKey(route.method, route.path))
        );

        for (const route of storedRoutes) {
          if (!registeredKeys.has(routeKey(route.method, route.path))) {
            routeIdsToDelete.push(route.id);
          }
        }
        for (const route of registeredRoutes) {
          const storedRoute = storedRoutes.find(
            (item) =>
              routeKey(item.method, item.path) ===
              routeKey(route.method, route.path)
          );
          const apiKeyAllowed =
            route.auth !== false && (route.auth?.includes('api-key') ?? false);
          const sessionAllowed =
            route.auth !== false && (route.auth?.includes('session') ?? false);
          if (storedRoute) {
            if (
              storedRoute.apiKeyAllowed !== apiKeyAllowed ||
              storedRoute.sessionAllowed !== sessionAllowed
            ) {
              storedRoute.apiKeyAllowed = apiKeyAllowed;
              storedRoute.sessionAllowed = sessionAllowed;
              routesToSave.push(storedRoute);
            }
          } else if (!storedKeys.has(routeKey(route.method, route.path))) {
            routesToSave.push(
              moduleRouteRepository.create({
                module: storedModule,
                method: route.method.toUpperCase(),
                path: route.path,
                protected: route.auth !== false,
                apiKeyAllowed,
                sessionAllowed,
                documented: route.documented ?? true,
              })
            );
          }
        }
      }

      if (routeIdsToDelete.length > 0) {
        await moduleRouteRepository.delete({ id: In(routeIdsToDelete) });
      }
      if (routesToSave.length > 0) {
        await moduleRouteRepository.save(routesToSave);
      }
    });
  }

  getRouteProtected(moduleCode: string, method: string, path: string) {
    const route = this.modules
      .find((module) => module.code === moduleCode)
      ?.routes.find(
        (item) =>
          item.method.toUpperCase() === method.toUpperCase() &&
          item.path === path
      );
    return route?.protected;
  }

  middleware(
    route: {
      moduleCode: string;
      routePath: string;
      permission?: RoutePermission;
    },
    accessRole?: string,
    apiKeyService?: ApiKeyService
  ) {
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

        if (request.auth.method === 'api-key') {
          const permission =
            route.permission ?? this.permissionForMethod(request.method);
          const grant = await apiKeyService?.getKeyPermission(
            request.auth.apiKeyId,
            route.moduleCode
          );
          if (!permission || !grant || !grant[permission])
            throw new ForbiddenError('Access denied');
          const owner = await this.getCurrentUserPermissions(
            request.auth.userId,
            grant.moduleId
          );
          if (!owner[permission]) throw new ForbiddenError('Access denied');
          next();
          return;
        }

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

        if (
          this.isOwnAccountRoute(
            request.method,
            route.moduleCode,
            route.routePath
          )
        ) {
          next();

          return;
        }

        const permission =
          route.permission ?? this.permissionForMethod(request.method);

        if (!permission || roleSlugs.length === 0) {
          next(
            new ForbiddenError(
              'Access denied. You do not have access to this resource.'
            )
          );

          return;
        }

        const modules = this.modules.filter(
          (module) =>
            module.code === route.moduleCode &&
            !module.disabled &&
            !module.deletedAt
        );

        const module = modules.length === 1 ? modules[0] : undefined;

        if (!module) {
          next(
            new ForbiddenError(
              'Access denied. You do not have access to this resource.'
            )
          );
          return;
        }

        const accessControls = this.accessControls.filter(
          (accessControl) =>
            accessControl.module.id === module.id &&
            roleSlugs.includes(accessControl.role.slug) &&
            !accessControl.disabled &&
            !accessControl.deletedAt
        );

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

  private isOwnAccountRoute(
    method: string,
    moduleCode: string,
    routePath: string
  ): boolean {
    if (moduleCode === 'api-key') {
      return new Set([
        'GET /',
        'POST /',
        'GET /:id',
        'PATCH /:id',
        'POST /:id/revoke',
        'GET /available-modules',
      ]).has(
        `${method.toUpperCase() === 'HEAD' ? 'GET' : method.toUpperCase()} ${routePath}`
      );
    }
    if (moduleCode !== 'auth') return false;

    const routes = new Set([
      'GET /me',
      'GET /refresh',
      'GET /session',
      'GET /sessions',
      'POST /sign-out',
      'POST /sign-out-all',
      'DELETE /sessions/:sessionId',
      'POST /change-password',
      'POST /change-email',
      'POST /change-email/verify',
    ]);

    const normalizedMethod =
      method.toUpperCase() === 'HEAD' ? 'GET' : method.toUpperCase();
    const normalizedPath = routePath.replace(
      /\{([A-Za-z_][A-Za-z0-9_]*)\}/g,
      ':$1'
    );
    return routes.has(`${normalizedMethod} ${normalizedPath}`);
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
