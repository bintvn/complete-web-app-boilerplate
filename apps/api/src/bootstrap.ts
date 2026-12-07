import ContentModule from './modules/content/index.js';
import { DataSource } from '@complete-web-app-boilerplate/core/typeorm';

const createAppContainer = (dataSource: DataSource) => {
  const contentModule = new ContentModule({
    dataSource,
  });

  return {
    contentModule,
  };
};

export default createAppContainer;
