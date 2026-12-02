import { extendZodWithOpenApi } from '@asteasolutions/zod-to-openapi';
import { userBaseSchema } from '../user/schema.js';
import z from 'zod';

extendZodWithOpenApi(z);

export const authMeSchema = userBaseSchema
  .extend({
    roles: z.array(z.string()).openapi({ description: 'User roles' }),
  })
  .openapi('AuthMe');
export type AuthMe = z.infer<typeof authMeSchema>;
