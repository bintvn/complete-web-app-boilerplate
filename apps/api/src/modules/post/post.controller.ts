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
import type { PostEntity } from './entities/post.entity.js';

const postDetails = (post: PostEntity) => ({
  id: post.id,
  createdAt: post.createdAt,
  updatedAt: post.updatedAt,
  disabled: post.disabled,
  title: post.title,
  slug: post.slug,
  content: post.content,
  user: post.user,
  categories: (post.categoryPosts ?? []).flatMap((item) =>
    item.category ? [item.category] : []
  ),
});

export default class PostController extends BaseController<PostService> {
  readonly name = 'post';

  constructor(protected readonly service: PostService) {
    super(service);
  }

  getAll = (schema: { response: z.ZodType<PostBaseSchema[]> }) => {
    return async (_request: Request, response: Response) => {
      const posts = await this.service.getAllWithRelations();

      response.json(toResponse(schema.response, posts));
    };
  };

  get = (schema: { response: z.ZodType<PostSchema> }) => {
    return async (request: Request<{ id: string }>, response: Response) => {
      const post = await this.service.getWithRelations(request.params.id);

      if (!post)
        throw new NotFoundError(
          `${this.name} with ID ${request.params.id} not found`
        );

      response.json(toResponse(schema.response, postDetails(post)));
    };
  };

  create = (schema: {
    input: z.ZodType<CreatePostInput>;
    response: z.ZodType<PostSchema>;
  }) => {
    return async (request: AuthenticatedRequest, response: Response) => {
      const auth = this.requireIdentity(request);
      const data = parseBody(schema.input, request.body);
      const post = await this.service.create({
        user: {
          id: auth.userId,
        },
        title: data.title,
        content: data.content,
        slug: data.slug,
      });

      const fullPost = await this.service.getWithRelations(post.id);
      if (!fullPost) throw new NotFoundError('Created post not found');
      response
        .status(201)
        .json(toResponse(schema.response, postDetails(fullPost)));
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
