import type { ZodType } from 'zod';
import type Router from './router.js';
import type { IService } from './base.service.js';
import type { IController } from './base.controller.js';
import type { BaseEntity } from './base.entity.js';
import type { DataSource, EntityManager } from 'typeorm';

export type EntityClass = typeof BaseEntity & (new () => BaseEntity);

export interface IModule {
  readonly name: string;
}

export abstract class BaseModule implements IModule {
  public abstract readonly name: string;

  protected dataSource: DataSource;
  protected _initialized = false;

  public readonly service?: IService;
  public readonly services?: Readonly<Record<string, IService>>;
  protected readonly controller?: IController;
  protected readonly controllers?: Readonly<Record<string, object>>;
  public readonly router?: Router;
  public readonly routers?: Readonly<Record<string, Router>>;
  public readonly entities?: Readonly<Record<string, EntityClass>>;
  public readonly schemas?: Readonly<Record<string, ZodType>>;

  public get initialized() {
    return this._initialized;
  }

  public setDataSource(dataSource: DataSource): void {
    this.dataSource = dataSource;
  }

  protected initialize?(manager?: EntityManager): Promise<void> | void;

  public async init(manager?: EntityManager, afterCommit?: (() => void)[]) {
    if (this._initialized || !this.initialize) return;

    console.log(`Initializing ${this.name} module...`);
    await this.initialize(manager);

    const complete = () => {
      this._initialized = true;
      console.log(`Initializing ${this.name} module... Done`);
    };

    if (afterCommit) afterCommit.push(complete);
    else complete();
  }
}

export default BaseModule;
