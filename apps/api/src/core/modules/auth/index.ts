import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import type MailService from '../mail/mail.service.js';
import type UserService from '../user/user.service.js';
import type RoleService from '../role/role.service.js';
import type { AppConfig } from '../../types/app.types.js';
import type { BaseModuleOptions } from '../../base.module.js';
import BaseModule from '../../base.module.js';
import Router from '../../route.js';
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
  sessionSchema,
  signInSchema,
  verifyChangedEmailSchema,
  verifyEmailSchema,
  verifyPasswordResetSchema,
} from '@complete-web-app-boilerplate/shared/core/modules/auth';
import z from 'zod';
import type UserModule from '../user/index.js';
import { SessionEntity, VerificationEntity } from './entities/index.js';
import type { DataSource } from 'typeorm';

export interface AuthModuleOptions extends BaseModuleOptions {
  config: AppConfig['auth'] & { isDev: boolean };
  mailService: MailService;
  userService: UserService;
  userSchema: UserModule['schema'];
  roleService: RoleService;
  dataSource: DataSource;
}

export default class AuthModule extends BaseModule {
  public readonly name = 'auth';
  public readonly routePath?: string;
  public readonly service: AuthService;
  public readonly controller: AuthController;
  public readonly router: Router;
  public readonly schema = {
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
    sessionSchema,
    sessionBaseSchema,
    verifyPasswordResetSchema,
    passwordResetTokenResponseSchema,
    authTokenResponseSchema,
    sessionInfoSchema,
    authMeSchema,
    authRefreshTokenSchema,
    authAccessTokenSchema,
  };
  public readonly entities = {
    SessionEntity: SessionEntity,
    VerificationEntity: VerificationEntity,
  };

