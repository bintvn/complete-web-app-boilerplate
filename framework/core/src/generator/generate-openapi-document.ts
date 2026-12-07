import { app } from '../initialization.js';
import fs from 'node:fs';
import path from 'node:path';

export async function generateOpenapiDocument() {
  const server = app({ useCompiledFiles: true, listen: false });
  await server.initialize();

  try {
    if (!server.generateOpenapiDocument) {
      throw new Error('OpenAPI document generator is not initialized');
    }

    const openApiDocument = server.generateOpenapiDocument();
    const outputPath = path.resolve(process.cwd(), 'dist', 'openapi.json');

    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.writeFileSync(outputPath, JSON.stringify(openApiDocument), 'utf-8');

    console.log(`✅ ${outputPath}`);
  } finally {
    await server.shutdown('SIGINT', { exitProcess: false });
  }
}

generateOpenapiDocument().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
