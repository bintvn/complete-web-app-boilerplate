import type { Request, Response } from 'express';
import { parseBody, parsePatchId } from '@complete-web-app-boilerplate/core';
import type AccessControlService from './access-control.service.js';
import {
  accessControlBaseSchema,
  accessControlResponseSchema,
  type AccessControlResponse,
  type CreateAccessControl,
  type UpdateAccessControl,
} from './schemas/index.js';

import { toResponse } from '@complete-web-app-boilerplate/core';
import type z from 'zod';
import { NotFoundError } from '@complete-web-app-boilerplate/core';
import { BaseController } from '@complete-web-app-boilerplate/core';

export default class AccessControlController extends BaseController {
  readonly name = 'access-control';

  constructor(protected readonly service: AccessControlService) {
    super(service);
  }

  getAll = async (_request: Request, response: Response) => {
    const accessControls = await this.service.getAll({
      relations: { role: true, module: true },
    });

    response.json({
      data: accessControls.map((accessControl) =>
        toResponse(accessControlBaseSchema, {
          id: accessControl.id,
          createdAt: accessControl.createdAt,
          updatedAt: accessControl.updatedAt,
          disabled: accessControl.disabled,
          canRead: accessControl.canRead,
          canCreate: accessControl.canCreate,
          canUpdate: accessControl.canUpdate,
          canDelete: accessControl.canDelete,
          roleId: accessControl.role.id,
          moduleId: accessControl.module.id,
        })
      ),
    });
  };

  get = (schema: { response: z.ZodType<AccessControlResponse> }) => {
    return async (request: Request<{ id: string }>, response: Response) => {
      const data = this.parsePatchId(request.params.id);
      const accessControl = await this.service.getOneById(data);

      if (!accessControl)
        throw new NotFoundError(
          `${this.name} with ID ${request.params.id} not found`
        );

      response.json({
        data: toResponse(schema.response, accessControl),
      });
    };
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
