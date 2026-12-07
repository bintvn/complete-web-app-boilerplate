import { createHash, randomUUID } from 'node:crypto';
import type { NextFunction, Response } from 'express';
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
  AuthError,
  BadRequestError,
  ForbiddenError,
  InternalServerError,
  NotFoundError,
  TokenExpiredError,
} from '@complete-web-app-boilerplate/core';
import type {
  AccessTokenPayload,
  AuthenticatedRequest,
  BearerAuthLocals,
  RefreshTokenPayload,
  SessionAuthContext,
} from '@complete-web-app-boilerplate/core';
import type RoleService from './role.service.js';
import type {
  RoleEntity,
  RoleAccountEntity,
  SessionEntity,
} from './entities/index.js';
import type { MailService } from '@complete-web-app-boilerplate/mail';
import type {
  AuthTokensSchema,
  ChangeEmailInput,
  ChangePasswordInput,
  ClientMetadata,
  RegisterInput,
  SessionInfo,
  SignInInput,
} from './schemas/index.js';
import { hash, verify } from '@node-rs/argon2';
import { BaseService } from '@complete-web-app-boilerplate/core';
import type { AuthModuleOptions } from './index.js';
import type { AccountEntity } from './entities/index.js';
import type { VerificationEntity } from './entities/index.js';

const LOGIN_PURPOSE = 'login';
const EMAIL_VERIFICATION_PURPOSE = 'verify_email';
const EMAIL_CHANGE_PURPOSE = 'change_email';
const PASSWORD_RESET_PURPOSE = 'password_reset';
const PASSWORD_RESET_PROOF_PURPOSE = 'password_reset_proof';

type DefaultAuthServiceOptions = {
  codeTtlMinutes: number;
  maxFailedAttempts: number;
  sendCooldownMs: number;
  sendWindowMs: number;
  maxSendsPerWindow: number;
  jwt: {
    /**
     * @type {number}
     * @default 300
     */
    accessTokenExpiresInSeconds: number;
    /**
     * @type {number}
     * @default 604800
     */
    refreshTokenExpiresInSeconds: number;
    /**
     * @type {string}
     * @default http://localhost:3000
     */
    issuer: string;
    /**
     * @type {string}
     * @default http://localhost:3001
     */
    audience: string;
  };
};

export type AuthServiceOptions = Partial<
  Omit<DefaultAuthServiceOptions, 'jwt'>
> & {
  otpSecret: string;
  jwt: Partial<DefaultAuthServiceOptions['jwt']> & {
    accessTokenSecret: string;
    refreshTokenSecret: string;
  };
};

export interface AuthServiceDependencies {
  mailService?: MailService;
  roleService: RoleService;
  accountRepository: Repository<AccountEntity>;
  sessionRepository: Repository<SessionEntity>;
  verificationRepository: Repository<VerificationEntity>;
}

export type VerificationTarget = {
  accountId: AccountEntity['id'];
  purpose: string;
  destination: string;
};

export type AccountWithRoles = Omit<
  AccountEntity,
  'accountRoles | passwordHash'
> & {
  accountRoles: Array<
    Omit<RoleAccountEntity, 'role'> & {
      role: RoleEntity;
    }
  >;
};

export const defaultAuthServiceOptions: DefaultAuthServiceOptions = {
  codeTtlMinutes: 10,
  maxFailedAttempts: 5,
  sendCooldownMs: 60_000,
  sendWindowMs: 3_600_000,
  maxSendsPerWindow: 5,
  jwt: {
    accessTokenExpiresInSeconds: 300,
    refreshTokenExpiresInSeconds: 604800,
    issuer: 'http://localhost:3000',
    audience: 'http://localhost:3001',
  },
};

export class AuthService extends BaseService {
  public readonly name = 'auth';
  private readonly options: DefaultAuthServiceOptions & AuthServiceOptions;

