import {
  DataSource,
  In,
  type EntityManager,
  type FindManyOptions,
  type Repository,
} from 'typeorm';
import type { UserEntity } from './entities/user.entity.js';
import {
  type CreateUser,
  type UpdateUser,
} from '@complete-web-app-boilerplate/shared/core/modules/user';
import type { RoleEntity } from '../role/entities/index.js';
import type { RoleUserEntity } from '../role/entities/role-user.entity.js';
import type RoleService from '../role/role.service.js';
import { BaseService } from '../../base.service.js';
import { AppError, NotFoundError } from '../../errors.js';

export default class UserService extends BaseService {
  name = 'user';

  constructor(
    protected readonly dataSource: DataSource,
    readonly repository: Repository<UserEntity>,
    readonly roleService: RoleService
  ) {
    super(dataSource);
  }

  delete(id: string, manager?: EntityManager) {
    return this.withTransaction(async (manager) => {
      return this.resolveRepository(this.repository, manager).delete(id);
    }, manager);
  }

  getAll(options?: FindManyOptions<UserEntity>, manager?: EntityManager) {
    return this.withTransaction(async (manager) => {
      const userRepository = this.resolveRepository(this.repository, manager);

      return await userRepository.find(options);
    }, manager);
  }

  getFull(id: string, manager?: EntityManager) {
    return this.withTransaction(async (manager) => {
      const userRepository = this.resolveRepository(this.repository, manager);

      return await userRepository.findOne({
        where: {
          id,
        },
        relations: {
          roleUsers: {
            role: true,
          },
          sessions: true,
        },
      });
    }, manager);
  }

  create(
    data: CreateUser & { passwordHash?: string },
    manager?: EntityManager
  ) {
    return this.withTransaction(async (manager) => {
      const userRepository = this.resolveRepository(this.repository, manager);
      const roleIdsToCreate: RoleEntity['id'][] = [];

      if (data.roleIds) {
        const roles = await this.roleService.getByIds(data.roleIds, manager);
        const roleIds = roles.map((role) => role.id);
        const roleIdsNotFoundInDB = data.roleIds.filter(
          (id) => !roleIds.includes(id)
        );

        if (roleIdsNotFoundInDB.length > 0)
          throw new NotFoundError(
            `Roles with IDs ${roleIdsNotFoundInDB.join(', ')} not found`
          );

        roleIdsToCreate.push(...roleIds);
      } else {
        const role = await this.roleService.getOne(
          { where: { slug: 'user' } },
          manager
        );

        if (!role) throw new NotFoundError('User Role not found');

        roleIdsToCreate.push(role.id);
      }

      const userRecord = userRepository.create({
        name: data.name,
        email: data.email,
        passwordHash: data.passwordHash,
      });

      const user = await userRepository.save(userRecord);

      const roles = await this.roleService.getAll(
        {
          where: {
            id: In(roleIdsToCreate),
          },
        },
        manager
      );

      for (const role of roles) {
        await this.roleService.assign(role, user, manager);
      }

      return (await userRepository.findOne({
        where: {
          id: user.id,
        },
        relations: {
          roleUsers: {
            role: true,
          },
        },
      })) as UserEntity & {
        userRoles: (RoleUserEntity & {
          role: RoleEntity;
        })[];
      };
    }, manager);
  }

  async update(
    id: string,
    data: UpdateUser & { passwordHash?: string },
    manager?: EntityManager
  ) {
    const partial: Partial<UserEntity> = {};

    if (data.name !== undefined) partial.name = data.name;
    if (data.email !== undefined) partial.email = data.email;
    if (data.passwordHash !== undefined)
      partial.passwordHash = data.passwordHash;

    return await this.withTransaction(async (manager) => {
      const repository = manager.getRepository(this.repository.target);

      if (!Object.keys(partial).length) {
        throw new AppError('Fields to update are empty', 400);
      }

      return await repository.update(id, partial);
    }, manager);
  }
}
