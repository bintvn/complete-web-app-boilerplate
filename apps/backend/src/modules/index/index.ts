import z from 'zod';
import { BaseModule } from '@complete-web-app-boilerplate/core';
import { Router } from '@complete-web-app-boilerplate/core';
import IndexService from './index.service.js';
import IndexController from './index.controller.js';

export class IndexModule extends BaseModule {
  public readonly name = 'index';
  public readonly router: Router;
  public readonly service: IndexService;
  public readonly controller: IndexController;

  constructor() {
    super();

    this.service = new IndexService();
    this.controller = new IndexController(this.service);
    this.router = new Router({
      name: this.name,
      routePath: '/',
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
              schema: z.object({
                message: z.string(),
              }),
            },
          },
        },
        ...this.router.commonErrors,
      },
      protected: true,
    });
  }
}

export default IndexModule;
