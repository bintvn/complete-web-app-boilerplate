import '../utils/load-env.util.js';
import appConfig from '../../config.js';
import { dbMain as dataSource } from '../index.js';
import fs from 'node:fs';
import path from 'node:path';
import createCoreContainer from '../bootstrap.js';
import createAppContainer from '../../bootstrap.js';
import HTTPServer from '../http-server.js';
import packageJson from '../../../../../package.json' with { type: 'json' };

/** Builds the application registry and writes its OpenAPI document without starting the server. */
function generateOpenapiDocument() {
  const dbMain = dataSource(appConfig);
  const coreContainer = createCoreContainer(appConfig, dbMain);
  const appContainer = createAppContainer(appConfig, dbMain);
  const container = { ...coreContainer, ...appContainer };
  const httpServer = new HTTPServer({
    host: appConfig.server.host,
    port: appConfig.server.port,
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

  process.exit(0);
}

generateOpenapiDocument();