  constructor(
    protected readonly dataSource: DataSource,
    options: AuthServiceOptions,
    private readonly dependencies: AuthServiceDependencies,
    private readonly user: AuthModuleOptions['user']
  ) {
    super(dataSource);

    const jwtOptions = { ...options.jwt };
    const missingSecrets = Object.entries({
      otpSecret: options.otpSecret,
      'jwt.accessTokenSecret': jwtOptions.accessTokenSecret,
      'jwt.refreshTokenSecret': jwtOptions.refreshTokenSecret,
    })
      .filter(([, secret]) => typeof secret !== 'string' || !secret.trim())
      .map(([name]) => name);

    if (missingSecrets.length) {
      throw new InternalServerError(
        `Required auth options are missing or empty: ${missingSecrets.join(', ')}`
      );
    }

    const defaults = defaultAuthServiceOptions;
    this.options = {
      otpSecret: options.otpSecret,
      codeTtlMinutes: options.codeTtlMinutes ?? defaults.codeTtlMinutes,
      maxFailedAttempts:
        options.maxFailedAttempts ?? defaults.maxFailedAttempts,
      sendCooldownMs: options.sendCooldownMs ?? defaults.sendCooldownMs,
      sendWindowMs: options.sendWindowMs ?? defaults.sendWindowMs,
      maxSendsPerWindow:
        options.maxSendsPerWindow ?? defaults.maxSendsPerWindow,
      jwt: {
        accessTokenSecret: jwtOptions.accessTokenSecret,
        refreshTokenSecret: jwtOptions.refreshTokenSecret,
        accessTokenExpiresInSeconds:
          jwtOptions.accessTokenExpiresInSeconds ??
          defaults.jwt.accessTokenExpiresInSeconds,
        refreshTokenExpiresInSeconds:
          jwtOptions.refreshTokenExpiresInSeconds ??
          defaults.jwt.refreshTokenExpiresInSeconds,
        issuer: jwtOptions.issuer ?? defaults.jwt.issuer,
        audience: jwtOptions.audience ?? defaults.jwt.audience,
      },
    };
  }

  public async register(
    input: RegisterInput,
    manager?: EntityManager
  ): Promise<void> {
    const normalizedEmail = this.normalizeEmail(input.email);

    await this.withTransaction(async (manager) => {
      const accountRepository = this.resolveRepository(
        this.dependencies.accountRepository,
        manager
      );
      const existingAccount = await accountRepository.findOne({
        select: {
          id: true,
        },
        where: {
          email: normalizedEmail,
        },
      });

      if (existingAccount)
        throw new AuthError('Email Exists', 409, 'EMAIL_ALREADY_EXISTS');

      const firstRecord = await accountRepository.findOne({
        where: {},
        select: { id: true },
      });

      const role = await this.dependencies.roleService.getOne(
        { where: { slug: firstRecord ? 'user' : 'admin' } },
        manager
      );

      if (!role) throw new NotFoundError('User Role not found');

      const user = await this.user.create({ name: input.name.trim() }, manager);

      const accountRecord = accountRepository.create({
        isEmailVerified: false,
        email: normalizedEmail,
        passwordHash: await this.password.hash(input.password),
        userId: user.id,
      });

      const account = await accountRepository.save(accountRecord);
      await this.dependencies.roleService.assign(role, account, manager);

      return account;
    }, manager);
  }

  /** Authenticates credentials and refuses to create a session for disabled accounts. */
  public async signin(input: SignInInput): Promise<{ challenge: string }> {
    const normalizedEmail = this.normalizeEmail(input.email);

    const delivery = await this.withTransaction(async (manager) => {
      const accountRepository = this.resolveRepository(
        this.dependencies.accountRepository,
        manager
      );
      const lockedAccount = await accountRepository.findOne({
        where: { email: normalizedEmail },
        lock: { mode: 'pessimistic_write' },
      });
      const account =
        lockedAccount &&
        (await accountRepository.findOne({
          where: {
            id: lockedAccount.id,
          },
        }));

      if (!account)
        throw new AuthError(
          'Wrong email or password',
          401,
          'INVALID_CREDENTIALS'
        );

      if (!account.passwordHash)
        throw new AuthError('Password not set', 401, 'INVALID_CREDENTIALS');

      const isPasswordValid = await this.password.verify(
        account.passwordHash,
        input.password
      );

      if (!isPasswordValid) {
        throw new AuthError(
          'Wrong email or password',
          401,
          'INVALID_CREDENTIALS'
        );
      }

      if (account.disabled) throw new ForbiddenError('account is disabled');

      if (!account.isEmailVerified)
        throw new AuthError('Email is not verified', 400, 'EMAIL_NOT_VERIFIED');

      const target = {
        accountId: account.id,
        purpose: LOGIN_PURPOSE,
        destination: account.email,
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
        email: account.email,
        ...issued,
        challenge: this.makeLoginChallenge(account, issued.code, nonce),
      };
    });
    await this.sendLoginCode(delivery);
    return { challenge: delivery.challenge };
  }

