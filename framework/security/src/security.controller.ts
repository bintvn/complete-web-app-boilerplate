import type { Request, Response } from 'express';
import type z from 'zod';
import type {
  AllowedOriginBaseSchema,
  AllowedOriginSchema,
  BlockedIPBaseSchema,
  BlockedIPSchema,
  CreateAllowedOriginInput,
  UpdateAllowedOriginInput,
  CreateBlockedIPInput,
  UpdateBlockedIPInput,
} from './schemas/index.js';
import { NotFoundError } from '@complete-web-app-boilerplate/core';
import { parseBody, parsePatchId } from '@complete-web-app-boilerplate/core';
import { toResponse } from '@complete-web-app-boilerplate/core';
import type SecurityService from './security.service.js';
import { BaseController } from '@complete-web-app-boilerplate/core';

export default class SecurityController extends BaseController<SecurityService> {
  readonly name = 'security';

  constructor(protected readonly service: SecurityService) {
    super(service);
  }

  allowedOrigin = {
    getAll:
      (schema: { response: z.ZodType<AllowedOriginBaseSchema> }) =>
      async (_request: Request, response: Response) => {
        const records = await this.service.allowedOrigin.getAll();

        response.json(
          records.map((record) => toResponse(schema.response, record))
        );
      },
    get:
      (schema: { response: z.ZodType<AllowedOriginSchema> }) =>
      async (request: Request<{ id: string }>, response: Response) => {
        const record = await this.service.allowedOrigin.getByID(
          request.params.id
        );

        if (!record)
          throw new NotFoundError(
            `${this.name} with ID ${request.params.id} not found`
          );

        response.json(toResponse(schema.response, record));
      },
    create:
      (schema: {
        input: z.ZodType<CreateAllowedOriginInput>;
        response: z.ZodType<AllowedOriginSchema>;
      }) =>
      async (request: Request, response: Response) => {
        const data = parseBody(schema.input, request.body);
        const record = await this.service.allowedOrigin.create(data);

        response.status(201).json(toResponse(schema.response, record));
      },
    getByOrigin:
      (schema: {
        input: z.ZodType<{ origin: string }>;
        response: z.ZodType<AllowedOriginSchema>;
      }) =>
      async (request: Request, response: Response) => {
        const { origin } = parseBody(schema.input, request.body);
        const record = await this.service.allowedOrigin.getByOrigin(origin);
        if (!record) throw new NotFoundError('Allowed origin not found');
        response.json(toResponse(schema.response, record));
      },
    update:
      (schema: { input: z.ZodType<UpdateAllowedOriginInput> }) =>
      async (request: Request<{ id: string }>, response: Response) => {
        const id = parsePatchId(request.params.id);
        const data = parseBody(schema.input, request.body);

        await this.service.allowedOrigin.update(id, data);

        response.status(204).send();
      },
    delete: async (request: Request<{ id: string }>, response: Response) => {
      await this.service.allowedOrigin.delete(request.params.id);

      response.status(204).send();
    },
  };

  blockedIP = {
    getAll:
      (schema: { response: z.ZodType<BlockedIPBaseSchema> }) =>
      async (_request: Request, response: Response) => {
        const records = await this.service.blockedIP.getAll();

        response.json(
          records.map((record) => toResponse(schema.response, record))
        );
      },
    get:
      (schema: { response: z.ZodType<BlockedIPSchema> }) =>
      async (request: Request<{ id: string }>, response: Response) => {
        const record = await this.service.blockedIP.getByID(request.params.id);

        if (!record)
          throw new NotFoundError(
            `${this.name} with ID ${request.params.id} not found`
          );

        response.json(toResponse(schema.response, record));
      },
    getByIP:
      (schema: {
        input: z.ZodType<{ ip: string }>;
        response: z.ZodType<BlockedIPSchema>;
      }) =>
      async (request: Request, response: Response) => {
        const { ip } = parseBody(schema.input, request.body);
        const record = await this.service.blockedIP.getByIP(ip);
        if (!record) throw new NotFoundError('Blocked IP not found');
        response.json(toResponse(schema.response, record));
      },
    create:
      (schema: {
        input: z.ZodType<CreateBlockedIPInput>;
        response: z.ZodType<BlockedIPSchema>;
      }) =>
      async (request: Request, response: Response) => {
        const data = parseBody(schema.input, request.body);
        const record = await this.service.blockedIP.create(data);
        response.status(201).json(toResponse(schema.response, record));
      },
    update:
      (schema: { input: z.ZodType<UpdateBlockedIPInput> }) =>
      async (request: Request<{ id: string }>, response: Response) => {
        const id = parsePatchId(request.params.id);
        const data = parseBody(schema.input, request.body);
        await this.service.blockedIP.update(id, data);
        response.status(204).send();
      },
    delete: async (request: Request<{ id: string }>, response: Response) => {
      await this.service.blockedIP.delete(request.params.id);
      response.status(204).send();
    },
  };
}
