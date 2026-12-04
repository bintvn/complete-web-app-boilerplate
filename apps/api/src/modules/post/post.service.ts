import type { Repository } from 'typeorm';
import type { PostEntity } from './entities/index.js';
import { BaseService } from '../../core/base.service.js';
import type { UpdatePostInput } from '@complete-web-app-boilerplate/shared/modules/post';

const relations = { categoryPosts: { category: true } };

export default class PostService extends BaseService<
  PostEntity,
  Repository<PostEntity>
> {
  name = 'post';

  constructor(readonly repository: Repository<PostEntity>) {
    super(repository);
  }

  getAllWithRelations() {
    return this.getAll({ relations });
  }

  getWithRelations(id: string) {
    return this.repository.findOne({
      where: { id },
      relations: { ...relations, user: true },
    });
  }

  update(id: PostEntity['id'], newData: UpdatePostInput) {
    return this.repository.update(id, newData);
  }
}
