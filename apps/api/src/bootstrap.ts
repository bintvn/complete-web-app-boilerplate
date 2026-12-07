import { DataSource } from 'typeorm';
import ContentModule from './modules/content/index.js';

const createAppContainer = (dataSource: DataSource) => {
  const contentModule = new ContentModule({
    dataSource,
  });

  return {
    contentModule,
  };
};

export default createAppContainer;
