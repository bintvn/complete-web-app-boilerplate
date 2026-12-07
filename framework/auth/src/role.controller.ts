import type { Request, Response } from 'express';
import type RoleService from './role.service.js';
import {
  roleBaseSchema,
  type CreateRole,
  type UpdateRole,
} from './schemas/role.schema.js';
import type z from 'zod';
import { BaseController } from '@complete-web-app-boilerplate/core';

export default class RoleController extends BaseController<RoleService> {
  readonly name = 'role';

  constructor(protected readonly service: RoleService) {
    super(service);
  }

  getAll = async (_request: Request, response: Response) => {
    const roles = await this.service.getAll();

    response.json({
      data: roles.map((role) => this.toResponse(roleBaseSchema, role)),
    });
  };

  get = async (request: Request<{ id: string }>, response: Response) => {
    const role = await this.service.getById(request.params.id);

    if (!role)
      throw new Error(`${this.name} with ID ${request.params.id} not found`);

    response.json({ data: this.toResponse(roleBaseSchema, role) });
  };

  create = (schema: z.ZodType<CreateRole>) => {
    return async (request: Request, response: Response) => {
      const data = this.parseBody(schema, request.body);
      const role = await this.service.create(data);

      response
        .status(201)
        .json({ data: this.toResponse(roleBaseSchema, role) });
    };
  };

  update = (schema: z.ZodType<UpdateRole>) => {
    return async (request: Request<{ id: string }>, response: Response) => {
      const id = this.parsePatchId(request.params.id);
      const data = this.parseBody(schema, request.body);
      await this.service.update(id, data);

      response.status(204).send();
    };
  };

  delete = async (request: Request<{ id: string }>, response: Response) => {
    await this.service.delete(request.params.id);

    response.status(204).send();
  };
}
