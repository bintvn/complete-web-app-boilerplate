import type {
  DataSource,
  EntityManager,
  Repository,
} from '@complete-web-app-boilerplate/core/typeorm';
import { BaseService } from '@complete-web-app-boilerplate/core';
import type { CategoryEntity, CategoryPostEntity } from './entities/index.js';
import type {
  CreateCategoryInput,
  UpdateCategoryInput,
} from '@complete-web-app-boilerplate/shared/modules/category';

const relations = { categoryPosts: { post: true } };

export default class CategoryService extends BaseService {
  name = 'category';

  constructor(
    readonly dataSource: DataSource,
    readonly repository: Repository<CategoryEntity>,
    readonly categoryPostRepository: Repository<CategoryPostEntity>
  ) {
    super(dataSource);
  }

  create(input: CreateCategoryInput, manager?: EntityManager) {
    return this.withTransaction(async (manager) => {
      const categoryRepository = this.resolveRepository(
        this.repository,
        manager
      );

      return categoryRepository.save(categoryRepository.create(input));
    }, manager);
  }

  update(id: string, input: UpdateCategoryInput, manager?: EntityManager) {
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

  getAll(manager?: EntityManager) {
    return this.withTransaction(async (manager) => {
      const categoryRepository = this.resolveRepository(
        this.repository,
        manager
      );

      return categoryRepository.find();
    }, manager);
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
}
