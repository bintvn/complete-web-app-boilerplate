import { BaseService } from '@complete-web-app-boilerplate/core';
import {
  EntityManager,
  In,
  type FindManyOptions,
  type Repository,
  type EntitySubscriberInterface,
  type EntityMetadata,
  type QueryRunner,
  DataSource,
} from 'typeorm';
import type {
  RoleEntity,
  RoleService,
} from '@complete-web-app-boilerplate/auth';
import type { Response, NextFunction } from 'express';
import type {
  CreateAccessControl,
  UpdateAccessControl,
} from './schemas/index.js';
import { AuthError, ForbiddenError } from '@complete-web-app-boilerplate/core';
import type {
  AuthenticatedRequest,
  BearerAuthLocals,
} from '@complete-web-app-boilerplate/core';
import { kebabCaseToTitle } from '@complete-web-app-boilerplate/core';
import type { AccessControlEntity } from './entities/access-control.entity.js';
import type { ModuleEntity } from './entities/module.entity.js';
import type { ModuleRouteEntity } from './entities/module-route.entity.js';
import type {
  RoutePermission,
  Router,
} from '@complete-web-app-boilerplate/core';
import type { BaseModule } from '@complete-web-app-boilerplate/core';
import type { ApiKeyPermissionLookup } from '@complete-web-app-boilerplate/core';

export type AccessControlOptions = {
  adminRoleSlug: string;
};

export type AccessControlServiceDependencies = {
  roleService: RoleService;
};

export type ModulePermissions = {
  canCreate: boolean;
  canRead: boolean;
  canUpdate: boolean;
  canDelete: boolean;
};

type ModuleCache = ModuleEntity & { routes: ModuleRouteEntity[] };
type RoutePolicy = Readonly<
  Pick<
    ModuleRouteEntity,
    'protected' | 'apiKeyAllowed' | 'sessionAllowed' | 'documented'
  >
>;
type AccessControlCache = AccessControlEntity & {
  role: RoleEntity;
  module: ModuleEntity;
};

const routeCacheKey = (code: string, method: string, path: string) =>
  JSON.stringify([code, method.toUpperCase(), path]);

export default class AccessControlService extends BaseService {
  public readonly name = 'access-control';
  public modules: ModuleCache[] = [];
  public accessControls: AccessControlCache[] = [];
  private routePolicies = new Map<string, RoutePolicy>();
  private routePolicyRevision = 0;
  private readonly pendingRefresh = new WeakMap<
    QueryRunner,
    { modules: boolean; accessControls: boolean }
  >();
  private refreshSubscriber?: EntitySubscriberInterface;
  private cacheRefresh: Promise<void> = Promise.resolve();

  constructor(
    protected readonly dataSource: DataSource,
    private readonly options: AccessControlOptions,
    private readonly repository: Repository<AccessControlEntity>,
    private readonly moduleRepository: Repository<ModuleEntity>,
    private readonly moduleRouteRepository: Repository<ModuleRouteEntity>,
    private readonly roleService: RoleService
  ) {
    super(dataSource);
  }

  public isApiKeyEligibleModule(code: string): boolean {
    return (
      this.modules
        .find((module) => module.code === code)
        ?.routes.some((route) => route.protected && route.apiKeyAllowed) ??
      false
    );
  }

