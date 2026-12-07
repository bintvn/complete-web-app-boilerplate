import { z } from 'zod';
import { baseSchema } from '../../core/base.schema.js';
import {
  userBaseSchema,
  type UserBaseSchema,
} from '../../core/modules/user/schema.js';
import { categoryBaseSchema, CategorySchema } from '../category/schema.js';

export const postBaseSchema = baseSchema
  .extend({
    title: z.string(),
    slug: z.string(),
    content: z.string().nullable().optional(),
  })
  .openapi('PostBase');

export type PostBaseSchema = z.infer<typeof postBaseSchema>;
export type PostSchema = PostBaseSchema & {
  categories: CategorySchema[];
  user: UserBaseSchema;
};

export const postSchema: z.ZodType<PostSchema> = postBaseSchema
  .extend({
    get categories() {
      return categoryBaseSchema.array();
    },
    get user() {
      return userBaseSchema;
    },
  })
  .openapi('Post');

export const createPostSchema = z.strictObject({
  title: postBaseSchema.shape.title,
  slug: postBaseSchema.shape.title,
  content: postBaseSchema.shape.content,
  categories: z.array(z.uuid()).optional(),
  userId: z.uuid().nullable().optional(),
});
export const updatePostSchema = createPostSchema.partial();
export type CreatePostInput = z.infer<typeof createPostSchema>;
export type UpdatePostInput = z.infer<typeof updatePostSchema>;
