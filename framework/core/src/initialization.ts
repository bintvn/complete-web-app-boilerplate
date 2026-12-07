import './utils/load-env.util.js';
import 'reflect-metadata';
import { database, registerModuleEntities } from './db.js';
import createRedisClient from './redis.js';
import HTTPServer, { HTTPServerStartUpFailed } from './http-server.js';
import packageJson from '../../../package.json' with { type: 'json' };
import type { Server } from 'node:http';
import type { AppConfig } from './types/app.types.js';
import type { DataSource } from 'typeorm';
import path from 'path';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import type { AppModules } from './module-integrations.js';

export type AppOptions = {
  dataSource: DataSource;
};

class App {
  private appConfig?: AppConfig;
  private redisClient?: ReturnType<typeof createRedisClient>;
  private initialization?: Promise<void>;
  private _isShuttingDown = false;
  private _initialized = false;
  private _server?: Server;
  private dataSource?: DataSource;
  private modules?: AppModules;
  public generateOpenapiDocument?: HTTPServer['generateDocument'];

  constructor(
    private readonly useCompiledFiles = process.env.NODE_ENV !== 'development',
    private readonly listen = true
  ) {}

  private validateSecrets(config: AppConfig) {
    const missingSecrets = [
      ['JWT_ACCESS_SECRET', config.auth.accessSecret],
      ['JWT_REFRESH_SECRET', config.auth.refreshSecret],
      ['OTP_SECRET', config.auth.verification.otpSecret],
      ['COOKIE_SECRET', config.auth.cookie.secret],
    ]
      .filter(([, value]) => !value?.trim())
      .map(([name]) => name);

    if (missingSecrets.length) {
      throw new Error(
        `Required environment variables are missing or empty: ${missingSecrets.join(', ')}`
      );
    }
  }

  get isShuttingDown() {
    return this._isShuttingDown;
  }

  get initialized() {
    return this._initialized;
  }

  initialize(): Promise<void> {
    return (this.initialization ??= this.start());
  }

  private async start() {
    try {
      const config = (this.appConfig = await this.readUserConfig());
      this.validateSecrets(config);
      const createUserContainer = await this.readUserContainer();
      if (this._isShuttingDown) return;

      const dataSource = (this.dataSource = database(config.database));
      const redisClient = (this.redisClient = createRedisClient(config.redis));
      const modules = (this.modules = createUserContainer(config, dataSource));

      registerModuleEntities({ dataSource, modules });
      modules.accessControlModule?.setModules(modules);

      await redisClient.connect();

      if (!dataSource.isInitialized) {
        console.log('Connecting to database...');
        await dataSource.initialize();
        console.log('Database connected');

        if (config.dev) {
          console.log('Synchronizing database...');
          await dataSource.synchronize();
          console.log('Database synchronized');
        }
      }

      modules.accessControlModule?.service.registerCacheSubscriber();
      const afterCommit: (() => void)[] = [];

      await dataSource.transaction(async (manager) => {
        for (const module of Object.values(modules)) {
          await module.init(manager, afterCommit);
        }
      });

      for (const complete of afterCommit) complete();

      await modules.securityModule?.service.refreshCaches();
      await modules.accessControlModule?.service.waitForCacheRefresh();

      const httpServer = new HTTPServer({
        cors: config.cors,
        port: config.server.port,
        cookiesOptions: config.auth.cookie,
        host: config.server.host,
        trustedProxies: config.server.trustedProxies,
        accessControlModule: modules.accessControlModule,
        securityModule: modules.securityModule,
        authModule: modules.authModule,
        apiModule: modules.apiModule,
        openapiGenerateDocumentConfig: {
          openapi: '3.1.1',
          info: {
            title: config.appName,
            version: packageJson.version,
          },
          servers: [{ url: '/' }],
        },
      });

      this.generateOpenapiDocument =
        httpServer.generateDocument.bind(httpServer);

      httpServer.module.add(modules);

      if (this.listen) {
        await httpServer.start();

        if (!httpServer.server)
          throw new HTTPServerStartUpFailed('HTTP Server is not initialized');

        this._server = httpServer.server;
      }
      this._initialized = true;
    } catch (error) {
      await this.handleStartupFailure(error);
    }
  }

