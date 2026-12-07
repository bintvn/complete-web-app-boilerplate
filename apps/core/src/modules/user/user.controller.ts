import type { Request, Response } from 'express';
import {
  type CreateUser,
  type UpdateUser,
  type UserBaseSchema,
  type UserSchema,
} from '@complete-web-app-boilerplate/shared/core/modules/user';
import type UserService from './user.service.js';
import type z from 'zod';
import { BaseController } from '../../base.controller.js';
import { NotFoundError } from '../../errors.js';

export default class UserController extends BaseController<UserService> {
  readonly name = 'user';

  constructor(protected readonly service: UserService) {
    super(service);
  }

  getAll = (schema: { response: z.ZodType<UserBaseSchema[]> }) => {
    return async (_request: Request, response: Response) => {
      const users = await this.service.getAll();

      response.json(this.toResponse(schema.response, users));
    };
  };

  get = (schema: { response: z.ZodType<UserSchema> }) => {
    return async (request: Request<{ id: string }>, response: Response) => {
      const id = this.parsePatchId(request.params.id);
      const user = await this.service.getFull(id);

      if (!user)
        throw new NotFoundError(`${this.name} with ID ${id} not found`);

      response.json(this.toResponse(schema.response, user));
    };
  };

  create = (schema: {
    input: z.ZodType<CreateUser>;
    response: z.ZodType<UserSchema>;
  }) => {
    return async (request: Request, response: Response) => {
      const data = schema.input.parse(request.body);
      const user = await this.service.create(data);

      response.status(201).json(this.toResponse(schema.response, user));
    };
  };

  update = (schema: { input: z.ZodType<UpdateUser> }) => {
    return async (request: Request<{ id: string }>, response: Response) => {
      const id = this.parsePatchId(request.params.id);
      const data = schema.input.parse(request.body);
      await this.service.update(id, data);

      response.status(204).send();
    };
  };

  delete = async (request: Request<{ id: string }>, response: Response) => {
    await this.service.delete(request.params.id);

    response.status(204).send();
  };
}
