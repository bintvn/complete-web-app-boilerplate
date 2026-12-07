import type {
  DataSource,
  EntityManager,
  ObjectLiteral,
  Repository,
} from 'typeorm';
import z from 'zod';

export interface IService {
  readonly name: string;
}

export abstract class BaseService implements IService {
  public abstract readonly name: string;

  constructor(protected readonly dataSource: DataSource) {}

  protected resolveRepository<TEntity extends ObjectLiteral>(
    repository: Repository<TEntity>,
    manager?: EntityManager
  ): Repository<TEntity> {
    return manager
      ? manager.getRepository<TEntity>(repository.target)
      : repository;
  }

  protected async withTransaction<TResult>(
    execute: (manager: EntityManager) => Promise<TResult>,
    manager?: EntityManager
  ): Promise<TResult> {
    const selectedManager = manager ?? this.dataSource.manager;

    if (selectedManager.queryRunner?.isTransactionActive) {
      return execute(selectedManager);
    }

    return selectedManager.transaction(execute);
  }

  protected parseSchema<TSchema extends z.ZodType>(
    schema: TSchema,
    data: unknown
  ): z.infer<TSchema> {
    const result = schema.safeParse(data);

    if (!result.success) {
      throw new Error(`Validation failed: ${z.prettifyError(result.error)}`);
    }

    return result.data;
  }
}
