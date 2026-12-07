import type { Request, Response } from '@complete-web-app-boilerplate/core';
import {
  type CategoryBaseSchema,
  type CategorySchema,
  type CreateCategoryInput,
  type UpdateCategoryInput,
} from '@complete-web-app-boilerplate/shared/modules/category';
import {
  BaseController,
  NotFoundError,
} from '@complete-web-app-boilerplate/core';
import type z from 'zod';
import type CategoryService from './category.service.js';

export default class CategoryController extends BaseController<CategoryService> {
  readonly name = 'category';

  constructor(protected readonly service: CategoryService) {
    super(service);
  }

  getAll = (schema: { response: z.ZodType<CategoryBaseSchema[]> }) => {
    return async (_request: Request, response: Response) => {
      const categories = await this.service.getAllWithRelations();

      response.json(this.toResponse(schema.response, categories));
    };
  };

  get = (schema: { response: z.ZodType<CategorySchema> }) => {
    return async (request: Request<{ id: string }>, response: Response) => {
      const category = await this.service.getOneWithRelations(
        request.params.id
      );

      if (!category)
        throw new NotFoundError(
          `${this.name} with ID ${request.params.id} not found`
        );

      response.json(this.toResponse(schema.response, category));
    };
  };

  create = (schema: {
    input: z.ZodType<CreateCategoryInput>;
    response: z.ZodType<CategoryBaseSchema>;
  }) => {
    return async (request: Request, response: Response) => {
      const data = this.parseBody(schema.input, request.body);
      const category = await this.service.create(data);

      response.status(201).json(this.toResponse(schema.response, category));
    };
  };

  update = (schema: {
    input: z.ZodType<UpdateCategoryInput>;
    response: z.ZodType<CategoryBaseSchema>;
  }) => {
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