  public async closeHttpServer() {
    const server = this._server;
    if (!server) return;

    return new Promise<void>((resolve, reject) => {
      server.closeIdleConnections();

      const timeout = setTimeout(() => {
        server.closeAllConnections();
      }, 5000);
      timeout.unref();

      server.close((err) => {
        clearTimeout(timeout);
        if (err) {
          reject(err);
          return;
        }
        resolve();
      });
    });
  }

  public async shutdown(signal: NodeJS.Signals, { exitProcess = true } = {}) {
    if (this._isShuttingDown) return;
    this._isShuttingDown = true;

    console.log(`\nReceived ${signal}.`);
    console.log('Shutting down server gracefully...');

    try {
      await this.closeHttpServer();
      this.modules?.apiModule?.close();

      if (this.redisClient?.isOpen) {
        this.redisClient.destroy();
      }

      if (this.dataSource?.isInitialized) {
        await this.dataSource.destroy();
        console.log('Database connection closed');
      }

      console.log('Shutting down server gracefully... Done');

      if (exitProcess) process.exit(0);
    } catch (error) {
      if (!exitProcess) throw error;
      console.error('Error during shutdown:', error);
      process.exit(1);
    }
  }

  public async readUserConfig(): Promise<AppConfig> {
    const userConfigPath = this.useCompiledFiles
      ? path.join(process.cwd(), 'dist', 'config.js')
      : path.join(process.cwd(), 'src', 'config.ts');

    if (!fs.existsSync(userConfigPath)) {
      throw new Error(`User config ${userConfigPath} is not found!`);
    }

    const imported: unknown = await import(pathToFileURL(userConfigPath).href);

    if (typeof imported === 'object' && imported !== null) {
      if (
        'default' in imported &&
        typeof imported.default === 'object' &&
        imported.default !== null
      ) {
        return imported.default as AppConfig;
      }

      if (Object.keys(imported).some((key) => key !== 'default')) {
        return imported as AppConfig;
      }
    }

    throw new Error(
      `User config ${userConfigPath} must have a valid default export`
    );
  }

  public async readUserContainer(): Promise<
    (config: AppConfig, dataSource: DataSource) => AppModules
  > {
    const userContainerPath = this.useCompiledFiles
      ? path.join(process.cwd(), 'dist', 'bootstrap.js')
      : path.join(process.cwd(), 'src', 'bootstrap.ts');

    if (!fs.existsSync(userContainerPath)) {
      throw new Error(`User container ${userContainerPath} is not found!`);
    }

    const imported: unknown = await import(
      pathToFileURL(userContainerPath).href
    );

    if (typeof imported === 'object' && imported !== null) {
      if ('default' in imported && typeof imported.default === 'function') {
        return imported.default as (
          config: AppConfig,
          dataSource: DataSource
        ) => AppModules;
      }
    }

    throw new Error(
      `User container ${userContainerPath} must have a valid default export`
    );
  }

  private async handleStartupFailure(error: unknown) {
    this.modules?.apiModule?.close();
    if (this.redisClient?.isOpen) this.redisClient.destroy();

    let errorMessage: string;

    if (error instanceof Error) {
      errorMessage = error.message;
    } else {
      errorMessage = 'Unknown error';
    }

    console.error(
      'Server startup failed:',
      this.appConfig?.dev ? error : errorMessage
    );

    try {
      if (this.dataSource?.isInitialized) await this.dataSource.destroy();
    } catch (cleanupError) {
      console.error(
        'Error closing database after startup failure:',
        cleanupError
      );
    }

    process.exit(1);
  }
}

export const app = (options?: {
  useCompiledFiles?: boolean;
  listen?: boolean;
}) => {
  const app = new App(options?.useCompiledFiles, options?.listen);

  process.on('SIGINT', () => {
    void app.shutdown('SIGINT');
  });

  process.on('SIGTERM', () => {
    void app.shutdown('SIGTERM');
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

  return app;
};
