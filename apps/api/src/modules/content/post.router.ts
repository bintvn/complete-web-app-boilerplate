import z from 'zod';
import { Router } from '@complete-web-app-boilerplate/core';
import type PostModule from './index.js';
import type PostController from './post.controller.js';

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

  const id = z.object({ id: z.string() });

  router.register({
    path: '/',
    method: 'get',
    handler: controller.getAll({
      response: z.array(schemas.postBaseSchema),
    }),
    summary: `Get all ${name}s.`,
    operationId: `list:${name}`,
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
    summary: `Get details of a ${name}.`,
    operationId: `detail:${name}`,
    request: { params: id },
    protected: true,
    auth: ['session', 'api-key'],
    responses: {
      200: {
        description: `Get details of a ${name}.`,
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
    summary: `Create ${name}.`,
    operationId: `create:${name}`,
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
        description: `Details of a ${name} created.`,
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
    summary: `Update ${name}.`,
    operationId: `update:${name}`,
    request: {
      params: id,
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
    summary: `Delete ${name}.`,
    operationId: `delete:${name}`,
    request: {
      params: id,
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
