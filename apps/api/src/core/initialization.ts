import './utils/load-env.util.js';
import 'reflect-metadata';
import appConfig from '../config.js';
import { dbMain as dataSource, registerModuleEntities } from './index.js';
import createCoreContainer from './bootstrap.js';
import createAppContainer from '../bootstrap.js';
import seeds from './seed.js';
import createRedisClient from './redis.js';
import HTTPServer, { HTTPServerStartUpFailed } from './http-server.js';
import packageJson from '../../../../package.json' with { type: 'json' };
import { Server } from 'http';
import type ApiKeyModule from './modules/api-key/index.js';

const dbMain = dataSource(appConfig);
const redisClient = createRedisClient(appConfig.redis);

export async function start() {
  let isShuttingDown = false;
  let server: Server;
  let apiKeyModule: ApiKeyModule | undefined;

  try {
    const missingSecrets = [
      ['JWT_ACCESS_SECRET', appConfig.auth.accessSecret],
      ['JWT_REFRESH_SECRET', appConfig.auth.refreshSecret],
      ['OTP_SECRET', appConfig.auth.verification.otpSecret],
      ['COOKIE_SECRET', appConfig.auth.cookie.secret],
    ]
      .filter(([, value]) => !value?.trim())
      .map(([name]) => name);
    if (missingSecrets.length) {
      throw new Error(
        `Required environment variables are missing or empty: ${missingSecrets.join(', ')}`
      );
    }
    const coreContainer = createCoreContainer(appConfig, dbMain);
    apiKeyModule = coreContainer.apiKeyModule;
    const appContainer = createAppContainer(appConfig, dbMain);
    const container = { ...coreContainer, ...appContainer };

    registerModuleEntities(dbMain, coreContainer, appContainer);

    await redisClient.connect();

    if (!dbMain.isInitialized) {
      console.log('Connecting to database...');
      await dbMain.initialize();
      console.log('Database connected');

      if (appConfig.isDev) {
        console.log('Synchronizing database...');
        await dbMain.synchronize();
        console.log('Database synchronized');
      }
    }

    await seeds(container, dbMain.manager);
    await container.securityModule.service.refreshCaches();

    const httpServer = new HTTPServer({
      cors: appConfig.cors,
      port: appConfig.server.port,
      cookiesOptions: appConfig.auth.cookie,
      host: appConfig.server.host,
      trustedProxies: appConfig.server.trustedProxies,
      accessControlModule: container.accessControlModule,
      securityModule: container.securityModule,
      authModule: container.authModule,
      apiKeyModule: container.apiKeyModule,
      openapiGenerateDocumentConfig: {
        openapi: '3.1.1',
        info: { title: appConfig.appName, version: packageJson.version },
        servers: [{ url: '/' }],
      },
    });

    httpServer.module.add(Object.values(container));

    await httpServer.start();

    if (!httpServer.server)
      throw new HTTPServerStartUpFailed('HTTP Server is not initialized');

    server = httpServer.server;
  } catch (error) {
    await handleStartupFailure(error);
  }

  async function handleStartupFailure(error: unknown) {
    apiKeyModule?.close();
    let errorMessage: string;

    if (error instanceof Error) {
      errorMessage = error.message;
    } else {
      errorMessage = 'Unknown error';
    }

    console.error(
      'Server startup failed:',
      appConfig.isDev ? error : errorMessage
    );

    try {
      if (dbMain.isInitialized) await dbMain.destroy();
    } catch (cleanupError) {
      console.error(
        'Error closing database after startup failure:',
        cleanupError
      );
    }

    process.exit(1);
  }

  const closeHttpServer = (): Promise<void> => {
    return new Promise((resolve, reject) => {
      server.closeIdleConnections();

      server.close((err) => {
        if (err) {
          reject(err);
          return;
        }
        resolve();
      });

      setTimeout(() => {
        server.closeAllConnections();
      }, 5000).unref();
    });
  };

  const shutdown = async (signal: string) => {
    if (isShuttingDown) return;
    isShuttingDown = true;

    console.log(`\nReceived ${signal}.`);
    console.log('Shutting down server gracefully...');

    try {
      await closeHttpServer();
      apiKeyModule?.close();

      if (appConfig.redis.enable) {
        redisClient.destroy();
      }

      if (dbMain.isInitialized) {
        await dbMain.destroy();
        console.log('Database connection closed');
      }

      console.log('Shutting down server gracefully... Done');
      process.exit(0);
    } catch (error) {
      console.error('Error during shutdown:', error);
      process.exit(1);
    }
  };

  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });

  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });

  process.on('uncaughtException', (error) => {
    console.error('Uncaught exception:', error);
  });

  process.on('unhandledRejection', (reason) => {
    console.error('Unhandled rejection:', reason);
  });

  process.on('uncaughtExceptionMonitor', (error) => {
    console.error('Uncaught exception (monitor):', error);
  });

  process.on('unhandledRejectionMonitor', (reason) => {
    console.error('Unhandled rejection (monitor):', reason);
  });
}
