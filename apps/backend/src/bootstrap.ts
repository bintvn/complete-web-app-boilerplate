import {
  InternalServerError,
  type AppConfig,
  type AppModules,
} from '@complete-web-app-boilerplate/core';
import type { DataSource } from '@complete-web-app-boilerplate/core/typeorm';
import { AccessControlModule } from '@complete-web-app-boilerplate/access-control';
import { APIModule } from '@complete-web-app-boilerplate/api';
import { AuthModule } from '@complete-web-app-boilerplate/auth';
import { MailModule } from '@complete-web-app-boilerplate/mail';
import { SecurityModule } from '@complete-web-app-boilerplate/security';
import ContentModule from './modules/content/index.js';
import IndexModule from './modules/index/index.js';
import UserModule from './modules/user/index.js';

const createAppContainer = (
  appConfig: AppConfig,
  dataSource: DataSource
): AppModules => {
  const indexModule = new IndexModule();
  const userModule = new UserModule({ dataSource });
  const mailModule = new MailModule({
    dataSource,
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
    appName: appConfig.appName,
  });

  if (!process.env.JWT_ACCESS_SECRET)
    throw new InternalServerError(
      `process.env.JWT_ACCESS_SECRET is undefined!`
    );

  if (!process.env.JWT_REFRESH_SECRET)
    throw new InternalServerError(
      `process.env.JWT_REFRESH_SECRET is undefined!`
    );

  if (!process.env.OTP_SECRET)
    throw new InternalServerError(`process.env.OTP_SECRET is not defined!`);

  const authModule = new AuthModule(
    {
      dev: appConfig.dev,
      jwt: {
        accessTokenSecret: process.env.JWT_ACCESS_SECRET,
        refreshTokenSecret: process.env.JWT_REFRESH_SECRET,
        accessTokenExpiresInSeconds: process.env.JWT_ACCESS_EXPIRES_IN_SECOND
          ? parseInt(process.env.JWT_ACCESS_EXPIRES_IN_SECOND, 10)
          : undefined,
        refreshTokenExpiresInSeconds: process.env.JWT_REFRESH_EXPIRES_IN_SECOND
          ? parseInt(process.env.JWT_REFRESH_EXPIRES_IN_SECOND, 10)
          : undefined,
        issuer: process.env.JWT_ISSUER,
        audience: process.env.JWT_AUDIENCE,
      },
      otpSecret: process.env.OTP_SECRET,
      user: {
        name: 'name',
        getById: async (id) => {
          return (await userModule.service.getById(id)) as unknown as Record<
            string,
            string
          >;
        },
        create: async ({ name }) => {
          return await userModule.service.create({ name });
        },
      },
    },
    {
      dataSource,
      mailService: mailModule.service,
    }
  );
  const accessControlModule = new AccessControlModule({
    dataSource,
    adminRoleSlug: appConfig.auth.adminRoleSlug,
    roleService: authModule.services.role,
    routePath: '/access-controls',
  });
  const securityModule = new SecurityModule({ dataSource, appConfig });
  const apiModule = new APIModule(
    dataSource,
    {
      adminSlug: appConfig.auth.adminRoleSlug,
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
    accessControlModule.service,
    appConfig.auth.adminRoleSlug
  );
  const contentModule = new ContentModule({
    dataSource,
    userService: userModule.service,
  });

  return {
    indexModule,
    userModule,
    mailModule,
    authModule,
    accessControlModule,
    securityModule,
    apiModule,
    contentModule,
  };
};

export default createAppContainer;
