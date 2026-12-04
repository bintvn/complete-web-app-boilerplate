import type { DataSource } from 'typeorm';
import AccessControlModule from './modules/access-control/index.js';
import type { AppConfig } from './types/app.types.js';
import RoleModule from './modules/role/index.js';
import AuthModule from './modules/auth/index.js';
import IndexModule from './modules/index/index.js';
import MailModule from './modules/mail/index.js';
import UserModule from './modules/user/index.js';
import SecurityModule from './modules/security/index.js';
import ApiKeyModule from './modules/api-key/index.js';

export type CoreContainer = ReturnType<typeof createCoreContainer>;

const createCoreContainer = (config: AppConfig, dataSource: DataSource) => {
  const indexModule = new IndexModule({
    routePath: '/',
  });
  const roleModule = new RoleModule({
    routePath: '/roles',
    dataSource,
  });
  const accessControlModule = new AccessControlModule({
    routePath: '/access-controls',
    adminRoleSlug: config.auth.adminRoleSlug,
    dataSource,
    roleService: roleModule.service,
  });
  const emailModule = new MailModule({
    dataSource,
    smtp: config.smtp,
    appName: config.appName,
  });
  const userModule = new UserModule({
    dataSource,
    roleService: roleModule.service,
    routePath: '/users',
  });
  const authModule = new AuthModule({
    dataSource,
    routePath: '/auth',
    config: {
      ...config.auth,
      isDev: config.isDev,
    },
    mailService: emailModule.service,
    userService: userModule.service,
    userSchema: userModule.schema,
    roleService: roleModule.service,
  });
  const securityModule = new SecurityModule({
    dataSource,
    routePath: '/security',
  });
  const apiKeyModule = new ApiKeyModule(
    dataSource,
    accessControlModule.service,
    config.auth.adminRoleSlug,
    config.apiKeyRateLimit
  );

  return {
    indexModule,
    accessControlModule,
    authModule,
    emailModule,
    roleModule,
    userModule,
    securityModule,
    apiKeyModule,
  };
};

export default createCoreContainer;
