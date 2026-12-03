import {
  In,
  type DeepPartial,
  type EntityManager,
  type Repository,
} from 'typeorm';
import { BaseService } from '../../../core/base.service.js';
import type { RoleEntity } from './entities/role.entity.js';
import type { RoleUserEntity } from './entities/role-user.entity.js';
import type { UserEntity } from '../user/entities/user.entity.js';

export type RoleServiceDependencies = {
  RoleEntity: typeof RoleEntity;
  RoleUserEntity: typeof RoleUserEntity;
};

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

export default class RoleService extends BaseService<RoleEntity> {
  name = 'role';

  constructor(
    readonly repository: Repository<RoleEntity>,
    readonly dependencies: RoleServiceDependencies
  ) {
    super(repository);
  }

  assign(role: RoleEntity, user: UserEntity, entityManager?: EntityManager) {
    entityManager = entityManager || this.manager;

    return entityManager.transaction(async (entityManager) => {
      const roleUserRepository = entityManager.getRepository(
        this.dependencies.RoleUserEntity
      );

      return await roleUserRepository.save({
        role,
        user,
      });
    });
  }

  seed(entityManager?: EntityManager) {
    entityManager = entityManager || this.manager;

    return entityManager.transaction(async (entityManager) => {
      const roleRepository = entityManager.getRepository(
        this.repository.target
      );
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
    });
  }
}
