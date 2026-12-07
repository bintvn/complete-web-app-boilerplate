import type { AppConfig } from './types/app.types.js';

export type DeepPartial<T> = {
  [P in keyof T]?: T[P] extends Array<infer U>
    ? Array<DeepPartial<U>>
    : T[P] extends object
      ? DeepPartial<T[P]>
      : T[P];
};

export type ConfigCallback = (config: AppConfig) => DeepPartial<AppConfig>;

function parsePort(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 && parsed <= 65535
    ? parsed
    : fallback;
}

export const defaultConfig: AppConfig = {
  dev: process.env.NODE_ENV === 'development',
  appName: process.env.APP_NAME || 'API',
  apiKeyRateLimit: {
    ipMax: 120,
    ipWindowMs: 60_000,
    keyMax: 600,
    keyWindowMs: 60_000,
    createMax: 5,
    createWindowMs: 3_600_000,
    maxEntries: 10_000,
  },
  server: {
    host: process.env.LISTEN_HOST || 'localhost',
    port: parsePort(process.env.LISTEN_PORT, 3000),
    trustedProxies: [],
  },
  baseUrl: 'http://localhost:3000',
  auth: {
    adminRoleSlug: process.env.ADMIN_ROLE_SLUG || 'admin',
    accessSecret: '',
    refreshSecret: '',
    accessExpiresInSeconds: 3600,
    refreshExpiresInSeconds: 604_800,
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
      expiresInSeconds: 604_800,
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
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function cloneUnknown(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item: unknown) => cloneUnknown(item));
  }
  if (isPlainObject(value)) {
    const copy: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value)) {
      copy[key] = cloneUnknown(val);
    }
    return copy;
  }
  return value;
}

function deepClone<T>(value: T): T {
  return cloneUnknown(value) as T;
}

function mergeRecords(
  target: Record<string, unknown>,
  source: Record<string, unknown>
): Record<string, unknown> {
  const output: Record<string, unknown> = { ...target };

  for (const key of Object.keys(source)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      continue;
    }

    const sourceVal = source[key];
    const targetVal = target[key];

    if (sourceVal === undefined) continue;

    if (isPlainObject(sourceVal) && isPlainObject(targetVal)) {
      output[key] = mergeRecords(targetVal, sourceVal);
    } else if (Array.isArray(sourceVal)) {
      output[key] = cloneUnknown(sourceVal);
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
  const baseConfig = deepClone(defaultConfig);
  const userConfig = configFn ? configFn(deepClone(baseConfig)) : {};

  return deepMerge(baseConfig, userConfig);
};
