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
export * from './base.schema.js';

export default app;
