import { app } from '../initialization.js';
import fs from 'node:fs';
import path from 'node:path';

export async function generateOpenapiDocument() {
  const server = app();

  try {
    await server.initialize();

    if (server.generateOpenapiDocument) {
      const openApiDocument = server.generateOpenapiDocument();
      const outputPath = path.resolve(process.cwd(), 'dist', 'openapi.json');

      fs.mkdirSync(path.dirname(outputPath), { recursive: true });
      fs.writeFileSync(outputPath, JSON.stringify(openApiDocument), 'utf-8');

      console.log(`✅ ${outputPath}`);
    }
  } finally {
    await server.shutdown('SIGINT');
  }
}

generateOpenapiDocument().catch(console.error);
