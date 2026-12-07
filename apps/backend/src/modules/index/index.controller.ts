import type { Request, Response } from 'express';
import { toResponse } from '@complete-web-app-boilerplate/core';
import type z from 'zod';
import type IndexService from './index.service.js';
import { BaseController } from '@complete-web-app-boilerplate/core';

export default class IndexController extends BaseController<IndexService> {
  readonly name = 'index';

  constructor(protected readonly service: IndexService) {
    super(service);
  }

  getAll = (schema: { response: z.ZodType<{ message: string }> }) => {
    return (_request: Request, response: Response) => {
      response.json(
        toResponse(schema.response, { message: 'Welcome to the API' })
      );
    };
  };
}
