import UserController from './user.controller.js';
import UserService from './user.service.js';
import { UserEntity } from './entities/user.entity.js';
import type { DataSource } from 'typeorm';
import { BaseModule } from '@complete-web-app-boilerplate/core';
import { Router } from '@complete-web-app-boilerplate/core';
import {
  createUserSchema,
  updateUserSchema,
  userBaseSchema,
} from './user.schema.js';
import createUserRouter from './user.router.js';

export interface UserModuleOptions {
  dataSource: DataSource;
}

export class UserModule extends BaseModule {
  public readonly name: string = 'user';
  public readonly entities = {
    UserEntity,
  };
  public readonly service;
  public readonly controller;
  public readonly router: Router;
  public readonly schemas = {
    createUserSchema,
    updateUserSchema,
    userBaseSchema,
  };

  constructor(options: UserModuleOptions) {
    super();

    this.service = new UserService(
      options.dataSource,
      options.dataSource.getRepository(this.entities.UserEntity)
    );
    this.controller = new UserController(this.service);
    this.router = createUserRouter({
      name: this.name,
      routePath: '/users',
      controller: this.controller,
      schemas: this.schemas,
    });
  }
}

export default UserModule;

export { default as UserService } from './user.service.js';
export * from './entities/index.js';
export * from './user.schema.js';
