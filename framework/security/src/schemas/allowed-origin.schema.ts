import { z } from 'zod';
import { baseSchema } from '@complete-web-app-boilerplate/core';
import { extendZodWithOpenApi } from '@asteasolutions/zod-to-openapi';

extendZodWithOpenApi(z);

export const allowedOriginBaseSchema = baseSchema
  .extend({
    allowed: z.boolean(),
    origin: z.string(),
  })
  .openapi('AllowedOriginBase');
export type AllowedOriginBaseSchema = z.infer<typeof allowedOriginBaseSchema>;
export const allowedOriginSchema = allowedOriginBaseSchema
  .extend({})
  .openapi('AllowedOrigin');
export type AllowedOriginSchema = z.infer<typeof allowedOriginSchema>;
export const createAllowedOriginSchema = z.strictObject({
  allowed: z.boolean().optional(),
  origin: z.string().trim().min(1).max(255),
});
export const updateAllowedOriginSchema = createAllowedOriginSchema.partial();
export const lookupAllowedOriginSchema = createAllowedOriginSchema.pick({
  origin: true,
});
export type CreateAllowedOriginInput = z.infer<
  typeof createAllowedOriginSchema
>;
export type UpdateAllowedOriginInput = z.infer<
  typeof updateAllowedOriginSchema
>;
