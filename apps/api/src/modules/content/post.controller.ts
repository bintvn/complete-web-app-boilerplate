import type { Request, Response } from '@complete-web-app-boilerplate/core';
import {
  type CreatePostInput,
  type PostBaseSchema,
  type PostSchema,
  type UpdatePostInput,
} from '@complete-web-app-boilerplate/shared/modules/post';
import type PostService from './post.service.js';
import { NotFoundError } from '@complete-web-app-boilerplate/core';
import { BaseController } from '@complete-web-app-boilerplate/core';
import type z from 'zod';
import type { AuthenticatedRequest } from '@complete-web-app-boilerplate/core';
import type { PostEntity } from './entities/post.entity.js';

const postDetails = (post: PostEntity) => ({
  id: post.id,
  createdAt: post.createdAt,
  updatedAt: post.updatedAt,
  disabled: post.disabled,
  title: post.title,
  slug: post.slug,
  content: post.content,
  userId: post.userId,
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

      response.json(this.toResponse(schema.response, posts));
    };
  };

  get = (schema: { response: z.ZodType<PostSchema> }) => {
    return async (request: Request<{ id: string }>, response: Response) => {
      const post = await this.service.getOneWithRelations(request.params.id);

      if (!post)
        throw new NotFoundError(
          `${this.name} with ID ${request.params.id} not found`
        );

      response.json(this.toResponse(schema.response, postDetails(post)));
    };
  };

  create = (schema: {
    input: z.ZodType<CreatePostInput>;
    response: z.ZodType<PostSchema>;
  }) => {
    return async (request: AuthenticatedRequest, response: Response) => {
      const auth = this.requireIdentity(request);
      const data = this.parseBody(schema.input, request.body);
      const post = await this.service.create({
        userId: auth.userId,
        title: data.title,
        content: data.content,
        slug: data.slug,
      });

      const fullPost = await this.service.getOneWithRelations(post.id);

      if (!fullPost) throw new NotFoundError('Created post not found');

      response
        .status(201)
        .json(this.toResponse(schema.response, postDetails(fullPost)));
    };
  };

  update = (schema: { input: z.ZodType<UpdatePostInput> }) => {
    return async (request: Request<{ id: string }>, response: Response) => {
      const id = this.parsePatchId(request.params.id);
      const data = this.parseBody(schema.input, request.body);
      await this.service.update(id, data);

      response.status(204).send();
    };
  };

  delete = async (request: Request<{ id: string }>, response: Response) => {
    await this.service.delete(request.params.id);

    response.status(204).send();
  };
}
