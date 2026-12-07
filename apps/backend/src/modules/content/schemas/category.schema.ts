import { z } from 'zod';
import { postBaseSchema, type PostBaseSchema } from '../schemas/post.schema.js';
import { baseSchema, commonSchema } from '@complete-web-app-boilerplate/core';

export const categoryBaseSchema = baseSchema
  .extend({
    name: z.string(),
    slug: z.string(),
  })
  .openapi('CategoryBase');

export type CategoryBaseSchema = z.infer<typeof categoryBaseSchema>;
export type CategorySchema = z.infer<typeof categoryBaseSchema> & {
  posts?: PostBaseSchema[];
};

export const categorySchema: z.ZodType<CategorySchema> = categoryBaseSchema
  .extend({
    get posts() {
      return postBaseSchema.array().optional();
    },
  })
  .openapi('Category');

const { name, slug } = commonSchema;
export const createCategorySchema = z.strictObject({
  name,
  slug,
});
export const updateCategorySchema = createCategorySchema.partial();
export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
