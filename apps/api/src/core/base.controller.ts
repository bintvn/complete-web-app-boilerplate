import type z from 'zod';
import type { IBaseEntity } from './base.entity.js';
import type { BaseService } from './base.service.js';
import {
  AuthError,
  BadRequestError,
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

export default abstract class BaseController<
  TBaseService = BaseService<IBaseEntity> | CoreBaseService,
> {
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
}
