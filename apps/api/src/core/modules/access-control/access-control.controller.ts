import type { Request, Response } from 'express';
import { parseBody, parsePatchId } from '../../validation.js';
import type AccessControlService from './access-control.service.js';
import {
  accessControlBaseSchema,
  accessControlResponseSchema,
  type CreateAccessControl,
  type UpdateAccessControl,
} from '@complete-web-app-boilerplate/shared/core/modules/access-control';

import { toResponse } from '../../response-serializer.js';
import BaseController from '../../base.controller.js';
import type z from 'zod';

export default class AccessControlController extends BaseController {
  readonly name = 'access-control';

  constructor(protected readonly service: AccessControlService) {
    super(service);
  }

  getAll = async (_request: Request, response: Response) => {
    const accessControls = await this.service.getAll();

    response.json({
      data: accessControls.map((accessControl) =>
        toResponse(accessControlBaseSchema, accessControl)
      ),
    });
  };

  get = async (request: Request<{ id: string }>, response: Response) => {
    const accessControl = await this.service.get(request.params.id);

    if (!accessControl)
      throw new Error(`${this.name} with ID ${request.params.id} not found`);

    response.json({
      data: toResponse(accessControlResponseSchema, accessControl),
    });
  };

  create = (schema: z.ZodType<CreateAccessControl>) => {
    return async (request: Request, response: Response) => {
      const data = parseBody(schema, request.body);
      const accessControl = await this.service.create(data);

      response
        .status(201)
        .json({ data: toResponse(accessControlResponseSchema, accessControl) });
    };
  };

  update = (schema: z.ZodType<UpdateAccessControl>) => {
    return async (request: Request<{ id: string }>, response: Response) => {
      const id = parsePatchId(request.params.id);
      const data = parseBody(schema, request.body);
      await this.service.update(id, data);

      response.status(204).send();
    };
  };

  delete = async (request: Request<{ id: string }>, response: Response) => {
    await this.service.delete(request.params.id);

    response.status(204).send();
  };
}
