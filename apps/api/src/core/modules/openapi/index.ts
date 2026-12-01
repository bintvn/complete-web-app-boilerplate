import { openApiDocumentSchema } from '@complete-web-app-boilerplate/shared/core/modules/openapi';
import BaseModule, { type BaseModuleOptions } from '../../base.module.js';
import type Router from '../../route.js';
import createOpenapiRouter from './openapi.routes.js';
import OpenapiService from './openapi.service.js';
import packageJson from '../../../../package.json' with { type: 'json' };
import type { AppConfig } from '../../types/app.types.js';

export interface OpenapiModuleOptions extends BaseModuleOptions {
  appConfig: AppConfig;
}

export class OpenapiModule extends BaseModule<OpenapiModuleOptions> {
  public readonly name = 'openapi';
  public readonly schema = { openApiDocumentSchema };
  public readonly routePath: string;
  public readonly service: OpenapiService;
  public readonly router: Router;

  constructor(options: OpenapiModuleOptions) {
    super(options);
    const { appConfig } = options;
    this.routePath = options.routePath ?? '/docs';
    this.service = new OpenapiService({
      openapi: '3.1.1',
      info: { title: appConfig.appName, version: packageJson.version },
      servers: [{ url: '/' }],
    });
    this.router = createOpenapiRouter(appConfig, this.routePath);
  }
}

export default OpenapiModule;
