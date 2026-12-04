import { dirname } from 'path';
import { fileURLToPath } from 'url';

import type {
  ConfigCallback,
  AppConfig,
  DeepPartial,
} from './types/app.types.js';

const defaultConfig: AppConfig = {
  isDev: !dirname(fileURLToPath(import.meta.url)).includes('dist'),
  appName: process.env.APP_NAME || 'API',
  apiKeyRateLimit: {
    ipMax: 120,
    ipWindowMs: 60000,
    keyMax: 600,
    keyWindowMs: 60000,
    createMax: 5,
    createWindowMs: 3600000,
    maxEntries: 10000,
  },
  server: {
    host: process.env.LISTEN_HOST || 'localhost',
    port: process.env.LISTEN_PORT ? parseInt(process.env.LISTEN_PORT) : 3000,
    trustedProxies: [],
  },
  auth: {
    adminRoleSlug: process.env.ADMIN_ROLE_SLUG || 'admin',
    accessSecret: '',
    refreshSecret: '',
    accessExpiresInSeconds: 3600,
    refreshExpiresInSeconds: 604800,
    issuer: 'api',
    audience: 'api',
    signInRateLimit: {
      ipMaxRequests: 30,
      ipWindowMs: 900_000,
      ipEmailMaxFailures: 5,
      ipEmailWindowMs: 900_000,
      ipEmailBlockMs: 900_000,
    },
    verification: {
      otpSecret: '',
      codeTtlMinutes: 10,
      maxFailedAttempts: 5,
      sendCooldownMs: 60_000,
      sendWindowMs: 3_600_000,
      maxSendsPerWindow: 5,
    },
    cookie: {
      name: 'auth_token',
      secret: '',
      expiresInSeconds: 604800,
    },
  },
  database: {
    host: 'localhost',
    port: 3306,
    name: 'main',
    username: 'root',
    password: '',
  },
  redis: {
    enable: false,
    host: 'localhost',
    port: 6379,
    username: 'default',
    password: undefined,
  },
  smtp: {
    host: undefined,
    port: undefined,
    secure: false,
    username: undefined,
    password: undefined,
    fromEmail: undefined,
  },
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function mergeRecords(
  target: Record<string, unknown>,
  source: Record<string, unknown>
): Record<string, unknown> {
  const output: Record<string, unknown> = { ...target };

  for (const key of Object.keys(source)) {
    const sourceVal = source[key];
    const targetVal = target[key];

    if (sourceVal === undefined) continue;

    if (isPlainObject(sourceVal) && isPlainObject(targetVal)) {
      output[key] = mergeRecords(targetVal, sourceVal);
    } else {
      output[key] = sourceVal;
    }
  }

  return output;
}

function deepMerge<T extends object>(target: T, source?: DeepPartial<T>): T {
  if (!source || !isPlainObject(target) || !isPlainObject(source)) {
    return target;
  }

  return mergeRecords(target, source) as T;
}

export const appConfig = (configFn?: ConfigCallback): AppConfig => {
  const userConfig = configFn ? configFn(defaultConfig) : {};

  return deepMerge(defaultConfig, userConfig);
};
