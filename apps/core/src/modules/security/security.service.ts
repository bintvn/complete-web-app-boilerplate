import type { EntityManager, Repository } from 'typeorm';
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
import type { DataSource } from 'typeorm/browser';
import type { AppConfig } from '../../types/app.types.js';

export type SecurityServiceOptions = {
  appConfig: AppConfig;
};

export default class SecurityService extends BaseService {
  readonly name = 'security';
  private allowedOrigins: Set<string> | undefined;
  private blockedIPs: Set<string> | undefined;
  private cacheQueue: Promise<void> = Promise.resolve();

  constructor(
    protected readonly dataSource: DataSource,
    private readonly options: SecurityServiceOptions,
    private readonly repository: Repository<AllowedOriginEntity>,
    private readonly blockedIPRepository: Repository<BlockedIPEntity>
  ) {
    super(dataSource);
  }

  allowedOrigin = {
    getAll: (manager?: EntityManager) => {
      return this.withTransaction(async (manager) => {
        return this.resolveRepository(this.repository, manager).find();
      }, manager);
    },
    getByID: (id: string, manager?: EntityManager) => {
      return this.withTransaction(async (manager) => {
        return this.resolveRepository(this.repository, manager).findOneBy({
          id,
        });
      }, manager);
    },
    getByOrigin: (origin: string, manager?: EntityManager) => {
      return this.withTransaction(async (manager) => {
        return this.resolveRepository(this.repository, manager).findOneBy({
          origin,
        });
      }, manager);
    },
    isAllowed: (origin: string) =>
      Promise.resolve().then(() =>
        this.requireCache(this.allowedOrigins).has(origin)
      ),
    create: (data: CreateAllowedOriginInput, manager?: EntityManager) =>
      this.serial(async () => {
        return await this.withTransaction(async (manager) => {
          const allowedOriginRepository = this.resolveRepository(
            this.repository,
            manager
          );

          const record = allowedOriginRepository.create(data);
          const result = await allowedOriginRepository.save(record);

          await this.loadAllowedOrigins();

          return result;
        }, manager);
      }),
    update: (
      id: string,
      data: UpdateAllowedOriginInput,
      manager?: EntityManager
    ) =>
      this.serial(async () => {
        return this.withTransaction(async (manager) => {
          const allowedOriginRepository = this.resolveRepository(
            this.repository,
            manager
          );
          const result = await allowedOriginRepository.update(id, data);

          if (!result.affected)
            throw new NotFoundError(`Allowed origin with ID ${id} not found`);

          await this.loadAllowedOrigins(manager);
        }, manager);
      }),
    delete: (id: string, manager?: EntityManager) =>
      this.serial(async () => {
        return this.withTransaction(async (manager) => {
          const allowedOriginRepository = this.resolveRepository(
            this.repository,
            manager
          );

          const result = await allowedOriginRepository.delete(id);

          await this.loadAllowedOrigins(manager);

          return result;
        }, manager);
      }),
    seed: (manager?: EntityManager) => {
      return this.withTransaction(async (manager) => {
        const allowedOriginRepository = this.resolveRepository(
          this.repository,
          manager
        );

        const originExists = await allowedOriginRepository.findOneBy({
          origin: this.options.appConfig.baseUrl,
        });

        if (!originExists)
          await allowedOriginRepository.save(
            allowedOriginRepository.create({
              origin: this.options.appConfig.baseUrl,
              allowed: true,
            })
          );
      }, manager);
    },
  };

  blockedIP = {
    getAll: (manager?: EntityManager) => {
      return this.withTransaction(async (manager) => {
        return this.resolveRepository(this.blockedIPRepository, manager).find();
      }, manager);
    },
    getByID: (id: string, manager?: EntityManager) => {
      return this.withTransaction(async (manager) => {
        return this.resolveRepository(
          this.blockedIPRepository,
          manager
        ).findOneBy({
          id,
        });
      }, manager);
    },
    getByIP: (ip: string) => {
      return this.withTransaction(async () => {
        return this.blockedIPRepository.findOneBy({ ip });
      });
    },
    isBlocked: (ip: string) =>
      Promise.resolve().then(() => this.requireCache(this.blockedIPs).has(ip)),
    create: (data: CreateBlockedIPInput) =>
      this.serial(async () => {
        return await this.withTransaction(async (manager) => {
          const blockedIPRepository = this.resolveRepository(
            this.blockedIPRepository,
            manager
          );
          const result = await blockedIPRepository.save(
            blockedIPRepository.create({
              ...data,
              reason: data.reason ?? null,
            })
          );

          await this.loadBlockedIPs(manager);

          return result;
        });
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

  private async loadAllowedOrigins(manager?: EntityManager): Promise<void> {
    return this.withTransaction(async (manager) => {
      const repository = this.resolveRepository(this.repository, manager);
      this.allowedOrigins = undefined;

      const records = await repository.find({
        where: { allowed: true, disabled: false },
      });

      this.allowedOrigins = new Set(records.map((record) => record.origin));
    }, manager);
  }

  private async loadBlockedIPs(manager?: EntityManager): Promise<void> {
    await this.withTransaction(async (manager) => {
      const blockedIPRepository = this.resolveRepository(
        this.blockedIPRepository,
        manager
      );

      this.blockedIPs = undefined;

      const records = await blockedIPRepository.find({
        where: { disabled: false, status: BlockedIPStatus.BLOCKED },
      });

      this.blockedIPs = new Set(records.map((record) => record.ip));
    }, manager);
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
