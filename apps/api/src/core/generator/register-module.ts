import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import * as prettier from 'prettier';
import ts from 'typescript';

export async function registerModule(name: string): Promise<void> {
  const bootstrapPath = fileURLToPath(
    new URL('../../bootstrap.ts', import.meta.url)
  );
  const source = await readFile(bootstrapPath, 'utf8');
  const file = ts.createSourceFile(
    bootstrapPath,
    source,
    ts.ScriptTarget.Latest,
    true
  );
  const className = `${name
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('')}Module`;
  const variableName = className.charAt(0).toLowerCase() + className.slice(1);
  const declaration = file.statements
    .filter(ts.isVariableStatement)
    .flatMap((statement) => [...statement.declarationList.declarations])
    .find(
      (item) =>
        ts.isIdentifier(item.name) && item.name.text === 'createAppContainer'
    );
  const initializer = declaration?.initializer;

  if (
    !initializer ||
    !ts.isArrowFunction(initializer) ||
    !ts.isBlock(initializer.body)
  ) {
    throw new Error('Cannot locate createAppContainer in bootstrap.ts');
  }

  const returns = initializer.body.statements.filter(ts.isReturnStatement);
  const returnStatement = returns[0];
  const result = returnStatement?.expression;

  if (
    returns.length !== 1 ||
    !returnStatement ||
    !result ||
    !ts.isObjectLiteralExpression(result)
  ) {
    throw new Error('Cannot locate the module container in bootstrap.ts');
  }

  const importPath = `./modules/${name}/index.js`;

  if (
    file.statements.some(
      (statement) =>
        ts.isImportDeclaration(statement) &&
        ts.isStringLiteral(statement.moduleSpecifier) &&
        statement.moduleSpecifier.text === importPath
    )
  ) {
    throw new Error(`Module "${name}" is already imported in bootstrap.ts`);
  }

  const identifiers = new Set<string>();
  const visit = (node: ts.Node) => {
    if (ts.isIdentifier(node)) identifiers.add(node.text);
    ts.forEachChild(node, visit);
  };

  visit(file);

  if (identifiers.has(className) || identifiers.has(variableName)) {
    throw new Error(
      `Module names "${className}" or "${variableName}" already exist in bootstrap.ts`
    );
  }

  const previousStatement =
    initializer.body.statements[
      initializer.body.statements.indexOf(returnStatement) - 1
    ];
  const edits = [
    { position: 0, text: `import ${className} from '${importPath}';\n` },
    {
      position: previousStatement?.end ?? returnStatement.getStart(file),
      text: previousStatement
        ? `\nconst ${variableName} = new ${className}({ dataSource, routePath: '/${name}s' });`
        : `const ${variableName} = new ${className}({ dataSource, routePath: '/${name}s' });\n\n`,
    },
    {
      position: result.properties.at(-1)?.end ?? result.properties.pos,
      text: result.properties.length
        ? `,\n${variableName}`
        : `\n${variableName},`,
    },
  ].sort((a, b) => b.position - a.position);

  let updated = source;

  for (const edit of edits)
    updated =
      updated.slice(0, edit.position) +
      edit.text +
      updated.slice(edit.position);

  const config = await prettier.resolveConfig(bootstrapPath, {
    editorconfig: true,
  });

  updated = await prettier.format(updated, {
    ...config,
    filepath: bootstrapPath,
  });

  await writeFile(bootstrapPath, updated);
}
