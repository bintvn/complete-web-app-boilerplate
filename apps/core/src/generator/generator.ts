import {
  lstat,
  mkdir,
  open,
  readFile,
  rm,
  rmdir,
  writeFile,
} from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as prettier from 'prettier';

const moduleNamePattern = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const windowsDeviceNamePattern = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/;
const reservedNames = new Set([
  'base',
  'access-control',
  'auth',
  'category',
  'mail',
  'modules',
  'openapi',
  'post',
  'role',
  'session',
  'user',
  'verification',
]);
const reservedPaths = new Set([
  'access-control',
  'access-controls',
  'api',
  'auth',
  'categories',
  'docs',
  'modules',
  'posts',
  'roles',
  'security',
  'users',
]);

async function formatFile(filePath: string, contents: string) {
  const config = await prettier.resolveConfig(filePath, { editorconfig: true });
  return prettier.format(contents, { ...config, filepath: filePath });
}

async function readIfPresent(filePath: string) {
  try {
    return await readFile(filePath, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    return undefined;
  }
}

export const generateModule = async (name: string): Promise<string> => {
  if (name.length > 64 || !moduleNamePattern.test(name)) {
    throw new Error(
      'Module name must be kebab case, start with a letter, and be at most 64 characters'
    );
  }

  if (windowsDeviceNamePattern.test(name)) {
    throw new Error(`Module name "${name}" is reserved on Windows`);
  }

  const routePath = name;
  if (reservedNames.has(name) || reservedPaths.has(routePath)) {
    throw new Error(
      `Module "${name}" or route "/${routePath}" is already reserved`
    );
  }

  const parts = name.split('-');
  const pascalName = parts
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
  const camelName = pascalName.charAt(0).toLowerCase() + pascalName.slice(1);
  const entity = `${pascalName}Entity`;
  const service = `${pascalName}Service`;
  const resourceName = parts.join(' ');
  const controller = `${pascalName}Controller`;
  const table = parts.join('_');
  const modulesDirectory = fileURLToPath(
    new URL('../../../api/src/modules/', import.meta.url)
  );
  const moduleDirectory = join(modulesDirectory, name);
  const lockDirectory = join(modulesDirectory, `.${name}.generate.lock`);
  const indexPath = join(moduleDirectory, 'index.ts');

  const apiFiles = {
    'index.ts': `import type { DataSource } from '@complete-web-app-boilerplate/core/typeorm';
import { ${entity} } from './entities/index.js';
import ${service} from './${name}.service.js';
import ${controller} from './${name}.controller.js';
import { BaseModule, Router } from '@complete-web-app-boilerplate/core';
import {
  create${pascalName}Schema,
  ${camelName}BaseSchema,
  ${camelName}Schema,
  update${pascalName}Schema,
} from './${name}.schema.js';
import create${pascalName}Router from './${name}.router.js';

export interface ${pascalName}ModuleOptions {
  dataSource: DataSource;
}
export default class ${pascalName}Module extends BaseModule {
  public readonly name = '${name}';
  public readonly service: ${service};
  public readonly controller: ${controller};
  public readonly router: Router;
  public readonly entities = {
    ${entity},
  };
  public readonly schemas = {
    ${camelName}BaseSchema,
    ${camelName}Schema,
    create${pascalName}Schema,
    update${pascalName}Schema,
  };

  constructor(options: ${pascalName}ModuleOptions) {
    super();

    this.service = new ${service}(
      options.dataSource,
      options.dataSource.getRepository(this.entities.${entity})
    );
    this.controller = new ${controller}(this.service);
    this.router = create${pascalName}Router({
      name: this.name,
      routePath: '/${name}',
      controller: this.controller,
      schemas: this.schemas,
    });
  }
}
`,
    [`entities/${name}.entity.ts`]: `import { Column, Entity } from '@complete-web-app-boilerplate/core/typeorm';
import { BaseEntity } from '@complete-web-app-boilerplate/core';

@Entity('${table}')
export class ${entity} extends BaseEntity {
  @Column({ name: 'name', type: 'varchar', length: 255 })
  name: string;
}
`,
    'entities/index.ts': `export { ${entity} } from './${name}.entity.js';\n`,
    [`${name}.schema.ts`]: `import { z } from 'zod';
import { extendZodWithOpenApi } from '@asteasolutions/zod-to-openapi';
import { baseSchema } from '@complete-web-app-boilerplate/core';

extendZodWithOpenApi(z);

export const ${camelName}BaseSchema = baseSchema
  .extend({
    name: z.string(),
  })
  .openapi('${pascalName}Base');
export type ${pascalName}BaseSchema = z.infer<typeof ${camelName}BaseSchema>;
export const ${camelName}Schema = ${camelName}BaseSchema.extend({}).openapi('${pascalName}');
export type ${pascalName}Schema = z.infer<typeof ${camelName}Schema>;
export const create${pascalName}Schema = z.strictObject({
  name: z.string().trim().min(1).max(255),
});
export const update${pascalName}Schema = create${pascalName}Schema.partial();
export type Create${pascalName}Input = z.infer<typeof create${pascalName}Schema>;
export type Update${pascalName}Input = z.infer<typeof update${pascalName}Schema>;
`,
    [`${name}.service.ts`]: `import type {
  DataSource,
  Repository,
  FindManyOptions,
  EntityManager,
} from '@complete-web-app-boilerplate/core/typeorm';
import type { ${entity} } from './entities/index.js';
import { BaseService } from '@complete-web-app-boilerplate/core';
import type {
  Create${pascalName}Input,
  Update${pascalName}Input,
} from './${name}.schema.js';

export default class ${service} extends BaseService {
  readonly name = '${name}';

  constructor(
    protected readonly dataSource: DataSource,
    protected readonly repository: Repository<${entity}>
  ) {
    super(dataSource);
  }

  getAll(options?: FindManyOptions<${entity}>, manager?: EntityManager) {
    return this.withTransaction((manager) => {
      return this.resolveRepository(this.repository, manager).find(options);
    }, manager);
  }

  getOneById(id: ${entity}['id'], manager?: EntityManager) {
    return this.withTransaction((manager) => {
      return this.resolveRepository(this.repository, manager).findOneBy({ id });
    }, manager);
  }

  create(data: Create${pascalName}Input, manager?: EntityManager) {
    return this.withTransaction((manager) => {
      const repository = this.resolveRepository(this.repository, manager);

      return repository.save(repository.create(data));
    }, manager);
  }

  update(id: ${entity}['id'], data: Update${pascalName}Input, manager?: EntityManager) {
    return this.withTransaction((manager) => {
      const repository = this.resolveRepository(this.repository, manager);

      return repository.update(id, data);
    }, manager);
  }

  delete(id: ${entity}['id'], manager?: EntityManager) {
    return this.withTransaction((manager) => {
      return this.resolveRepository(this.repository, manager).delete({ id });
    }, manager);
  }
}
`,
    [`${name}.controller.ts`]: `import type { Request, Response } from '@complete-web-app-boilerplate/core';
import type z from 'zod';
import type {
  Create${pascalName}Input,
  ${pascalName}BaseSchema,
  ${pascalName}Schema,
  Update${pascalName}Input,
} from './${name}.schema.js';
import {
  BaseController,
  NotFoundError,
} from '@complete-web-app-boilerplate/core';
import type ${service} from './${name}.service.js';

export default class ${controller} extends BaseController<${service}> {
  readonly name = '${name}';

  constructor(protected readonly service: ${service}) {
    super(service);
  }

  getAll =
    (schema: { response: z.ZodType<${pascalName}BaseSchema> }) =>
    async (_request: Request, response: Response) => {
      const records = await this.service.getAll();

      response.json(
        records.map((record) => this.toResponse(schema.response, record))
      );
    };

  get =
    (schema: { response: z.ZodType<${pascalName}Schema> }) =>
    async (request: Request<{ id: string }>, response: Response) => {
      const id = this.parsePatchId(request.params.id);
      const record = await this.service.getOneById(id);

      if (!record)
        throw new NotFoundError(\`\${this.name} with ID \${id} not found\`);

      response.json(this.toResponse(schema.response, record));
    };

  create =
    (schema: {
      input: z.ZodType<Create${pascalName}Input>;
      response: z.ZodType<${pascalName}Schema>;
    }) =>
    async (request: Request, response: Response) => {
      const data = this.parseBody(schema.input, request.body);
      const record = await this.service.create(data);

      response.status(201).json(this.toResponse(schema.response, record));
    };

  update =
    (schema: { input: z.ZodType<Update${pascalName}Input> }) =>
    async (request: Request<{ id: string }>, response: Response) => {
      const id = this.parsePatchId(request.params.id);
      const data = this.parseBody(schema.input, request.body);

      await this.service.update(id, data);

      response.status(204).send();
    };

  delete = async (request: Request<{ id: string }>, response: Response) => {
    const id = this.parsePatchId(request.params.id);
    await this.service.delete(id);

    response.status(204).send();
  };
}
`,
    [`${name}.router.ts`]: `import { Router } from '@complete-web-app-boilerplate/core';
import type ${controller} from './${name}.controller.js';
import type ${pascalName}Module from './index.js';
import { paramIdSchema } from '@complete-web-app-boilerplate/shared/core/validation';
import z from 'zod';

export type Create${pascalName}RouterOptions = {
  name: string;
  routePath: string;
  controller: ${controller};
  schemas: ${pascalName}Module['schemas'];
};
export default function create${pascalName}Router({
  name,
  routePath,
  controller,
  schemas,
}: Create${pascalName}RouterOptions) {
  const router = new Router({
    name,
    routePath,
  });

  router.register({
    path: '/',
    method: 'get',
    handler: controller.getAll({
      response: schemas.${camelName}BaseSchema,
    }),
    summary: \`List ${resourceName} records.\`,
    operationId: \`list:\${name}\`,
    responses: {
      200: {
        description: \`List ${resourceName} records.\`,
        content: {
          'application/json': {
            schema: z.array(schemas.${camelName}BaseSchema),
          },
        },
      },
      ...router.commonErrors,
    },
    protected: true,
    documented: true,
  });

  router.register({
    path: '/:id',
    method: 'get',
    handler: controller.get({
      response: schemas.${camelName}Schema,
    }),
    summary: \`Get ${resourceName} details.\`,
    operationId: \`detail:\${name}\`,
    request: { params: paramIdSchema },
    protected: true,
    documented: true,
    responses: {
      200: {
        description: \`Get ${resourceName} details.\`,
        content: {
          'application/json': {
            schema: schemas.${camelName}Schema,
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
      input: schemas.create${pascalName}Schema,
      response: schemas.${camelName}Schema,
    }),
    summary: \`Create ${resourceName}.\`,
    operationId: \`create:\${name}\`,
    request: {
      body: {
        required: true,
        content: {
          'application/json': {
            schema: schemas.create${pascalName}Schema,
          },
        },
      },
    },
    responses: {
      201: {
        description: \`Created \${name}.\`,
        content: {
          'application/json': {
            schema: schemas.${camelName}Schema,
          },
        },
      },
      ...router.writeErrors,
    },
    protected: true,
    documented: true,
  });

  router.register({
    path: '/:id',
    method: 'patch',
    summary: \`Update ${resourceName}.\`,
    operationId: \`update:\${name}\`,
    request: {
      params: paramIdSchema,
      body: {
        required: true,
        content: {
          'application/json': {
            schema: schemas.update${pascalName}Schema,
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
      input: schemas.update${pascalName}Schema,
    }),
    protected: true,
    documented: true,
  });

  router.register({
    path: '/:id',
    method: 'delete',
    summary: \`Delete ${resourceName}.\`,
    operationId: \`delete:\${name}\`,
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
    documented: true,
  });

  return router;
}
`,
  };

  const createdDirectories: string[] = [];
  const createdFiles: string[] = [];

  try {
    await mkdir(lockDirectory);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    throw new Error(`Module generation is locked at "${lockDirectory}"`, {
      cause: error,
    });
  }

  try {
    if ((await readIfPresent(indexPath)) !== undefined) {
      throw new Error(`Module already exists at "${moduleDirectory}"`);
    }
    for (const directory of [
      moduleDirectory,
      join(moduleDirectory, 'entities'),
    ]) {
      try {
        await mkdir(directory);
        createdDirectories.push(directory);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;

        if (!(await lstat(directory)).isDirectory()) {
          throw new Error(`Module path "${directory}" is not a directory`, {
            cause: error,
          });
        }
      }
    }

    for (const [filename, contents] of Object.entries(apiFiles)) {
      const filePath = join(moduleDirectory, filename);
      let file;
      try {
        file = await open(filePath, 'wx');
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;

        if ((await lstat(filePath)).isFile()) continue;

        throw new Error(`Module file path "${filePath}" is not a file`, {
          cause: error,
        });
      }

      createdFiles.push(filePath);
      try {
        await file.writeFile(contents);
      } finally {
        await file.close();
      }
    }

    for (const filePath of createdFiles) {
      const contents = await readFile(filePath, 'utf8');
      const formatted = await formatFile(filePath, contents);

      if (formatted !== contents) await writeFile(filePath, formatted);
    }
  } catch (error) {
    try {
      await Promise.all(
        createdFiles.map((filePath) => rm(filePath, { force: true }))
      );
      for (const directory of createdDirectories.reverse()) {
        await rmdir(directory);
      }
    } catch (cleanupError) {
      throw new AggregateError(
        [error, cleanupError],
        `Could not generate or clean up module "${name}"`,
        { cause: cleanupError }
      );
    }
    throw error;
  } finally {
    await rmdir(lockDirectory);
  }

  return moduleDirectory;
};
