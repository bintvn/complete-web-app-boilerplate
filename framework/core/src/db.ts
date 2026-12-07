import { DataSource } from 'typeorm';
import type { AppConfig } from './types/app.types.js';
import type BaseModule from './base.module.js';

export type RegisterModuleEntitiesOptions = {
  dataSource: DataSource;
  modules: Record<string, BaseModule>;
};

const database = (config: AppConfig['database']) => {
  return new DataSource({
    type: 'mysql',
    host: config.host,
    port: config.port,
    username: config.username,
    password: config.password,
    database: config.name,
    entities: [],
    logging: false,
    synchronize: false,
    timezone: 'Z',
  });
};

const registerModuleEntities = ({
  dataSource,
  modules,
}: RegisterModuleEntitiesOptions) => {
  if (dataSource.isInitialized)
    throw new Error(
      'Entities must be registered before DataSource initialization'
    );

  const entities = Object.values(modules).flatMap((module) =>
    Object.values(module.entities ?? {})
  );

  if (new Set(entities).size !== entities.length)
    throw new Error('An entity is registered by more than one module');

  dataSource.setOptions({ entities });
};

export { database, registerModuleEntities };
