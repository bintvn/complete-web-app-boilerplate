import type { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { AuthService } from './auth.service.js';
import type { SessionEntity } from './entities/index.js';
import { AuthError, ForbiddenError } from '@complete-web-app-boilerplate/core';
import {
  type ClientMetadata,
  type LoginChallenge,
  type VerifyLoginInput,
  type SignInInput,
  type RefreshInput,
  type RegisterInput,
  type AuthSuccess,
  type AuthMessageResponse,
  type ChangePasswordInput,
  type ChangeEmailInput,
  type VerifyChangedEmailInput,
  type RequestPasswordResetInput,
  type VerifyPasswordResetInput,
  type PasswordResetTokenResponse,
  type CompletePasswordResetInput,
  type VerifyEmailInput,
  type ResendEmailVerificationInput,
  type SessionInfo,
  type AuthMe,
  type AuthRefreshToken,
  type AuthAccessToken,
  authRefreshTokenSchema,
} from './schemas/index.js';
import type z from 'zod';
import type { AuthenticatedRequest } from '@complete-web-app-boilerplate/core';
import { SignInRateLimiter } from './sign-in-rate-limiter.js';
import { BaseController } from '@complete-web-app-boilerplate/core';

export type AuthControllerOptions = {
  dev: boolean;
  cookie: {
    name: string;
    secret: string;
    expiresInSeconds: number;
  };
  signInRateLimit: {
    ipMaxRequests: number;
    ipWindowMs: number;
    ipEmailMaxFailures: number;
    ipEmailWindowMs: number;
    ipEmailBlockMs: number;
  };
};

const defaultAuthControllerOptions: AuthControllerOptions = {
  dev: false,
  cookie: {
    name: 'auth_token',
    secret: 'secret',
    expiresInSeconds: 604800,
  },
  signInRateLimit: {
    ipMaxRequests: 30,
    ipWindowMs: 15 * 60_000,
    ipEmailMaxFailures: 5,
    ipEmailWindowMs: 15 * 60_000,
    ipEmailBlockMs: 15 * 60_000,
  },
};

export class AuthController extends BaseController {
  public readonly name = 'auth';
  private readonly signInRateLimiter: SignInRateLimiter;
  private readonly options: AuthControllerOptions;

  constructor(
    protected readonly authService: AuthService,
    protected readonly _options: Partial<
      Omit<AuthControllerOptions, 'signInRateLimit'> & {
        signInRateLimit: Partial<AuthControllerOptions['signInRateLimit']>;
      }
    >
  ) {
    super(authService);

    this.options = this.buildConfig(_options);
    this.signInRateLimiter = new SignInRateLimiter(
      this.options.signInRateLimit
    );
  }

  private buildConfig(
    options: Partial<
      Omit<AuthControllerOptions, 'signInRateLimit'> & {
        signInRateLimit: Partial<AuthControllerOptions['signInRateLimit']>;
      }
    >
  ): AuthControllerOptions {
    return {
      cookie: {
        name: options.cookie?.name ?? defaultAuthControllerOptions.cookie.name,
        expiresInSeconds:
          options.cookie?.expiresInSeconds ??
          defaultAuthControllerOptions.cookie.expiresInSeconds,
        secret:
          options.cookie?.secret ?? defaultAuthControllerOptions.cookie.secret,
      },
      dev: options.dev || defaultAuthControllerOptions.dev,
      signInRateLimit: {
        ipEmailBlockMs:
          options.signInRateLimit?.ipEmailBlockMs ??
          defaultAuthControllerOptions.signInRateLimit.ipEmailBlockMs,
        ipEmailMaxFailures:
          options.signInRateLimit?.ipEmailMaxFailures ??
          defaultAuthControllerOptions.signInRateLimit.ipEmailMaxFailures,
        ipEmailWindowMs:
          options.signInRateLimit?.ipEmailWindowMs ??
          defaultAuthControllerOptions.signInRateLimit.ipEmailWindowMs,
        ipMaxRequests:
          options.signInRateLimit?.ipMaxRequests ??
          defaultAuthControllerOptions.signInRateLimit.ipMaxRequests,
        ipWindowMs:
          options.signInRateLimit?.ipWindowMs ??
          defaultAuthControllerOptions.signInRateLimit.ipWindowMs,
      },
    };
  }

  public signUp = (schema: {
    input: z.ZodType<RegisterInput>;
    response: z.ZodType<AuthSuccess>;
  }) => {
    return async (req: Request, res: Response): Promise<void> => {
      const parsed = schema.input.parse(req.body);
      await this.authService.register(parsed);

      res.status(201).json(this.toResponse(schema.response, { success: true }));
    };
  };

  public signin = (schema: {
    input: z.ZodType<SignInInput>;
    response: z.ZodType<LoginChallenge>;
  }) => {
    return async (req: Request, res: Response): Promise<void> => {
      const ip = req.ip ?? req.socket.remoteAddress ?? 'unknown';
      this.signInRateLimiter.checkIp(ip);
      this.checkOrigin(req, res, false);

      const parsed = schema.input.parse(req.body);
      const result = await this.signInRateLimiter.runForAccount(
        ip,
        parsed.email,
        async () => {
          try {
            const tokens = await this.authService.signin(parsed);
            this.signInRateLimiter.reset(ip, parsed.email);
            return tokens;
          } catch (error) {
            if (
              error instanceof AuthError &&
              error.code === 'INVALID_CREDENTIALS'
            ) {
              this.signInRateLimiter.recordFailure(ip, parsed.email);
            }
            throw error;
          }
        }
      );

      res.status(200).json(this.toResponse(schema.response, result));
    };
  };

  public resendLogin =
    (schema: {
      input: z.ZodType<LoginChallenge>;
      response: z.ZodType<LoginChallenge>;
    }) =>
    async (req: Request, res: Response): Promise<void> => {
      this.checkOrigin(req, res, false);
      this.signInRateLimiter.checkIp(
        req.ip ?? req.socket.remoteAddress ?? 'unknown'
      );
      const { challenge } = schema.input.parse(req.body);
      const result = await this.authService.resendLogin(challenge);
      res.status(200).json(this.toResponse(schema.response, result));
    };

  public verifyLogin =
    (schema: {
      input: z.ZodType<VerifyLoginInput>;
      response: z.ZodType<AuthAccessToken>;
    }) =>
    async (req: Request, res: Response): Promise<void> => {
      this.checkOrigin(req, res, false);
      this.signInRateLimiter.checkIp(
        req.ip ?? req.socket.remoteAddress ?? 'unknown'
      );

      const { challenge, code } = schema.input.parse(req.body);
      const result = await this.authService.verifyLogin(
        challenge,
        code,
        this.extractMetadata(req)
      );

      this.setRefreshCookie(res, {
        refreshToken: result.refreshToken,
        refreshTokenExpiresIn: result.refreshTokenExpiresIn,
      });

      res.status(200).json(
        this.toResponse(schema.response, {
          accessToken: result.accessToken,
          accessTokenExpiresIn: result.accessTokenExpiresIn,
        })
      );
    };

  public refresh = (schema: {
    input: z.ZodType<RefreshInput>;
    response: z.ZodType<AuthAccessToken>;
  }) => {
    return async (req: Request, res: Response): Promise<void> => {
      const cookie = this.readRefreshCookie(req);
      this.checkOrigin(req, res, cookie !== undefined);
      const body = schema.input.parse(req.body ?? {});
      const refreshToken = cookie?.refreshToken ?? body.refreshToken;

      if (!refreshToken)
        throw new AuthError('Unauthorized', 401, 'TOKEN_MISSING');

      const result = await this.authService.refresh(
        refreshToken,
        this.extractMetadata(req)
      );

      const accessToken: AuthAccessToken = {
        accessToken: result.accessToken,
        accessTokenExpiresIn: result.accessTokenExpiresIn,
      };

      const refreshTokenResult: AuthRefreshToken = {
        refreshToken: result.refreshToken,
        refreshTokenExpiresIn: result.refreshTokenExpiresIn,
      };

      this.setRefreshCookie(res, refreshTokenResult);

      res.status(200).json(this.toResponse(schema.response, accessToken));
    };
  };

  public getRefreshTokenFromCookie = (schema: {
    response: z.ZodType<AuthRefreshToken>;
  }) => {
    return async (req: AuthenticatedRequest, res: Response): Promise<void> => {
      const auth = this.requireAuth(req);
      this.checkOrigin(req, res, true);
      const refreshToken = this.readRefreshCookie(req);

      if (!refreshToken)
        throw new AuthError('Unauthorized', 401, 'TOKEN_MISSING');

      await this.authService.validateRefreshTokenForSession(
        refreshToken.refreshToken,
        auth.accountId,
        auth.sessionId
      );

      res.set('Cache-Control', 'no-store');
      res.status(200).json(this.toResponse(schema.response, refreshToken));
    };
  };

  public me = (schema: { response: z.ZodType<AuthMe> }) => {
    return async (req: AuthenticatedRequest, res: Response): Promise<void> => {
      const auth = this.requireAuth(req);
      const data = await this.authService.me(auth.accountId);
      const roles = data.accountRoles
        .map((roleAccount) => roleAccount.role?.slug)
        .filter((role) => typeof role !== 'undefined');
      const result: AuthMe = {
        id: data.id,
        createdAt: data.createdAt.toString(),
        updatedAt: data.updatedAt?.toString(),
        disabled: data.disabled,
        isEmailVerified: data.isEmailVerified,
        user: data.user,
        email: data.email,
        roles,
      };

      res.status(200).json(this.toResponse(schema.response, result));
    };
  };

  public session = (schema: { response: z.ZodType<SessionInfo> }) => {
    return async (req: AuthenticatedRequest, res: Response): Promise<void> => {
      const auth = this.requireAuth(req);
      const data = await this.authService.getSession(
        auth.accountId,
        auth.sessionId
      );

      res.status(200).json(this.toResponse(schema.response, data));
    };
  };

  public sessions = (schema: { response: z.ZodType<SessionInfo[]> }) => {
    return async (req: AuthenticatedRequest, res: Response): Promise<void> => {
      const auth = this.requireAuth(req);
      const data = await this.authService.getActiveSessions(
        auth.accountId,
        auth.sessionId
      );

      res.status(200).json(this.toResponse(schema.response, data));
    };
  };

  public signout = (schema: { response: z.ZodType<AuthSuccess> }) => {
    return async (req: AuthenticatedRequest, res: Response): Promise<void> => {
      const auth = this.requireAuth(req);
      this.checkOrigin(req, res, false);
      await this.authService.signout(auth.sessionId, auth.accountId);
      this.clearRefreshCookie(res);

      res.status(200).json(this.toResponse(schema.response, { success: true }));
    };
  };

  public signoutAll = (schema: { response: z.ZodType<AuthSuccess> }) => {
    return async (req: AuthenticatedRequest, res: Response): Promise<void> => {
      const auth = this.requireAuth(req);
      this.checkOrigin(req, res, false);
      await this.authService.signoutAll(auth.accountId);
      this.clearRefreshCookie(res);

      res.status(200).json(this.toResponse(schema.response, { success: true }));
    };
  };

  public revokeSession = (schema: {
    response: z.ZodType<AuthMessageResponse>;
  }) => {
    return async (req: AuthenticatedRequest, res: Response): Promise<void> => {
      const auth = this.requireAuth(req);
      const targetSessionId = req.params['sessionId'];

      if (!targetSessionId) {
        throw new AuthError(
          'Parameter sessionId wajib diisi',
          400,
          'SESSION_NOT_FOUND'
        );
      }

      await this.authService.revokeSession(
        auth.accountId,
        targetSessionId as unknown as SessionEntity['id']
      );

      res.status(200).json(
        this.toResponse(schema.response, {
          success: true,
          message: 'Sesi berhasil dicabut',
        })
      );
    };
  };

  public changePassword = (schema: {
    input: z.ZodType<ChangePasswordInput>;
    response: z.ZodType<AuthMessageResponse>;
  }) => {
    return async (req: AuthenticatedRequest, res: Response): Promise<void> => {
      const auth = this.requireAuth(req);
      const parsed = schema.input.parse(req.body);

      await this.authService.changePassword({
        accountId: auth.accountId,
        currentSessionId: auth.sessionId,
        oldPassword: parsed.oldPassword,
        newPassword: parsed.newPassword,
        ...(parsed.revokeOtherSessions !== undefined
          ? { revokeOtherSessions: parsed.revokeOtherSessions }
          : {}),
      });

      res.status(200).json(
        this.toResponse(schema.response, {
          success: true,
          message: 'Password berhasil diperbarui',
        })
      );
    };
  };

  public changeEmail = (schema: {
    input: z.ZodType<ChangeEmailInput>;
    response: z.ZodType<AuthMessageResponse>;
  }) => {
    return async (req: AuthenticatedRequest, res: Response): Promise<void> => {
      const auth = this.requireAuth(req);
      const parsed = schema.input.parse(req.body);

      await this.authService.changeEmail({
        accountId: auth.accountId,
        newEmail: parsed.newEmail,
      });

      res.status(200).json(
        this.toResponse(schema.response, {
          success: true,
          message: 'Verification code requested',
        })
      );
    };
  };

  /** Verifies the new address before updating the account email. */
  public verifyChangedEmail = (schema: {
    input: z.ZodType<VerifyChangedEmailInput>;
    response: z.ZodType<AuthMessageResponse>;
  }) => {
    return async (req: AuthenticatedRequest, res: Response): Promise<void> => {
      const auth = this.requireAuth(req);
      const { newEmail, code } = schema.input.parse(req.body);

      await this.authService.verifyChangedEmail(auth.accountId, newEmail, code);

      res.status(200).json(
        this.toResponse(schema.response, {
          success: true,
          message: 'Email successfully changed',
        })
      );
    };
  };

  /** Accepts a password reset request without disclosing account existence. */
  public requestPasswordReset = (schema: {
    input: z.ZodType<RequestPasswordResetInput>;
    response: z.ZodType<AuthSuccess>;
  }) => {
    return async (req: Request, res: Response): Promise<void> => {
      const { email } = schema.input.parse(req.body);
      await this.authService.requestPasswordReset(email);
      res.status(202).json(this.toResponse(schema.response, { success: true }));
    };
  };

  /** Exchanges the emailed OTP for a reset proof. */
  public verifyPasswordReset = (schema: {
    input: z.ZodType<VerifyPasswordResetInput>;
    response: z.ZodType<PasswordResetTokenResponse>;
  }) => {
    return async (req: Request, res: Response): Promise<void> => {
      const { email, code } = schema.input.parse(req.body);
      const proof = await this.authService.verifyPasswordReset(email, code);

      res.status(200).json(this.toResponse(schema.response, proof));
    };
  };

  /** Applies the new password using a verified reset proof. */
  public completePasswordReset = (schema: {
    input: z.ZodType<CompletePasswordResetInput>;
    response: z.ZodType<AuthSuccess>;
  }) => {
    return async (req: Request, res: Response): Promise<void> => {
      const { email, token, newPassword } = schema.input.parse(req.body);
      await this.authService.completePasswordReset(email, token, newPassword);

      res.status(200).json(this.toResponse(schema.response, { success: true }));
    };
  };

  public verifyEmail = (schema: {
    input: z.ZodType<VerifyEmailInput>;
    response: z.ZodType<AuthSuccess>;
  }) => {
    return async (req: Request, res: Response): Promise<void> => {
      const { email, code } = schema.input.parse(req.body);
      await this.authService.verifyEmail(email, code);

      res.status(200).json(this.toResponse(schema.response, { success: true }));
    };
  };

  public resendEmailVerification = (schema: {
    input: z.ZodType<ResendEmailVerificationInput>;
    response: z.ZodType<AuthSuccess>;
  }) => {
    return async (req: Request, res: Response): Promise<void> => {
      const { email } = schema.input.parse(req.body);
      await this.authService.resendEmailVerification(email);

      res.status(202).json(this.toResponse(schema.response, { success: true }));
    };
  };

  private checkOrigin(req: Request, res: Response, required: boolean): void {
    const origin = req.get('origin');
    const securityOriginAllowed: unknown = res.locals.securityOriginAllowed;
    const allowed = securityOriginAllowed === true;
    if ((!origin && required) || (origin && !allowed))
      throw new ForbiddenError('Origin not allowed', 'ORIGIN_NOT_ALLOWED');
  }

  private readRefreshCookie(req: Request): AuthRefreshToken | undefined {
    const name = this.options.cookie.name;
    const hasCookie = (cookies: unknown): cookies is Record<string, unknown> =>
      cookies !== null &&
      typeof cookies === 'object' &&
      Object.hasOwn(cookies, name);
    const getCookie = (cookies: unknown) =>
      hasCookie(cookies) ? cookies[name] : undefined;
    const value = getCookie(req.cookies);

    if (value === undefined && getCookie(req.signedCookies) === undefined)
      return undefined;

    if (typeof value !== 'string')
      throw new AuthError('Invalid refresh cookie', 401, 'TOKEN_INVALID');

    try {
      const payload = jwt.verify(value, this.options.cookie.secret, {
        algorithms: ['HS256'],
      });

      if (typeof payload === 'string' || typeof payload.exp !== 'number')
        throw new Error('Missing cookie expiration');

      const parsed = authRefreshTokenSchema.safeParse(payload);

      if (parsed.success) return parsed.data;
    } catch {
      // Invalid cookie values are authentication failures.
    }

    throw new AuthError('Invalid refresh cookie', 401, 'TOKEN_INVALID');
  }

  private setRefreshCookie(res: Response, token: AuthRefreshToken): void {
    const value = jwt.sign(token, this.options.cookie.secret, {
      algorithm: 'HS256',
      expiresIn: this.options.cookie.expiresInSeconds,
    });

    res.cookie(this.options.cookie.name, value, {
      httpOnly: true,
      sameSite: 'none',
      secure: true,
      path: '/',
      maxAge: this.options.cookie.expiresInSeconds * 1000,
    });

    res.set('Cache-Control', 'no-store');
  }

  private clearRefreshCookie(res: Response): void {
    res.clearCookie(this.options.cookie.name, {
      httpOnly: true,
      sameSite: 'none',
      secure: true,
      path: '/',
    });
  }

  private extractMetadata(req: Request): ClientMetadata {
    return {
      ipAddress: req.ip ?? null,
      userAgent: req.headers['user-agent'] ?? null,
    };
  }
}
