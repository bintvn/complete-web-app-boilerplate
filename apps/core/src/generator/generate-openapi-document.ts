import '../utils/load-env.util.js';
import 'reflect-metadata';
import { database, registerModuleEntities } from '../db.js';
import fs from 'node:fs';
import path from 'node:path';
import createCoreContainer from '../bootstrap.js';
import HTTPServer from '../http-server.js';
import packageJson from '../../../../package.json' with { type: 'json' };
import type { AppConfig } from '../types/app.types.js';

export async function generateOpenapiDocument(appConfig: AppConfig) {
  const dbMain = database(appConfig.database);
  const coreContainer = createCoreContainer(appConfig, dbMain);
  // const container = { ...coreContainer, ...appContainer };

  registerModuleEntities({ dataSource: dbMain, modules: coreContainer });

  try {
    await dbMain.initialize();
    // await seeds(container, dbMain.manager);
    await coreContainer.accessControlModule.service.refreshModuleCache();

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

    // httpServer.module.add(Object.values(container));

    const openApiDocument = httpServer.generateDocument();
    const outputPath = path.resolve(process.cwd(), 'dist', 'openapi.json');

    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.writeFileSync(outputPath, JSON.stringify(openApiDocument), 'utf-8');

    console.log(`✅ ${outputPath}`);
  } finally {
    if (dbMain.isInitialized) await dbMain.destroy();
  }
}
