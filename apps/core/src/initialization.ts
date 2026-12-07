import 'reflect-metadata';
import { database, registerModuleEntities } from './db.js';
import createCoreContainer from './bootstrap.js';
import createRedisClient from './redis.js';
import HTTPServer, { HTTPServerStartUpFailed } from './http-server.js';
import packageJson from '../../../package.json' with { type: 'json' };
import { Server } from 'http';
import type { AppConfig } from './types/app.types.js';
import type BaseModule from './base.module.js';
import type { DataSource } from 'typeorm';
import type SecurityModule from './modules/security/index.js';
import type AccessControlModule from './modules/access-control/index.js';
import type AuthModule from './modules/auth/index.js';
import type APIModule from './modules/api/index.js';

export type AppOptions = {
  appConfig: AppConfig;
  modules: Record<string, BaseModule>;
  dataSource: DataSource;
};

class App {
  private readonly redisClient: ReturnType<typeof createRedisClient>;
  private _isShuttingDown = false;
  private _initialized = false;
  private _server: Server;
  private readonly dataSource: DataSource;
  private readonly modules: Record<string, BaseModule>;
  private readonly apiModule?: APIModule;

  constructor(private readonly options: AppOptions) {
    this.dataSource = this.options.dataSource;
    this.modules = options.modules;
    this.redisClient = createRedisClient(this.options.appConfig.redis);

    const missingSecrets = [
      ['JWT_ACCESS_SECRET', this.options.appConfig.auth.accessSecret],
      ['JWT_REFRESH_SECRET', this.options.appConfig.auth.refreshSecret],
      ['OTP_SECRET', this.options.appConfig.auth.verification.otpSecret],
      ['COOKIE_SECRET', this.options.appConfig.auth.cookie.secret],
    ]
      .filter(([, value]) => !value?.trim())
      .map(([name]) => name);

    if (missingSecrets.length) {
      throw new Error(
        `Required environment variables are missing or empty: ${missingSecrets.join(', ')}`
      );
    }

    if (this.modules.apiModule && this.modules.apiModule.name === 'api') {
      this.apiModule = this.modules.apiModule as APIModule;
    }

    if (
      this.modules.accessControlModule &&
      this.modules.accessControlModule.name === 'access-control'
    ) {
      (this.modules.accessControlModule as AccessControlModule).setModules(
        this.modules
      );
    }
  }

  get isShuttingDown() {
    return this._isShuttingDown;
  }

  get initialized() {
    return this._initialized;
  }

  async initialize() {
    try {
      await this.redisClient.connect();

      if (!this.dataSource.isInitialized) {
        console.log('Connecting to database...');
        await this.dataSource.initialize();
        console.log('Database connected');

        if (this.options.appConfig.dev) {
          console.log('Synchronizing database...');
          await this.dataSource.synchronize();
          console.log('Database synchronized');
        }
      }

      const afterCommit: (() => void)[] = [];

      await this.dataSource.transaction(async (manager) => {
        for (const module of Object.values(this.modules)) {
          await module.init(manager, afterCommit);
        }
      });

      for (const complete of afterCommit) complete();

      let securityModule: SecurityModule | undefined = undefined;
      let accessControlModule: AccessControlModule | undefined = undefined;
      let authModule: AuthModule | undefined = undefined;

      if (
        this.modules.securityModule &&
        this.modules.securityModule.name === 'security'
      ) {
        securityModule = this.modules.securityModule as SecurityModule;

        await securityModule.service.refreshCaches();
      }

      if (
        this.modules.accessControlModule &&
        this.modules.accessControlModule.name === 'access-control'
      ) {
        accessControlModule = this.modules
          .accessControlModule as AccessControlModule;

        await accessControlModule.service.waitForCacheRefresh();
      }

      if (this.modules.authModule && this.modules.authModule.name === 'auth') {
        authModule = this.modules.authModule as AuthModule;
      }

      const httpServer = new HTTPServer({
        cors: this.options.appConfig.cors,
        port: this.options.appConfig.server.port,
        cookiesOptions: this.options.appConfig.auth.cookie,
        host: this.options.appConfig.server.host,
        trustedProxies: this.options.appConfig.server.trustedProxies,
        accessControlModule,
        securityModule,
        authModule,
        apiModule: this.apiModule,
        openapiGenerateDocumentConfig: {
          openapi: '3.1.1',
          info: {
            title: this.options.appConfig.appName,
            version: packageJson.version,
          },
          servers: [{ url: '/' }],
        },
      });

      httpServer.module.add(this.modules);

      await httpServer.start();

      if (!httpServer.server)
        throw new HTTPServerStartUpFailed('HTTP Server is not initialized');

      this._server = httpServer.server;
      this._initialized = true;
    } catch (error) {
      await this.handleStartupFailure(error);
    }
  }

  public async closeHttpServer() {
    return new Promise<void>((resolve, reject) => {
      this._server.closeIdleConnections();

      this._server.close((err) => {
        if (err) {
          reject(err);
          return;
        }
        resolve();
      });

      setTimeout(() => {
        this._server.closeAllConnections();
      }, 5000).unref();
    });
  }

  public async shutdown(signal: NodeJS.Signals) {
    if (this._isShuttingDown) return;
    this._isShuttingDown = true;

    console.log(`\nReceived ${signal}.`);
    console.log('Shutting down server gracefully...');

    try {
      await this.closeHttpServer();
      this.apiModule?.close();

      if (this.options.appConfig.redis.enable) {
        this.redisClient.destroy();
      }

      if (this.dataSource.isInitialized) {
        await this.dataSource.destroy();
        console.log('Database connection closed');
      }

      console.log('Shutting down server gracefully... Done');
      process.exit(0);
    } catch (error) {
      console.error('Error during shutdown:', error);
      process.exit(1);
    }
  }

  private async handleStartupFailure(error: unknown) {
    this.apiModule?.close();

    let errorMessage: string;

    if (error instanceof Error) {
      errorMessage = error.message;
    } else {
      errorMessage = 'Unknown error';
    }

    console.error(
      'Server startup failed:',
      this.options.appConfig.dev ? error : errorMessage
    );

    try {
      if (this.dataSource.isInitialized) await this.dataSource.destroy();
    } catch (cleanupError) {
      console.error(
        'Error closing database after startup failure:',
        cleanupError
      );
    }

    process.exit(1);
  }
}

export const app = (
  appConfig: AppConfig,
  modules: Record<string, BaseModule>
) => {
  const dataSource = database(appConfig.database);

  const coreContainer = createCoreContainer(appConfig, dataSource);

  modules = { ...modules, ...coreContainer };

  registerModuleEntities({ dataSource, modules });

  const app = new App({
    appConfig,
    modules,
    dataSource,
  });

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
