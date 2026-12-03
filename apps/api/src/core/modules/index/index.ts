import z from 'zod';
import BaseModule, { type BaseModuleOptions } from '../../base.module.js';
import Router from '../../route.js';
import IndexService from './index.service.js';
import IndexController from './index.controller.js';

export default class IndexModule extends BaseModule {
  public readonly name = 'index';
  public readonly routePath;
  public readonly router: Router;
  public readonly service: IndexService;
  public readonly controller: IndexController;

  constructor(public readonly options: BaseModuleOptions) {
    super(options);

    this.routePath = options.routePath ? options.routePath : '/';
    this.service = new IndexService();
    this.controller = new IndexController(this.service);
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
              schema: z.object({
                message: z.string(),
              }),
            },
          },
        },
        ...this.router.commonErrors,
      },
      protected: false,
    });
  }
}
