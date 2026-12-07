import { z } from 'zod';
import { extendZodWithOpenApi } from '@asteasolutions/zod-to-openapi';
import { baseSchema } from '@complete-web-app-boilerplate/core';
import { commonSchema } from '@complete-web-app-boilerplate/core';

extendZodWithOpenApi(z);

const { name } = commonSchema;

export const userBaseSchema = baseSchema
  .extend({
    name,
  })
  .openapi('UserBase');

export type UserBaseSchema = z.infer<typeof userBaseSchema>;

export const createUserSchema = z.strictObject({
  name,
});
export const updateUserSchema = createUserSchema.partial();
export type CreateUser = z.infer<typeof createUserSchema>;
export type UpdateUser = z.infer<typeof updateUserSchema>;
