import '../utils/load-env.util.js';
import 'reflect-metadata';
import appConfig from '../../config.js';
import { dbMain as dataSource, registerModuleEntities } from '../index.js';
import fs from 'node:fs';
import path from 'node:path';
import createCoreContainer from '../bootstrap.js';
import createAppContainer from '../../bootstrap.js';
import HTTPServer from '../http-server.js';
import packageJson from '../../../../../package.json' with { type: 'json' };
import seeds from '../seed.js';

/** Builds the application registry and writes its OpenAPI document without starting the server. */
async function generateOpenapiDocument() {
  const dbMain = dataSource(appConfig);
  const coreContainer = createCoreContainer(appConfig, dbMain);
  const appContainer = createAppContainer(appConfig, dbMain);
  const container = { ...coreContainer, ...appContainer };

  registerModuleEntities(dbMain, coreContainer, appContainer);

  try {
    await dbMain.initialize();
    await seeds(container, dbMain.manager);
    await coreContainer.accessControlModule.service.getModules();

    const httpServer = new HTTPServer({
      cookiesOptions: appConfig.auth.cookie,
      host: appConfig.server.host,
      port: appConfig.server.port,
      accessControlModule: coreContainer.accessControlModule,
      openapiGenerateDocumentConfig: {
        openapi: '3.1.1',
        info: { title: appConfig.appName, version: packageJson.version },
        servers: [{ url: '/' }],
      },
    });

    httpServer.module.add(Object.values(container));

    const openApiDocument = httpServer.generateDocument();
    const outputPath = path.resolve(process.cwd(), 'dist', 'openapi.json');

    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.writeFileSync(outputPath, JSON.stringify(openApiDocument), 'utf-8');

    console.log(`✅ ${outputPath}`);
  } finally {
    if (dbMain.isInitialized) await dbMain.destroy();
  }
}

generateOpenapiDocument().catch((error: unknown) => {
  console.error('Failed to generate OpenAPI document:', error);
  process.exitCode = 1;
});
