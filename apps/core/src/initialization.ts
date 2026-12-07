import './utils/load-env.util.js';
import 'reflect-metadata';
import { database, registerModuleEntities } from './db.js';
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
import path from 'path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import createCoreContainer from './bootstrap.js';

export type AppOptions = {
  dataSource: DataSource;
};

class App {
  private appConfig: AppConfig;
  private readonly redisClient: ReturnType<typeof createRedisClient>;
  private _isShuttingDown = false;
  private _initialized = false;
  private _server: Server;
  private readonly dataSource: DataSource;
  private readonly modules: Record<string, BaseModule>;
  private readonly apiModule?: APIModule;
  private readonly accessControlModule?: AccessControlModule;
  public generateOpenapiDocument?: HTTPServer['generateDocument'];

  constructor(
    private readonly useCompiledFiles = process.env.NODE_ENV !== 'development'
  ) {
    this.appConfig = this.readUserConfig();
    this.dataSource = database(this.appConfig.database);
    this.redisClient = createRedisClient(this.appConfig.redis);
    const createUserContainer = this.readUserContainer();
    this.modules = {
      ...createCoreContainer(this.appConfig, this.dataSource),
      ...createUserContainer(this.dataSource),
    };

    registerModuleEntities({
      dataSource: this.dataSource,
      modules: this.modules,
    });

    const missingSecrets = [
      ['JWT_ACCESS_SECRET', this.appConfig.auth.accessSecret],
      ['JWT_REFRESH_SECRET', this.appConfig.auth.refreshSecret],
      ['OTP_SECRET', this.appConfig.auth.verification.otpSecret],
      ['COOKIE_SECRET', this.appConfig.auth.cookie.secret],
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
      this.accessControlModule = this.modules
        .accessControlModule as AccessControlModule;
      this.accessControlModule.setModules(this.modules);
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

        if (this.appConfig.dev) {
          console.log('Synchronizing database...');
          await this.dataSource.synchronize();
          console.log('Database synchronized');
        }
      }

      this.accessControlModule?.service.registerCacheSubscriber();
      const afterCommit: (() => void)[] = [];

      await this.dataSource.transaction(async (manager) => {
        for (const module of Object.values(this.modules)) {
          await module.init(manager, afterCommit);
        }
      });

      for (const complete of afterCommit) complete();

      let securityModule: SecurityModule | undefined = undefined;
      let authModule: AuthModule | undefined = undefined;

      if (
        this.modules.securityModule &&
        this.modules.securityModule.name === 'security'
      ) {
        securityModule = this.modules.securityModule as SecurityModule;

        await securityModule.service.refreshCaches();
      }

      await this.accessControlModule?.service.waitForCacheRefresh();

      if (this.modules.authModule && this.modules.authModule.name === 'auth') {
        authModule = this.modules.authModule as AuthModule;
      }

      const httpServer = new HTTPServer({
        cors: this.appConfig.cors,
        port: this.appConfig.server.port,
        cookiesOptions: this.appConfig.auth.cookie,
        host: this.appConfig.server.host,
        trustedProxies: this.appConfig.server.trustedProxies,
        accessControlModule: this.accessControlModule,
        securityModule,
        authModule,
        apiModule: this.apiModule,
        openapiGenerateDocumentConfig: {
          openapi: '3.1.1',
          info: {
            title: this.appConfig.appName,
            version: packageJson.version,
          },
          servers: [{ url: '/' }],
        },
      });

      this.generateOpenapiDocument =
        httpServer.generateDocument.bind(httpServer);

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

  public async shutdown(signal: NodeJS.Signals, { exitProcess = true } = {}) {
    if (this._isShuttingDown) return;
    this._isShuttingDown = true;

    console.log(`\nReceived ${signal}.`);
    console.log('Shutting down server gracefully...');

    try {
      await this.closeHttpServer();
      this.apiModule?.close();

      if (this.redisClient.isOpen) {
        this.redisClient.destroy();
      }

      if (this.dataSource.isInitialized) {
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

  public readUserConfig(): AppConfig {
    const userConfigPath = this.useCompiledFiles
      ? path.join(process.cwd(), 'dist', 'config.js')
      : path.join(process.cwd(), 'src', 'config.ts');

    if (!fs.existsSync(userConfigPath)) {
      throw new Error(`User config ${userConfigPath} is not found!`);
    }

    const require = createRequire(import.meta.url);
    const imported: unknown = require(userConfigPath);

    if (typeof imported === 'object' && imported !== null) {
      if (
        'default' in imported &&
        typeof imported.default === 'object' &&
        imported.default !== null
      ) {
        return imported.default as AppConfig;
      }

      if (Object.keys(imported).length > 0) {
        return imported as AppConfig;
      }
    }

    throw new Error(
      `User config ${userConfigPath} must have a valid default export`
    );
  }

  public readUserContainer(): (
    dataSource: DataSource
  ) => Record<string, BaseModule> {
    const userContainerPath = this.useCompiledFiles
      ? path.join(process.cwd(), 'dist', 'bootstrap.js')
      : path.join(process.cwd(), 'src', 'bootstrap.ts');

    if (!fs.existsSync(userContainerPath)) {
      throw new Error(`User container ${userContainerPath} is not found!`);
    }

    const require = createRequire(import.meta.url);
    const imported: unknown = require(userContainerPath);

    if (typeof imported === 'object' && imported !== null) {
      if ('default' in imported && typeof imported.default === 'function') {
        return imported.default as (
          dataSource: DataSource
        ) => Record<string, BaseModule>;
      }
    }

    throw new Error(
      `User container ${userContainerPath} must have a valid default export`
    );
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
      this.appConfig.dev ? error : errorMessage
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

export const app = (options?: { useCompiledFiles?: boolean }) => {
  const app = new App(options?.useCompiledFiles);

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
