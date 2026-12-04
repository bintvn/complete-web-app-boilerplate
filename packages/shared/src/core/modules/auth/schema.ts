import { z } from 'zod';
import { userBaseSchema, UserBaseSchema } from '../user/schema.js';
import { baseSchema } from '../../base.schema.js';

const password = z.string().min(8).max(128);

export const registerSchema = z.object({
  name: z.string().min(2).max(255),
  email: z.email().max(255),
  password,
});

export const clientMetadataSchema = z.object({
  ipAddress: z.string().nullable().optional(),
  userAgent: z.string().nullable().optional(),
});
export type ClientMetadataSchema = z.infer<typeof clientMetadataSchema>;
export const signInSchema = z.object({
  email: z.email(),
  password,
});

export const loginChallengeSchema = z.object({ challenge: z.string() });
export const loginChallengeResponseSchema = loginChallengeSchema;
export const verifyLoginSchema = loginChallengeSchema.extend({
  code: z
    .string()
    .length(6)
    .regex(/^[0-9]+$/),
});
export type LoginChallenge = z.infer<typeof loginChallengeSchema>;
export type VerifyLoginInput = z.infer<typeof verifyLoginSchema>;

export const resendEmailVerificationSchema = z.object({
  email: z.string().trim().pipe(z.email().max(255)),
});

export const verifyEmailSchema = resendEmailVerificationSchema.extend({
  code: z
    .string()
    .length(6)
    .regex(/^[0-9]+$/),
});

export const requestPasswordResetSchema = resendEmailVerificationSchema;
export type RequestPasswordResetInput = z.infer<
  typeof requestPasswordResetSchema
>;
export const verifyPasswordResetSchema = z.object({
  email: z.email(),
  code: z
    .string()
    .length(6)
    .regex(/^[0-9]+$/),
});
export type VerifyPasswordResetInput = z.infer<
  typeof verifyPasswordResetSchema
>;
export const completePasswordResetSchema = resendEmailVerificationSchema.extend(
  {
    email: z.email(),
    token: z.string().min(1).max(128),
    newPassword: password,
  }
);
export type CompletePasswordResetInput = z.infer<
  typeof completePasswordResetSchema
>;
export const passwordResetTokenResponseSchema = z.object({
  token: z.string(),
  expiresAt: z.iso.datetime(),
});

export type PasswordResetTokenResponse = z.infer<
  typeof passwordResetTokenResponseSchema
>;

export const refreshSchema = z.object({
  refreshToken: z.string().nullable().optional(),
});

export const changePasswordSchema = z.object({
  oldPassword: password,
  newPassword: password,
  revokeOtherSessions: z.boolean().optional(),
});

export const changeEmailSchema = z.object({
  newEmail: z.email(),
});

export const verifyChangedEmailSchema = changeEmailSchema.extend({
  newEmail: z.email(),
  code: z
    .string()
    .length(6)
    .regex(/^[0-9]+$/),
});

export type VerifyChangedEmailInput = z.infer<typeof verifyChangedEmailSchema>;

export type RegisterInput = z.infer<typeof registerSchema>;
export type SignInInput = z.infer<typeof signInSchema>;
export type ResendEmailVerificationInput = z.infer<
  typeof resendEmailVerificationSchema
>;
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;
export type RefreshInput = z.infer<typeof refreshSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type ChangeEmailInput = z.infer<typeof changeEmailSchema>;
export type ClientMetadata = z.infer<typeof clientMetadataSchema>;

export const authSuccessSchema = z.object({ success: z.literal(true) });
export const authMessageResponseSchema = authSuccessSchema.extend({
  message: z.string(),
});
export type AuthSuccess = z.infer<typeof authSuccessSchema>;
export type AuthMessageResponse = z.infer<typeof authMessageResponseSchema>;
export const authTokensSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  tokenType: z.literal('Bearer'),
  accessTokenExpiresIn: z.number(),
  refreshTokenExpiresIn: z.number(),
});
export type AuthTokensSchema = z.infer<typeof authTokensSchema>;
export const authTokenResponseSchema = authSuccessSchema.extend({
  data: authTokensSchema,
});

export const sessionBaseSchema = baseSchema
  .extend({
    expiresAt: z.iso.datetime(),
    lastUsedAt: z.iso.datetime().nullable(),
    revokedAt: z.iso.datetime().nullable(),
    refreshTokenHash: z.string().max(64),
    userAgent: z.string().max(512).nullable(),
    ipAddress: z.string().max(45).nullable(),
  })
  .openapi('SessionBase');

export type SessionBaseSchema = z.infer<typeof sessionBaseSchema>;
export type SessionSchema = SessionBaseSchema & {
  user?: UserBaseSchema;
};

export const sessionSchema: z.ZodType<SessionSchema> = sessionBaseSchema
  .extend({
    get user() {
      return userBaseSchema.optional();
    },
  })
  .openapi('Session');

export const sessionInfoSchema = sessionBaseSchema
  .extend({
    isCurrent: z.boolean(),
  })
  .omit({
    refreshTokenHash: true,
  });

export type SessionInfo = z.infer<typeof sessionInfoSchema>;
export const authRefreshTokenSchema = z.object({
  refreshToken: z.string().min(1),
  refreshTokenExpiresIn: z.number(),
});
export type AuthRefreshToken = z.infer<typeof authRefreshTokenSchema>;
export const authAccessTokenSchema = z.object({
  accessToken: z.string().min(1),
  accessTokenExpiresIn: z.number(),
});
export type AuthAccessToken = z.infer<typeof authAccessTokenSchema>;
