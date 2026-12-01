import z from 'zod';
import BaseModule, { type BaseModuleOptions } from '../../base.module.js';
import Router from '../../route.js';
import IndexService from './index.service.js';
import IndexController from './index.controller.js';
import { openApiDocumentSchema } from '@complete-web-app-boilerplate/shared/core/modules/openapi';
import type OpenapiService from '../openapi/openapi.service.js';

export interface IndexModuleOptions extends BaseModuleOptions {
  openapiGenerateDocument: OpenapiService['generateDocument'];
}

export default class IndexModule extends BaseModule {
  public readonly name = 'index';
  public readonly routePath;
  public readonly router: Router;
  public readonly service: IndexService;
  public readonly controller: IndexController;
  public readonly schema = {
    openApiDocumentSchema,
  };
  private readonly openapiGenerateDocument: OpenapiService['generateDocument'];

  constructor(public readonly options: IndexModuleOptions) {
    super(options);

    this.routePath = options.routePath ? options.routePath : '/';
    this.service = new IndexService();
    this.controller = new IndexController(this.service);
    this.openapiGenerateDocument = options.openapiGenerateDocument;
    this.router = new Router({
      name: this.name,
      routePath: this.routePath,
    });
    this.router.register({
      path: '/',
      method: 'get',
      handler: this.controller.getAll({
        response: z.object({
          message: z.string(),
        }),
      }),
      summary: `Get ${this.name} response.`,
      operationId: `list:${this.name}`,
      responses: {
        200: {
          description: `${this.name} response.`,
          content: {
            'application/json': {
              schema: z.array(
                z.object({
                  message: z.string(),
                })
              ),
            },
          },
        },
        ...this.router.commonErrors,
      },
      protected: false,
    });

    this.router.register({
      path: '/openapi.json',
      method: 'get',
      documented: false,
      handler: this.controller.openApi(
        {
          response: this.schema.openApiDocumentSchema,
        },
        this.openapiGenerateDocument
      ),
      summary: `Get ${this.name} response.`,
      operationId: `list:${this.name}`,
      responses: {
        200: {
          description: `${this.name} response.`,
          content: {
            'application/json': {
              schema: z.array(
                z.object({
                  message: z.string(),
                })
              ),
            },
          },
        },
        ...this.router.commonErrors,
      },
      protected: false,
    });
  }
}
