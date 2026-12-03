import { z } from 'zod';
import { baseSchema } from '../../base.schema.js';
import { extendZodWithOpenApi } from '@asteasolutions/zod-to-openapi';

extendZodWithOpenApi(z);

export const allowedOriginBaseSchema = baseSchema
  .extend({
    origin: z.string(),
    allowed: z.boolean(),
  })
  .openapi('AllowedOriginBase');
export type AllowedOriginBaseSchema = z.infer<typeof allowedOriginBaseSchema>;
export const allowedOriginSchema = allowedOriginBaseSchema
  .extend({})
  .openapi('AllowedOrigin');
export type AllowedOriginSchema = z.infer<typeof allowedOriginSchema>;
export const createAllowedOriginSchema = z.strictObject({
  origin: z.string().trim().min(1).max(255),
  allowed: z.boolean().optional(),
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
