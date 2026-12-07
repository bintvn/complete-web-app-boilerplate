import { z } from 'zod';
import { baseSchema } from '@complete-web-app-boilerplate/core';
import { extendZodWithOpenApi } from '@asteasolutions/zod-to-openapi';

extendZodWithOpenApi(z);

export const blockedIPBaseSchema = baseSchema
  .extend({
    ip: z.string(),
    type: z.enum(['ipv4', 'ipv6']),
    status: z.enum(['blocked', 'unblocked']),
    reason: z.string().nullable().optional(),
  })
  .openapi('BlockedIPBase');
export type BlockedIPBaseSchema = z.infer<typeof blockedIPBaseSchema>;
export const blockedIPSchema = blockedIPBaseSchema
  .extend({})
  .openapi('BlockedIP');
export type BlockedIPSchema = z.infer<typeof blockedIPSchema>;
export const createBlockedIPSchema = z.strictObject({
  ip: z.string().trim().min(1).max(255),
  type: z.enum(['ipv4', 'ipv6']),
  status: z.enum(['blocked', 'unblocked']),
  reason: z.string().nullable().optional(),
});
export const updateBlockedIPSchema = createBlockedIPSchema.partial();
export const lookupBlockedIPSchema = createBlockedIPSchema.pick({ ip: true });
export type CreateBlockedIPInput = z.infer<typeof createBlockedIPSchema>;
export type UpdateBlockedIPInput = z.infer<typeof updateBlockedIPSchema>;
