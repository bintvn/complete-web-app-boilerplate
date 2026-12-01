import { DataSource } from 'typeorm';
import type { BaseEntity } from './base.entity.js';
import type { AppConfig } from './types/app.types.js';

const dbMain = (config: AppConfig) => {
  return new DataSource({
    type: 'mysql',
    host: config.database.host,
    port: config.database.port,
    username: config.database.username,
    password: config.database.password,
    database: config.database.name,
    entities: [],
    logging: false,
    synchronize: false,
    timezone: 'Z',
  });
};

const registerModuleEntities = (
  dataSource: DataSource,
  ...containers: Record<
    string,
    {
      readonly name: string;
      readonly entities?: Record<string, typeof BaseEntity>;
    }
  >[]
) => {
  if (dataSource.isInitialized)
    throw new Error(
      'Entities must be registered before DataSource initialization'
    );
  const entities = containers.flatMap((container) =>
    Object.values(container).flatMap((module) =>
      Object.values(module.entities ?? {})
    )
  );
  if (new Set(entities).size !== entities.length)
    throw new Error('An entity is registered by more than one module');
  dataSource.setOptions({ entities });
};

export { dbMain, registerModuleEntities };
