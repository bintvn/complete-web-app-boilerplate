import type { EntityManager } from 'typeorm';
import type { MainContainer } from './types/app.types.js';

export default async function seeds(
  container: MainContainer,
  entityManager: EntityManager
) {
  await container.roleModule.service.seed(entityManager);
  await container.accessControlModule.service.seedModules(
    container,
    entityManager
  );
  await container.accessControlModule.service.seed(entityManager);
}
