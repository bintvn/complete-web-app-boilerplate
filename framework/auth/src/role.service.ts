import {
  DataSource,
  In,
  type DeepPartial,
  type EntityManager,
  type FindManyOptions,
  type FindOneOptions,
  type Repository,
} from 'typeorm';
import type {
  RoleEntity,
  RoleAccountEntity,
  AccountEntity,
} from './entities/index.js';
import { BaseService, NotFoundError } from '@complete-web-app-boilerplate/core';
import type { CreateRole } from './schemas/index.js';

const newRoles: DeepPartial<RoleEntity>[] = [
  {
    name: 'Administrator',
    slug: 'admin',
    description: 'Administrator role',
  },
  {
    name: 'User',
    slug: 'user',
    description: 'User role',
  },
];

export default class RoleService extends BaseService {
  name = 'role';

  constructor(
    protected readonly dataSource: DataSource,
    private readonly repository: Repository<RoleEntity>,
    private readonly roleAccountRepository: Repository<RoleAccountEntity>
  ) {
    super(dataSource);
  }

  create(input: CreateRole, manager?: EntityManager) {
    return this.withTransaction(async (manager) => {
      const roleRepository = this.resolveRepository(this.repository, manager);

      return await roleRepository.save(input);
    }, manager);
  }

  update(id: string, input: DeepPartial<RoleEntity>, manager?: EntityManager) {
    return this.withTransaction(async (manager) => {
      const roleRepository = this.resolveRepository(this.repository, manager);

      return await roleRepository.update(id, input);
    }, manager);
  }

  delete(id: string, manager?: EntityManager) {
    return this.withTransaction(async (manager) => {
      return this.resolveRepository(this.repository, manager).delete(id);
    }, manager);
  }

  getAll(options?: FindManyOptions<RoleEntity>, manager?: EntityManager) {
    return this.withTransaction(async (manager) => {
      const roleRepository = this.resolveRepository(this.repository, manager);

      return await roleRepository.find(options);
    }, manager);
  }

  getOne(where: FindOneOptions<RoleEntity>, manager?: EntityManager) {
    return this.withTransaction((manager) => {
      const roleRepository = this.resolveRepository(this.repository, manager);

      return roleRepository.findOne(where);
    }, manager);
  }

  getById(id: string, manager?: EntityManager) {
    return this.withTransaction(async (manager) => {
      const roleRepository = this.resolveRepository(this.repository, manager);

      return await roleRepository.findOne({
        where: {
          id,
        },
      });
    }, manager);
  }

  getByIds(ids: string[], manager?: EntityManager) {
    return this.withTransaction(async (manager) => {
      const roleRepository = this.resolveRepository(this.repository, manager);

      return await roleRepository.find({
        where: {
          id: In(ids),
        },
      });
    }, manager);
  }

  assign(role: RoleEntity, account: AccountEntity, manager?: EntityManager) {
    return this.withTransaction(async (manager) => {
      const roleAccountRepository = this.resolveRepository(
        this.roleAccountRepository,
        manager
      );

      return await roleAccountRepository.save({
        role,
        account,
      });
    }, manager);
  }

  unAssign(role: RoleEntity, account: AccountEntity, manager?: EntityManager) {
    return this.withTransaction(async (manager) => {
      const roleAccountRepository = this.resolveRepository(
        this.roleAccountRepository,
        manager
      );

      const exists = await roleAccountRepository.findOne({
        where: {
          role,
          account,
        },
      });

      if (!exists)
        throw new NotFoundError(
          `Role ID ${role.id} and Account ID ${account.id} not found in role_account table.`
        );

      await roleAccountRepository.delete(exists.id);

      return true;
    }, manager);
  }

  seed(manager?: EntityManager) {
    return this.withTransaction(async (manager) => {
      const roleRepository = manager.getRepository(this.repository.target);
      const existingUserRoles = await roleRepository.find({
        where: {
          slug: In(newRoles.map((m) => m.slug)),
        },
      });
      const existingSlugs = new Set(existingUserRoles.map((m) => m.slug));
      const rolesToInsert = newRoles.filter(
        (m) => m.slug && !existingSlugs.has(m.slug)
      );

      if (rolesToInsert.length > 0) {
        await roleRepository.save(rolesToInsert);

        console.log(`Roles seeded: ${rolesToInsert.length.toString()}`);
      }
    }, manager);
  }
}
