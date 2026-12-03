import './utils/load-env.util.js';
import 'reflect-metadata';
import appConfig from '../config.js';
import createAppContainer from '../bootstrap.js';
import createCoreContainer from './bootstrap.js';
import { dbMain, registerModuleEntities } from './index.js';

async function resetRouteProtection() {
  const dataSource = dbMain(appConfig);
  const core = createCoreContainer(appConfig, dataSource);
  const app = createAppContainer(appConfig, dataSource);
  registerModuleEntities(dataSource, core, app);
  try {
    await dataSource.initialize();
    const count = await core.accessControlModule.service.resetRouteProtection({
      ...core,
      ...app,
    });
    console.log(`Route protection reset: ${count.toString()}`);
  } finally {
    if (dataSource.isInitialized) await dataSource.destroy();
  }
}

resetRouteProtection().catch((error: unknown) => {
  console.error('Failed to reset route protection:', error);
  process.exitCode = 1;
});
