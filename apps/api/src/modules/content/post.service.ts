import type {
  DataSource,
  EntityManager,
  Repository,
} from '@complete-web-app-boilerplate/core/typeorm';
import type { PostEntity } from './entities/index.js';
import { BaseService } from '@complete-web-app-boilerplate/core';
import type {
  CreatePostInput,
  UpdatePostInput,
} from '@complete-web-app-boilerplate/shared/modules/post';

const relations = { categoryPosts: { category: true } };

export default class PostService extends BaseService {
  name = 'post';

  constructor(
    readonly dataSource: DataSource,
    readonly repository: Repository<PostEntity>
  ) {
    super(dataSource);
  }

  getAllWithRelations(manager?: EntityManager) {
    return this.withTransaction(async (manager) => {
      const categoryRepository = this.resolveRepository(
        this.repository,
        manager
      );

      return categoryRepository.find({ relations });
    }, manager);
  }

  getOneWithRelations(id: string, manager?: EntityManager) {
    return this.withTransaction(async (manager) => {
      const categoryRepository = this.resolveRepository(
        this.repository,
        manager
      );

      return categoryRepository.findOne({ where: { id }, relations });
    }, manager);
  }

  create(input: CreatePostInput, manager?: EntityManager) {
    return this.withTransaction(async (manager) => {
      const categoryRepository = this.resolveRepository(
        this.repository,
        manager
      );

      return categoryRepository.save(categoryRepository.create(input));
    }, manager);
  }

  update(id: string, input: UpdatePostInput, manager?: EntityManager) {
    return this.withTransaction(async (manager) => {
      const categoryRepository = this.resolveRepository(
        this.repository,
        manager
      );

      return categoryRepository.update(id, {
        ...input,
        updatedAt: new Date(),
      });
    }, manager);
  }

  delete(id: string, manager?: EntityManager) {
    return this.withTransaction(async (manager) => {
      const categoryRepository = this.resolveRepository(
        this.repository,
        manager
      );

      return categoryRepository.delete(id);
    }, manager);
  }
}
