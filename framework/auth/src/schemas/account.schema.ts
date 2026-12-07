import { baseSchema } from '@complete-web-app-boilerplate/core';
import z from 'zod';

export const accountBaseSchema = baseSchema
  .extend({
    isEmailVerified: z.boolean(),
    email: z.email(),
    passwordHash: z.string(),
    userId: z.uuid(),
  })
  .openapi('SessionBase');

export type AccountBaseSchema = z.infer<typeof accountBaseSchema>;

export const authMeSchema = accountBaseSchema
  .omit({ passwordHash: true, userId: true })
  .extend({
    user: z.record(z.string(), z.string()),
    roles: z.array(z.string()).openapi({ description: 'User roles' }),
  })
  .openapi('AuthMe');

export type AuthMe = z.infer<typeof authMeSchema>;
