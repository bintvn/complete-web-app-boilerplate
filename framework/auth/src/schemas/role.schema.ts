import { z } from 'zod';
import { commonSchema } from '@complete-web-app-boilerplate/core';
import { baseSchema } from '@complete-web-app-boilerplate/core';

const { name, slug, description } = commonSchema;
export const roleBaseSchema = baseSchema
  .extend({
    name,
    slug: slug.openapi({
      description: 'The slug of the role',
      example: 'admin',
    }),
    description: description.nullable().optional(),
  })
  .openapi('RoleBase');

export type RoleBaseSchema = z.infer<typeof roleBaseSchema>;

export const createRoleSchema = z.strictObject({
  name,
  slug: slug.openapi({
    description: 'The slug of the role',
    example: 'admin',
  }),
  description: description.nullable().optional(),
});
export const updateRoleSchema = createRoleSchema.partial();
export type CreateRole = z.infer<typeof createRoleSchema>;
export type UpdateRole = z.infer<typeof updateRoleSchema>;
