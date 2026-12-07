import { paramIdSchema } from '@complete-web-app-boilerplate/core';
import { Router } from '@complete-web-app-boilerplate/core';
import type UserModule from './index.js';
import type UserController from './user.controller.js';
import z from 'zod';

export type CreateUserRouterOptions = {
  name: string;
  routePath: string;
  controller: UserController;
  schemas: UserModule['schemas'];
};

export default function createUserRouter({
  name,
  routePath,
  controller,
  schemas,
}: CreateUserRouterOptions) {
  const router = new Router({
    name,
    routePath,
  });

  router.register({
    path: '/',
    method: 'get',
    handler: controller.getAll({
      response: z.array(schemas.userBaseSchema),
    }),
    summary: `Get all ${name}s.`,
    operationId: `list:${name}`,
    responses: {
      200: {
        description: `Get all ${name}s.`,
        content: {
          'application/json': {
            schema: z.array(schemas.userBaseSchema),
          },
        },
      },
      ...router.commonErrors,
    },
    protected: true,
  });

  router.register({
    path: '/:id',
    method: 'get',
    handler: controller.get({
      response: schemas.userBaseSchema,
    }),
    summary: `Get details of a ${name}.`,
    operationId: `detail:${name}`,
    request: { params: paramIdSchema },
    protected: true,
    responses: {
      200: {
        description: `Get details of a ${name}.`,
        content: {
          'application/json': {
            schema: schemas.userBaseSchema,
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
      input: schemas.createUserSchema,
      response: schemas.userBaseSchema,
    }),
    summary: `Create ${name}.`,
    operationId: `create:${name}`,
    request: {
      body: {
        required: true,
        content: {
          'application/json': {
            schema: schemas.userBaseSchema,
          },
        },
      },
    },
    responses: {
      201: {
        description: `Details of a ${name} created.`,
        content: {
          'application/json': {
            schema: z.array(schemas.userBaseSchema),
          },
        },
      },
      ...router.writeErrors,
    },
    protected: true,
  });

  router.register({
    path: '/:id',
    method: 'patch',
    handler: controller.update({
      input: schemas.updateUserSchema,
    }),
    summary: `Update ${name}.`,
    operationId: `update:${name}`,
    request: {
      params: paramIdSchema,
      body: {
        required: true,
        content: {
          'application/json': {
            schema: schemas.updateUserSchema,
          },
        },
      },
    },
    responses: {
      204: { description: 'Request completed.' },
      404: router.errors.notFound,
      ...router.writeErrors,
    },
    protected: true,
  });

  router.register({
    path: '/:id',
    method: 'delete',
    summary: `Delete ${name}.`,
    operationId: `delete:${name}`,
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
  });

  return router;
}
