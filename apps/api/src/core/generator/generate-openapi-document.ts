import '../utils/load-env.util.js';
import appConfig from '../../config.js';
import createApp from '../app.js';
import { dbMain as dataSource } from '../index.js';
import fs from 'node:fs';
import path from 'node:path';
import createAuthMiddleware from '../middlewares/auth.middleware.js';
import createCoreContainer from '../bootstrap.js';
import createAppContainer from '../../bootstrap.js';
import createRouter from '../router.js';

/** Builds the application registry and writes its OpenAPI document without starting the server. */
function generateOpenapiDocument() {
  const dbMain = dataSource(appConfig);
  const authMiddleware = createAuthMiddleware(appConfig, dbMain);
  const coreContainer = createCoreContainer(appConfig, dbMain, authMiddleware);
  const appContainer = createAppContainer(
    appConfig,
    dbMain,
    coreContainer.openapiModule,
    authMiddleware
  );
  const router = createRouter(coreContainer, appContainer);
  const { container } = createApp(appConfig, router, {
    coreContainer,
    appContainer,
  });
  const openApiDocument = container.openapiModule.service.generateDocument();
  const outputPath = path.resolve(process.cwd(), 'dist', 'openapi.json');

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, JSON.stringify(openApiDocument), 'utf-8');

  console.log(`✅ ${outputPath}`);

  process.exit(0);
}

generateOpenapiDocument();