  private makeLoginChallenge(
    account: AccountEntity,
    code: string,
    nonce: string
  ): string {
    const target = {
      accountId: account.id,
      purpose: LOGIN_PURPOSE,
      destination: account.email,
    };
    return jwt.sign(
      {
        type: 'login_challenge',
        password: createHmac('sha256', this.options.otpSecret)
          .update(account.passwordHash)
          .digest('hex'),
        digest: this.verification.digest(target, code + nonce),
        nonce,
        email: account.email,
      },
      this.options.otpSecret,
      {
        subject: account.id,
        expiresIn: this.options.codeTtlMinutes * 60,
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
      const payload = jwt.verify(challenge, this.options.otpSecret, {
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

  private async lockedLoginAccount(challenge: string, manager: EntityManager) {
    const proof = this.parseLoginChallenge(challenge);
    const accountRepository = this.resolveRepository(
      this.dependencies.accountRepository,
      manager
    );
    const locked = await accountRepository.findOne({
      where: { id: proof.sub },
      lock: { mode: 'pessimistic_write' },
    });

    if (
      !locked ||
      locked.disabled ||
      !locked.isEmailVerified ||
      !locked.passwordHash ||
      createHmac('sha256', this.options.otpSecret)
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
      accountId: locked.id,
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
    if (!this.dependencies.mailService) return;
    if (
      !(await this.dependencies.mailService.sendVerificationMail({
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
    const delivery = await this.withTransaction(async (manager) => {
      const { locked, target } = await this.lockedLoginAccount(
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
    });

    await this.sendLoginCode(delivery);

    return { challenge: delivery.challenge };
  }

  public async verifyLogin(
    challenge: string,
    code: string,
    metadata: ClientMetadata
  ): Promise<AuthTokensSchema> {
    if (!this.dependencies.mailService)
      throw new BadRequestError(`Mail Module is not installed!`);

    const result = await this.withTransaction(async (manager) => {
      const { locked, target, nonce } = await this.lockedLoginAccount(
        challenge,
        manager
      );

      if (!(await this.verification.consume(target, code, manager, nonce)))
        return null;

      const account = await this.resolveRepository(
        this.dependencies.accountRepository,
        manager
      ).findOne({
        where: { id: locked.id },
      });

      if (!account)
        throw new AuthError(
          'Invalid login challenge',
          401,
          'LOGIN_CHALLENGE_INVALID'
        );

      const tokens = await this.createSessionAndTokens(
        {
          id: account.id,
          email: account.email,
          roleSlugs: this.extractRoles(account),
        },
        manager,
        metadata
      );
      return { tokens, email: account.email, loginTime: new Date() };
    });

    if (!result)
      throw new AuthError(
        'Invalid or expired login code',
        400,
        'LOGIN_CODE_INVALID'
      );

    try {
      await this.dependencies.mailService.sendLoginNotification({
        email: result.email,
        loginTime: result.loginTime,
        ...metadata,
      });
    } catch {
      console.warn('Login notification delivery failed');
    }

    return result.tokens;
  }

  public async refresh(
    refreshToken: string,
    metadata?: ClientMetadata
  ): Promise<AuthTokensSchema> {
    const payload = this.verifyRefreshToken(refreshToken);

    const result = await this.withTransaction(async (manager) => {
      const sessionRepository = this.resolveRepository(
        this.dependencies.sessionRepository,
        manager
      );
      const session = await sessionRepository.findOne({
        where: { id: payload.sid, account: { id: payload.sub } },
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

        await sessionRepository.save(session);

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
        await sessionRepository.save(session);

        return {
          error: new AuthError(
            'Refresh token telah kedaluwarsa',
            401,
            'TOKEN_EXPIRED'
          ),
        };
      }

      const account = await this.resolveRepository(
        this.dependencies.accountRepository,
        manager
      ).findOne({
        where: { id: payload.sub },
        relations: { accountRoles: { role: true } },
      });

      if (!account)
        return {
          error: new AuthError('Account not found', 401, 'USER_NOT_FOUND'),
        };

      if (account.disabled)
        return { error: new ForbiddenError('account is disabled') };

      const tokens = this.generateTokenPair(
        {
          id: account.id,
          email: account.email,
          roleSlugs: this.extractRoles(account),
        },
        session.id
      );
      const now = new Date();

      session.refreshTokenHash = this.hashToken(tokens.refreshToken);
      session.expiresAt = new Date(
        now.getTime() + this.options.jwt.refreshTokenExpiresInSeconds * 1000
      );
      session.lastUsedAt = now;

      if (metadata?.ipAddress !== undefined)
        session.ipAddress = metadata.ipAddress;

      if (metadata?.userAgent !== undefined)
        session.userAgent = metadata.userAgent;

      await sessionRepository.save(session);

      return { tokens };
    });

    if (result.error) throw result.error;

    return result.tokens;
  }

  public async validateRefreshTokenForSession(
    token: string,
    accountId: string,
    sessionId: string
  ): Promise<void> {
    const payload = this.verifyRefreshToken(token);

    if (payload.sub !== accountId || payload.sid !== sessionId)
      throw new AuthError('Invalid refresh token', 401, 'TOKEN_INVALID');

    const session = await this.resolveRepository(
      this.dependencies.sessionRepository
    ).findOne({
      where: { id: sessionId, account: { id: accountId } },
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
      const decoded = jwt.verify(
        accessToken,
        this.options.jwt.accessTokenSecret,
        {
          issuer: this.options.jwt.issuer,
          audience: this.options.jwt.audience,
        }
      );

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

  public async me(accountId: AccountEntity['id']): Promise<
    AccountWithRoles & {
      user: {
        [x: string]: string;
      };
    }
  > {
    const account = await this.resolveRepository(
      this.dependencies.accountRepository
    ).findOne({
      where: { id: accountId },
      relations: { accountRoles: { role: true } },
    });

    if (!account)
      throw new AuthError('Account not found', 401, 'USER_NOT_FOUND');

    const user = await this.user.getById(account.userId);

    if (!user)
      throw new NotFoundError(`User ID ${account.userId} is not found!`);

    return {
      ...(account as AccountWithRoles),
      user: {
        ...user,
      },
    };
  }

  public async getSession(
    accountId: AccountEntity['id'],
    sessionId: SessionEntity['id']
  ): Promise<SessionInfo> {
    const [account, session] = await Promise.all([
      this.resolveRepository(this.dependencies.accountRepository).findOne({
        where: { id: accountId },
        relations: { accountRoles: { role: true } },
      }),
      this.resolveRepository(this.dependencies.sessionRepository).findOne({
        where: { id: sessionId, account: { id: accountId } },
      }),
    ]);

    if (!account)
      throw new AuthError('Account not found', 401, 'USER_NOT_FOUND');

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
    accountId: AccountEntity['id'],
    currentSessionId?: SessionEntity['id']
  ): Promise<SessionInfo[]> {
    const sessions = await this.resolveRepository(
      this.dependencies.sessionRepository
    ).find({
      where: {
        account: {
          id: accountId,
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
    accountId?: AccountEntity['id']
  ): Promise<void> {
    const session = await this.resolveRepository(
      this.dependencies.sessionRepository
    ).findOne({
      where: {
        id: sessionId,
        account: { id: accountId },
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
      accountId !== undefined
        ? { id: sessionId, account: { id: accountId }, revokedAt: IsNull() }
        : { id: sessionId, revokedAt: IsNull() };

    await this.resolveRepository(this.dependencies.sessionRepository).update(
      whereClause,
      {
        revokedAt: new Date(),
      }
    );
  }

  public async signoutByRefreshToken(refreshToken: string): Promise<void> {
    const tokenHash = this.hashToken(refreshToken);

    await this.resolveRepository(this.dependencies.sessionRepository).update(
      { refreshTokenHash: tokenHash, revokedAt: IsNull() },
      { revokedAt: new Date() }
    );
  }

  public async revokeSession(
    accountId: AccountEntity['id'],
    targetSessionId: SessionEntity['id']
  ): Promise<void> {
    const result = await this.resolveRepository(
      this.dependencies.sessionRepository
    ).update(
      { id: targetSessionId, account: { id: accountId }, revokedAt: IsNull() },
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
    accountId: AccountEntity['id'],
    exceptSessionId?: SessionEntity['id']
  ): Promise<void> {
    const whereClause =
      exceptSessionId !== undefined
        ? {
            account: { id: accountId },
            id: Not(exceptSessionId),
            revokedAt: IsNull(),
          }
        : { account: { id: accountId }, revokedAt: IsNull() };

    await this.resolveRepository(this.dependencies.sessionRepository).update(
      whereClause,
      {
        revokedAt: new Date(),
      }
    );
  }

  public async changePassword(
    input: {
      accountId: AccountEntity['id'];
      currentSessionId: SessionEntity['id'];
    } & ChangePasswordInput
  ): Promise<void> {
    const notification = await this.withTransaction(async (manager) => {
      const accountRepository = this.resolveRepository(
        this.dependencies.accountRepository,
        manager
      );
      const sessionRepository = this.resolveRepository(
        this.dependencies.sessionRepository,
        manager
      );
      const account = await accountRepository.findOne({
        where: { id: input.accountId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!account)
        throw new AuthError('Account not found', 404, 'USER_NOT_FOUND');

      const session = await sessionRepository.findOne({
        where: { id: input.currentSessionId, account: { id: input.accountId } },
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

      if (account.passwordHash) {
        const isOldPasswordValid = await this.password.verify(
          account.passwordHash,
          input.oldPassword
        );

        if (!isOldPasswordValid)
          throw new AuthError(
            'Invalid old password',
            403,
            'INVALID_CREDENTIALS'
          );
      } else
        throw new AuthError('Invalid old password', 403, 'INVALID_CREDENTIALS');

      account.passwordHash = await this.password.hash(input.newPassword);
      await accountRepository.save(account);

      if (input.revokeOtherSessions !== false)
        await sessionRepository.update(
          {
            account: { id: input.accountId },
            id: Not(input.currentSessionId),
            revokedAt: IsNull(),
          },
          { revokedAt: new Date() }
        );
      return { email: account.email, changedAt: new Date() };
    });

    await this.notifyPasswordChanged(notification);
  }

  public async changeEmail(
    input: { accountId: AccountEntity['id'] } & ChangeEmailInput
  ): Promise<void> {
    if (!this.dependencies.mailService)
      throw new BadRequestError(`Mail Module is not installed!`);

    const email = this.normalizeEmail(input.newEmail);
    const delivery = await this.withTransaction(async (manager) => {
      const accountRepository = this.resolveRepository(
        this.dependencies.accountRepository
      );
      const account = await accountRepository.findOne({
        where: { id: input.accountId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!account)
        throw new AuthError('User not found', 404, 'USER_NOT_FOUND');
      if (await accountRepository.findOne({ where: { email } }))
        throw new AuthError(
          'Email already exists',
          409,
          'EMAIL_ALREADY_EXISTS'
        );
      const challenge = await this.verification.issue(
        {
          accountId: account.id,
          purpose: EMAIL_CHANGE_PURPOSE,
          destination: email,
        },
        manager
      );

      return challenge ? { email, ...challenge } : null;
    });

    if (!delivery)
      throw new AuthError(
        'Please wait before requesting another code',
        429,
        'EMAIL_SEND_LIMITED'
      );

    if (
      !(await this.dependencies.mailService.sendVerificationMail({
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

  public async verifyChangedEmail(
    accountId: AccountEntity['id'],
    newEmail: string,
    code: string
  ): Promise<void> {
    if (!this.dependencies.mailService)
      throw new BadRequestError(`Mail Module is not installed!`);

    const email = this.normalizeEmail(newEmail);
    const verified = await this.withTransaction(async (manager) => {
      const repository = this.resolveRepository(
        this.dependencies.accountRepository,
        manager
      );
      const account = await repository.findOne({
        where: { id: accountId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!account) return false;

      const consumed = await this.verification.consume(
        { accountId, purpose: EMAIL_CHANGE_PURPOSE, destination: email },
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

      const oldEmail = account.email;
      account.email = email;
      account.isEmailVerified = true;

      await repository.save(account);

      return { oldEmail, changedAt: new Date() };
    });

    if (!verified)
      throw new AuthError(
        'Invalid or expired email verification code',
        400,
        'EMAIL_VERIFICATION_INVALID'
      );

    await Promise.all(
      [verified.oldEmail, email].map(async (recipient) => {
        try {
          await this.dependencies.mailService?.sendEmailChangedNotification({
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

  public async requestPasswordReset(email: string): Promise<void> {
    if (!this.dependencies.mailService)
      throw new BadRequestError(`Mail Module is not installed!`);

    const delivery = await this.withTransaction(async (manager) => {
      const account = await this.findResetAccount(email, manager);

      if (!account) return null;

      const target = {
        accountId: account.id,
        purpose: PASSWORD_RESET_PURPOSE,
        destination: account.email,
      };
      const challenge = await this.verification.issue(target, manager);

      if (!challenge) return null;

      await this.verification.invalidate(
        { ...target, purpose: PASSWORD_RESET_PROOF_PURPOSE },
        manager
      );

      return { email: account.email, ...challenge };
    });

    if (delivery)
      await this.dependencies.mailService.sendVerificationMail({
        ...delivery,
        subject: 'Password reset code',
        title: 'Reset your password',
        message: 'Enter this code to reset your password.',
      });
  }

  public async verifyPasswordReset(
    email: string,
    code: string
  ): Promise<{ token: string; expiresAt: string }> {
    const token = await this.withTransaction(async (manager) => {
      const account = await this.findResetAccount(email, manager);

      if (!account) return null;

      const target = {
        accountId: account.id,
        purpose: PASSWORD_RESET_PURPOSE,
        destination: account.email,
      };

      if (!(await this.verification.consume(target, code, manager)))
        return null;

      return this.verification.issueProof(
        { ...target, purpose: PASSWORD_RESET_PROOF_PURPOSE },
        manager
      );
    });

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
    const completed = await this.withTransaction(async (manager) => {
      const account = await this.findResetAccount(email, manager);

      if (!account) return false;

      const target = {
        accountId: account.id,
        purpose: PASSWORD_RESET_PROOF_PURPOSE,
        destination: account.email,
      };

      if (!(await this.verification.consume(target, token, manager)))
        return false;

      const passwordHash = await this.password.hash(newPassword);

      await this.resolveRepository(
        this.dependencies.accountRepository,
        manager
      ).update(account.id, { passwordHash });

      await this.resolveRepository(
        this.dependencies.sessionRepository,
        manager
      ).update(
        { account: { id: account.id }, revokedAt: IsNull() },
        { revokedAt: new Date() }
      );

      return { email: account.email, changedAt: new Date() };
    });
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
      if (!this.dependencies.mailService) return;

      await this.dependencies.mailService.sendPasswordChangedNotification(
        notification
      );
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
      const session = await this.resolveRepository(
        this.dependencies.sessionRepository
      ).findOne({
        where: { id: auth.sid, account: { id: auth.sub } },
        relations: { account: { accountRoles: { role: true } } },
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

      if (session.account.disabled) {
        throw new ForbiddenError('account is disabled');
      }

      const accountRoles = (session.account.accountRoles ?? []).filter(
        (item) =>
          !item.disabled &&
          !item.deletedAt &&
          item.role &&
          !item.role.disabled &&
          !item.role.deletedAt
      );

      request.auth = {
        method: 'session',
        accountId: auth.sub,
        userId: session.account.userId,
        sessionId: auth.sid,
        roles: accountRoles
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
    const account = await this.withTransaction(async (manager) => {
      const account = await this.findPendingVerificationAccount(email, manager);

      if (!account) return false;

      const consumed = await this.verification.consume(
        this.emailVerificationTarget(account),
        code,
        manager
      );

      if (!consumed) return false;

      await this.resolveRepository(
        this.dependencies.accountRepository,
        manager
      ).update(account.id, {
        isEmailVerified: true,
      });

      return account;
    });

    if (!account) {
      throw new AuthError(
        'Invalid or expired email verification code',
        400,
        'EMAIL_VERIFICATION_INVALID'
      );
    }

    const user = await this.user.getById(account.userId);

    if (!user)
      throw new NotFoundError(`User ID ${account.userId} is not found!`);

    const userName = user[this.user.name] || '';

    await this.dependencies.mailService?.sendWelcomeMail({
      email: account.email,
      userName,
    });
  }

  public async resendEmailVerification(email: string): Promise<void> {
    const delivery = await this.withTransaction(async (manager) => {
      const account = await this.findPendingVerificationAccount(email, manager);
      if (!account) return null;

      const target = this.emailVerificationTarget(account);
      const challenge = await this.verification.issue(target, manager);

      return challenge
        ? {
            email: target.destination,
            ...challenge,
            subject: `Verification code: ${challenge.code}`,
          }
        : null;
    });

    if (delivery)
      await this.dependencies.mailService?.sendVerificationMail(delivery);
  }

  public verification = {
    issue: async (
      target: VerificationTarget,
      manager: EntityManager,
      salt = ''
    ) => {
      const repository = this.resolveRepository(
        this.dependencies.verificationRepository,
        manager
      );
      const previous = await this.verification.findChallenge(target, manager);
      const now = Date.now();
      const issuedAtHistory = (previous?.issuedAtHistory ?? []).filter(
        (issuedAt) => issuedAt > now - this.options.sendWindowMs
      );

      if (
        issuedAtHistory.length >= this.options.maxSendsPerWindow ||
        issuedAtHistory.some(
          (issuedAt) => issuedAt > now - this.options.sendCooldownMs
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
          account: { id: target.accountId },
          purpose: target.purpose,
        });
      challenge.destination = target.destination;
      challenge.codeDigest = codeDigest;
      challenge.expiresAt = new Date(
        now + this.options.codeTtlMinutes * 60_000
      );
      challenge.consumedAt = null;
      challenge.failedAttempts = 0;
      challenge.issuedAtHistory = [...issuedAtHistory, now];
      await repository.save(challenge);

      return {
        code,
        expiresInMinutes: this.options.codeTtlMinutes,
      };
    },
    findChallenge: (target: VerificationTarget, manager: EntityManager) => {
      return this.resolveRepository(
        this.dependencies.verificationRepository,
        manager
      ).findOneBy({
        account: { id: target.accountId },
        purpose: target.purpose,
      });
    },
    consume: async (
      target: VerificationTarget,
      code: string,
      manager: EntityManager,
      salt = ''
    ): Promise<boolean> => {
      const repository = this.resolveRepository(
        this.dependencies.verificationRepository,
        manager
      );
      const challenge = await this.verification.findChallenge(target, manager);
      const now = new Date();

      if (
        !challenge ||
        challenge.destination !== target.destination ||
        challenge.consumedAt !== null ||
        challenge.expiresAt <= now ||
        challenge.failedAttempts >= this.options.maxFailedAttempts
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
      const repository = this.resolveRepository(
        this.dependencies.verificationRepository,
        manager
      );
      const previous = await this.verification.findChallenge(target, manager);
      const proof = randomBytes(32).toString('hex');
      const challenge =
        previous ??
        repository.create({
          account: { id: target.accountId },
          purpose: target.purpose,
        });
      challenge.destination = target.destination;
      challenge.codeDigest = this.digest(target, proof);
      challenge.expiresAt = new Date(
        Date.now() + this.options.codeTtlMinutes * 60_000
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
        await this.resolveRepository(
          this.dependencies.verificationRepository
        ).save(challenge);
      }
    },
    digest: (target: VerificationTarget, code: string) => {
      return createHmac('sha256', this.options.otpSecret)
        .update(
          JSON.stringify([
            target.accountId,
            target.purpose,
            target.destination,
            code,
          ])
        )
        .digest('hex');
    },
  };

  private digest(target: VerificationTarget, code: string): string {
    return createHmac('sha256', this.options.otpSecret)
      .update(
        JSON.stringify([
          target.accountId,
          target.purpose,
          target.destination,
          code,
        ])
      )
      .digest('hex');
  }

  private findResetAccount(email: string, manager: EntityManager) {
    return this.resolveRepository(
      this.dependencies.accountRepository,
      manager
    ).findOne({
      where: {
        email: this.normalizeEmail(email),
        disabled: false,
        deletedAt: IsNull(),
      },
      lock: { mode: 'pessimistic_write' },
    });
  }

  private findPendingVerificationAccount(
    email: string,
    manager: EntityManager
  ) {
    return this.resolveRepository(
      this.dependencies.accountRepository,
      manager
    ).findOne({
      where: {
        email: this.normalizeEmail(email),
        isEmailVerified: false,
        disabled: false,
        deletedAt: IsNull(),
      },
      lock: { mode: 'pessimistic_write' },
    });
  }

  private emailVerificationTarget(account: AccountEntity) {
    return {
      accountId: account.id,
      purpose: EMAIL_VERIFICATION_PURPOSE,
      destination: this.normalizeEmail(account.email),
    };
  }

  private async createSessionAndTokens(
    account: {
      id: AccountEntity['id'];
      email: AccountEntity['email'];
      roleSlugs: string[];
    },
    manager: EntityManager,
    metadata?: ClientMetadata
  ): Promise<AuthTokensSchema> {
    const now = new Date();
    const expiresAt = new Date(
      now.getTime() + this.options.jwt.refreshTokenExpiresInSeconds * 1000
    );

    const accountData = await this.resolveRepository(
      this.dependencies.accountRepository,
      manager
    ).findOneBy({
      id: account.id,
    });

    if (!accountData)
      throw new AuthError('Account not found', 404, 'USER_NOT_FOUND');

    const sessions = this.resolveRepository(
      this.dependencies.sessionRepository,
      manager
    );
    const session = sessions.create({
      account: accountData,
      createdAt: now,
      refreshTokenHash: this.hashToken(randomUUID()),
      userAgent: metadata?.userAgent ?? null,
      ipAddress: metadata?.ipAddress ?? null,
      expiresAt,
      lastUsedAt: now,
      revokedAt: null,
    });

    const savedSession = await sessions.save(session);
    const tokens = this.generateTokenPair(account, savedSession.id);

    savedSession.refreshTokenHash = this.hashToken(tokens.refreshToken);
    await sessions.save(savedSession);

    return tokens;
  }

  private generateTokenPair(
    account: {
      id: AccountEntity['id'];
      email: AccountEntity['email'];
      roleSlugs: string[];
    },
    sessionId: SessionEntity['id']
  ): AuthTokensSchema {
    const subject = account.id;
    const sid = sessionId;

    const accessPayload: AccessTokenPayload = {
      sub: subject,
      sid,
      email: account.email,
      roles: account.roleSlugs,
      type: 'access',
    };

    const refreshPayload: RefreshTokenPayload = {
      sub: subject,
      sid,
      jti: randomUUID(),
      type: 'refresh',
    };

    const accessOptions: SignOptions = {
      expiresIn: this.options.jwt.accessTokenExpiresInSeconds,
      issuer: this.options.jwt.issuer,
      audience: this.options.jwt.audience,
    };

    const refreshOptions: SignOptions = {
      expiresIn: this.options.jwt.refreshTokenExpiresInSeconds,
      issuer: this.options.jwt.issuer,
      audience: this.options.jwt.audience,
    };

    const accessToken = jwt.sign(
      accessPayload,
      this.options.jwt.accessTokenSecret,
      accessOptions
    );
    const refreshToken = jwt.sign(
      refreshPayload,
      this.options.jwt.refreshTokenSecret,
      refreshOptions
    );

    return {
      accessToken,
      refreshToken,
      tokenType: 'Bearer',
      accessTokenExpiresIn: this.options.jwt.accessTokenExpiresInSeconds,
      refreshTokenExpiresIn: this.options.jwt.refreshTokenExpiresInSeconds,
    };
  }

  private verifyRefreshToken(refreshToken: string): RefreshTokenPayload {
    try {
      const decoded = jwt.verify(
        refreshToken,
        this.options.jwt.refreshTokenSecret,
        {
          issuer: this.options.jwt.issuer,
          audience: this.options.jwt.audience,
        }
      );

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

  private extractRoles(account: AccountEntity): RoleEntity['slug'][] {
    if (!account.accountRoles) return [];

    return account.accountRoles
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
      accountId: session.account.id,
      isCurrent:
        currentSessionId !== undefined && session.id === currentSessionId,
    };
  }
}
