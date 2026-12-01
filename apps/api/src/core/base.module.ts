import type BaseController from './base.controller.js';
import type { BaseService } from './base.service.js';
import type { BaseEntity, IBaseEntity } from './base.entity.js';
import type z from 'zod';
import type Router from './route.js';
import type { CoreBaseService } from './core-base.service.js';

export type BaseModuleOptions = {
  routePath?: string;
};

export default abstract class BaseModule<
  TOptions extends BaseModuleOptions = BaseModuleOptions,
  TEntity extends IBaseEntity = IBaseEntity,
  TService extends BaseService<TEntity> | CoreBaseService =
    BaseService<TEntity> | CoreBaseService,
  TController extends BaseController<TService> = BaseController<TService>,
> {
  abstract readonly name: string;
  readonly routePath?: string = undefined;

  public initialized = false;
  public readonly entities?: Record<string, typeof BaseEntity>;
  public readonly schema?: Record<string, z.ZodType>;
  public abstract readonly service: TService;
  public readonly controller?: TController = undefined;
  public readonly router?: Router = undefined;

  constructor(protected readonly options?: TOptions) {}

  public initialize?(): Promise<void> | void;
}
