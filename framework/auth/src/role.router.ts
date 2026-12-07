import z from 'zod';
import { Router } from '@complete-web-app-boilerplate/core';
import type RoleController from './role.controller.js';
import type AuthModule from './index.js';

export type CreateRoleRouterOptions = {
  name: string;
  routePath: string;
  controller: RoleController;
  schemas: AuthModule['schemas'];
};

export function createRoleRoute({
  name,
  routePath,
  controller,
  schemas,
}: CreateRoleRouterOptions) {
  const router = new Router({
    name: name,
    routePath,
  });

  const paramIdSchema = z.object({ id: z.uuid() });

  router.register({
    path: '/',
    method: 'get',
    handler: controller.getAll,
    summary: `Get all ${name}s.`,
    operationId: `list:${name}`,
    responses: {
      200: {
        description: `Get all ${name}s.`,
        content: {
          'application/json': {
            schema: z.array(schemas.roleBaseSchema),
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
    handler: controller.get,
    summary: `Get details of a ${name}.`,
    operationId: `detail:${name}`,
    request: { params: paramIdSchema },
    protected: true,
    responses: {
      200: {
        description: `Get details of a ${name}.`,
        content: {
          'application/json': {
            schema: schemas.roleBaseSchema,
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
    handler: controller.create(schemas.createRoleSchema),
    summary: `Create ${name}.`,
    operationId: `create:${name}`,
    request: {
      body: {
        required: true,
        content: {
          'application/json': {
            schema: schemas.roleBaseSchema,
          },
        },
      },
    },
    responses: {
      201: {
        description: `Details of a ${name} created.`,
        content: {
          'application/json': {
            schema: z.array(schemas.roleBaseSchema),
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
    summary: `Update ${name}.`,
    operationId: `update:${name}`,
    request: {
      params: paramIdSchema,
      body: {
        required: true,
        content: {
          'application/json': {
            schema: schemas.updateRoleSchema,
          },
        },
      },
    },
    responses: {
      204: { description: 'Request completed.' },
      404: router.errors.notFound,
      ...router.writeErrors,
    },
    handler: controller.update(schemas.updateRoleSchema),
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
