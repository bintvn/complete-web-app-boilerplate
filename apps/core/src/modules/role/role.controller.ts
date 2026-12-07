import type { Request, Response } from 'express';
import type RoleService from './role.service.js';
import {
  roleBaseSchema,
  roleResponseSchema,
  type CreateRole,
  type UpdateRole,
} from '@complete-web-app-boilerplate/shared/core/modules/role';

import { toResponse } from '../../response-serializer.js';
import type z from 'zod';
import { BaseController } from '../../base.controller.js';

export default class RoleController extends BaseController<RoleService> {
  readonly name = 'role';

  constructor(protected readonly service: RoleService) {
    super(service);
  }

  getAll = async (_request: Request, response: Response) => {
    const roles = await this.service.getAll();

    response.json({
      data: roles.map((role) => toResponse(roleBaseSchema, role)),
    });
  };

  get = async (request: Request<{ id: string }>, response: Response) => {
    const role = await this.service.getById(request.params.id);

    if (!role)
      throw new Error(`${this.name} with ID ${request.params.id} not found`);

    response.json({ data: toResponse(roleResponseSchema, role) });
  };

  create = (schema: z.ZodType<CreateRole>) => {
    return async (request: Request, response: Response) => {
      const data = this.parseBody(schema, request.body);
      const role = await this.service.create(data);

      response.status(201).json({ data: toResponse(roleResponseSchema, role) });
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