  constructor(protected readonly options: AuthModuleOptions) {
    super(options);

    this.routePath = options.routePath ?? '/auth';
    this.service = new AuthService(
      this.options.dataSource,
      {
        mailService: this.options.mailService,
        userService: this.options.userService,
        roleService: this.options.roleService,
        entities: this.entities,
      },
      this.options.config
    );
    this.controller = new AuthController(this.service, {
      ...this.options.config,
      isDev: this.options.config.isDev,
    });
    this.router = new Router({
      name: this.name,
      routePath: this.routePath,
    });

    this.router.register({
      path: '/sign-up',
      method: 'post',
      handler: this.controller.signUp({
        input: this.schema.registerSchema,
        response: this.schema.authSuccessSchema,
      }),
      summary: 'Register an account',
      operationId: `auth:sign-up`,
      request: {
        body: {
          required: true,
          content: {
            'application/json': { schema: this.schema.registerSchema },
          },
        },
      },
      responses: {
        201: {
          description: `Account created.`,
          content: {
            'application/json': {
              schema: this.schema.authSuccessSchema,
            },
          },
        },
        404: this.router.errors.notFound,
        409: this.router.errors.conflict,
        400: this.router.errors.badRequest,
        413: this.router.errors.payloadTooLarge,
      },
      protected: false,
    });
    this.router.register({
      path: '/verify/email/resend',
      method: 'post',
      handler: this.controller.resendEmailVerification({
        input: this.schema.resendEmailVerificationSchema,
        response: this.schema.authSuccessSchema,
      }),
      summary: 'Request verification email or resend',
      operationId: `auth:resend-verify-email`,
      request: {
        body: {
          required: true,
          content: {
            'application/json': {
              schema: this.schema.resendEmailVerificationSchema,
            },
          },
        },
      },
      responses: {
        202: {
          description: `Request accepted.`,
          content: {
            'application/json': {
              schema: this.schema.authSuccessSchema,
            },
          },
        },
        404: this.router.errors.notFound,
        400: this.router.errors.badRequest,
        413: this.router.errors.payloadTooLarge,
      },
      protected: false,
    });
    this.router.register({
      path: '/verify/email',
      method: 'post',
      handler: this.controller.verifyEmail({
        input: this.schema.verifyEmailSchema,
        response: this.schema.authSuccessSchema,
      }),
      summary: 'Verify an email address',
      operationId: `auth:verify-email`,
      request: {
        body: {
          required: true,
          content: {
            'application/json': { schema: this.schema.verifyEmailSchema },
          },
        },
      },
      responses: {
        200: {
          description: `Email verified.`,
          content: {
            'application/json': {
              schema: this.schema.authSuccessSchema,
            },
          },
        },
        404: this.router.errors.notFound,
        400: this.router.errors.badRequest,
        413: this.router.errors.payloadTooLarge,
      },
      protected: false,
    });
    this.router.register({
      path: '/sign-in',
      method: 'post',
      handler: this.controller.signin({
        input: this.schema.signInSchema,
        response: this.schema.loginChallengeResponseSchema,
      }),
      summary: 'Sign in',
      operationId: `auth:sign-in`,
      request: {
        body: {
          required: true,
          content: { 'application/json': { schema: this.schema.signInSchema } },
        },
      },
      responses: {
        200: {
          description: `Login challenge; OTP sent by email.`,
          content: {
            'application/json': {
              schema: this.schema.loginChallengeResponseSchema,
            },
          },
        },
        404: this.router.errors.notFound,
        401: this.router.errors.unauthorized,
        400: this.router.errors.badRequest,
        413: this.router.errors.payloadTooLarge,
      },
      protected: false,
    });
    this.router.register({
      path: '/sign-in/verify',
      method: 'post',
      handler: this.controller.verifyLogin({
        input: this.schema.verifyLoginSchema,
        response: this.schema.authAccessTokenSchema,
      }),
      summary: 'Verify sign-in OTP',
      operationId: 'auth:verify-login',
      request: {
        body: {
          required: true,
          content: {
            'application/json': { schema: this.schema.verifyLoginSchema },
          },
        },
      },
      responses: {
        200: {
          description: 'Access token; refresh token is set in a cookie.',
          content: {
            'application/json': { schema: this.schema.authAccessTokenSchema },
          },
        },
        400: this.router.errors.badRequest,
        401: this.router.errors.unauthorized,
      },
      protected: false,
    });
    this.router.register({
      path: '/sign-in/resend',
      method: 'post',
      handler: this.controller.resendLogin({
        input: this.schema.loginChallengeSchema,
        response: this.schema.loginChallengeResponseSchema,
      }),
      summary: 'Resend sign-in OTP',
      operationId: 'auth:resend-login',
      request: {
        body: {
          required: true,
          content: {
            'application/json': { schema: this.schema.loginChallengeSchema },
          },
        },
      },
      responses: {
        200: {
          description: 'Updated login challenge.',
          content: {
            'application/json': {
              schema: this.schema.loginChallengeResponseSchema,
            },
          },
        },
        400: this.router.errors.badRequest,
        401: this.router.errors.unauthorized,
      },
      protected: false,
    });
    this.router.register({
      path: '/refresh',
      method: 'post',
      handler: this.controller.refresh({
        input: this.schema.refreshSchema,
        response: this.schema.authAccessTokenSchema,
      }),
      summary: 'Refresh access and refresh tokens',
      description:
        'Uses the refresh cookie, or the optional refresh token in the JSON body.',
      operationId: `auth:refresh`,
      request: {
        body: {
          required: false,
          content: {
            'application/json': { schema: this.schema.refreshSchema },
          },
        },
      },
      responses: {
        200: {
          description: `Access token.`,
          content: {
            'application/json': {
              schema: this.schema.authAccessTokenSchema,
            },
          },
        },
        401: this.router.errors.unauthorized,
        404: this.router.errors.notFound,
        400: this.router.errors.badRequest,
        413: this.router.errors.payloadTooLarge,
      },
      protected: false,
    });
    this.router.register({
      path: '/refresh',
      method: 'get',
      handler: this.controller.getRefreshTokenFromCookie({
        response: this.schema.authRefreshTokenSchema,
      }),
      summary: 'Get refresh token',
      description:
        'Returns the refresh token for the authenticated session from its cookie.',
      operationId: `auth:get-refresh`,
      responses: {
        200: {
          description: `refresh tokens`,
          content: {
            'application/json': {
              schema: this.schema.authRefreshTokenSchema,
            },
          },
        },
        401: this.router.errors.unauthorized,
        404: this.router.errors.notFound,
        400: this.router.errors.badRequest,
        413: this.router.errors.payloadTooLarge,
      },
      protected: true,
    });

    this.router.register({
      path: '/password-reset/request',
      method: 'post',
      handler: this.controller.requestPasswordReset({
        input: this.schema.requestPasswordResetSchema,
        response: this.schema.authSuccessSchema,
      }),
      summary: 'Request a password reset code',
      operationId: `auth:request-password-reset`,
      request: {
        body: {
          required: true,
          content: {
            'application/json': {
              schema: this.schema.requestPasswordResetSchema,
            },
          },
        },
      },
      responses: {
        202: {
          description: `Request accepted.`,
          content: {
            'application/json': {
              schema: this.schema.authSuccessSchema,
            },
          },
        },
        404: this.router.errors.notFound,
        400: this.router.errors.badRequest,
        413: this.router.errors.payloadTooLarge,
      },
      protected: false,
    });
    this.router.register({
      path: '/password-reset/verify',
      method: 'post',
      handler: this.controller.verifyPasswordReset({
        input: this.schema.verifyPasswordResetSchema,
        response: this.schema.passwordResetTokenResponseSchema,
      }),
      summary: 'Verify a password reset code',
      operationId: `auth:verify-password-reset`,
      request: {
        body: {
          required: true,
          content: {
            'application/json': {
              schema: this.schema.verifyPasswordResetSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: `Password reset token.`,
          content: {
            'application/json': {
              schema: this.schema.passwordResetTokenResponseSchema,
            },
          },
        },
        404: this.router.errors.notFound,
        400: this.router.errors.badRequest,
        413: this.router.errors.payloadTooLarge,
      },
      protected: false,
    });
    this.router.register({
      path: '/password-reset/complete',
      method: 'post',
      handler: this.controller.completePasswordReset({
        input: this.schema.completePasswordResetSchema,
        response: this.schema.authSuccessSchema,
      }),
      summary: 'Complete a password reset',
      operationId: `auth:complete-password-reset`,
      request: {
        body: {
          required: true,
          content: {
            'application/json': {
              schema: this.schema.completePasswordResetSchema,
            },
          },
        },
      },
      responses: {
        202: {
          description: `Password reset.`,
          content: {
            'application/json': {
              schema: this.schema.authSuccessSchema,
            },
          },
        },
        404: this.router.errors.notFound,
        400: this.router.errors.badRequest,
        413: this.router.errors.payloadTooLarge,
      },
      protected: false,
    });
    this.router.register({
      path: '/me',
      method: 'get',
      handler: this.controller.me({
        response: this.schema.authMeSchema,
      }),
      summary: 'Get the current user',
      operationId: `auth:me`,
      responses: {
        200: {
          description: `Current user.`,
          content: {
            'application/json': {
              schema: this.schema.authMeSchema,
            },
          },
        },
        404: this.router.errors.notFound,
        401: this.router.errors.unauthorized,
      },
      protected: true,
    });
    this.router.register({
      path: '/session',
      method: 'get',
      handler: this.controller.session({
        response: this.schema.sessionInfoSchema,
      }),
      summary: 'Get the current session',
      operationId: `auth:session`,
      responses: {
        200: {
          description: `Current session.`,
          content: {
            'application/json': {
              schema: this.schema.sessionInfoSchema,
            },
          },
        },
        404: this.router.errors.notFound,
        401: this.router.errors.unauthorized,
      },
      protected: true,
    });
    this.router.register({
      path: '/sessions',
      method: 'get',
      handler: this.controller.sessions({
        response: z.array(this.schema.sessionInfoSchema),
      }),
      summary: 'List active sessions',
      operationId: `auth:list:sessions`,
      responses: {
        200: {
          description: `Active sessions.`,
          content: {
            'application/json': {
              schema: this.schema.sessionInfoSchema,
            },
          },
        },
        401: this.router.errors.unauthorized,
      },
      protected: true,
    });
    this.router.register({
      path: '/sign-out',
      method: 'post',
      handler: this.controller.signout({
        response: this.schema.authSuccessSchema,
      }),
      summary: 'Sign out of the current session',
      operationId: `auth:sign-out`,
      responses: {
        200: {
          description: `Signed out.`,
          content: {
            'application/json': {
              schema: this.schema.authSuccessSchema,
            },
          },
        },
      },
      protected: true,
    });
    this.router.register({
      path: '/sign-out-all',
      method: 'post',
      handler: this.controller.signoutAll({
        response: this.schema.authSuccessSchema,
      }),
      summary: 'Sign out of all sessions',
      operationId: `auth:sign-out-all`,
      responses: {
        200: {
          description: `Signed out.`,
          content: {
            'application/json': {
              schema: this.schema.authSuccessSchema,
            },
          },
        },
      },
      protected: true,
    });
    this.router.register({
      path: '/sessions/{sessionId}',
      method: 'delete',
      handler: this.controller.revokeSession({
        response: this.schema.authMessageResponseSchema,
      }),
      summary: 'Revoke a session.',
      operationId: `auth:revoke-session`,
      request: {
        params: z.object({ sessionId: z.string() }),
      },
      responses: {
        200: {
          description: `Session revoked.`,
          content: {
            'application/json': {
              schema: this.schema.authMessageResponseSchema,
            },
          },
        },
        404: this.router.errors.notFound,
      },
      protected: true,
    });
    this.router.register({
      path: '/change-password',
      method: 'post',
      handler: this.controller.changePassword({
        input: this.schema.changePasswordSchema,
        response: this.schema.authMessageResponseSchema,
      }),
      summary: `Change the current user’s password.`,
      operationId: `auth:change-password`,
      request: {
        body: {
          required: true,
          content: {
            'application/json': { schema: this.schema.changePasswordSchema },
          },
        },
      },
      responses: {
        200: {
          description: `Password changed.`,
          content: {
            'application/json': {
              schema: this.schema.authMessageResponseSchema,
            },
          },
        },
        403: this.router.errors.forbidden,
        404: this.router.errors.notFound,
        400: this.router.errors.badRequest,
        413: this.router.errors.payloadTooLarge,
      },
      protected: true,
    });
    this.router.register({
      path: '/change-email',
      method: 'post',
      handler: this.controller.changeEmail({
        input: this.schema.changeEmailSchema,
        response: this.schema.authMessageResponseSchema,
      }),
      summary: `Request verification of a new email.`,
      operationId: `auth:change-email`,
      request: {
        body: {
          required: true,
          content: {
            'application/json': { schema: this.schema.changeEmailSchema },
          },
        },
      },
      responses: {
        200: {
          description: `Verification code requested.`,
          content: {
            'application/json': {
              schema: this.schema.authMessageResponseSchema,
            },
          },
        },
        404: this.router.errors.notFound,
        400: this.router.errors.badRequest,
        413: this.router.errors.payloadTooLarge,
      },
      protected: true,
    });
    this.router.register({
      path: '/change-email/verify',
      method: 'post',
      handler: this.controller.verifyChangedEmail({
        input: this.schema.verifyChangedEmailSchema,
        response: this.schema.authMessageResponseSchema,
      }),
      summary: `Verify and apply a new email.`,
      operationId: `auth:verify-changed-email`,
      request: {
        body: {
          required: true,
          content: {
            'application/json': {
              schema: this.schema.verifyChangedEmailSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: `Email address updated.`,
          content: {
            'application/json': {
              schema: this.schema.authMessageResponseSchema,
            },
          },
        },
        404: this.router.errors.notFound,
        409: this.router.errors.conflict,
        400: this.router.errors.badRequest,
        413: this.router.errors.payloadTooLarge,
      },
      protected: true,
    });
  }
}
