import { z } from 'zod';

export const patchIdSchema = z.uuid();
export const paramIdSchema = z.object({ id: z.uuid() });
