import { appConfig } from '@complete-web-app-boilerplate/core';

const config = appConfig(() => {
  return {
    appName: process.env.APP_NAME,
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
      verification: {
        otpSecret: process.env.OTP_SECRET,
      },
      cookie: {
        secret: process.env.COOKIE_SECRET,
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
    cors: {
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    },
  };
});

export default config;
