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
  'auth',
  'categories',
  'docs',
  'modules',
  'posts',
  'roles',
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

  const routePath = `${name}s`;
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
  const baseServiceAlias =
    service === 'BaseService' ? 'ServiceBase' : undefined;
  const baseServiceImport = baseServiceAlias
    ? `BaseService as ${baseServiceAlias}`
    : 'BaseService';
  const controller = `${pascalName}Controller`;
  const table = parts.join('_');
  const modulesDirectory = fileURLToPath(
    new URL('../../modules/', import.meta.url)
  );
  const moduleDirectory = join(modulesDirectory, name);
  const lockDirectory = join(modulesDirectory, `.${name}.generate.lock`);
  const indexPath = join(moduleDirectory, 'index.ts');
  const sharedModuleDirectory = fileURLToPath(
    new URL(
      `../../../../../packages/shared/src/modules/${name}/`,
      import.meta.url
    )
  );

  const sharedSchema = `import { z } from 'zod';
import { baseSchema } from '../../core/base.schema.js';
import { extendZodWithOpenApi } from '@asteasolutions/zod-to-openapi';

extendZodWithOpenApi(z);

export const ${camelName}BaseSchema = baseSchema.extend({
  name: z.string(),
}).openapi('${pascalName}Base');
export type ${pascalName}BaseSchema = z.infer<typeof ${camelName}BaseSchema>;
export const ${camelName}Schema = ${camelName}BaseSchema.extend({}).openapi('${pascalName}');
export type ${pascalName}Schema = z.infer<typeof ${camelName}Schema>;
export const create${pascalName}Schema = z.strictObject({
  name: z.string().trim().min(1).max(255),
});
export const update${pascalName}Schema = create${pascalName}Schema.partial();
export type Create${pascalName}Input = z.infer<typeof create${pascalName}Schema>;
export type Update${pascalName}Input = z.infer<typeof update${pascalName}Schema>;
`;

  const moduleIndex = `import type { DataSource } from 'typeorm';
import { ${pascalName}Entity } from './entities/index.js';
import ${pascalName}Service from './${name}.service.js';
import ${pascalName}Controller from './${name}.controller.js';
import ModuleBase, { type BaseModuleOptions } from '../../core/base.module.js';
import Router from '../../core/route.js';
import z from 'zod';
import {
  create${pascalName}Schema,
  ${camelName}BaseSchema,
  ${camelName}Schema,
  update${pascalName}Schema,
} from '@complete-web-app-boilerplate/shared/modules/${name}';

export interface ${pascalName}ModuleOptions extends BaseModuleOptions {
  routePath: string;
  dataSource: DataSource;
}
export default class ${pascalName}Module extends ModuleBase<
  ${pascalName}ModuleOptions,
  ${pascalName}Entity,
  ${pascalName}Service,
  ${pascalName}Controller
> {
  public readonly name = '${name}';
  public readonly routePath: string;
  public readonly service: ${pascalName}Service;
  public readonly controller: ${pascalName}Controller;
  public readonly router: Router;
  public readonly entities = {
    ${pascalName}Entity,
  };
  public readonly schema = {
    ${camelName}BaseSchema,
    ${camelName}Schema,
    create${pascalName}Schema,
    update${pascalName}Schema,
  };

  constructor(options: ${pascalName}ModuleOptions) {
    super(options);

    this.routePath = options.routePath;
    this.service = new ${pascalName}Service(
      options.dataSource.getRepository(this.entities.${pascalName}Entity)
    );
    this.controller = new ${pascalName}Controller(this.service);
    this.router = new Router({
      name: this.name,
      routePath: options.routePath,
    });

    const id = z.object({ id: z.string() });

    this.router.register({
      path: '/',
      method: 'get',
      handler: this.controller.getAll({
        response: this.schema.${camelName}BaseSchema,
      }),
      summary: \`Get all \${this.name}s.\`,
      operationId: \`list:\${this.name}\`,
      responses: {
        200: {
          description: \`Get all \${this.name}s.\`,
          content: {
            'application/json': {
              schema: z.array(this.schema.${camelName}BaseSchema),
            },
          },
        },
        ...this.router.commonErrors,
      },
      protected: true,
      documented: true,
    });
    this.router.register({
      path: '/:id',
      method: 'get',
      handler: this.controller.get({
        response: this.schema.${camelName}Schema,
      }),
      summary: \`Get details of a \${this.name}.\`,
      operationId: \`detail:\${this.name}\`,
      request: { params: id },
      protected: true,
      documented: true,
      responses: {
        200: {
          description: \`Get details of a \${this.name}.\`,
          content: {
            'application/json': {
              schema: this.schema.${camelName}Schema,
            },
          },
        },
        404: this.router.errors.notFound,
        ...this.router.commonErrors,
      },
    });
    this.router.register({
      path: '/',
      method: 'post',
      handler: this.controller.create({
        input: this.schema.create${pascalName}Schema,
        response: this.schema.${camelName}Schema,
      }),
      summary: \`Create \${this.name}.\`,
      operationId: \`create:\${this.name}\`,
      request: {
        body: {
          required: true,
          content: {
            'application/json': {
              schema: this.schema.create${pascalName}Schema,
            },
          },
        },
      },
      responses: {
        201: {
          description: \`Details of a \${this.name} created.\`,
          content: {
            'application/json': {
              schema: this.schema.${camelName}Schema,
            },
          },
        },
        ...this.router.writeErrors,
      },
      protected: true,
      documented: true,
    });
    this.router.register({
      path: '/:id',
      method: 'patch',
      summary: \`Update \${this.name}.\`,
      operationId: \`update:\${this.name}\`,
      request: {
        params: id,
        body: {
          required: true,
          content: {
            'application/json': {
              schema: this.schema.update${pascalName}Schema,
            },
          },
        },
      },
      responses: {
        204: { description: 'Request completed.' },
        404: this.router.errors.notFound,
        ...this.router.writeErrors,
      },
      handler: this.controller.update({
        input: this.schema.update${pascalName}Schema,
      }),
      protected: true,
      documented: true,
    });
    this.router.register({
      path: '/:id',
      method: 'delete',
      summary: \`Delete \${this.name}.\`,
      operationId: \`delete:\${this.name}\`,
      request: {
        params: id,
      },
      handler: this.controller.delete,
      responses: {
        204: { description: 'Resource deleted.' },
        404: this.router.errors.notFound,
        409: this.router.errors.conflict,
        ...this.router.commonErrors,
      },
      protected: true,
      documented: true,
    });
  }
}
`;

  const apiFiles = {
    'index.ts': moduleIndex,
    'entities/index.ts': `export { ${entity} } from './${name}.entity.js';\n`,
    [`entities/${name}.entity.ts`]: `import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../../core/base.entity.js';

@Entity('${table}')
export class ${entity} extends BaseEntity {
  @Column({ name: 'name', type: 'varchar', length: 255 })
  name: string;
}
`,
    [`${name}.service.ts`]: `import type { Repository } from 'typeorm';
import type { ${entity} } from './entities/index.js';
import { ${baseServiceImport} } from '../../core/base.service.js';

export default class ${service} extends ${baseServiceAlias ?? 'BaseService'}<${entity}, Repository<${entity}>> {
  readonly name = '${name}';

  constructor(readonly repository: Repository<${entity}>) {
    super(repository);
  }
}
`,
    [`${name}.controller.ts`]: `import type { Request, Response } from 'express';
import type z from 'zod';
import type { Create${pascalName}Input, ${pascalName}BaseSchema, ${pascalName}Schema, Update${pascalName}Input } from '@complete-web-app-boilerplate/shared/modules/${name}';
import ControllerBase from '../../core/base.controller.js';
import { NotFoundError } from '../../core/errors.js';
import { parseBody, parsePatchId } from '../../core/validation.js';
import { toResponse } from '../../core/response-serializer.js';
import type ${service} from './${name}.service.js';

export default class ${controller} extends ControllerBase<${service}> {
  readonly name = '${name}';

  constructor(protected readonly service: ${service}) { super(service); }

  getAll = (schema: { response: z.ZodType<${pascalName}BaseSchema> }) => async (_request: Request, response: Response) => {
    const records = await this.service.getAll();

    response.json(records.map((record) => toResponse(schema.response, record)));
  };

  get = (schema: { response: z.ZodType<${pascalName}Schema> }) => async (request: Request<{ id: string }>, response: Response) => {
    const record = await this.service.get(request.params.id);

    if (!record) throw new NotFoundError(\`\${this.name} with ID \${request.params.id} not found\`);

    response.json(toResponse(schema.response, record));
  };

  create = (schema: { input: z.ZodType<Create${pascalName}Input>; response: z.ZodType<${pascalName}Schema> }) => async (request: Request, response: Response) => {
    const data = parseBody(schema.input, request.body);
    const record = await this.service.create(data);

    response.status(201).json(toResponse(schema.response, record));
  };

  update = (schema: { input: z.ZodType<Update${pascalName}Input> }) => async (request: Request<{ id: string }>, response: Response) => {
    const id = parsePatchId(request.params.id);
    const data = parseBody(schema.input, request.body);

    await this.service.update(id, data);

    response.status(204).send();
  };

  delete = async (request: Request<{ id: string }>, response: Response) => {
    await this.service.delete(request.params.id);

    response.status(204).send();
  };
}
`,
  };

  const files = new Map(
    Object.entries(apiFiles).map(([filename, contents]) => [
      join(moduleDirectory, filename),
      contents,
    ])
  );
  files.set(join(sharedModuleDirectory, 'schema.ts'), sharedSchema);
  files.set(
    join(sharedModuleDirectory, 'index.ts'),
    `export * from './schema.js';\n`
  );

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
      sharedModuleDirectory,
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

    for (const [filePath, contents] of files) {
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
