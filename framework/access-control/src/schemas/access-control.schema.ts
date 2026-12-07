import { z } from 'zod';
import { moduleBaseSchema, type ModuleBaseSchema } from './module.schema.js';
import { baseSchema } from '@complete-web-app-boilerplate/core';

const roleId = z.uuid();
const moduleId = z.uuid();
const canRead = z.boolean();
const canCreate = z.boolean();
const canUpdate = z.boolean();
const canDelete = z.boolean();

export const accessControlBaseSchema = baseSchema
  .extend({
    roleId,
    moduleId,
    canRead,
    canCreate,
    canUpdate,
    canDelete,
  })
  .openapi('AccessControlBase');

export type AccessControlBaseSchema = z.infer<typeof accessControlBaseSchema>;
export type AccessControlSchema = AccessControlBaseSchema & {
  role: {
    id: string;
    name: string;
    slug: string;
  };
  module: ModuleBaseSchema;
};
export const accessControlSchema = accessControlBaseSchema
  .omit({ moduleId: true, roleId: true })
  .extend({
    role: {
      id: z.uuid(),
      name: z.string(),
      slug: z.string(),
    },
    get module() {
      return moduleBaseSchema;
    },
  })
  .openapi('AccessControl');
export const createAccessControlSchema = z.strictObject({
  roleId,
  moduleId,
  canRead,
  canCreate,
  canUpdate,
  canDelete,
});
export const updateAccessControlSchema = createAccessControlSchema.partial();
export type CreateAccessControl = z.infer<typeof createAccessControlSchema>;
export type UpdateAccessControl = z.infer<typeof updateAccessControlSchema>;

export const accessControlResponseSchema = baseSchema.extend({
  canCreate: z.boolean(),
  canRead: z.boolean(),
  canUpdate: z.boolean(),
  canDelete: z.boolean(),
  role: z.object({
    id: z.uuid(),
    name: z.string(),
    slug: z.string(),
  }),
  module: moduleBaseSchema.partial().required({ id: true }),
});
export type AccessControlResponse = z.infer<typeof accessControlResponseSchema>;
