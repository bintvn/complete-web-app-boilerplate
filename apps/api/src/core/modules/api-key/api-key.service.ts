import { IsNull, type EntityManager, type Repository } from 'typeorm';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { CoreBaseService } from '../../core-base.service.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '../../errors.js';
import {
  ApiKeyEntity,
  ApiKeyModuleEntity,
  ApiKeyPermissionEntity,
} from './entities/index.js';
import type AccessControlService from '../access-control/access-control.service.js';

type PermissionInput = {
  apiKeyModuleId: string;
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

export type ApiKeyIdentity = {
  method: 'api-key';
  userId: string;
  apiKeyId: string;
  roles: string[];
};

export default class ApiKeyService extends CoreBaseService {
  public readonly name = 'api-key';

  constructor(
    private readonly repository: Repository<ApiKeyEntity>,
    private readonly accessControl?: AccessControlService
  ) {
    super();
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
    key: ApiKeyEntity,
    userId: string,
    permissions: PermissionInput[]
  ) {
    if (!this.accessControl) throw new Error('Access control is unavailable');
    if (
      new Set(permissions.map((item) => item.apiKeyModuleId)).size !==
      permissions.length
    )
      throw new ValidationError('Duplicate API key module');
    const moduleRepository = manager.getRepository(ApiKeyModuleEntity);
    const permissionRepository = manager.getRepository(ApiKeyPermissionEntity);
    const entries: ApiKeyPermissionEntity[] = [];
    for (const permission of permissions) {
      const registration = await moduleRepository.findOne({
        where: {
          id: permission.apiKeyModuleId,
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
      const allowed = await this.accessControl.getCurrentUserPermissions(
        userId,
        registration.module.id,
        manager
      );
      if (permissionNames.some((name) => permission[name] && !allowed[name]))
        throw new ForbiddenError('Permission exceeds owner permissions');
      entries.push(
        permissionRepository.create({
          apiKey: key,
          apiKeyModule: registration,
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

  public async create(userId: string, data: KeyInput) {
    const expiresAt = this.expiry(data.expiresAt);
    const credential = this.createCredential();
    const id = await this.repository.manager.transaction(async (manager) => {
      const keys = manager.getRepository(ApiKeyEntity);
      const key = await keys.save(
        keys.create({
          user: { id: userId },
          name: data.name,
          keyId: credential.keyId,
          secretHash: credential.secretHash,
          expiresAt,
        })
      );
      await this.setPermissions(manager, key, userId, data.permissions);
      return key.id;
    });
    return { ...(await this.get(userId, id)), key: credential.key };
  }

  public async get(userId: string, id: string) {
    const key = await this.repository.findOne({
      where: { id, user: { id: userId }, deletedAt: IsNull() },
    });
    if (!key) throw new NotFoundError('API key not found');
    const permissions = await this.repository.manager
      .getRepository(ApiKeyPermissionEntity)
      .find({
        where: { apiKey: { id }, deletedAt: IsNull() },
        relations: { apiKeyModule: true },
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
        apiKeyModuleId: item.apiKeyModule.id,
        canCreate: item.canCreate,
        canRead: item.canRead,
        canUpdate: item.canUpdate,
        canDelete: item.canDelete,
      })),
    };
  }

  public async list(userId: string) {
    const keys = await this.repository.find({
      where: { user: { id: userId }, deletedAt: IsNull() },
      order: { createdAt: 'DESC' },
    });
    return Promise.all(keys.map((key) => this.get(userId, key.id)));
  }

  public async availableModules(userId: string) {
    if (!this.accessControl) throw new Error('Access control is unavailable');
    const registrations = await this.repository.manager
      .getRepository(ApiKeyModuleEntity)
      .find({
        where: { disabled: false, deletedAt: IsNull() },
        relations: { module: true },
      });
    const results = [];
    for (const registration of registrations) {
      const module = registration.module;
      if (module.disabled || module.deletedAt) continue;
      const permissions = await this.accessControl.getCurrentUserPermissions(
        userId,
        module.id
      );
      if (!permissionNames.some((name) => permissions[name])) continue;
      results.push({
        id: registration.id,
        apiKeyModuleId: registration.id,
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
    const registrations = await this.repository.manager
      .getRepository(ApiKeyModuleEntity)
      .find({ where: { deletedAt: IsNull() }, relations: { module: true } });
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
    const entry = await this.repository.manager
      .getRepository(ApiKeyPermissionEntity)
      .findOne({
        where: {
          apiKey: { id: apiKeyId },
          disabled: false,
          deletedAt: IsNull(),
          apiKeyModule: {
            disabled: false,
            deletedAt: IsNull(),
            module: { code: moduleCode, disabled: false, deletedAt: IsNull() },
          },
        },
        relations: { apiKeyModule: { module: true } },
      });
    return entry
      ? {
          moduleId: entry.apiKeyModule.module.id,
          canCreate: entry.canCreate,
          canRead: entry.canRead,
          canUpdate: entry.canUpdate,
          canDelete: entry.canDelete,
        }
      : null;
  }

  public async registerModule(moduleId: string) {
    if (!this.accessControl) throw new Error('Access control is unavailable');
    const accessControl = this.accessControl;
    await this.repository.manager.transaction(async (manager) => {
      // Serialize registrations even when no registration row exists yet.
      const module = await accessControl.findModuleForUpdate(moduleId, manager);
      if (
        !module ||
        module.disabled ||
        module.deletedAt ||
        !accessControl.isApiKeyEligibleModule(module.code)
      )
        throw new ValidationError('Module is unavailable for API keys');
      const registrations = manager.getRepository(ApiKeyModuleEntity);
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
    await this.repository.manager
      .getRepository(ApiKeyModuleEntity)
      .update({ id, deletedAt: IsNull() }, { deletedAt: new Date() });
  }

  public async update(userId: string, id: string, data: KeyUpdate) {
    const expiresAt =
      data.expiresAt === undefined ? undefined : this.expiry(data.expiresAt);
    await this.repository.manager.transaction(async (manager) => {
      const keys = manager.getRepository(ApiKeyEntity);
      const key = await keys.findOne({
        where: { id, user: { id: userId }, deletedAt: IsNull() },
        lock: { mode: 'pessimistic_write' },
      });
      if (!key) throw new NotFoundError('API key not found');
      if (key.revokedAt)
        throw new ConflictError('Revoked API keys cannot be edited');
      if (data.name !== undefined) key.name = data.name;
      if (expiresAt !== undefined) key.expiresAt = expiresAt;
      await keys.save(key);
      if (data.permissions !== undefined)
        await this.setPermissions(manager, key, userId, data.permissions);
    });
    return this.get(userId, id);
  }

  public async revoke(userId: string, id: string) {
    await this.repository.manager.transaction(async (manager) => {
      const keys = manager.getRepository(ApiKeyEntity);
      const key = await keys.findOne({
        where: { id, user: { id: userId }, deletedAt: IsNull() },
        lock: { mode: 'pessimistic_write' },
      });
      if (!key) throw new NotFoundError('API key not found');
      if (!key.revokedAt) {
        key.revokedAt = new Date();
        await keys.save(key);
      }
    });
  }

  public async authenticate(value: string): Promise<ApiKeyIdentity> {
    const invalid = () =>
      new UnauthorizedError('Invalid API key', 'API_KEY_INVALID');
    const credential = this.parseCredential(value);
    if (!credential) throw invalid();

    const key = await this.repository
      .createQueryBuilder('apiKey')
      .addSelect('apiKey.secretHash')
      .innerJoinAndSelect('apiKey.user', 'user')
      .leftJoinAndSelect('user.roleUsers', 'roleUser')
      .leftJoinAndSelect('roleUser.role', 'role')
      .where('apiKey.keyId = :keyId', { keyId: credential.keyId })
      .getOne();

    if (
      !key ||
      !this.verifySecret(credential.secret, key.secretHash) ||
      key.disabled ||
      key.deletedAt ||
      key.revokedAt ||
      (key.expiresAt && key.expiresAt.getTime() <= Date.now()) ||
      key.user.disabled ||
      key.user.deletedAt
    )
      throw invalid();

    const roles = (key.user.roleUsers ?? [])
      .filter(
        (entry) =>
          !entry.disabled &&
          !entry.deletedAt &&
          entry.role &&
          !entry.role.disabled &&
          !entry.role.deletedAt
      )
      .flatMap((entry) => (entry.role ? [entry.role.slug] : []));

    // The conditional update limits writes across workers without caching authentication.
    const now = new Date();
    await this.repository
      .createQueryBuilder()
      .update()
      .set({ lastUsedAt: now })
      .where('id = :id', { id: key.id })
      .andWhere('(last_used_at IS NULL OR last_used_at <= :cutoff)', {
        cutoff: new Date(now.getTime() - 60000),
      })
      .execute();

    return { method: 'api-key', userId: key.user.id, apiKeyId: key.id, roles };
  }
}
