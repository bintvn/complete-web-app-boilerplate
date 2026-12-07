import { createHash, randomUUID } from 'node:crypto';
import { type NextFunction, type Response } from 'express';
import {
  createHmac,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { JwtPayload, SignOptions } from 'jsonwebtoken';
import {
  DataSource,
  IsNull,
  Not,
  Repository,
  type EntityManager,
} from 'typeorm';
import {
  AppError,
  AuthError,
  ForbiddenError,
  NotFoundError,
  TokenExpiredError,
} from '../../errors.js';
import type {
  AccessTokenPayload,
  AuthenticatedRequest,
  BearerAuthLocals,
  RefreshTokenPayload,
  SessionAuthContext,
} from '../../types/auth.types.js';
import { CoreBaseService } from '../../core-base.service.js';
import type UserService from '../user/user.service.js';
import type RoleService from '../role/role.service.js';
import type { RoleEntity, RoleUserEntity } from '../role/entities/index.js';
import type MailService from '../mail/mail.service.js';
import type { UserEntity } from '../user/entities/index.js';
import type { SessionEntity } from './entities/index.js';
import type { AppConfig } from '../../types/app.types.js';
import type {
  AuthTokensSchema,
  ChangeEmailInput,
  ChangePasswordInput,
  ClientMetadata,
  RegisterInput,
  SessionInfo,
  SignInInput,
} from '@complete-web-app-boilerplate/shared/core/modules/auth';
import type { VerificationEntity } from './entities/verification.entity.js';
import { hash, verify } from '@node-rs/argon2';

const LOGIN_PURPOSE = 'login';
const EMAIL_VERIFICATION_PURPOSE = 'verify_email';
const EMAIL_CHANGE_PURPOSE = 'change_email';
const PASSWORD_RESET_PURPOSE = 'password_reset';
const PASSWORD_RESET_PROOF_PURPOSE = 'password_reset_proof';

export interface AuthServiceDependencies {
  mailService: MailService;
  userService: UserService;
  roleService: RoleService;
  entities: {
    SessionEntity: typeof SessionEntity;
    VerificationEntity: typeof VerificationEntity;
  };
}

export type VerificationTarget = {
  userId: UserEntity['id'];
  purpose: string;
  destination: string;
};

export type VerificationServiceOptions = {
  otpSecret: string;
  codeTtlMinutes: number;
  maxFailedAttempts: number;
  sendCooldownMs: number;
  sendWindowMs: number;
  maxSendsPerWindow: number;
};

export type UserWithRoles = Omit<UserEntity, 'roleUsers'> & {
  roleUsers: Array<
    Omit<RoleUserEntity, 'role'> & {
      role: RoleEntity;
    }
  >;
};

export class AuthService extends CoreBaseService {
  public readonly name = 'auth';
  private readonly mailService: MailService;
  private readonly userService: UserService;
  private readonly roleService: RoleService;
  private readonly sessionRepository: Repository<SessionEntity>;
  private readonly verificationRepository: Repository<VerificationEntity>;
  private readonly otpSecret: string;

  constructor(
    protected readonly dataSource: DataSource,
    protected readonly dependencies: AuthServiceDependencies,
    protected readonly config: AppConfig['auth']
  ) {
    super();

    if (!this.config.verification.otpSecret)
      throw new AppError('OTP Secret is required', 500);

    this.otpSecret = this.config.verification.otpSecret;
    this.mailService = dependencies.mailService;
    this.sessionRepository = this.dataSource.getRepository(
      dependencies.entities.SessionEntity
    );
    this.userService = dependencies.userService;
    this.roleService = dependencies.roleService;
    this.verificationRepository = this.dataSource.getRepository(
      this.dependencies.entities.VerificationEntity
    );
    this.config = config;
  }

  public async register(input: RegisterInput): Promise<void> {
    const normalizedEmail = this.normalizeEmail(input.email);

    await this.userService.repository.manager.transaction(async (manager) => {
      const userRepository = manager.getRepository(
        this.userService.repository.target
      );
      const existingUser = await userRepository.findOne({
        select: {
          id: true,
        },
        where: {
          email: normalizedEmail,
        },
      });

      if (existingUser)
        throw new AuthError('Email Exists', 409, 'EMAIL_ALREADY_EXISTS');

      const firstRecord = await userRepository.findOne({
        where: {},
        select: { id: true },
      });

      const role = await this.roleService.getOne(
        { where: { slug: firstRecord ? 'user' : 'admin' } },
        manager
      );

      if (!role) throw new NotFoundError('User Role not found');

      return await this.userService.create(
        {
          isEmailVerified: false,
          name: input.name.trim(),
          email: normalizedEmail,
          passwordHash: await this.password.hash(input.password),
          roleIds: [role.id],
        },
        manager
      );
    });
  }

  /** Authenticates credentials and refuses to create a session for disabled accounts. */
  public async signin(input: SignInInput): Promise<{ challenge: string }> {
    const normalizedEmail = this.normalizeEmail(input.email);

    const delivery = await this.userService.repository.manager.transaction(
      async (manager) => {
        const repository = manager.getRepository(
          this.userService.repository.target
        );
        const lockedUser = await repository.findOne({
          where: { email: normalizedEmail },
          lock: { mode: 'pessimistic_write' },
        });
        const user =
          lockedUser &&
          (await repository.findOne({
            where: {
              id: lockedUser.id,
            },
            relations: {
              roleUsers: {
                role: true,
              },
            },
          }));

        if (!user)
          throw new AuthError(
            'Wrong email or password',
            401,
            'INVALID_CREDENTIALS'
          );

        if (!user.passwordHash)
          throw new AuthError('Password not set', 401, 'INVALID_CREDENTIALS');

        const isPasswordValid = await this.password.verify(
          user.passwordHash,
          input.password
        );

        if (!isPasswordValid) {
          throw new AuthError(
            'Wrong email or password',
            401,
            'INVALID_CREDENTIALS'
          );
        }

        if (user.disabled) throw new ForbiddenError('account is disabled');

        if (!user.isEmailVerified)
          throw new AuthError(
            'Email is not verified',
            400,
            'EMAIL_NOT_VERIFIED'
          );

        const target = {
          userId: user.id,
          purpose: LOGIN_PURPOSE,
          destination: user.email,
        };
        const nonce = randomBytes(16).toString('hex');
        const issued = await this.verification.issue(target, manager, nonce);
        if (!issued)
          throw new AuthError(
            'Please wait before requesting another code',
            429,
            'EMAIL_SEND_LIMITED'
          );
        return {
          email: user.email,
          ...issued,
          challenge: this.makeLoginChallenge(user, issued.code, nonce),
        };
      }
    );
    await this.sendLoginCode(delivery);
    return { challenge: delivery.challenge };
  }

  private makeLoginChallenge(
    user: UserEntity,
    code: string,
    nonce: string
  ): string {
    const target = {
      userId: user.id,
      purpose: LOGIN_PURPOSE,
      destination: user.email,
    };
    return jwt.sign(
      {
        type: 'login_challenge',
        password: createHmac('sha256', this.otpSecret)
          .update(user.passwordHash ?? '')
          .digest('hex'),
        digest: this.verification.digest(target, code + nonce),
        nonce,
        email: user.email,
      },
      this.otpSecret,
      {
        subject: user.id,
        expiresIn: this.config.verification.codeTtlMinutes * 60,
        algorithm: 'HS256',
      }
    );
  }

  private parseLoginChallenge(challenge: string): {
    sub: string;
    password: string;
    digest: string;
    email: string;
    nonce: string;
  } {
    try {
      const payload = jwt.verify(challenge, this.otpSecret, {
        algorithms: ['HS256'],
      });
      if (
        typeof payload === 'string' ||
        payload.type !== 'login_challenge' ||
        typeof payload.sub !== 'string' ||
        typeof payload.password !== 'string' ||
        typeof payload.digest !== 'string' ||
        typeof payload.email !== 'string' ||
        typeof payload.nonce !== 'string'
      )
        throw new Error();
      return {
        sub: payload.sub,
        password: payload.password,
        digest: payload.digest,
        email: payload.email,
        nonce: payload.nonce,
      };
    } catch {
      throw new AuthError(
        'Invalid or expired login challenge',
        401,
        'LOGIN_CHALLENGE_INVALID'
      );
    }
  }

  private async lockedLoginUser(challenge: string, manager: EntityManager) {
    const proof = this.parseLoginChallenge(challenge);
    const repository = manager.getRepository(
      this.userService.repository.target
    );
    const locked = await repository.findOne({
      where: { id: proof.sub },
      lock: { mode: 'pessimistic_write' },
    });
    if (
      !locked ||
      locked.disabled ||
      !locked.isEmailVerified ||
      !locked.passwordHash ||
      createHmac('sha256', this.otpSecret)
        .update(locked.passwordHash)
        .digest('hex') !== proof.password ||
      locked.email !== proof.email
    )
      throw new AuthError(
        'Invalid or expired login challenge',
        401,
        'LOGIN_CHALLENGE_INVALID'
      );
    const target = {
      userId: locked.id,
      purpose: LOGIN_PURPOSE,
      destination: locked.email,
    };
    const current = await this.verification.findChallenge(target, manager);
    if (
      !current ||
      current.codeDigest !== proof.digest ||
      current.consumedAt ||
      current.expiresAt <= new Date()
    )
      throw new AuthError(
        'Invalid or expired login challenge',
        401,
        'LOGIN_CHALLENGE_INVALID'
      );
    return { locked, target, nonce: proof.nonce };
  }

  private async sendLoginCode(delivery: {
    email: string;
    code: string;
    expiresInMinutes: number;
  }) {
    if (
      !(await this.mailService.sendVerificationMail({
        ...delivery,
        subject: `Your sign-in code: ${delivery.code}`,
        title: 'Confirm your sign-in',
        message: 'Enter this code to finish signing in.',
      }))
    )
      throw new AuthError(
        'Unable to send verification email',
        503,
        'EMAIL_DELIVERY_FAILED'
      );
  }

  public async resendLogin(challenge: string): Promise<{ challenge: string }> {
    const delivery = await this.userService.repository.manager.transaction(
      async (manager) => {
        const { locked, target } = await this.lockedLoginUser(
          challenge,
          manager
        );
        const nonce = randomBytes(16).toString('hex');
        const issued = await this.verification.issue(target, manager, nonce);
        if (!issued)
          throw new AuthError(
            'Please wait before requesting another code',
            429,
            'EMAIL_SEND_LIMITED'
          );
        return {
          email: locked.email,
          ...issued,
          challenge: this.makeLoginChallenge(locked, issued.code, nonce),
        };
      }
    );
    await this.sendLoginCode(delivery);
    return { challenge: delivery.challenge };
  }

  public async verifyLogin(
    challenge: string,
    code: string,
    metadata: ClientMetadata
  ): Promise<AuthTokensSchema> {
    const result = await this.userService.repository.manager.transaction(
      async (manager) => {
        const { locked, target, nonce } = await this.lockedLoginUser(
          challenge,
          manager
        );
        if (!(await this.verification.consume(target, code, manager, nonce)))
          return null;
        const user = await manager
          .getRepository(this.userService.repository.target)
          .findOne({
            where: { id: locked.id },
            relations: { roleUsers: { role: true } },
          });
        if (!user)
          throw new AuthError(
            'Invalid login challenge',
            401,
            'LOGIN_CHALLENGE_INVALID'
          );
        const tokens = await this.createSessionAndTokens(
          { id: user.id, email: user.email, roles: this.extractRoles(user) },
          manager,
          metadata
        );
        return { tokens, email: user.email, loginTime: new Date() };
      }
    );
    if (!result)
      throw new AuthError(
        'Invalid or expired login code',
        400,
        'LOGIN_CODE_INVALID'
      );
    try {
      await this.mailService.sendLoginNotification({
        email: result.email,
        loginTime: result.loginTime,
        ...metadata,
      });
    } catch {
      console.warn('Login notification delivery failed');
    }
    return result.tokens;
  }

  /** Rotates credentials for an active account and session. */
  public async refresh(
    refreshToken: string,
    metadata?: ClientMetadata
  ): Promise<AuthTokensSchema> {
    const payload = this.verifyRefreshToken(refreshToken);

    const result = await this.sessionRepository.manager.transaction(
      async (manager) => {
        const repository = manager.getRepository(
          this.dependencies.entities.SessionEntity
        );
        const session = await repository.findOne({
          where: { id: payload.sid, user: { id: payload.sub } },
          lock: { mode: 'pessimistic_write' },
        });
        if (!session)
          return {
            error: new AuthError('Session not found', 401, 'SESSION_NOT_FOUND'),
          };
        if (session.disabled || session.revokedAt !== null) {
          return {
            error: new AuthError(
              'Session has been ended or revoked',
              401,
              'SESSION_REVOKED'
            ),
          };
        }
        if (session.refreshTokenHash !== this.hashToken(refreshToken)) {
          session.revokedAt = new Date();
          await repository.save(session);
          return {
            error: new AuthError(
              'Token reuse detected. Please sign in again.',
              401,
              'TOKEN_REUSE_DETECTED'
            ),
          };
        }
        if (session.expiresAt.getTime() <= Date.now()) {
          session.revokedAt = new Date();
          await repository.save(session);
          return {
            error: new AuthError(
              'Refresh token telah kedaluwarsa',
              401,
              'TOKEN_EXPIRED'
            ),
          };
        }
        const user = await manager
          .getRepository(this.userService.repository.target)
          .findOne({
            where: { id: payload.sub },
            relations: { roleUsers: { role: true } },
          });
        if (!user)
          return {
            error: new AuthError('User not found', 401, 'USER_NOT_FOUND'),
          };
        if (user.disabled)
          return { error: new ForbiddenError('account is disabled') };

        const tokens = this.generateTokenPair(
          { id: user.id, email: user.email, roles: this.extractRoles(user) },
          session.id
        );
        const now = new Date();
        session.refreshTokenHash = this.hashToken(tokens.refreshToken);
        session.expiresAt = new Date(
          now.getTime() + this.config.refreshExpiresInSeconds * 1000
        );
        session.lastUsedAt = now;
        if (metadata?.ipAddress !== undefined)
          session.ipAddress = metadata.ipAddress;
        if (metadata?.userAgent !== undefined)
          session.userAgent = metadata.userAgent;
        await repository.save(session);
        return { tokens };
      }
    );
    if (result.error) throw result.error;
    return result.tokens;
  }

  public async validateRefreshTokenForSession(
    token: string,
    userId: string,
    sessionId: string
  ): Promise<void> {
    const payload = this.verifyRefreshToken(token);

    if (payload.sub !== userId || payload.sid !== sessionId)
      throw new AuthError('Invalid refresh token', 401, 'TOKEN_INVALID');

    const session = await this.sessionRepository.findOne({
      where: { id: sessionId, user: { id: userId } },
    });

    if (
      !session ||
      session.disabled ||
      session.revokedAt !== null ||
      session.expiresAt.getTime() <= Date.now() ||
      session.refreshTokenHash !== this.hashToken(token)
    )
      throw new AuthError('Invalid refresh token', 401, 'TOKEN_INVALID');
  }

  public verifyAccessToken(accessToken: string): AccessTokenPayload {
    try {
      const decoded = jwt.verify(accessToken, this.config.accessSecret, {
        issuer: this.config.issuer,
        audience: this.config.audience,
      });

      if (!this.isAccessTokenPayload(decoded))
        throw new AuthError('Invalid access token', 401, 'TOKEN_INVALID');

      return decoded;
    } catch (error: unknown) {
      if (error instanceof AuthError) {
        throw error;
      }

      if (error instanceof jwt.TokenExpiredError) {
        throw new TokenExpiredError('Access token expired', 'TOKEN_EXPIRED', {
          expiredAt: error.expiredAt,
        });
      }

      throw new AuthError('Invalid access token', 401, 'TOKEN_INVALID');
    }
  }

  public async me(userId: UserEntity['id']): Promise<UserWithRoles> {
    const user = await this.userService.repository.findOne({
      where: { id: userId },
      relations: { roleUsers: { role: true } },
    });

    if (!user) throw new AuthError('User not found', 401, 'USER_NOT_FOUND');

    return user as UserWithRoles;
  }

  public async getSession(
    userId: UserEntity['id'],
    sessionId: SessionEntity['id']
  ): Promise<SessionInfo> {
    const [user, session] = await Promise.all([
      this.userService.repository.findOne({
        where: { id: userId },
        relations: { roleUsers: { role: true } },
      }),
      this.sessionRepository.findOne({
        where: { id: sessionId, user: { id: userId } },
      }),
    ]);

    if (!user) throw new AuthError('User not found', 401, 'USER_NOT_FOUND');

    if (!session)
      throw new AuthError('Session not found', 401, 'SESSION_NOT_FOUND');

    if (
      session.disabled ||
      session.revokedAt !== null ||
      session.expiresAt.getTime() <= Date.now()
    ) {
      throw new AuthError(
        'Session has been ended or revoked',
        401,
        'SESSION_REVOKED'
      );
    }

    return this.toSessionInfo(session, session.id);
  }

  public async getActiveSessions(
    userId: UserEntity['id'],
    currentSessionId?: SessionEntity['id']
  ): Promise<SessionInfo[]> {
    const sessions = await this.sessionRepository.find({
      where: {
        user: {
          id: userId,
        },
        revokedAt: IsNull(),
        disabled: false,
      },
      order: {
        lastUsedAt: 'DESC',
        createdAt: 'DESC',
      },
    });

    if (
      currentSessionId &&
      !sessions.find((session) => session.id === currentSessionId)
    )
      throw new AuthError(
        'Session has been ended or revoked',
        401,
        'SESSION_REVOKED'
      );

    return sessions
      .filter((session) => session.expiresAt.getTime() > Date.now())
      .map((session) => this.toSessionInfo(session, currentSessionId));
  }

  public async signout(
    sessionId: SessionEntity['id'],
    userId?: UserEntity['id']
  ): Promise<void> {
    const session = await this.sessionRepository.findOne({
      where: {
        id: sessionId,
        user: { id: userId },
      },
    });

    if (!session)
      throw new AuthError('Session not found', 401, 'SESSION_NOT_FOUND');

    if (session.revokedAt)
      throw new AuthError(
        'Session has been ended or revoked',
        401,
        'SESSION_REVOKED'
      );

    const whereClause =
      userId !== undefined
        ? { id: sessionId, user: { id: userId }, revokedAt: IsNull() }
        : { id: sessionId, revokedAt: IsNull() };

    await this.sessionRepository.update(whereClause, {
      revokedAt: new Date(),
    });
  }

  public async signoutByRefreshToken(refreshToken: string): Promise<void> {
    const tokenHash = this.hashToken(refreshToken);

    await this.sessionRepository.update(
      { refreshTokenHash: tokenHash, revokedAt: IsNull() },
      { revokedAt: new Date() }
    );
  }

  public async revokeSession(
    userId: UserEntity['id'],
    targetSessionId: SessionEntity['id']
  ): Promise<void> {
    const result = await this.sessionRepository.update(
      { id: targetSessionId, user: { id: userId }, revokedAt: IsNull() },
      { revokedAt: new Date() }
    );

    if (!result.affected)
      throw new AuthError(
        'Sesi tidak ditemukan atau sudah dicabut',
        404,
        'SESSION_NOT_FOUND'
      );
  }

  public async signoutAll(
    userId: UserEntity['id'],
    exceptSessionId?: SessionEntity['id']
  ): Promise<void> {
    const whereClause =
      exceptSessionId !== undefined
        ? {
            user: { id: userId },
            id: Not(exceptSessionId),
            revokedAt: IsNull(),
          }
        : { user: { id: userId }, revokedAt: IsNull() };

    await this.sessionRepository.update(whereClause, {
      revokedAt: new Date(),
    });
  }

  /** Changes credentials and optionally revokes other sessions in one transaction. */
  public async changePassword(
    input: {
      userId: UserEntity['id'];
      currentSessionId: SessionEntity['id'];
    } & ChangePasswordInput
  ): Promise<void> {
    const notification = await this.userService.repository.manager.transaction(
      async (manager) => {
        const users = manager.getRepository(this.userService.repository.target);
        const sessions = manager.getRepository(this.sessionRepository.target);
        const user = await users.findOne({
          where: { id: input.userId },
          lock: { mode: 'pessimistic_write' },
        });

        if (!user) throw new AuthError('User not found', 404, 'USER_NOT_FOUND');

        const session = await sessions.findOne({
          where: { id: input.currentSessionId, user: { id: input.userId } },
          lock: { mode: 'pessimistic_write' },
        });
        if (
          !session ||
          session.disabled ||
          session.revokedAt ||
          session.expiresAt.getTime() <= Date.now()
        )
          throw new AuthError(
            'Session has been ended or revoked',
            401,
            'SESSION_REVOKED'
          );

        if (user.passwordHash) {
          const isOldPasswordValid = await this.password.verify(
            user.passwordHash,
            input.oldPassword
          );

          if (!isOldPasswordValid)
            throw new AuthError(
              'Invalid old password',
              403,
              'INVALID_CREDENTIALS'
            );
        } else
          throw new AuthError(
            'Invalid old password',
            403,
            'INVALID_CREDENTIALS'
          );

        user.passwordHash = await this.password.hash(input.newPassword);
        await users.save(user);

        if (input.revokeOtherSessions !== false)
          await sessions.update(
            {
              user: { id: input.userId },
              id: Not(input.currentSessionId),
              revokedAt: IsNull(),
            },
            { revokedAt: new Date() }
          );
        return { email: user.email, changedAt: new Date() };
      }
    );
    await this.notifyPasswordChanged(notification);
  }

  /** Requests verification of a new email while keeping the current email active. */
  public async changeEmail(
    input: { userId: UserEntity['id'] } & ChangeEmailInput
  ): Promise<void> {
    const email = this.normalizeEmail(input.newEmail);
    const delivery = await this.userService.repository.manager.transaction(
      async (manager) => {
        const repository = manager.getRepository(
          this.userService.repository.target
        );
        const user = await repository.findOne({
          where: { id: input.userId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!user) throw new AuthError('User not found', 404, 'USER_NOT_FOUND');
        if (await repository.findOne({ where: { email } }))
          throw new AuthError(
            'Email already exists',
            409,
            'EMAIL_ALREADY_EXISTS'
          );
        const challenge = await this.verification.issue(
          {
            userId: user.id,
            purpose: EMAIL_CHANGE_PURPOSE,
            destination: email,
          },
          manager
        );
        return challenge ? { email, ...challenge } : null;
      }
    );
    if (!delivery)
      throw new AuthError(
        'Please wait before requesting another code',
        429,
        'EMAIL_SEND_LIMITED'
      );
    if (
      !(await this.mailService.sendVerificationMail({
        ...delivery,
        subject: 'Confirm your new email',
        title: 'Verify your new email address',
        message: 'Enter this code to confirm your new email address.',
      }))
    )
      throw new AuthError(
        'Unable to send verification email',
        503,
        'EMAIL_DELIVERY_FAILED'
      );
  }

  /** Applies a pending email change only after its code is consumed. */
  public async verifyChangedEmail(
    userId: UserEntity['id'],
    newEmail: string,
    code: string
  ): Promise<void> {
    const email = this.normalizeEmail(newEmail);
    const verified = await this.userService.repository.manager.transaction(
      async (manager) => {
        const repository = manager.getRepository(
          this.userService.repository.target
        );
        const user = await repository.findOne({
          where: { id: userId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!user) return false;
        const consumed = await this.verification.consume(
          { userId, purpose: EMAIL_CHANGE_PURPOSE, destination: email },
          code,
          manager
        );
        if (!consumed) return false;
        if (await repository.findOne({ where: { email } }))
          throw new AuthError(
            'Email already exists',
            409,
            'EMAIL_ALREADY_EXISTS'
          );
        const oldEmail = user.email;
        user.email = email;
        user.isEmailVerified = true;
        await repository.save(user);
        return { oldEmail, changedAt: new Date() };
      }
    );
    if (!verified)
      throw new AuthError(
        'Invalid or expired email verification code',
        400,
        'EMAIL_VERIFICATION_INVALID'
      );
    await Promise.all(
      [verified.oldEmail, email].map(async (recipient) => {
        try {
          await this.mailService.sendEmailChangedNotification({
            email: recipient,
            oldEmail: verified.oldEmail,
            newEmail: email,
            changedAt: verified.changedAt,
          });
        } catch {
          console.warn('Email change notification delivery failed');
        }
      })
    );
  }

  /** Requests a reset code without revealing whether an account exists. */
  public async requestPasswordReset(email: string): Promise<void> {
    const delivery = await this.userService.repository.manager.transaction(
      async (manager) => {
        const user = await this.findResetUser(email, manager);

        if (!user) return null;

        const target = {
          userId: user.id,
          purpose: PASSWORD_RESET_PURPOSE,
          destination: user.email,
        };
        const challenge = await this.verification.issue(target, manager);

        if (!challenge) return null;

        await this.verification.invalidate(
          { ...target, purpose: PASSWORD_RESET_PROOF_PURPOSE },
          manager
        );

        return { email: user.email, ...challenge };
      }
    );
    if (delivery)
      await this.mailService.sendVerificationMail({
        ...delivery,
        subject: 'Password reset code',
        title: 'Reset your password',
        message: 'Enter this code to reset your password.',
      });
  }

  /** Exchanges a valid reset OTP for a short-lived single-use proof. */
  public async verifyPasswordReset(
    email: string,
    code: string
  ): Promise<{ token: string; expiresAt: string }> {
    const token = await this.userService.repository.manager.transaction(
      async (manager) => {
        const user = await this.findResetUser(email, manager);

        if (!user) return null;

        const target = {
          userId: user.id,
          purpose: PASSWORD_RESET_PURPOSE,
          destination: user.email,
        };

        if (!(await this.verification.consume(target, code, manager)))
          return null;

        return this.verification.issueProof(
          { ...target, purpose: PASSWORD_RESET_PROOF_PURPOSE },
          manager
        );
      }
    );
    if (!token)
      throw new AuthError(
        'Invalid or expired reset code',
        400,
        'EMAIL_VERIFICATION_INVALID'
      );
    return token;
  }

  /** Changes the password and revokes all sessions atomically after proof validation. */
  public async completePasswordReset(
    email: string,
    token: string,
    newPassword: string
  ): Promise<void> {
    const completed = await this.userService.repository.manager.transaction(
      async (manager) => {
        const user = await this.findResetUser(email, manager);

        if (!user) return false;

        const target = {
          userId: user.id,
          purpose: PASSWORD_RESET_PROOF_PURPOSE,
          destination: user.email,
        };

        if (!(await this.verification.consume(target, token, manager)))
          return false;

        const passwordHash = await this.password.hash(newPassword);
        await manager
          .getRepository(this.userService.repository.target)
          .update(user.id, { passwordHash });
        await manager
          .getRepository(this.sessionRepository.target)
          .update(
            { user: { id: user.id }, revokedAt: IsNull() },
            { revokedAt: new Date() }
          );

        return { email: user.email, changedAt: new Date() };
      }
    );
    if (!completed)
      throw new AuthError(
        'Invalid or expired reset token',
        400,
        'TOKEN_INVALID'
      );
    await this.notifyPasswordChanged(completed);
  }

  private async notifyPasswordChanged(notification: {
    email: string;
    changedAt: Date;
  }): Promise<void> {
    try {
      await this.mailService.sendPasswordChangedNotification(notification);
    } catch {
      console.warn('Password change notification delivery failed');
    }
  }

  public middleware = async (
    request: AuthenticatedRequest,
    respose: Response<unknown, BearerAuthLocals>,
    next: NextFunction
  ) => {
    const [authorization, duplicateAuthorization] =
      request.headersDistinct.authorization ?? [];
    const [scheme, token, extra] = authorization?.trim().split(/\s+/, 3) ?? [];

    if (scheme?.toLowerCase() !== 'bearer') {
      respose.locals.bearerCredentials = 'missing';
      next(
        new AuthError(
          'Authorization Bearer header is required',
          401,
          'TOKEN_MISSING'
        )
      );
      return;
    }

    if (
      !token ||
      extra ||
      token.includes(',') ||
      duplicateAuthorization !== undefined
    ) {
      respose.locals.bearerCredentials = 'malformed';
      next(
        new AuthError(
          token
            ? 'Authorization Bearer header is malformed'
            : 'Access token is empty',
          400,
          token ? 'TOKEN_INVALID' : 'TOKEN_MISSING'
        )
      );

      return;
    }

    respose.locals.bearerCredentials = 'provided';

    try {
      const auth = this.verifyAccessToken(token);
      const session = await this.sessionRepository.findOne({
        where: { id: auth.sid, user: { id: auth.sub } },
        relations: { user: { roleUsers: { role: true } } },
      });

      if (
        !session ||
        session.disabled ||
        session.revokedAt !== null ||
        session.expiresAt.getTime() <= Date.now()
      ) {
        throw new AuthError(
          'Session has been ended or revoked',
          401,
          'SESSION_REVOKED'
        );
      }

      if (session.user.disabled) {
        throw new ForbiddenError('account is disabled');
      }

      const roleUsers = (session.user.roleUsers ?? []).filter(
        (item) =>
          !item.disabled &&
          !item.deletedAt &&
          item.role &&
          !item.role.disabled &&
          !item.role.deletedAt
      );

      request.auth = {
        method: 'session',
        userId: auth.sub,
        sessionId: auth.sid,
        roles: roleUsers
          .map((item) => item.role?.slug)
          .filter((role): role is string => role !== undefined),
      };

      next();
    } catch (error: unknown) {
      next(error);
    }
  };

  public requireAuth(req: AuthenticatedRequest): SessionAuthContext {
    if (!req.auth || req.auth.method !== 'session')
      throw new AuthError('Unauthorized', 401, 'TOKEN_MISSING');

    return req.auth;
  }

  public async verifyEmail(email: string, code: string): Promise<void> {
    const user = await this.userService.repository.manager.transaction(
      async (manager) => {
        const user = await this.findPendingVerificationUser(email, manager);
        if (!user) return false;

        const consumed = await this.verification.consume(
          this.emailVerificationTarget(user),
          code,
          manager
        );
        if (!consumed) return false;

        await manager
          .getRepository(this.userService.repository.target)
          .update(user.id, {
            isEmailVerified: true,
          });

        return user;
      }
    );

    if (!user) {
      throw new AuthError(
        'Invalid or expired email verification code',
        400,
        'EMAIL_VERIFICATION_INVALID'
      );
    }

    await this.mailService.sendWelcomeMail({
      email: user.email,
      userName: user.name,
    });
  }

  public async resendEmailVerification(email: string): Promise<void> {
    const delivery = await this.userService.repository.manager.transaction(
      async (manager) => {
        const user = await this.findPendingVerificationUser(email, manager);
        if (!user) return null;

        const target = this.emailVerificationTarget(user);
        const challenge = await this.verification.issue(target, manager);
        return challenge
          ? {
              email: target.destination,
              ...challenge,
              subject: `Verification code: ${challenge.code}`,
            }
          : null;
      }
    );

    if (delivery) await this.mailService.sendVerificationMail(delivery);
  }

  public verification = {
    issue: async (
      target: VerificationTarget,
      manager: EntityManager,
      salt = ''
    ) => {
      const repository = manager.getRepository(
        this.verificationRepository.target
      );
      const previous = await this.verification.findChallenge(target, manager);
      const now = Date.now();
      const issuedAtHistory = (previous?.issuedAtHistory ?? []).filter(
        (issuedAt) => issuedAt > now - this.config.verification.sendWindowMs
      );

      if (
        issuedAtHistory.length >= this.config.verification.maxSendsPerWindow ||
        issuedAtHistory.some(
          (issuedAt) => issuedAt > now - this.config.verification.sendCooldownMs
        )
      ) {
        return null;
      }

      let code: string;
      let codeDigest: string;
      do {
        code = randomInt(0, 1_000_000).toString().padStart(6, '0');
        codeDigest = this.digest(target, code + salt);
      } while (codeDigest === previous?.codeDigest);

      const challenge =
        previous ??
        repository.create({
          user: { id: target.userId },
          purpose: target.purpose,
        });
      challenge.destination = target.destination;
      challenge.codeDigest = codeDigest;
      challenge.expiresAt = new Date(
        now + this.config.verification.codeTtlMinutes * 60_000
      );
      challenge.consumedAt = null;
      challenge.failedAttempts = 0;
      challenge.issuedAtHistory = [...issuedAtHistory, now];
      await repository.save(challenge);

      return {
        code,
        expiresInMinutes: this.config.verification.codeTtlMinutes,
      };
    },
    findChallenge: (target: VerificationTarget, manager: EntityManager) => {
      return manager
        .getRepository(this.verificationRepository.target)
        .findOneBy({ user: { id: target.userId }, purpose: target.purpose });
    },
    consume: async (
      target: VerificationTarget,
      code: string,
      manager: EntityManager,
      salt = ''
    ): Promise<boolean> => {
      const repository = manager.getRepository(
        this.verificationRepository.target
      );
      const challenge = await this.verification.findChallenge(target, manager);
      const now = new Date();

      if (
        !challenge ||
        challenge.destination !== target.destination ||
        challenge.consumedAt !== null ||
        challenge.expiresAt <= now ||
        challenge.failedAttempts >= this.config.verification.maxFailedAttempts
      ) {
        return false;
      }

      const matches = timingSafeEqual(
        Buffer.from(challenge.codeDigest, 'hex'),
        Buffer.from(this.digest(target, code + salt), 'hex')
      );

      if (matches) {
        challenge.consumedAt = now;
      } else {
        challenge.failedAttempts++;
      }

      await repository.save(challenge);

      return matches;
    },
    issueProof: async (
      target: VerificationTarget,
      manager: EntityManager
    ): Promise<{ token: string; expiresAt: string }> => {
      const repository = manager.getRepository(
        this.verificationRepository.target
      );
      const previous = await this.verification.findChallenge(target, manager);
      const proof = randomBytes(32).toString('hex');
      const challenge =
        previous ??
        repository.create({
          user: { id: target.userId },
          purpose: target.purpose,
        });
      challenge.destination = target.destination;
      challenge.codeDigest = this.digest(target, proof);
      challenge.expiresAt = new Date(
        Date.now() + this.config.verification.codeTtlMinutes * 60_000
      );
      challenge.consumedAt = null;
      challenge.failedAttempts = 0;
      challenge.issuedAtHistory = [];
      const saved = await repository.save(challenge);
      return { token: proof, expiresAt: saved.expiresAt.toISOString() };
    },
    invalidate: async (
      target: VerificationTarget,
      manager: EntityManager
    ): Promise<void> => {
      const challenge = await this.verification.findChallenge(target, manager);
      if (challenge && !challenge.consumedAt) {
        challenge.consumedAt = new Date();
        await manager
          .getRepository(this.verificationRepository.target)
          .save(challenge);
      }
    },
    digest: (target: VerificationTarget, code: string) => {
      return createHmac('sha256', this.otpSecret)
        .update(
          JSON.stringify([
            target.userId,
            target.purpose,
            target.destination,
            code,
          ])
        )
        .digest('hex');
    },
  };

  private digest(target: VerificationTarget, code: string): string {
    return createHmac('sha256', this.otpSecret)
      .update(
        JSON.stringify([
          target.userId,
          target.purpose,
          target.destination,
          code,
        ])
      )
      .digest('hex');
  }

  private findResetUser(email: string, manager: EntityManager) {
    return manager.getRepository(this.userService.repository.target).findOne({
      where: {
        email: this.normalizeEmail(email),
        disabled: false,
        deletedAt: IsNull(),
      },
      lock: { mode: 'pessimistic_write' },
    });
  }

  private findPendingVerificationUser(email: string, manager: EntityManager) {
    return manager.getRepository(this.userService.repository.target).findOne({
      where: {
        email: this.normalizeEmail(email),
        isEmailVerified: false,
        disabled: false,
        deletedAt: IsNull(),
      },
      lock: { mode: 'pessimistic_write' },
    });
  }

  private emailVerificationTarget(user: UserEntity) {
    return {
      userId: user.id,
      purpose: EMAIL_VERIFICATION_PURPOSE,
      destination: this.normalizeEmail(user.email),
    };
  }

  private async createSessionAndTokens(
    user: {
      id: UserEntity['id'];
      email: UserEntity['email'];
      roles: RoleEntity['slug'][];
    },
    manager: EntityManager,
    metadata?: ClientMetadata
  ): Promise<AuthTokensSchema> {
    const now = new Date();
    const expiresAt = new Date(
      now.getTime() + this.config.refreshExpiresInSeconds * 1000
    );

    const userData = await manager
      .getRepository(this.userService.repository.target)
      .findOneBy({
        id: user.id,
      });

    if (!userData) throw new AuthError('User not found', 404, 'USER_NOT_FOUND');

    const sessions = manager.getRepository(this.sessionRepository.target);
    const session = sessions.create({
      user: userData,
      createdAt: now,
      refreshTokenHash: this.hashToken(randomUUID()),
      userAgent: metadata?.userAgent ?? null,
      ipAddress: metadata?.ipAddress ?? null,
      expiresAt,
      lastUsedAt: now,
      revokedAt: null,
    });

    const savedSession = await sessions.save(session);
    const tokens = this.generateTokenPair(user, savedSession.id);

    savedSession.refreshTokenHash = this.hashToken(tokens.refreshToken);
    await sessions.save(savedSession);

    return tokens;
  }

  private generateTokenPair(
    user: {
      id: UserEntity['id'];
      email: UserEntity['email'];
      roles: RoleEntity['slug'][];
    },
    sessionId: SessionEntity['id']
  ): AuthTokensSchema {
    const subject = user.id;
    const sid = sessionId;

    const accessPayload: AccessTokenPayload = {
      sub: subject,
      sid,
      email: user.email,
      roles: user.roles,
      type: 'access',
    };

    const refreshPayload: RefreshTokenPayload = {
      sub: subject,
      sid,
      jti: randomUUID(),
      type: 'refresh',
    };

    const accessOptions: SignOptions = {
      expiresIn: this.config.accessExpiresInSeconds,
      issuer: this.config.issuer,
      audience: this.config.audience,
    };

    const refreshOptions: SignOptions = {
      expiresIn: this.config.refreshExpiresInSeconds,
      issuer: this.config.issuer,
      audience: this.config.audience,
    };

    const accessToken = jwt.sign(
      accessPayload,
      this.config.accessSecret,
      accessOptions
    );
    const refreshToken = jwt.sign(
      refreshPayload,
      this.config.refreshSecret,
      refreshOptions
    );

    return {
      accessToken,
      refreshToken,
      tokenType: 'Bearer',
      accessTokenExpiresIn: this.config.accessExpiresInSeconds,
      refreshTokenExpiresIn: this.config.refreshExpiresInSeconds,
    };
  }

  private verifyRefreshToken(refreshToken: string): RefreshTokenPayload {
    try {
      const decoded = jwt.verify(refreshToken, this.config.refreshSecret, {
        issuer: this.config.issuer,
        audience: this.config.audience,
      });

      if (!this.isRefreshTokenPayload(decoded)) {
        throw new AuthError(
          'Refresh token payload is not valid',
          401,
          'TOKEN_INVALID'
        );
      }

      return decoded;
    } catch (error: unknown) {
      if (error instanceof AuthError) {
        throw error;
      }

      if (error instanceof jwt.TokenExpiredError) {
        throw new AuthError(
          'Refresh token telah kedaluwarsa',
          401,
          'TOKEN_EXPIRED'
        );
      }

      throw new AuthError('Refresh token tidak valid', 401, 'TOKEN_INVALID');
    }
  }

  private isAccessTokenPayload(
    decoded: string | JwtPayload
  ): decoded is AccessTokenPayload {
    if (typeof decoded === 'string') {
      return false;
    }

    return (
      decoded['type'] === 'access' &&
      typeof decoded.sub === 'string' &&
      typeof decoded['sid'] === 'string' &&
      typeof decoded['email'] === 'string' &&
      Array.isArray(decoded['roles']) &&
      decoded['roles'].every((role): role is string => typeof role === 'string')
    );
  }

  private isRefreshTokenPayload(
    decoded: string | JwtPayload
  ): decoded is RefreshTokenPayload {
    if (typeof decoded === 'string') {
      return false;
    }

    return (
      decoded['type'] === 'refresh' &&
      typeof decoded.sub === 'string' &&
      typeof decoded['sid'] === 'string' &&
      typeof decoded.jti === 'string'
    );
  }

  private password = {
    hash: async (plainPassword: string) => {
      const passwordHash = await hash(plainPassword, {
        memoryCost: 19456,
        timeCost: 2,
        outputLen: 32,
        parallelism: 1,
      });

      return passwordHash;
    },
    verify: async (storedHash: string, plainPassword: string) => {
      try {
        return await verify(storedHash, plainPassword);
      } catch (error: unknown) {
        console.log(error);

        return false;
      }
    },
  };
  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  private extractRoles(user: UserEntity): RoleEntity['slug'][] {
    if (!user.roleUsers) return [];

    return user.roleUsers
      .map((item) => {
        return item.role?.slug;
      })
      .filter((role): role is string => role !== undefined);
  }

  private toSessionInfo(
    session: SessionEntity,
    currentSessionId?: SessionEntity['id']
  ): SessionInfo {
    return {
      id: session.id,
      createdAt: session.createdAt.toJSON(),
      disabled: session.disabled,
      revokedAt: session.revokedAt ? session.revokedAt.toJSON() : null,
      userAgent: session.userAgent,
      ipAddress: session.ipAddress,
      lastUsedAt: session.lastUsedAt ? session.lastUsedAt.toJSON() : null,
      expiresAt: session.expiresAt.toJSON(),
      isCurrent:
        currentSessionId !== undefined && session.id === currentSessionId,
    };
  }
}
