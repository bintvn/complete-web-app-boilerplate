import type { Repository } from 'typeorm';
import type {
  CreateAllowedOriginInput,
  UpdateAllowedOriginInput,
  CreateBlockedIPInput,
  UpdateBlockedIPInput,
} from '@complete-web-app-boilerplate/shared/core/modules/security';
import type { BlockedIPEntity, AllowedOriginEntity } from './entities/index.js';
import { BlockedIPStatus } from './entities/index.js';
import { BaseService } from '../../base.service.js';
import { AppError, NotFoundError } from '../../errors.js';

export default class SecurityService extends BaseService<AllowedOriginEntity> {
  readonly name = 'security';
  private allowedOrigins: Set<string> | undefined;
  private blockedIPs: Set<string> | undefined;
  private cacheQueue: Promise<void> = Promise.resolve();

  constructor(
    readonly repository: Repository<AllowedOriginEntity>,
    protected readonly blockedIPRepository: Repository<BlockedIPEntity>
  ) {
    super(repository);
  }

  allowedOrigin = {
    getAll: () => this.getAll(),
    getByID: (id: string) => this.get(id),
    getByOrigin: (origin: string) => this.getBy({ origin }),
    isAllowed: (origin: string) =>
      Promise.resolve().then(() =>
        this.requireCache(this.allowedOrigins).has(origin)
      ),
    create: (data: CreateAllowedOriginInput) =>
      this.serial(async () => {
        const result = await this.create(data);
        await this.loadAllowedOrigins();
        return result;
      }),
    update: (id: string, data: UpdateAllowedOriginInput) =>
      this.serial(async () => {
        const result = await this.update(id, data);
        if (!result.affected)
          throw new NotFoundError(`Allowed origin with ID ${id} not found`);
        await this.loadAllowedOrigins();
      }),
    delete: (id: string) =>
      this.serial(async () => {
        const result = await this.delete(id);
        await this.loadAllowedOrigins();
        return result;
      }),
  };

  blockedIP = {
    getAll: () => this.blockedIPRepository.find(),
    getByID: (id: string) => this.blockedIPRepository.findOneBy({ id }),
    getByIP: (ip: string) => this.blockedIPRepository.findOneBy({ ip }),
    isBlocked: (ip: string) =>
      Promise.resolve().then(() => this.requireCache(this.blockedIPs).has(ip)),
    create: (data: CreateBlockedIPInput) =>
      this.serial(async () => {
        const result = await this.blockedIPRepository.save(
          this.blockedIPRepository.create({
            ...data,
            reason: data.reason ?? null,
          })
        );
        await this.loadBlockedIPs();
        return result;
      }),
    update: (id: string, data: UpdateBlockedIPInput) =>
      this.serial(async () => {
        if (!Object.keys(data).length)
          throw new AppError('Fields to update are empty', 400);
        const result = await this.blockedIPRepository.update(id, {
          ...data,
          updatedAt: new Date(),
        });
        if (!result.affected)
          throw new NotFoundError(`Blocked IP with ID ${id} not found`);
        await this.loadBlockedIPs();
      }),
    delete: (id: string) =>
      this.serial(async () => {
        const result = await this.blockedIPRepository.delete(id);
        if (!result.affected)
          throw new NotFoundError(`Blocked IP with ID ${id} not found`);
        await this.loadBlockedIPs();
      }),
  };

  private async serial<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.cacheQueue.then(operation);
    this.cacheQueue = result.then(
      () => undefined,
      () => undefined
    );
    return result;
  }

  private async loadAllowedOrigins(): Promise<void> {
    this.allowedOrigins = undefined;
    const records = await this.repository.find({
      where: { allowed: true, disabled: false },
    });
    this.allowedOrigins = new Set(records.map((record) => record.origin));
  }

  private async loadBlockedIPs(): Promise<void> {
    this.blockedIPs = undefined;
    const records = await this.blockedIPRepository.find({
      where: { disabled: false, status: BlockedIPStatus.BLOCKED },
    });
    this.blockedIPs = new Set(records.map((record) => record.ip));
  }

  /** Reloads committed security rules; call after external database changes. */
  public async refreshCaches(): Promise<void> {
    await this.serial(async () => {
      await this.loadAllowedOrigins();
      await this.loadBlockedIPs();
    });
  }

  private requireCache(cache: Set<string> | undefined): Set<string> {
    if (!cache)
      throw new AppError('Security cache is unavailable', 503, {
        code: 'SECURITY_CACHE_UNAVAILABLE',
      });
    return cache;
  }
}
