import type { DataSource } from 'typeorm';
import AccessControlModule from './modules/access-control/index.js';
import type { AppConfig } from './types/app.types.js';
import OpenapiModule from './modules/openapi/index.js';
import RoleModule from './modules/role/index.js';
import AuthModule from './modules/auth/index.js';
import IndexModule from './modules/index/index.js';
import MailModule from './modules/mail/index.js';
import UserModule from './modules/user/index.js';

export type CoreContainer = ReturnType<typeof createCoreContainer>;

const createCoreContainer = (config: AppConfig, dataSource: DataSource) => {
  const openapiModule = new OpenapiModule({ appConfig: config });
  const indexModule = new IndexModule({
    routePath: '/',
    openapiGenerateDocument: openapiModule.service.generateDocument,
    openapiSchema: openapiModule.schema,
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
  });
  const userModule = new UserModule({
    dataSource,
    roleService: roleModule.service,
    routePath: '/users',
  });
  const authModule = new AuthModule({
    dataSource,
    routePath: '/auth',
    config: config.auth,
    mailService: emailModule.service,
    userService: userModule.service,
    userSchema: userModule.schema,
    roleService: roleModule.service,
  });

  return {
    openapiModule,
    indexModule,
    accessControlModule,
    authModule,
    emailModule,
    roleModule,
    userModule,
  };
};

export default createCoreContainer;
