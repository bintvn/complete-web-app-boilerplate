import {
  DataSource,
  type EntityManager,
  type FindManyOptions,
  type Repository,
} from 'typeorm';
import type { UserEntity } from './entities/user.entity.js';
import { type CreateUser, type UpdateUser } from './user.schema.js';
import { BaseService } from '@complete-web-app-boilerplate/core';
import { AppError } from '@complete-web-app-boilerplate/core';

export default class UserService extends BaseService {
  name = 'user';

  constructor(
    protected readonly dataSource: DataSource,
    readonly repository: Repository<UserEntity>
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

  getById(id: string, manager?: EntityManager) {
    return this.withTransaction(async (manager) => {
      const userRepository = this.resolveRepository(this.repository, manager);

      return await userRepository.findOne({
        where: {
          id,
        },
      });
    }, manager);
  }

  create(data: CreateUser, manager?: EntityManager) {
    return this.withTransaction(async (manager) => {
      const userRepository = this.resolveRepository(this.repository, manager);
      // const roleIdsToCreate: string[] = [];

      // if (data.roleIds) {
      //   const roles = await this.roleService?.getByIds(data.roleIds, manager);
      //   const roleIds = roles?.map((role) => role.id);
      //   const roleIdsNotFoundInDB = data.roleIds.filter(
      //     (id) => !roleIds?.includes(id)
      //   );

      //   if (roleIdsNotFoundInDB.length > 0)
      //     throw new NotFoundError(
      //       `Roles with IDs ${roleIdsNotFoundInDB.join(', ')} not found`
      //     );

      //   if (roleIds) roleIdsToCreate.push(...roleIds);
      // } else {
      //   const role = await this.roleService?.getOne(
      //     { where: { slug: 'user' } },
      //     manager
      //   );

      //   if (!role) throw new NotFoundError('User Role not found');

      //   roleIdsToCreate.push(role.id);
      // }

      const userRecord = userRepository.create({
        name: data.name,
      });

      const user = await userRepository.save(userRecord);

      // const roles = await this.roleService?.getAll(
      //   {
      //     where: {
      //       id: In(roleIdsToCreate),
      //     },
      //   },
      //   manager
      // );

      // if (roles)
      //   for (const role of roles) {
      //     await this.roleService?.assign(role, user.id, manager);
      //   }

      return user;
    }, manager);
  }

  async update(
    id: string,
    data: UpdateUser & { passwordHash?: string },
    manager?: EntityManager
  ) {
    const partial: Partial<UserEntity> = {};

    if (data.name !== undefined) partial.name = data.name;

    return await this.withTransaction(async (manager) => {
      const repository = manager.getRepository(this.repository.target);

      if (!Object.keys(partial).length) {
        throw new AppError('Fields to update are empty', 400);
      }

      return await repository.update(id, partial);
    }, manager);
  }
}
