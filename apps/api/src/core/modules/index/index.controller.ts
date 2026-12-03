import type { Request, Response } from 'express';
import { toResponse } from '../../response-serializer.js';
import BaseController from '../../base.controller.js';
import type z from 'zod';
import type IndexService from './index.service.js';
import { type OpenApiDocument } from '@complete-web-app-boilerplate/shared/core/modules/openapi';
import type HTTPServer from '../../http-server.js';

export default class IndexController extends BaseController<IndexService> {
  readonly name = 'index';
  public openapiGenerateDocument?: HTTPServer['generateDocument'];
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

  openApi = (schema: { response: z.ZodType<OpenApiDocument> }) => {
    return (_request: Request, response: Response) => {
      if (!this.document && this.openapiGenerateDocument) {
        this.document = toResponse(
          schema.response,
          this.openapiGenerateDocument()
        );
      }

      response.json(this.document);
    };
  };
}
