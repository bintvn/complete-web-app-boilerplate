import { DataSource } from 'typeorm';
import type { AppConfig } from './core/types/app.types.js';
import CategoryModule from './modules/category/index.js';
import PostModule from './modules/post/index.js';

export type AppContainer = ReturnType<typeof createAppContainer>;

const createAppContainer = (_config: AppConfig, dataSource: DataSource) => {
  const categoryModule = new CategoryModule({
    dataSource,
    routePath: '/categories',
  });
  const postModule = new PostModule({
    dataSource,
    routePath: '/posts',
  });

  return {
    postModule,
    categoryModule,
  };
};

export default createAppContainer;
