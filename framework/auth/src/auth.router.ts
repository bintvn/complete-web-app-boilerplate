import z from 'zod';
import { Router } from '@complete-web-app-boilerplate/core';
import type { AuthController } from './auth.controller.js';
import type AuthModule from './index.js';

export type CreateAuthRouterOptions = {
  name: string;
  routePath: string;
  controller: AuthController;
  schemas: AuthModule['schemas'];
};

export function createAuthRoute({
  name,
  routePath,
  controller,
  schemas,
}: CreateAuthRouterOptions) {
  const router = new Router({
    name,
    routePath,
  });

  router.register({
    path: '/sign-up',
    method: 'post',
    handler: controller.signUp({
      input: schemas.registerSchema,
      response: schemas.authSuccessSchema,
    }),
    summary: 'Register an account',
    operationId: `auth:sign-up`,
    request: {
      body: {
        required: true,
        content: {
          'application/json': { schema: schemas.registerSchema },
        },
      },
    },
    responses: {
      201: {
        description: `Account created.`,
        content: {
          'application/json': {
            schema: schemas.authSuccessSchema,
          },
        },
      },
      404: router.errors.notFound,
      409: router.errors.conflict,
      400: router.errors.badRequest,
      413: router.errors.payloadTooLarge,
    },
    protected: false,
  });

  router.register({
    path: '/verify/email/resend',
    method: 'post',
    handler: controller.resendEmailVerification({
      input: schemas.resendEmailVerificationSchema,
      response: schemas.authSuccessSchema,
    }),
    summary: 'Request verification email or resend',
    operationId: `auth:resend-verify-email`,
    request: {
      body: {
        required: true,
        content: {
          'application/json': {
            schema: schemas.resendEmailVerificationSchema,
          },
        },
      },
    },
    responses: {
      202: {
        description: `Request accepted.`,
        content: {
          'application/json': {
            schema: schemas.authSuccessSchema,
          },
        },
      },
      404: router.errors.notFound,
      400: router.errors.badRequest,
      413: router.errors.payloadTooLarge,
    },
    protected: false,
  });

  router.register({
    path: '/verify/email',
    method: 'post',
    handler: controller.verifyEmail({
      input: schemas.verifyEmailSchema,
      response: schemas.authSuccessSchema,
    }),
    summary: 'Verify an email address',
    operationId: `auth:verify-email`,
    request: {
      body: {
        required: true,
        content: {
          'application/json': { schema: schemas.verifyEmailSchema },
        },
      },
    },
    responses: {
      200: {
        description: `Email verified.`,
        content: {
          'application/json': {
            schema: schemas.authSuccessSchema,
          },
        },
      },
      404: router.errors.notFound,
      400: router.errors.badRequest,
      413: router.errors.payloadTooLarge,
    },
    protected: false,
  });

  router.register({
    path: '/sign-in',
    method: 'post',
    handler: controller.signin({
      input: schemas.signInSchema,
      response: schemas.loginChallengeResponseSchema,
    }),
    summary: 'Sign in',
    operationId: `auth:sign-in`,
    request: {
      body: {
        required: true,
        content: { 'application/json': { schema: schemas.signInSchema } },
      },
    },
    responses: {
      200: {
        description: `Login challenge; OTP sent by email.`,
        content: {
          'application/json': {
            schema: schemas.loginChallengeResponseSchema,
          },
        },
      },
      404: router.errors.notFound,
      401: router.errors.unauthorized,
      400: router.errors.badRequest,
      413: router.errors.payloadTooLarge,
    },
    protected: false,
  });

  router.register({
    path: '/sign-in/verify',
    method: 'post',
    handler: controller.verifyLogin({
      input: schemas.verifyLoginSchema,
      response: schemas.authAccessTokenSchema,
    }),
    summary: 'Verify sign-in OTP',
    operationId: 'auth:verify-login',
    request: {
      body: {
        required: true,
        content: {
          'application/json': { schema: schemas.verifyLoginSchema },
        },
      },
    },
    responses: {
      200: {
        description: 'Access token; refresh token is set in a cookie.',
        content: {
          'application/json': { schema: schemas.authAccessTokenSchema },
        },
      },
      400: router.errors.badRequest,
      401: router.errors.unauthorized,
    },
    protected: false,
  });

  router.register({
    path: '/sign-in/resend',
    method: 'post',
    handler: controller.resendLogin({
      input: schemas.loginChallengeSchema,
      response: schemas.loginChallengeResponseSchema,
    }),
    summary: 'Resend sign-in OTP',
    operationId: 'auth:resend-login',
    request: {
      body: {
        required: true,
        content: {
          'application/json': { schema: schemas.loginChallengeSchema },
        },
      },
    },
    responses: {
      200: {
        description: 'Updated login challenge.',
        content: {
          'application/json': {
            schema: schemas.loginChallengeResponseSchema,
          },
        },
      },
      400: router.errors.badRequest,
      401: router.errors.unauthorized,
    },
    protected: false,
  });

  router.register({
    path: '/refresh',
    method: 'post',
    handler: controller.refresh({
      input: schemas.refreshSchema,
      response: schemas.authAccessTokenSchema,
    }),
    summary: 'Refresh access and refresh tokens',
    description:
      'Uses the refresh cookie, or the optional refresh token in the JSON body.',
    operationId: `auth:refresh`,
    request: {
      body: {
        required: false,
        content: {
          'application/json': { schema: schemas.refreshSchema },
        },
      },
    },
    responses: {
      200: {
        description: `Access token.`,
        content: {
          'application/json': {
            schema: schemas.authAccessTokenSchema,
          },
        },
      },
      401: router.errors.unauthorized,
      404: router.errors.notFound,
      400: router.errors.badRequest,
      413: router.errors.payloadTooLarge,
    },
    protected: false,
  });

  router.register({
    path: '/refresh',
    method: 'get',
    handler: controller.getRefreshTokenFromCookie({
      response: schemas.authRefreshTokenSchema,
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
            schema: schemas.authRefreshTokenSchema,
          },
        },
      },
      401: router.errors.unauthorized,
      404: router.errors.notFound,
      400: router.errors.badRequest,
      413: router.errors.payloadTooLarge,
    },
    protected: true,
  });

  router.register({
    path: '/password-reset/request',
    method: 'post',
    handler: controller.requestPasswordReset({
      input: schemas.requestPasswordResetSchema,
      response: schemas.authSuccessSchema,
    }),
    summary: 'Request a password reset code',
    operationId: `auth:request-password-reset`,
    request: {
      body: {
        required: true,
        content: {
          'application/json': {
            schema: schemas.requestPasswordResetSchema,
          },
        },
      },
    },
    responses: {
      202: {
        description: `Request accepted.`,
        content: {
          'application/json': {
            schema: schemas.authSuccessSchema,
          },
        },
      },
      404: router.errors.notFound,
      400: router.errors.badRequest,
      413: router.errors.payloadTooLarge,
    },
    protected: false,
  });

  router.register({
    path: '/password-reset/verify',
    method: 'post',
    handler: controller.verifyPasswordReset({
      input: schemas.verifyPasswordResetSchema,
      response: schemas.passwordResetTokenResponseSchema,
    }),
    summary: 'Verify a password reset code',
    operationId: `auth:verify-password-reset`,
    request: {
      body: {
        required: true,
        content: {
          'application/json': {
            schema: schemas.verifyPasswordResetSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: `Password reset token.`,
        content: {
          'application/json': {
            schema: schemas.passwordResetTokenResponseSchema,
          },
        },
      },
      404: router.errors.notFound,
      400: router.errors.badRequest,
      413: router.errors.payloadTooLarge,
    },
    protected: false,
  });

  router.register({
    path: '/password-reset/complete',
    method: 'post',
    handler: controller.completePasswordReset({
      input: schemas.completePasswordResetSchema,
      response: schemas.authSuccessSchema,
    }),
    summary: 'Complete a password reset',
    operationId: `auth:complete-password-reset`,
    request: {
      body: {
        required: true,
        content: {
          'application/json': {
            schema: schemas.completePasswordResetSchema,
          },
        },
      },
    },
    responses: {
      202: {
        description: `Password reset.`,
        content: {
          'application/json': {
            schema: schemas.authSuccessSchema,
          },
        },
      },
      404: router.errors.notFound,
      400: router.errors.badRequest,
      413: router.errors.payloadTooLarge,
    },
    protected: false,
  });

  router.register({
    path: '/me',
    method: 'get',
    handler: controller.me({
      response: schemas.authMeSchema,
    }),
    summary: 'Get the current user',
    operationId: `auth:me`,
    responses: {
      200: {
        description: `Current user.`,
        content: {
          'application/json': {
            schema: schemas.authMeSchema,
          },
        },
      },
      404: router.errors.notFound,
      401: router.errors.unauthorized,
    },
    protected: true,
  });

  router.register({
    path: '/session',
    method: 'get',
    handler: controller.session({
      response: schemas.sessionInfoSchema,
    }),
    summary: 'Get the current session',
    operationId: `auth:session`,
    responses: {
      200: {
        description: `Current session.`,
        content: {
          'application/json': {
            schema: schemas.sessionInfoSchema,
          },
        },
      },
      404: router.errors.notFound,
      401: router.errors.unauthorized,
    },
    protected: true,
  });

  router.register({
    path: '/sessions',
    method: 'get',
    handler: controller.sessions({
      response: z.array(schemas.sessionInfoSchema),
    }),
    summary: 'List active sessions',
    operationId: `auth:list:sessions`,
    responses: {
      200: {
        description: `Active sessions.`,
        content: {
          'application/json': {
            schema: schemas.sessionInfoSchema,
          },
        },
      },
      401: router.errors.unauthorized,
    },
    protected: true,
  });

  router.register({
    path: '/sign-out',
    method: 'post',
    handler: controller.signout({
      response: schemas.authSuccessSchema,
    }),
    summary: 'Sign out of the current session',
    operationId: `auth:sign-out`,
    responses: {
      200: {
        description: `Signed out.`,
        content: {
          'application/json': {
            schema: schemas.authSuccessSchema,
          },
        },
      },
    },
    protected: true,
  });

  router.register({
    path: '/sign-out-all',
    method: 'post',
    handler: controller.signoutAll({
      response: schemas.authSuccessSchema,
    }),
    summary: 'Sign out of all sessions',
    operationId: `auth:sign-out-all`,
    responses: {
      200: {
        description: `Signed out.`,
        content: {
          'application/json': {
            schema: schemas.authSuccessSchema,
          },
        },
      },
    },
    protected: true,
  });

  router.register({
    path: '/sessions/{sessionId}',
    method: 'delete',
    handler: controller.revokeSession({
      response: schemas.authMessageResponseSchema,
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
            schema: schemas.authMessageResponseSchema,
          },
        },
      },
      404: router.errors.notFound,
    },
    protected: true,
  });

  router.register({
    path: '/change-password',
    method: 'post',
    handler: controller.changePassword({
      input: schemas.changePasswordSchema,
      response: schemas.authMessageResponseSchema,
    }),
    summary: `Change the current user’s password.`,
    operationId: `auth:change-password`,
    request: {
      body: {
        required: true,
        content: {
          'application/json': { schema: schemas.changePasswordSchema },
        },
      },
    },
    responses: {
      200: {
        description: `Password changed.`,
        content: {
          'application/json': {
            schema: schemas.authMessageResponseSchema,
          },
        },
      },
      403: router.errors.forbidden,
      404: router.errors.notFound,
      400: router.errors.badRequest,
      413: router.errors.payloadTooLarge,
    },
    protected: true,
  });

  router.register({
    path: '/change-email',
    method: 'post',
    handler: controller.changeEmail({
      input: schemas.changeEmailSchema,
      response: schemas.authMessageResponseSchema,
    }),
    summary: `Request verification of a new email.`,
    operationId: `auth:change-email`,
    request: {
      body: {
        required: true,
        content: {
          'application/json': { schema: schemas.changeEmailSchema },
        },
      },
    },
    responses: {
      200: {
        description: `Verification code requested.`,
        content: {
          'application/json': {
            schema: schemas.authMessageResponseSchema,
          },
        },
      },
      404: router.errors.notFound,
      400: router.errors.badRequest,
      413: router.errors.payloadTooLarge,
    },
    protected: true,
  });

  router.register({
    path: '/change-email/verify',
    method: 'post',
    handler: controller.verifyChangedEmail({
      input: schemas.verifyChangedEmailSchema,
      response: schemas.authMessageResponseSchema,
    }),
    summary: `Verify and apply a new email.`,
    operationId: `auth:verify-changed-email`,
    request: {
      body: {
        required: true,
        content: {
          'application/json': {
            schema: schemas.verifyChangedEmailSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: `Email address updated.`,
        content: {
          'application/json': {
            schema: schemas.authMessageResponseSchema,
          },
        },
      },
      404: router.errors.notFound,
      409: router.errors.conflict,
      400: router.errors.badRequest,
      413: router.errors.payloadTooLarge,
    },
    protected: true,
  });

  return router;
}
