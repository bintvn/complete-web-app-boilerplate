import { appConfig } from '@complete-web-app-boilerplate/core';

const config = appConfig(() => {
  return {
    appName: process.env.APP_NAME,
    apiKeyRateLimit: {
      ipMax: process.env.API_KEY_IP_MAX
        ? Number(process.env.API_KEY_IP_MAX)
        : undefined,
      ipWindowMs: process.env.API_KEY_IP_WINDOW_MS
        ? Number(process.env.API_KEY_IP_WINDOW_MS)
        : undefined,
      keyMax: process.env.API_KEY_KEY_MAX
        ? Number(process.env.API_KEY_KEY_MAX)
        : undefined,
      keyWindowMs: process.env.API_KEY_KEY_WINDOW_MS
        ? Number(process.env.API_KEY_KEY_WINDOW_MS)
        : undefined,
      createMax: process.env.API_KEY_CREATE_MAX
        ? Number(process.env.API_KEY_CREATE_MAX)
        : undefined,
      createWindowMs: process.env.API_KEY_CREATE_WINDOW_MS
        ? Number(process.env.API_KEY_CREATE_WINDOW_MS)
        : undefined,
      maxEntries: process.env.API_KEY_MAX_ENTRIES
        ? Number(process.env.API_KEY_MAX_ENTRIES)
        : undefined,
    },
    server: {
      host: process.env.HOST,
      port: process.env.PORT ? parseInt(process.env.PORT, 10) : undefined,
      trustedProxies: process.env.TRUSTED_PROXIES
        ? process.env.TRUSTED_PROXIES.split(',')
            .map((value) => value.trim())
            .filter(Boolean)
        : [],
    },
    auth: {
      accessSecret: process.env.JWT_ACCESS_SECRET,
      refreshSecret: process.env.JWT_REFRESH_SECRET,
      accessExpiresInSeconds: process.env.JWT_ACCESS_EXPIRES_IN_SECOND
        ? parseInt(process.env.JWT_ACCESS_EXPIRES_IN_SECOND, 10)
        : undefined,
      refreshExpiresInSeconds: process.env.JWT_REFRESH_EXPIRES_IN_SECOND
        ? parseInt(process.env.JWT_REFRESH_EXPIRES_IN_SECOND, 10)
        : undefined,
      issuer: process.env.JWT_ISSUER,
      audience: process.env.JWT_AUDIENCE,
      signInRateLimit: {
        ipMaxRequests: 30,
        ipWindowMs: 15 * 60_000,
        ipEmailMaxFailures: 5,
        ipEmailWindowMs: 15 * 60_000,
        ipEmailBlockMs: 15 * 60_000,
      },
      verification: {
        otpSecret: process.env.OTP_SECRET,
      },
      cookie: {
        name: process.env.COOKIE_NAME,
        secret: process.env.COOKIE_SECRET,
        expiresInSeconds: process.env.COOKIE_EXPIRES_IN_SECOND
          ? parseInt(process.env.COOKIE_EXPIRES_IN_SECOND, 10)
          : undefined,
      },
    },
    database: {
      host: process.env.DB_HOST,
      port: process.env.DB_PORT ? parseInt(process.env.DB_PORT, 10) : undefined,
      name: process.env.DB_NAME,
      username: process.env.DB_USERNAME,
      password: process.env.DB_PASSWORD,
    },
    redis: {
      enable: process.env.REDIS_ENABLE === 'true',
      host: process.env.REDIS_HOST,
      port: process.env.REDIS_PORT
        ? parseInt(process.env.REDIS_PORT, 10)
        : undefined,
      username: process.env.REDIS_USERNAME,
      password: process.env.REDIS_PASSWORD,
    },
    smtp: {
      host: process.env.SMTP_HOST,
      port: process.env.SMTP_PORT
        ? parseInt(process.env.SMTP_PORT, 10)
        : undefined,
      secure: process.env.SMTP_SECURE === 'true',
      fromEmail: process.env.SMTP_FROM_EMAIL,
      username: process.env.SMTP_LOGIN_EMAIL,
      password: process.env.SMTP_LOGIN_PASSWORD,
    },
    cors: {
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    },
  };
});

export default config;
