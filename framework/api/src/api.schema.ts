import { z } from 'zod';
import { extendZodWithOpenApi } from '@asteasolutions/zod-to-openapi';
import { baseSchema } from '@complete-web-app-boilerplate/core';

extendZodWithOpenApi(z);

export const apiKeyPermissionInputSchema = z.strictObject({
  apiModuleId: z.uuid(),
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
      if (ids.has(item.apiModuleId)) {
        context.addIssue({
          code: 'custom',
          path: [index, 'apiModuleId'],
          message: 'Duplicate API key module',
        });
      }
      ids.add(item.apiModuleId);
    });
  });

export const createApiKeySchema = z.strictObject({
  name: z.string().trim().min(1).max(100),
  expiresAt: expirySchema.optional(),
  permissions: permissionsSchema,
});

export const updateApiKeySchema = createApiKeySchema.partial();
export const registerAPIModuleSchema = z.strictObject({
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

export const apiModuleSchema = baseSchema
  .extend({
    moduleId: z.uuid(),
    name: z.string(),
    code: z.string(),
  })
  .openapi('APIModule');

export const availableAPIModuleSchema = apiModuleSchema
  .extend({
    apiModuleId: z.uuid(),
    canCreate: z.boolean(),
    canRead: z.boolean(),
    canUpdate: z.boolean(),
    canDelete: z.boolean(),
  })
  .openapi('AvailableAPIModule');

export type CreateApiKey = z.infer<typeof createApiKeySchema>;
export type UpdateApiKey = z.infer<typeof updateApiKeySchema>;
export type ApiKeyPermissionInput = z.infer<typeof apiKeyPermissionInputSchema>;
