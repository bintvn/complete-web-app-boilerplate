import type { Request, Response } from 'express';
import { toResponse } from '../../response-serializer.js';
import BaseController from '../../base.controller.js';
import type z from 'zod';
import type IndexService from './index.service.js';
import type OpenapiService from '../openapi/openapi.service.js';
import { type OpenApiDocument } from '@complete-web-app-boilerplate/shared/core/modules/openapi';

export default class IndexController extends BaseController<IndexService> {
  readonly name = 'index';
  public document?: OpenApiDocument;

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

  openApi = (
    schema: { response: z.ZodType<OpenApiDocument> },
    openapiGenerateDocument: OpenapiService['generateDocument']
  ) => {
    return (_request: Request, response: Response) => {
      if (!this.document) {
        this.document = toResponse(schema.response, openapiGenerateDocument());
      }

      response.json(this.document);
    };
  };
}
