import '../utils/load-env.util.js';
import appConfig from '../../config.js';
import createApp from '../app.js';
import { dbMain as dataSource, registerModuleEntities } from '../index.js';
import fs from 'node:fs';
import path from 'node:path';
import createCoreContainer from '../bootstrap.js';
import createAppContainer from '../../bootstrap.js';
import createRouter from '../router.js';

/** Builds the application registry and writes its OpenAPI document without starting the server. */
function generateOpenapiDocument() {
  const dbMain = dataSource(appConfig);
  const coreContainer = createCoreContainer(appConfig, dbMain);
  const appContainer = createAppContainer(appConfig, dbMain);
  registerModuleEntities(dbMain, coreContainer, appContainer);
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
