import { IS_DEV } from './constants.js';
import 'reflect-metadata';
import type { Server } from 'node:http';
import { InternalServerError } from './errors.js';
import createApp from './app.js';
import appConfig from '../config.js';
import { dbMain as dataSource } from './index.js';
import seeds from './seeds/index.js';
import createCoreContainer from './bootstrap.js';
import createAppContainer from '../bootstrap.js';
import createAuthMiddleware from './middlewares/auth.middleware.js';
import { kebabCaseToTitle } from './utils/helper.js';
import type { Router } from 'express';
import createRouter from './router.js';
import type { ModuleRoute } from './types/module.types.js';

const dbMain = dataSource(appConfig);

export async function start() {
  let server: Server | undefined;
  let isShuttingDown = false;

  try {
    if (!dbMain.isInitialized) {
      console.log('Connecting to database...');
      await dbMain.initialize();
      console.log('Database connected');

      if (IS_DEV) {
        console.log('Synchronizing database...');
        await dbMain.synchronize();
        console.log('Database synchronized');
      }
    }

    const authMiddleware = createAuthMiddleware(appConfig, dbMain);
    const coreContainer = createCoreContainer(
      appConfig,
      dbMain,
      authMiddleware
    );
    const appContainer = createAppContainer(
      appConfig,
      dbMain,
      coreContainer.openapiModule,
      authMiddleware
    );

    const appRouter = createRouter(coreContainer, appContainer);
    const { app, container } = createApp(appConfig, appRouter, {
      coreContainer,
      appContainer,
    });

    const moduleRoutes: ModuleRoute[] = Object.values(container)
      .filter((module) => module.router)
      .filter((module) => module.routePath)
      .map((module) => {
        const router = module.router as Router;

        const routes = router.stack
          .filter((layer) => layer.route)
          .map((layer) => {
            const route = layer.route as unknown as {
              path: string;
              stack: Array<{ method?: string }>;
            };

            const routePath = (
              route.path.includes(':')
                ? route.path.split(':')[0]?.endsWith('/')
                  ? route.path.split(':')[0]?.slice(0, -1)
                  : route.path.split(':')[0]
                : route.path
            ) as string;

            return {
              routePath,
              methods: Array.from(
                new Set(route.stack.map((s) => s.method).filter(Boolean))
              ).filter(Boolean) as string[],
            };
          });

        const routePath = module.routePath as string;

        return {
          name: kebabCaseToTitle(module.name),
          code: module.name,
          routePath: routePath === '/' ? routePath : '/' + routePath,
          routes,
        };
      });

    await seeds(
      dbMain,
      moduleRoutes.filter((moduleRoute) => moduleRoute.routes.length > 0)
    );

    await new Promise<void>((resolve, reject) => {
      server = app.listen(
        appConfig.server.port,
        appConfig.server.host,
        (error?: Error) => {
          if (error) {
            reject(error);
            return;
          }
          resolve();
        }
      );
    });

    if (!server)
      throw new InternalServerError(
        'Failed to start server. Server instance is undefined.'
      );

    const result = server.address();
    const address = typeof result === 'object' ? result : null;

    console.log(
      `Server running on http://${address?.address || appConfig.server.host}:${String(address?.port || appConfig.server.port)} (${String(address?.family)})`
    );
    server.on('close', () => {
      console.log('HTTP server closed');
    });
  } catch (error) {
    await handleStartupFailure(error);
  }

  async function handleStartupFailure(error: unknown) {
    let errorMessage: string;

    if (error instanceof Error) {
      errorMessage = error.message;
    } else {
      errorMessage = 'Unknown error';
    }

    console.error('Server startup failed:', errorMessage);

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
      if (!server) {
        resolve();
        return;
      }

      server.closeIdleConnections();

      server.close((err) => {
        if (err) {
          reject(err);
          return;
        }
        resolve();
      });

      setTimeout(() => {
        server?.closeAllConnections();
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
