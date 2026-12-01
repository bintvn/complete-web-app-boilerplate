import { z } from 'zod';
import { commonSchema } from '../../core/common.schema.js';
import { baseSchema } from '../../core/base.schema.js';
import { postBaseSchema, PostBaseSchema } from '../post/schema.js';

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
