import { z } from 'zod';
import { baseSchema as _generatorBaseSchema } from '../../core/base.schema.js';
import { extendZodWithOpenApi } from '@asteasolutions/zod-to-openapi';

extendZodWithOpenApi(z);

export const testBaseSchema = _generatorBaseSchema
  .extend({
    name: z.string(),
  })
  .openapi('TestBase');
export type TestBaseSchema = z.infer<typeof testBaseSchema>;
export const testSchema = testBaseSchema.extend({}).openapi('Test');
export type TestSchema = z.infer<typeof testSchema>;
export const createTestSchema = z.strictObject({
  name: z.string().trim().min(1).max(255),
});
export const updateTestSchema = createTestSchema.partial();
export type CreateTestInput = z.infer<typeof createTestSchema>;
export type UpdateTestInput = z.infer<typeof updateTestSchema>;
