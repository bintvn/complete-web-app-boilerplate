import { z } from 'zod';
import { extendZodWithOpenApi } from '@asteasolutions/zod-to-openapi';
import { baseSchema } from '../../base.schema.js';

extendZodWithOpenApi(z);

export const apiKeyPermissionInputSchema = z.strictObject({
  apiKeyModuleId: z.uuid(),
  canCreate: z.boolean(),
  canRead: z.boolean(),
  canUpdate: z.boolean(),
  canDelete: z.boolean(),
});

const expirySchema = z.iso.datetime().nullable();
const permissionsSchema = z
  .array(apiKeyPermissionInputSchema)
  .superRefine((items, context) => {
    const ids = new Set<string>();
    items.forEach((item, index) => {
      if (ids.has(item.apiKeyModuleId)) {
        context.addIssue({
          code: 'custom',
          path: [index, 'apiKeyModuleId'],
          message: 'Duplicate API key module',
        });
      }
      ids.add(item.apiKeyModuleId);
    });
  });

export const createApiKeySchema = z.strictObject({
  name: z.string().trim().min(1).max(100),
  expiresAt: expirySchema.optional(),
  permissions: permissionsSchema,
});

export const updateApiKeySchema = createApiKeySchema.partial();
export const registerApiKeyModuleSchema = z.strictObject({
  moduleId: z.uuid(),
});

export const apiKeyPermissionSchema = apiKeyPermissionInputSchema.extend({
  id: z.uuid(),
});
export const apiKeyMetadataSchema = baseSchema
  .extend({
    name: z.string(),
    keyId: z.string(),
    expiresAt: expirySchema,
    revokedAt: expirySchema,
    lastUsedAt: expirySchema,
    permissions: z.array(apiKeyPermissionSchema),
  })
  .openapi('ApiKeyMetadata');

export const createdApiKeySchema = apiKeyMetadataSchema
  .extend({ key: z.string() })
  .openapi('CreatedApiKey');

export const apiKeyModuleSchema = baseSchema
  .extend({
    moduleId: z.uuid(),
    name: z.string(),
    code: z.string(),
  })
  .openapi('ApiKeyModule');

export const availableApiKeyModuleSchema = apiKeyModuleSchema
  .extend({
    apiKeyModuleId: z.uuid(),
    canCreate: z.boolean(),
    canRead: z.boolean(),
    canUpdate: z.boolean(),
    canDelete: z.boolean(),
  })
  .openapi('AvailableApiKeyModule');

export type CreateApiKey = z.infer<typeof createApiKeySchema>;
export type UpdateApiKey = z.infer<typeof updateApiKeySchema>;
export type ApiKeyPermissionInput = z.infer<typeof apiKeyPermissionInputSchema>;
