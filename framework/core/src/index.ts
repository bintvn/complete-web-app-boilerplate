import { app } from './initialization.js';
import Container from './container.js';

export { Container };

export * from './app-config.js';
export * from './base.controller.js';
export { BaseEntity } from './base.entity.js';
export * from './base.module.js';
export * from './base.service.js';
export * from './router.js';
export * from './types/index.js';
export * from './errors.js';
export * from './express/index.js';
export * from './schemas/base.schema.js';
export * from './schemas/common.schema.js';
export * from './core-base.service.js';
export * from './module-integrations.js';
export * from './response-serializer.js';
export * from './validation.js';
export * from './schemas/index.js';

export { kebabCaseToTitle } from './utils/helper.js';

export default app;
