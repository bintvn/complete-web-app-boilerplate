import { IsNull, type EntityManager, type Repository } from 'typeorm';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import {
  type ApiKeyAuthContext,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '@complete-web-app-boilerplate/core';
import {
  APIEntity,
  APIModuleEntity,
  APIPermissionEntity,
} from './entities/index.js';
import type { AccessControlService } from '@complete-web-app-boilerplate/access-control';
import { BaseService } from '@complete-web-app-boilerplate/core';
import type { DataSource } from 'typeorm';

type PermissionInput = {
  apiModuleId: string;
  canCreate: boolean;
  canRead: boolean;
  canUpdate: boolean;
  canDelete: boolean;
};
type KeyInput = {
  name: string;
  expiresAt?: string | null;
  permissions: PermissionInput[];
};
type KeyUpdate = Partial<KeyInput>;
const permissionNames = [
  'canCreate',
  'canRead',
  'canUpdate',
  'canDelete',
] as const;

export default class APIService extends BaseService {
  public readonly name = 'api';

  constructor(
    protected readonly dataSource: DataSource,
    private readonly apiRepository: Repository<APIEntity>,
    private readonly apiPermissionRepository: Repository<APIPermissionEntity>,
    private readonly apiModuleRepository: Repository<APIModuleEntity>,
    private readonly accessControlService?: AccessControlService
  ) {
    super(dataSource);
  }

  private createCredential(): {
    key: string;
    keyId: string;
    secretHash: string;
  } {
    const keyId = randomBytes(16).toString('hex');
    const secret = randomBytes(32).toString('hex');
    return {
      key: `sk_${keyId}_${secret}`,
      keyId,
      secretHash: this.hashSecret(secret),
    };
  }

  private parseCredential(
    value: string
  ): { keyId: string; secret: string } | null {
    const match = /^sk_([0-9a-f]{32})_([0-9a-f]{64})$/.exec(value);
    if (!match) return null;
    const [, keyId, secret] = match;
    if (!keyId || !secret) return null;
    return { keyId, secret };
  }

  private verifySecret(secret: string, storedHash: string): boolean {
    if (!/^[0-9a-f]{64}$/.test(storedHash)) return false;
    const actual = Buffer.from(this.hashSecret(secret), 'hex');
    const expected = Buffer.from(storedHash, 'hex');
    return timingSafeEqual(actual, expected);
  }

  private hashSecret(secret: string): string {
    return createHash('sha256').update(secret, 'utf8').digest('hex');
  }

  private expiry(value: string | null | undefined): Date | null {
    if (value == null) return null;
    const result = new Date(value);
    if (!Number.isFinite(result.getTime()) || result.getTime() <= Date.now())
      throw new ValidationError('Expiry must be in the future');
    return result;
  }

  private async setPermissions(
    manager: EntityManager,
    key: APIEntity,
    accountId: string,
    permissions: PermissionInput[]
  ) {
    if (!this.accessControlService)
      throw new Error('Access control is unavailable');
    if (
      new Set(permissions.map((item) => item.apiModuleId)).size !==
      permissions.length
    )
      throw new ValidationError('Duplicate API key module');
    const moduleRepository = manager.getRepository(APIModuleEntity);
    const permissionRepository = manager.getRepository(APIPermissionEntity);
    const entries: APIPermissionEntity[] = [];
    for (const permission of permissions) {
      const registration = await moduleRepository.findOne({
        where: {
          id: permission.apiModuleId,
          disabled: false,
          deletedAt: IsNull(),
        },
        relations: { module: true },
      });
      if (
        !registration ||
        registration.module.disabled ||
        registration.module.deletedAt
      )
        throw new ValidationError('API key module is unavailable');
      const allowed =
        await this.accessControlService.getCurrentAccountPermissions(
          accountId,
          registration.module.id,
          manager
        );
      if (permissionNames.some((name) => permission[name] && !allowed[name]))
        throw new ForbiddenError('Permission exceeds owner permissions');
      entries.push(
        permissionRepository.create({
          apiKey: key,
          apiModule: registration,
          canCreate: permission.canCreate,
          canRead: permission.canRead,
          canUpdate: permission.canUpdate,
          canDelete: permission.canDelete,
        })
      );
    }
    await permissionRepository.delete({ apiKey: { id: key.id } });
    if (entries.length) await permissionRepository.save(entries);
  }

  public async create(accountId: string, data: KeyInput) {
    const expiresAt = this.expiry(data.expiresAt);
    const credential = this.createCredential();
    const id = await this.withTransaction(async (manager) => {
      const apiRepository = this.resolveRepository(this.apiRepository, manager);
      const key = await apiRepository.save(
        apiRepository.create({
          accountId,
          name: data.name,
          keyId: credential.keyId,
          secretHash: credential.secretHash,
          expiresAt,
        })
      );

      await this.setPermissions(manager, key, accountId, data.permissions);

      return key.id;
    });

    return { ...(await this.get(accountId, id)), key: credential.key };
  }

  public async get(accountId: string, id: string) {
    const key = await this.resolveRepository(this.apiRepository).findOne({
      where: { id, accountId, deletedAt: IsNull() },
    });

    if (!key) throw new NotFoundError('API key not found');

    const permissions = await this.resolveRepository(
      this.apiPermissionRepository
    ).find({
      where: { apiKey: { id }, deletedAt: IsNull() },
      relations: { apiModule: true },
    });

    return {
      id: key.id,
      createdAt: key.createdAt,
      updatedAt: key.updatedAt,
      disabled: key.disabled,
      name: key.name,
      keyId: key.keyId,
      expiresAt: key.expiresAt,
      revokedAt: key.revokedAt,
      lastUsedAt: key.lastUsedAt,
      permissions: permissions.map((item) => ({
        id: item.id,
        apiModuleId: item.apiModule.id,
        canCreate: item.canCreate,
        canRead: item.canRead,
        canUpdate: item.canUpdate,
        canDelete: item.canDelete,
      })),
    };
  }

  public async list(accountId: string) {
    const keys = await this.resolveRepository(this.apiRepository).find({
      where: { accountId, deletedAt: IsNull() },
      order: { createdAt: 'DESC' },
    });

    return Promise.all(keys.map((key) => this.get(accountId, key.id)));
  }

  public async availableModules(accountId: string) {
    if (!this.accessControlService)
      throw new Error('Access control is unavailable');

    const registrations = await this.resolveRepository(
      this.apiModuleRepository
    ).find({
      where: { disabled: false, deletedAt: IsNull() },
      relations: { module: true },
    });

    const results = [];

    for (const registration of registrations) {
      const module = registration.module;

      if (module.disabled || module.deletedAt) continue;

      const permissions =
        await this.accessControlService.getCurrentAccountPermissions(
          accountId,
          module.id
        );

      if (!permissionNames.some((name) => permissions[name])) continue;

      results.push({
        id: registration.id,
        apiModuleId: registration.id,
        moduleId: module.id,
        name: module.name,
        code: module.code,
        createdAt: registration.createdAt,
        updatedAt: registration.updatedAt,
        disabled: registration.disabled,
        ...permissions,
      });
    }

    return results;
  }

  public async listModules() {
    const registrations = await this.resolveRepository(
      this.apiModuleRepository
    ).find({ where: { deletedAt: IsNull() }, relations: { module: true } });

    return registrations.map((entry) => ({
      id: entry.id,
      moduleId: entry.module.id,
      name: entry.module.name,
      code: entry.module.code,
      createdAt: entry.createdAt,
      updatedAt: entry.updatedAt,
      disabled: entry.disabled,
    }));
  }

  public async getKeyPermission(apiKeyId: string, moduleCode: string) {
    const entry = await this.resolveRepository(
      this.apiPermissionRepository
    ).findOne({
      where: {
        apiKey: { id: apiKeyId },
        disabled: false,
        deletedAt: IsNull(),
        apiModule: {
          disabled: false,
          deletedAt: IsNull(),
          module: { code: moduleCode, disabled: false, deletedAt: IsNull() },
        },
      },
      relations: { apiModule: { module: true } },
    });

    return entry
      ? {
          moduleId: entry.apiModule.module.id,
          canCreate: entry.canCreate,
          canRead: entry.canRead,
          canUpdate: entry.canUpdate,
          canDelete: entry.canDelete,
        }
      : null;
  }

  public async registerModule(moduleId: string) {
    if (!this.accessControlService)
      throw new Error('Access control is unavailable');

    const accessControl = this.accessControlService;

    await this.withTransaction(async (manager) => {
      const module = await accessControl.findModuleForUpdate(moduleId, manager);

      if (
        !module ||
        module.disabled ||
        module.deletedAt ||
        !accessControl.isApiKeyEligibleModule(module.code)
      )
        throw new ValidationError('Module is unavailable for API keys');

      const registrations = manager.getRepository(APIModuleEntity);
      const existing = await registrations.findOne({
        where: { module: { id: moduleId } },
        relations: { module: true },
        lock: { mode: 'pessimistic_write' },
      });

      if (existing && !existing.deletedAt)
        throw new ConflictError('API key module already registered');

      if (existing) {
        existing.deletedAt = null;
        existing.disabled = false;
        await registrations.save(existing);
      } else await registrations.save(registrations.create({ module }));
    });

    return (await this.listModules()).find(
      (entry) => entry.moduleId === moduleId
    );
  }

  public async unregisterModule(id: string) {
    await this.resolveRepository(this.apiModuleRepository).update(
      { id, deletedAt: IsNull() },
      { deletedAt: new Date() }
    );
  }

  public async update(accountId: string, id: string, data: KeyUpdate) {
    const expiresAt =
      data.expiresAt === undefined ? undefined : this.expiry(data.expiresAt);
    await this.withTransaction(async (manager) => {
      const apiRepository = this.resolveRepository(this.apiRepository, manager);
      const key = await apiRepository.findOne({
        where: { id, accountId, deletedAt: IsNull() },
        lock: { mode: 'pessimistic_write' },
      });

      if (!key) throw new NotFoundError('API key not found');

      if (key.revokedAt)
        throw new ConflictError('Revoked API keys cannot be edited');

      if (data.name !== undefined) key.name = data.name;

      if (expiresAt !== undefined) key.expiresAt = expiresAt;

      await apiRepository.save(key);

      if (data.permissions !== undefined)
        await this.setPermissions(manager, key, accountId, data.permissions);
    });

    return this.get(accountId, id);
  }

  public async revoke(accountId: string, id: string) {
    await this.withTransaction(async (manager) => {
      const keys = manager.getRepository(APIEntity);
      const key = await keys.findOne({
        where: { id, accountId, deletedAt: IsNull() },
        lock: { mode: 'pessimistic_write' },
      });

      if (!key) throw new NotFoundError('API key not found');

      if (!key.revokedAt) {
        key.revokedAt = new Date();

        await keys.save(key);
      }
    });
  }

  public async authenticate(value: string): Promise<ApiKeyAuthContext> {
    const invalid = () =>
      new UnauthorizedError('Invalid API key', 'API_KEY_INVALID');
    const credential = this.parseCredential(value);
    if (!credential) throw invalid();

    const key = await this.resolveRepository(this.apiRepository)
      .createQueryBuilder('apiKey')
      .addSelect('apiKey.secretHash')
      .innerJoinAndSelect('apiKey.account', 'account')
      .leftJoinAndSelect('account.accountRoles', 'accountRoles')
      .leftJoinAndSelect('accountRoles.role', 'role')
      .where('apiKey.keyId = :keyId', { keyId: credential.keyId })
      .getOne();

    if (
      !key ||
      !this.verifySecret(credential.secret, key.secretHash) ||
      key.disabled ||
      key.deletedAt ||
      key.revokedAt ||
      (key.expiresAt && key.expiresAt.getTime() <= Date.now()) ||
      key.account.disabled ||
      key.account.deletedAt
    )
      throw invalid();

    const roles = (key.account.accountRoles ?? [])
      .filter(
        (entry) =>
          !entry.disabled &&
          !entry.deletedAt &&
          entry.role &&
          !entry.role.disabled &&
          !entry.role.deletedAt
      )
      .flatMap((entry) => (entry.role ? [entry.role.slug] : []));
    const now = new Date();
    await this.resolveRepository(this.apiRepository)
      .createQueryBuilder()
      .update()
      .set({ lastUsedAt: now })
      .where('id = :id', { id: key.id })
      .andWhere('(last_used_at IS NULL OR last_used_at <= :cutoff)', {
        cutoff: new Date(now.getTime() - 60000),
      })
      .execute();

    return {
      method: 'api-key',
      accountId: key.accountId,
      userId: key.account.userId,
      apiKeyId: key.id,
      roles,
    };
  }
}
