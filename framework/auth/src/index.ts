import { AuthController } from './auth.controller.js';
import { AuthService, type AuthServiceOptions } from './auth.service.js';
import type { MailService } from '@complete-web-app-boilerplate/mail';
import RoleService from './role.service.js';
import RoleController from './role.controller.js';
import { Router, BaseModule } from '@complete-web-app-boilerplate/core';
import {
  authAccessTokenSchema,
  loginChallengeSchema,
  loginChallengeResponseSchema,
  verifyLoginSchema,
  authMeSchema,
  authMessageResponseSchema,
  authRefreshTokenSchema,
  authSuccessSchema,
  authTokenResponseSchema,
  authTokensSchema,
  changeEmailSchema,
  changePasswordSchema,
  completePasswordResetSchema,
  passwordResetTokenResponseSchema,
  refreshSchema,
  registerSchema,
  requestPasswordResetSchema,
  resendEmailVerificationSchema,
  sessionBaseSchema,
  sessionInfoSchema,
  signInSchema,
  verifyChangedEmailSchema,
  verifyEmailSchema,
  verifyPasswordResetSchema,
} from './schemas/index.js';
import {
  AccountEntity,
  RoleEntity,
  SessionEntity,
  VerificationEntity,
  RoleAccountEntity,
} from './entities/index.js';
import {
  createRoleSchema,
  updateRoleSchema,
  roleBaseSchema,
} from './schemas/index.js';
import type { DataSource, EntityManager } from 'typeorm';
import { createAuthRoute } from './auth.router.js';
import { createRoleRoute } from './role.router.js';

export type AuthModuleOptions = AuthServiceOptions & {
  dev?: boolean;
  user: {
    name: string;
    create: CreateUser;
    getById: GetUserById;
  };
};

export interface AuthModuleDependencies {
  dataSource: DataSource;
  mailService?: MailService;
}

export type CreateUser = (
  data: { name: string },
  manager?: EntityManager
) => Promise<{ id: string }>;

export type GetUserById = (
  id: string,
  manager?: EntityManager
) => Promise<Record<string, string> | null>;

export class AuthModule extends BaseModule {
  public readonly name = 'auth';
  declare public readonly services: {
    auth: AuthService;
    role: RoleService;
  };
  declare public readonly controllers: {
    auth: AuthController;
    role: RoleController;
  };
  declare public readonly routers: {
    auth: Router;
    role: Router;
  };
  public readonly schemas = {
    loginChallengeSchema,
    loginChallengeResponseSchema,
    verifyLoginSchema,
    authMessageResponseSchema,
    authSuccessSchema,
    authTokensSchema,
    changeEmailSchema,
    changePasswordSchema,
    completePasswordResetSchema,
    refreshSchema,
    registerSchema,
    requestPasswordResetSchema,
    resendEmailVerificationSchema,
    signInSchema,
    verifyChangedEmailSchema,
    verifyEmailSchema,
    sessionBaseSchema,
    verifyPasswordResetSchema,
    passwordResetTokenResponseSchema,
    authTokenResponseSchema,
    sessionInfoSchema,
    authMeSchema,
    authRefreshTokenSchema,
    authAccessTokenSchema,
    createRoleSchema,
    updateRoleSchema,
    roleBaseSchema,
  };
  public readonly entities = {
    AccountEntity,
    RoleAccountEntity,
    RoleEntity,
    SessionEntity,
    VerificationEntity,
  };

  constructor(
    protected readonly options: AuthModuleOptions,
    protected readonly dependencies: AuthModuleDependencies
  ) {
    super();

    const roleService = new RoleService(
      this.dependencies.dataSource,
      this.dependencies.dataSource.getRepository(this.entities.RoleEntity),
      this.dependencies.dataSource.getRepository(
        this.entities.RoleAccountEntity
      )
    );

    this.services = {
      auth: new AuthService(
        this.dependencies.dataSource,
        options,
        {
          mailService: this.dependencies.mailService,
          roleService: roleService,
          accountRepository: this.dependencies.dataSource.getRepository(
            this.entities.AccountEntity
          ),
          sessionRepository: this.dependencies.dataSource.getRepository(
            this.entities.SessionEntity
          ),
          verificationRepository: this.dependencies.dataSource.getRepository(
            this.entities.VerificationEntity
          ),
        },
        options.user
      ),
      role: roleService,
    };

    this.controllers = {
      auth: new AuthController(this.services.auth, {
        ...this.options,
        dev: this.options.dev,
      }),
      role: new RoleController(this.services.role),
    };

    this.routers = {
      auth: createAuthRoute({
        name: 'auth',
        routePath: '/auth',
        controller: this.controllers.auth,
        schemas: this.schemas,
      }),
      role: createRoleRoute({
        name: 'role',
        routePath: '/roles',
        controller: this.controllers.role,
        schemas: this.schemas,
      }),
    };
  }

  protected async initialize(manager?: EntityManager) {
    await this.services.role.seed(manager);
  }
}

export default AuthModule;

export { default as RoleService } from './role.service.js';
export * from './entities/index.js';
