import type { Request, Response } from 'express';
import type { AuthService } from './auth.service.js';
import {
  requireAuth,
  type AuthenticatedRequest,
} from '../../middlewares/auth.middleware.js';
import type { SessionEntity } from '../session/entities/session.entity.js';
import { AuthError } from '../../errors.js';
import { toResponse } from '../../response-serializer.js';
import {
  authMeResponseSchema,
  authMessageResponseSchema,
  authSessionResponseSchema,
  authSessionsResponseSchema,
  authSuccessSchema,
  authTokenResponseSchema,
  changePasswordSchema,
  changeEmailSchema,
  refreshSchema,
  registerSchema,
  resendEmailVerificationSchema,
  signInSchema,
  verifyEmailSchema,
  verifyChangedEmailSchema,
  requestPasswordResetSchema,
  verifyPasswordResetSchema,
  completePasswordResetSchema,
  passwordResetTokenResponseSchema,
  type ClientMetadata,
} from '@complete-web-app-boilerplate/shared/core/modules/auth';
import { serializeUser } from '../user/user.serializer.js';

export class AuthController {
  private readonly authService: AuthService;

  /** Connects the controller to its authentication service. */
  constructor(authService: AuthService) {
    this.authService = authService;
  }

  public signUp = async (req: Request, res: Response): Promise<void> => {
    const parsed = registerSchema.parse(req.body);
    await this.authService.register(parsed);

    res.status(201).json(toResponse(authSuccessSchema, { success: true }));
  };

  public signin = async (req: Request, res: Response): Promise<void> => {
    const parsed = signInSchema.parse(req.body);
    const result = await this.authService.signin({
      ...parsed,
      metadata: this.extractMetadata(req),
    });

    const response = toResponse(authTokenResponseSchema, {
      success: true,
      data: result,
    });
    res.status(200).json(response);
  };

  /** Rotates the refresh token supplied in the JSON request body. */
  public refresh = async (req: Request, res: Response): Promise<void> => {
    const { refreshToken } = refreshSchema.parse(req.body);

    const result = await this.authService.refresh(
      refreshToken,
      this.extractMetadata(req)
    );

    const response = toResponse(authTokenResponseSchema, {
      success: true,
      data: result,
    });
    res.status(200).json(response);
  };

  public me = async (
    req: AuthenticatedRequest,
    res: Response
  ): Promise<void> => {
    const auth = requireAuth(req);
    const data = await this.authService.me(auth.sub);

    res.status(200).json(
      toResponse(authMeResponseSchema, {
        success: true,
        data: serializeUser(data),
      })
    );
  };

  public session = async (
    req: AuthenticatedRequest,
    res: Response
  ): Promise<void> => {
    const auth = requireAuth(req);
    const data = await this.authService.getSession(auth.sub, auth.sid);

    res.status(200).json(
      toResponse(authSessionResponseSchema, {
        success: true,
        data,
      })
    );
  };

  public sessions = async (
    req: AuthenticatedRequest,
    res: Response
  ): Promise<void> => {
    const auth = requireAuth(req);
    const data = await this.authService.getActiveSessions(auth.sub, auth.sid);

    res.status(200).json(
      toResponse(authSessionsResponseSchema, {
        success: true,
        data,
      })
    );
  };

  public signout = async (
    req: AuthenticatedRequest,
    res: Response
  ): Promise<void> => {
    const auth = requireAuth(req);
    await this.authService.signout(auth.sid, auth.sub);

    res.status(200).json(toResponse(authSuccessSchema, { success: true }));
  };

  public signoutAll = async (
    req: AuthenticatedRequest,
    res: Response
  ): Promise<void> => {
    const auth = requireAuth(req);
    await this.authService.signoutAll(auth.sub);

    res.status(200).json(toResponse(authSuccessSchema, { success: true }));
  };

  public revokeSession = async (
    req: AuthenticatedRequest,
    res: Response
  ): Promise<void> => {
    const auth = requireAuth(req);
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
      toResponse(authMessageResponseSchema, {
        success: true,
        message: 'Sesi berhasil dicabut',
      })
    );
  };

  public changePassword = async (
    req: AuthenticatedRequest,
    res: Response
  ): Promise<void> => {
    const auth = requireAuth(req);
    const parsed = changePasswordSchema.parse(req.body);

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
      toResponse(authMessageResponseSchema, {
        success: true,
        message: 'Password berhasil diperbarui',
      })
    );
  };

  public changeEmail = async (
    req: AuthenticatedRequest,
    res: Response
  ): Promise<void> => {
    const auth = requireAuth(req);
    const parsed = changeEmailSchema.parse(req.body);

    await this.authService.changeEmail({
      userId: auth.sub,
      newEmail: parsed.newEmail,
    });

    res.status(200).json(
      toResponse(authMessageResponseSchema, {
        success: true,
        message: 'Verification code requested',
      })
    );
  };

  /** Verifies the new address before updating the account email. */
  public verifyChangedEmail = async (
    req: AuthenticatedRequest,
    res: Response
  ): Promise<void> => {
    const auth = requireAuth(req);
    const { newEmail, code } = verifyChangedEmailSchema.parse(req.body);
    await this.authService.verifyChangedEmail(auth.sub, newEmail, code);
    res.status(200).json(
      toResponse(authMessageResponseSchema, {
        success: true,
        message: 'Email successfully changed',
      })
    );
  };

  /** Accepts a password reset request without disclosing account existence. */
  public requestPasswordReset = async (
    req: Request,
    res: Response
  ): Promise<void> => {
    const { email } = requestPasswordResetSchema.parse(req.body);
    await this.authService.requestPasswordReset(email);
    res.status(202).json(toResponse(authSuccessSchema, { success: true }));
  };

  /** Exchanges the emailed OTP for a reset proof. */
  public verifyPasswordReset = async (
    req: Request,
    res: Response
  ): Promise<void> => {
    const { email, code } = verifyPasswordResetSchema.parse(req.body);
    const token = await this.authService.verifyPasswordReset(email, code);
    res.status(200).json(
      toResponse(passwordResetTokenResponseSchema, {
        success: true,
        data: { token },
      })
    );
  };

  /** Applies the new password using a verified reset proof. */
  public completePasswordReset = async (
    req: Request,
    res: Response
  ): Promise<void> => {
    const { email, token, newPassword } = completePasswordResetSchema.parse(
      req.body
    );
    await this.authService.completePasswordReset(email, token, newPassword);
    res.status(200).json(toResponse(authSuccessSchema, { success: true }));
  };

  public verifyEmail = async (req: Request, res: Response): Promise<void> => {
    const { email, code } = verifyEmailSchema.parse(req.body);
    await this.authService.verifyEmail(email, code);

    res.status(200).json(toResponse(authSuccessSchema, { success: true }));
  };

  public resendEmailVerification = async (
    req: Request,
    res: Response
  ): Promise<void> => {
    const { email } = resendEmailVerificationSchema.parse(req.body);
    await this.authService.resendEmailVerification(email);

    res.status(202).json(toResponse(authSuccessSchema, { success: true }));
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
