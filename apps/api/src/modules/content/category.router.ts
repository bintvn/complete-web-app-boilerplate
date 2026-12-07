import { Router } from '@complete-web-app-boilerplate/core';
import type PostModule from './index.js';
import type CategoryController from './category.controller.js';
import z from 'zod';
import { paramIdSchema } from '@complete-web-app-boilerplate/shared/core/validation';

export type CreateCategoryRouterOptions = {
  name: string;
  routePath: string;
  controller: CategoryController;
  schemas: PostModule['schemas'];
};
export default function createCategoryRouter({
  name,
  routePath,
  controller,
  schemas,
}: CreateCategoryRouterOptions) {
  const router = new Router({
    name,
    routePath,
  });

  router.register({
    path: '/',
    method: 'get',
    handler: controller.getAll({
      response: z.array(schemas.categoryBaseSchema),
    }),
    summary: `Get all categories.`,
    operationId: `list:${name}`,
    responses: {
      200: {
        description: `Get all categories.`,
        content: {
          'application/json': {
            schema: z.array(schemas.categoryBaseSchema),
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
      response: schemas.categorySchema,
    }),
    summary: `Get details of a category.`,
    operationId: `detail:${name}`,
    request: { params: paramIdSchema },
    protected: true,
    auth: ['session', 'api-key'],
    responses: {
      200: {
        description: `Get details of a category.`,
        content: {
          'application/json': {
            schema: schemas.categorySchema,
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
      input: schemas.createCategorySchema,
      response: schemas.categoryBaseSchema,
    }),
    summary: `Create category.`,
    operationId: `create:${name}`,
    request: {
      body: {
        required: true,
        content: {
          'application/json': {
            schema: schemas.createCategorySchema,
          },
        },
      },
    },
    responses: {
      201: {
        description: `Details of a category created.`,
        content: {
          'application/json': {
            schema: schemas.categoryBaseSchema,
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
    summary: `Update category.`,
    operationId: `update:${name}`,
    request: {
      params: paramIdSchema,
      body: {
        required: true,
        content: {
          'application/json': {
            schema: schemas.updateCategorySchema,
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
      input: schemas.updateCategorySchema,
      response: schemas.categoryBaseSchema,
    }),
    protected: true,
    auth: ['session', 'api-key'],
  });

  router.register({
    path: '/:id',
    method: 'delete',
    summary: `Delete category.`,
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
    auth: ['session', 'api-key'],
  });

  return router;
}
