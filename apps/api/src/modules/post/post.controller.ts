import type { Request, Response } from 'express';
import { parseBody, parsePatchId } from '../../core/validation.js';
import {
  type CreatePostInput,
  type PostBaseSchema,
  type PostSchema,
  type UpdatePostInput,
} from '@complete-web-app-boilerplate/shared/modules/post';
import type PostService from './post.service.js';
import { NotFoundError } from '../../core/errors.js';
import { toResponse } from '../../core/response-serializer.js';
import BaseController from '../../core/base.controller.js';
import type z from 'zod';
import type { AuthenticatedRequest } from '../../core/types/auth.types.js';

export default class PostController extends BaseController<PostService> {
  readonly name = 'post';

  constructor(protected readonly service: PostService) {
    super(service);
  }

  getAll = (schema: { response: z.ZodType<PostBaseSchema[]> }) => {
    return async (_request: Request, response: Response) => {
      const posts = await this.service.getAllWithRelations();

      response.json(posts.map((post) => toResponse(schema.response, post)));
    };
  };

  get = (schema: { response: z.ZodType<PostSchema> }) => {
    return async (request: Request<{ id: string }>, response: Response) => {
      const post = await this.service.getWithRelations(request.params.id);

      if (!post)
        throw new NotFoundError(
          `${this.name} with ID ${request.params.id} not found`
        );

      response.json(toResponse(schema.response, post));
    };
  };

  create = (schema: {
    input: z.ZodType<CreatePostInput>;
    response: z.ZodType<PostSchema>;
  }) => {
    return async (request: AuthenticatedRequest, response: Response) => {
      const auth = this.requireAuth(request);
      const data = parseBody(schema.input, request.body);
      const post = await this.service.create({
        user: {
          id: auth.sub,
        },
        title: data.title,
        content: data.content,
        slug: data.slug,
      });

      response.status(201).json(toResponse(schema.response, post));
    };
  };

  update = (schema: { input: z.ZodType<UpdatePostInput> }) => {
    return async (request: Request<{ id: string }>, response: Response) => {
      const id = parsePatchId(request.params.id);
      const data = parseBody(schema.input, request.body);
      await this.service.update(id, data);

      response.status(204).send();
    };
  };

  delete = async (request: Request<{ id: string }>, response: Response) => {
    await this.service.delete(request.params.id);

    response.status(204).send();
  };
}
