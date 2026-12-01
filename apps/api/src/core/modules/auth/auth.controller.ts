import type { Request, Response } from 'express';
import type { AuthService } from './auth.service.js';
import type { SessionEntity } from './entities/session.entity.js';
import { AuthError } from '../../errors.js';
import { toResponse } from '../../response-serializer.js';
import {
  type ClientMetadata,
  type SignInInput,
  type RefreshInput,
  type RegisterInput,
  type AuthSuccess,
  type AuthTokensSchema,
  type AuthSession,
  type SessionBaseSchema,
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
} from '@complete-web-app-boilerplate/shared/core/modules/auth';
import BaseController from '../../base.controller.js';
import type z from 'zod';
import type { UserBaseSchema } from '@complete-web-app-boilerplate/shared/core/modules/user';
import type { AuthenticatedRequest } from '../../types/auth.types.js';

export class AuthController extends BaseController {
  private readonly authService: AuthService;

  /** Connects the controller to its authentication service. */
  constructor(authService: AuthService) {
    super(authService);

    this.authService = authService;
  }

  public signUp = (schema: {
    input: z.ZodType<RegisterInput>;
    response: z.ZodType<AuthSuccess>;
  }) => {
    return async (req: Request, res: Response): Promise<void> => {
      const parsed = schema.input.parse(req.body);
      await this.authService.register(parsed);

      res.status(201).json(toResponse(schema.response, { success: true }));
    };
  };

  public signin = (schema: {
    input: z.ZodType<SignInInput>;
    response: z.ZodType<AuthTokensSchema>;
  }) => {
    return async (req: Request, res: Response): Promise<void> => {
      const parsed = schema.input.parse(req.body);
      const result = await this.authService.signin(
        {
          ...parsed,
        },
        this.extractMetadata(req)
      );

      res.status(200).json(toResponse(schema.response, result));
    };
  };

  /** Rotates the refresh token supplied in the JSON request body. */
  public refresh = (schema: {
    input: z.ZodType<RefreshInput>;
    response: z.ZodType<AuthTokensSchema>;
  }) => {
    return async (req: Request, res: Response): Promise<void> => {
      const { refreshToken } = schema.input.parse(req.body);

      const result = await this.authService.refresh(
        refreshToken,
        this.extractMetadata(req)
      );

      res.status(200).json(toResponse(schema.response, result));
    };
  };

  public me = (schema: { response: z.ZodType<UserBaseSchema> }) => {
    return async (req: AuthenticatedRequest, res: Response): Promise<void> => {
      const auth = this.requireAuth(req);
      const data = await this.authService.me(auth.sub);

      res.status(200).json(toResponse(schema.response, data));
    };
  };

  public session = (schema: { response: z.ZodType<AuthSession> }) => {
    return async (req: AuthenticatedRequest, res: Response): Promise<void> => {
      const auth = this.requireAuth(req);
      const data = await this.authService.getSession(auth.sub, auth.sid);

      res.status(200).json(
        toResponse(schema.response, {
          success: true,
          data,
        })
      );
    };
  };

  public sessions = (schema: { response: z.ZodType<SessionBaseSchema[]> }) => {
    return async (req: AuthenticatedRequest, res: Response): Promise<void> => {
      const auth = this.requireAuth(req);
      const data = await this.authService.getActiveSessions(auth.sub, auth.sid);

      res.status(200).json(
        toResponse(schema.response, {
          success: true,
          data,
        })
      );
    };
  };

  public signout = (schema: { response: z.ZodType<AuthSuccess> }) => {
    return async (req: AuthenticatedRequest, res: Response): Promise<void> => {
      const auth = this.requireAuth(req);
      await this.authService.signout(auth.sid, auth.sub);

      res.status(200).json(toResponse(schema.response, { success: true }));
    };
  };

  public signoutAll = (schema: { response: z.ZodType<AuthSuccess> }) => {
    return async (req: AuthenticatedRequest, res: Response): Promise<void> => {
      const auth = this.requireAuth(req);
      await this.authService.signoutAll(auth.sub);

      res.status(200).json(toResponse(schema.response, { success: true }));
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
        auth.sub,
        targetSessionId as unknown as SessionEntity['id']
      );

      res.status(200).json(
        toResponse(schema.response, {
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
        userId: auth.sub,
        currentSessionId: auth.sid,
        oldPassword: parsed.oldPassword,
        newPassword: parsed.newPassword,
        ...(parsed.revokeOtherSessions !== undefined
          ? { revokeOtherSessions: parsed.revokeOtherSessions }
          : {}),
      });

      res.status(200).json(
        toResponse(schema.response, {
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
        userId: auth.sub,
        newEmail: parsed.newEmail,
      });

      res.status(200).json(
        toResponse(schema.response, {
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

      await this.authService.verifyChangedEmail(auth.sub, newEmail, code);

      res.status(200).json(
        toResponse(schema.response, {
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
      res.status(202).json(toResponse(schema.response, { success: true }));
    };
  };

  /** Exchanges the emailed OTP for a reset proof. */
  public verifyPasswordReset = (schema: {
    input: z.ZodType<VerifyPasswordResetInput>;
    response: z.ZodType<PasswordResetTokenResponse>;
  }) => {
    return async (req: Request, res: Response): Promise<void> => {
      const { email, code } = schema.input.parse(req.body);
      const token = await this.authService.verifyPasswordReset(email, code);

      res.status(200).json(
        toResponse(schema.response, {
          token,
        })
      );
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

      res.status(200).json(toResponse(schema.response, { success: true }));
    };
  };

  public verifyEmail = (schema: {
    input: z.ZodType<VerifyEmailInput>;
    response: z.ZodType<AuthSuccess>;
  }) => {
    return async (req: Request, res: Response): Promise<void> => {
      const { email, code } = schema.input.parse(req.body);
      await this.authService.verifyEmail(email, code);

      res.status(200).json(toResponse(schema.response, { success: true }));
    };
  };

  public resendEmailVerification = (schema: {
    input: z.ZodType<ResendEmailVerificationInput>;
    response: z.ZodType<AuthSuccess>;
  }) => {
    return async (req: Request, res: Response): Promise<void> => {
      const { email } = schema.input.parse(req.body);
      await this.authService.resendEmailVerification(email);

      res.status(202).json(toResponse(schema.response, { success: true }));
    };
  };

  private extractMetadata(req: Request): ClientMetadata {
    const forwardedFor = req.headers['x-forwarded-for'];
    const rawIp = Array.isArray(forwardedFor)
      ? forwardedFor[0]
      : forwardedFor?.split(',')[0]?.trim();

    return {
      ipAddress: rawIp ?? req.ip ?? null,
      userAgent: req.headers['user-agent'] ?? null,
    };
  }
}
