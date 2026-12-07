import type z from 'zod';
import type { BaseService } from './base.service.js';
import {
  AuthError,
  BadRequestError,
  InternalServerError,
  ValidationError,
  type ErrorDetail,
} from './errors.js';
import { patchIdSchema } from '@complete-web-app-boilerplate/shared/core/validation';
import type { CoreBaseService } from './core-base.service.js';
import type {
  AuthContext,
  SessionAuthContext,
  AuthenticatedRequest,
} from './types/auth.types.js';

export interface IController {
  readonly name: string;
}

export abstract class BaseController<
  TBaseService = BaseService | CoreBaseService,
> implements IController {
  abstract readonly name: string;

  constructor(protected readonly service: TBaseService) {}

  protected parseBody<T>(schema: z.ZodType<T>, body: unknown): T {
    const result = schema.safeParse(body);
    if (result.success) return result.data;

    const details = result.error.issues.flatMap<ErrorDetail>((issue) => {
      const path = issue.path.map(String).join('.');
      if (issue.code === 'unrecognized_keys') {
        return issue.keys.map((key) => ({
          field: path ? path + '.' + key : key,
          code: issue.code,
          message: 'Unrecognized field',
        }));
      }

      return [
        {
          ...(path && { field: path }),
          code: issue.code,
          message: issue.message,
        },
      ];
    });

    throw new ValidationError('Validation failed', details);
  }

  protected parsePatchId(value: string): string {
    if (!patchIdSchema.safeParse(value).success) {
      throw new BadRequestError('Invalid resource ID', [
        { field: 'id', code: 'invalid_format', message: 'Expected a UUID' },
      ]);
    }

    return value;
  }

  protected requireAuth(req: AuthenticatedRequest): SessionAuthContext {
    if (!req.auth || req.auth.method !== 'session')
      throw new AuthError('Unauthorized', 401, 'TOKEN_MISSING');

    return req.auth;
  }

  protected requireIdentity(req: AuthenticatedRequest): AuthContext {
    if (!req.auth) throw new AuthError('Unauthorized', 401, 'TOKEN_MISSING');
    return req.auth;
  }

  protected toResponse<T>(schema: z.ZodType<T>, value: unknown): T {
    const result = schema.safeParse(this.normalizeDates(value));

    if (!result.success) {
      console.error(result.error);

      throw new InternalServerError(undefined, { cause: result.error });
    }

    return result.data;
  }

  protected normalizeDates(
    value: unknown,
    seen = new WeakMap<object, unknown>()
  ): unknown {
    if (value instanceof Date) return value.toJSON();
    if (value === null || typeof value !== 'object') return value;
    if (seen.has(value)) return seen.get(value);
    if (Array.isArray(value)) {
      const result: unknown[] = [];
      seen.set(value, result);
      for (const item of value) result.push(this.normalizeDates(item, seen));
      return result;
    }

    const result: Record<string, unknown> = {};

    seen.set(value, result);

    for (const [key, item] of Object.entries(value)) {
      result[key] = this.normalizeDates(item, seen);
    }

    return result;
  }
}
