import { In, type EntityManager, type Repository } from 'typeorm';
import type { UserEntity } from './entities/user.entity.js';
import {
  type CreateUser,
  type UpdateUser,
} from '@complete-web-app-boilerplate/shared/core/modules/user';
import { BaseService } from '../../../core/base.service.js';
import passwordUtil from '../../utils/password.util.js';
import type { RoleEntity } from '../role/entities/index.js';
import { AppError, NotFoundError } from '../../../core/errors.js';
import type { RoleUserEntity } from '../role/entities/role-user.entity.js';
import type RoleService from '../role/role.service.js';

export type UserServiceDependencies = {
  roleService: RoleService;
};

export default class UserService extends BaseService<
  UserEntity,
  Repository<UserEntity>
> {
  name = 'user';

  constructor(
    readonly repository: Repository<UserEntity>,
    readonly dependencies: UserServiceDependencies
  ) {
    super(repository);
  }

  getFull(id: string, entityManager?: EntityManager) {
    entityManager = entityManager || this.manager;

    return entityManager.transaction(async (entityManager) => {
      const repository = entityManager.getRepository(this.repository.target);

      return await repository.findOne({
        where: {
          id,
        },
        relations: {
          roleUsers: {
            role: true,
          },
          sessions: true,
          posts: true,
        },
      });
    });
  }

  create(data: CreateUser, entityManager?: EntityManager) {
    entityManager = entityManager || this.manager;

    return entityManager.transaction(async (entityManager) => {
      const repository = entityManager.getRepository(this.repository.target);
      const roleIdsToCreate: RoleEntity['id'][] = [];

      if (data.roleIds) {
        const roles = await this.dependencies.roleService.getByIds(
          data.roleIds,
          entityManager
        );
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
        const role = await this.dependencies.roleService.getBy(
          { slug: 'user' },
          entityManager
        );

        if (!role) throw new NotFoundError('User Role not found');

        roleIdsToCreate.push(role.id);
      }

      let passwordHash: string | undefined;

      if (data.password) passwordHash = await passwordUtil.hash(data.password);

      const userRecord = repository.create({
        name: data.name,
        email: data.email,
        passwordHash,
      });

      const user = await repository.save(userRecord);

      const roles = await this.dependencies.roleService.getAll(
        {
          where: {
            id: In(roleIdsToCreate),
          },
        },
        entityManager
      );

      for (const role of roles) {
        await this.dependencies.roleService.assign(role, user, entityManager);
      }

      return (await repository.findOne({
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
    });
  }

  async update(id: string, data: UpdateUser, entityManager?: EntityManager) {
    entityManager = entityManager || this.manager;
    const partial: Partial<UserEntity> = {};

    if (data.name !== undefined) partial.name = data.name;
    if (data.email !== undefined) partial.email = data.email;
    if (data.password !== undefined)
      partial.passwordHash = await passwordUtil.hash(data.password);

    return await entityManager.transaction(async (entityManager) => {
      const repository = entityManager.getRepository(this.repository.target);

      if (!Object.keys(partial).length) {
        throw new AppError('Fields to update are empty', 400);
      }

      return await repository.update(id, partial);
    });
  }
}