  public findModuleForUpdate(id: string, manager: EntityManager) {
    return this.withTransaction(async (manager) => {
      return this.resolveRepository(this.moduleRepository, manager).findOne({
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
    }, manager);
  }

  public async getCurrentAccountPermissions(
    accountId: string,
    moduleId: string,
    manager?: EntityManager
  ): Promise<ModulePermissions> {
    return this.withTransaction(async (manager) => {
      const rows = await manager
        .getRepository(this.repository.target)
        .createQueryBuilder('access')
        .innerJoin('access.role', 'role')
        .innerJoin('role.accountRoles', 'roleAccount')
        .innerJoin('roleAccount.account', 'account')
        .innerJoin('access.module', 'module')
        .where('account.id = :accountId AND module.id = :moduleId', {
          accountId,
          moduleId,
        })
        .andWhere('access.disabled = :disabled AND access.deletedAt IS NULL', {
          disabled: false,
        })
        .andWhere('role.disabled = :disabled AND role.deletedAt IS NULL')
        .andWhere(
          'roleAccount.disabled = :disabled AND roleAccount.deletedAt IS NULL'
        )
        .andWhere('account.disabled = :disabled AND account.deletedAt IS NULL')
        .andWhere('module.disabled = :disabled AND module.deletedAt IS NULL')
        .getMany();

      return {
        canCreate: rows.some((row) => row.canCreate),
        canRead: rows.some((row) => row.canRead),
        canUpdate: rows.some((row) => row.canUpdate),
        canDelete: rows.some((row) => row.canDelete),
      };
    }, manager);
  }

  async create(data: CreateAccessControl, manager?: EntityManager) {
    const result = await this.withTransaction(async (manager) => {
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

      const saved = await accessControlRepository.save(accessControl);

      await this.refreshAfterWrite(manager, false, true);

      return saved;
    }, manager);

    return result;
  }

  async update(id: string, data: UpdateAccessControl, manager?: EntityManager) {
    const { roleId, moduleId, ...permissions } = data;

    return await this.withTransaction(async (manager) => {
      const result = await manager
        .getRepository(this.repository.target)
        .update(id, {
          ...permissions,
          ...(roleId !== undefined && { role: { id: roleId } }),
          ...(moduleId !== undefined && { module: { id: moduleId } }),
        });

      await this.refreshAfterWrite(manager, false, true);

      return result;
    }, manager);
  }

  async delete(id: string, manager?: EntityManager) {
    return await this.withTransaction(async (manager) => {
      const result = await manager
        .getRepository(this.repository.target)
        .delete(id);

      await this.refreshAfterWrite(manager, false, true);

      return typeof result.affected === 'number'
        ? result.affected > 0
          ? true
          : false
        : false;
    }, manager);
  }

  async getModules(manager?: EntityManager): Promise<ModuleCache[]> {
    const moduleRepository = this.resolveRepository(
      this.moduleRepository,
      manager
    );

    return (await moduleRepository.find({
      relations: { routes: true },
    })) as ModuleCache[];
  }

  public async refreshModuleCache() {
    const runner = this.dataSource.createQueryRunner();

    try {
      await runner.connect();
      await this.refreshCaches(runner.manager, true, false);
    } finally {
      await runner.release();
    }
  }

  public waitForCacheRefresh() {
    return this.cacheRefresh;
  }

  public get routePolicyVersion() {
    return this.routePolicyRevision;
  }

  public getOneById(id: string, manager?: EntityManager) {
    return this.withTransaction(async (manager) => {
      const accessControlRepository = this.resolveRepository(
        this.repository,
        manager
      );

      return await accessControlRepository.findOne({
        where: { id },
        relations: {
          role: true,
          module: true,
        },
      });
    }, manager);
  }

  public getAll(
    options?: FindManyOptions<AccessControlEntity>,
    manager?: EntityManager
  ): Promise<AccessControlCache[]> {
    return this.withTransaction(
      (manager) => this.readAccessControls(manager, options),
      manager
    );
  }

  private async readAccessControls(
    manager: EntityManager,
    options?: FindManyOptions<AccessControlEntity>
  ): Promise<AccessControlCache[]> {
    const accessControlRepository = this.resolveRepository(
      this.repository,
      manager
    );

    return (await accessControlRepository.find({
      ...options,
      relations: {
        role: true,
        module: true,
        ...(typeof options?.relations === 'object' &&
        !Array.isArray(options.relations)
          ? options.relations
          : {}),
      },
    })) as AccessControlCache[];
  }

  public registerCacheSubscriber() {
    if (
      this.refreshSubscriber &&
      this.dataSource.subscribers.includes(this.refreshSubscriber)
    )
      return;

    const afterModuleWrite = (
      {
        metadata,
        queryRunner,
      }: { metadata: EntityMetadata; queryRunner: QueryRunner },
      removed = false
    ) => {
      const isModule = metadata.target === this.moduleRepository.target;
      if (!isModule && metadata.target !== this.moduleRouteRepository.target)
        return;

      return this.refreshAfterWrite(
        queryRunner.manager,
        true,
        removed && isModule
      );
    };

    this.refreshSubscriber = {
      afterInsert: afterModuleWrite,
      afterUpdate: afterModuleWrite,
      afterRemove: (event) => afterModuleWrite(event, true),
      afterTransactionCommit: async ({ queryRunner }) => {
        if (queryRunner.isTransactionActive) return;

        const refresh = this.pendingRefresh.get(queryRunner);
        if (!refresh) return;

        this.pendingRefresh.delete(queryRunner);
        await this.refreshCommittedChanges(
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
    this.dataSource.subscribers.push(this.refreshSubscriber);
  }

  private async refreshCaches(
    manager: EntityManager,
    modules: boolean,
    accessControls: boolean
  ) {
    const refresh = this.cacheRefresh
      .catch(() => {})
      .then(async () => {
        try {
          const nextModules = modules
            ? await this.getModules(manager)
            : undefined;
          const nextAccessControls = accessControls
            ? await this.readAccessControls(manager)
            : undefined;

          if (nextModules) this.replaceModuleCache(nextModules);
          if (nextAccessControls) this.accessControls = nextAccessControls;
        } catch (error) {
          if (accessControls) this.accessControls = [];
          throw error;
        }
      });

    this.cacheRefresh = refresh;

    await refresh;
  }

  private replaceModuleCache(modules: ModuleCache[]) {
    const policies = new Map<string, RoutePolicy>();
    let changed = false;

    for (const module of modules) {
      for (const route of module.routes) {
        const key = routeCacheKey(module.code, route.method, route.path);
        const {
          protected: isProtected,
          apiKeyAllowed,
          sessionAllowed,
          documented,
        } = route;
        const previous = this.routePolicies.get(key);
        if (
          previous?.protected !== isProtected ||
          previous.apiKeyAllowed !== apiKeyAllowed ||
          previous.sessionAllowed !== sessionAllowed ||
          previous.documented !== documented
        ) {
          changed = true;
        }
        policies.set(key, {
          protected: isProtected,
          apiKeyAllowed,
          sessionAllowed,
          documented,
        });
      }
    }

    if (changed || policies.size !== this.routePolicies.size) {
      this.routePolicies = policies;
      this.routePolicyRevision += 1;
    }
    this.modules = modules;
  }

  private async refreshAfterWrite(
    manager: EntityManager,
    modules: boolean,
    accessControls: boolean
  ) {
    const runner = manager.queryRunner;
    if (runner?.isTransactionActive) {
      const pending = this.pendingRefresh.get(runner) ?? {
        modules: false,
        accessControls: false,
      };
      pending.modules ||= modules;
      pending.accessControls ||= accessControls;
      this.pendingRefresh.set(runner, pending);
      this.registerCacheSubscriber();
      return;
    }

    await this.refreshCommittedChanges(manager, modules, accessControls);
  }

  private async refreshCommittedChanges(
    manager: EntityManager,
    modules: boolean,
    accessControls: boolean
  ) {
    try {
      await this.refreshCaches(manager, modules, accessControls);
    } catch (error) {
      console.error('Access-control cache refresh failed:', error);
    }
  }

  seed(manager?: EntityManager) {
    return this.withTransaction(async (manager) => {
      const accessControlRepository = this.resolveRepository(
        this.repository,
        manager
      );
      const moduleRepository = this.resolveRepository(
        this.moduleRepository,
        manager
      );
      const [accessControls, roles, modules] = await Promise.all([
        accessControlRepository.find({
          relations: {
            role: true,
            module: true,
          },
        }),
        this.roleService.getAll(undefined, manager),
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

      await this.refreshAfterWrite(manager, true, true);
    }, manager);
  }

  seedModules(modules: Record<string, BaseModule>, manager?: EntityManager) {
    return this.withTransaction(async (manager) => {
      const moduleCodes = Object.values(modules).map((module) => module.name);
      const moduleCodesSet = new Set(moduleCodes);

      if (moduleCodesSet.size !== moduleCodes.length) {
        throw new Error('Duplicate module code in registered routes');
      }

      const routers = new Map<string, Router>();
      const routeKey = (method: string, path: string) =>
        JSON.stringify([method.toUpperCase(), path]);
      for (const module of Object.values(modules)) {
        const moduleRouters = new Set(Object.values(module.routers ?? {}));
        if (module.router) moduleRouters.add(module.router);

        for (const router of moduleRouters) {
          if (routers.has(router.name))
            throw new Error(`Duplicate router code: ${router.name}`);

          routers.set(router.name, router);
          moduleCodesSet.add(router.name);

          const routeKeys = new Set<string>();
          for (const route of router.routes) {
            const key = routeKey(route.method, route.path);
            if (routeKeys.has(key))
              throw new Error(
                `Duplicate route in module ${router.name}: ${route.method.toUpperCase()} ${route.path}`
              );
            routeKeys.add(key);
          }
        }
      }

      const moduleRepository = this.resolveRepository(
        this.moduleRepository,
        manager
      );
      const moduleRouteRepository = this.resolveRepository(
        this.moduleRouteRepository,
        manager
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

      const modulesToSave = [...routers.values()]
        .filter((router) => !existingByCode.has(router.name))
        .map((router) =>
          moduleRepository.create({
            code: router.name,
            routePath: router.routePath,
            name: kebabCaseToTitle(router.name),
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

      for (const router of routers.values()) {
        const storedModule = existingByCode.get(router.name);

        if (!storedModule) continue;

        const registeredRoutes = router.routes;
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
          if (!storedKeys.has(routeKey(route.method, route.path))) {
            const auth = route.auth ?? false;
            routesToSave.push(
              moduleRouteRepository.create({
                module: storedModule,
                method: route.method.toUpperCase(),
                path: route.path,
                protected: auth !== false,
                apiKeyAllowed: auth !== false && auth.includes('api-key'),
                sessionAllowed: auth !== false && auth.includes('session'),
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

        console.log(`Module Routes seeded: ${routesToSave.length.toString()}`);
      }

      await this.refreshAfterWrite(manager, true, true);
    }, manager);
  }

  public getRoutePolicy(moduleCode: string, method: string, path: string) {
    return this.routePolicies.get(routeCacheKey(moduleCode, method, path));
  }

  getRouteProtected(moduleCode: string, method: string, path: string) {
    return this.getRoutePolicy(moduleCode, method, path)?.protected;
  }

  middleware(
    route: {
      moduleCode: string;
      routePath: string;
      permission?: RoutePermission;
    },
    accessRole?: string,
    apiKeyService?: ApiKeyPermissionLookup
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
          const owner = await this.getCurrentAccountPermissions(
            request.auth.accountId,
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
    if (moduleCode === 'api') {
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
