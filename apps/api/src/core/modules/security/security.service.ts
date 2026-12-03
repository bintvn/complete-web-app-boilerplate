import type { Repository } from 'typeorm';
import type {
  CreateAllowedOriginInput,
  UpdateAllowedOriginInput,
  CreateBlockedIPInput,
  UpdateBlockedIPInput,
} from '@complete-web-app-boilerplate/shared/core/modules/security';
import type { BlockedIPEntity, AllowedOriginEntity } from './entities/index.js';
import { BaseService } from '../../base.service.js';
import { AppError, NotFoundError } from '../../errors.js';

export default class SecurityService extends BaseService<AllowedOriginEntity> {
  readonly name = 'security';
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
    isAllowed: async (origin: string) =>
      Boolean(
        await this.repository.findOneBy({
          origin,
          allowed: true,
          disabled: false,
        })
      ),
    create: (data: CreateAllowedOriginInput) => this.create(data),
    update: async (id: string, data: UpdateAllowedOriginInput) => {
      const result = await this.update(id, data);
      if (!result.affected)
        throw new NotFoundError(`Allowed origin with ID ${id} not found`);
    },
    delete: (id: string) => this.delete(id),
  };
  blockedIP = {
    getAll: () => this.blockedIPRepository.find(),
    getByID: (id: string) => this.blockedIPRepository.findOneBy({ id }),
    getByIP: (ip: string) => this.blockedIPRepository.findOneBy({ ip }),
    isBlocked: async (ip: string) =>
      Boolean(
        await this.blockedIPRepository.findOneBy({ ip, disabled: false })
      ),
    create: (data: CreateBlockedIPInput) =>
      this.blockedIPRepository.save(this.blockedIPRepository.create(data)),
    update: async (id: string, data: UpdateBlockedIPInput) => {
      if (!Object.keys(data).length)
        throw new AppError('Fields to update are empty', 400);
      const result = await this.blockedIPRepository.update(id, {
        ...data,
        updatedAt: new Date(),
      });
      if (!result.affected)
        throw new NotFoundError(`Blocked IP with ID ${id} not found`);
    },
    delete: async (id: string) => {
      const result = await this.blockedIPRepository.delete(id);
      if (!result.affected)
        throw new NotFoundError(`Blocked IP with ID ${id} not found`);
    },
  };
}
