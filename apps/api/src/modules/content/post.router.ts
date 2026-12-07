import z from 'zod';
import { Router } from '@complete-web-app-boilerplate/core';
import type PostModule from './index.js';
import type PostController from './post.controller.js';
import { paramIdSchema } from '@complete-web-app-boilerplate/shared/core/validation';

export type CreatePostRouterOptions = {
  name: string;
  routePath: string;
  controller: PostController;
  schemas: PostModule['schemas'];
};

export default function createPostRouter({
  name,
  routePath,
  controller,
  schemas,
}: CreatePostRouterOptions) {
  const router = new Router({
    name,
    routePath,
  });

  router.register({
    path: '/',
    method: 'get',
    handler: controller.getAll({
      response: z.array(schemas.postBaseSchema),
    }),
    summary: `Get all Posts.`,
    operationId: `list:posts`,
    responses: {
      200: {
        description: `Get all ${name}s.`,
        content: {
          'application/json': {
            schema: z.array(schemas.postBaseSchema),
          },
        },
      },
      ...router.commonErrors,
    },
    protected: true,
    auth: ['session', 'api-key'],
  });

  router.register({
    path: '/:id',
    method: 'get',
    handler: controller.get({
      response: schemas.postSchema,
    }),
    summary: `Get details of a Post.`,
    operationId: `detail:post`,
    request: { params: paramIdSchema },
    protected: true,
    auth: ['session', 'api-key'],
    responses: {
      200: {
        description: `Get details of a Post.`,
        content: {
          'application/json': {
            schema: schemas.postSchema,
          },
        },
      },
      404: router.errors.notFound,
      ...router.commonErrors,
    },
  });

  router.register({
    path: '/',
    method: 'post',
    handler: controller.create({
      input: schemas.createPostSchema,
      response: schemas.postSchema,
    }),
    summary: `Create Post.`,
    operationId: `create:post`,
    request: {
      body: {
        required: true,
        content: {
          'application/json': {
            schema: schemas.createPostSchema,
          },
        },
      },
    },
    responses: {
      201: {
        description: `Details of a Post created.`,
        content: {
          'application/json': {
            schema: schemas.postSchema,
          },
        },
      },
      ...router.writeErrors,
    },
    protected: true,
    auth: ['session', 'api-key'],
  });

  router.register({
    path: '/:id',
    method: 'patch',
    summary: `Update Post.`,
    operationId: `update:post`,
    request: {
      params: paramIdSchema,
      body: {
        required: true,
        content: {
          'application/json': {
            schema: schemas.updatePostSchema,
          },
        },
      },
    },
    responses: {
      204: { description: 'Request completed.' },
      404: router.errors.notFound,
      ...router.writeErrors,
    },
    handler: controller.update({
      input: schemas.updatePostSchema,
    }),
    protected: true,
    auth: ['session', 'api-key'],
  });

  router.register({
    path: '/:id',
    method: 'delete',
    summary: `Delete Post.`,
    operationId: `delete:post`,
    request: {
      params: paramIdSchema,
    },
    handler: controller.delete,
    responses: {
      204: { description: 'Resource deleted.' },
      404: router.errors.notFound,
      409: router.errors.conflict,
      ...router.commonErrors,
    },
    protected: true,
    auth: ['session', 'api-key'],
  });

  return router;
}
