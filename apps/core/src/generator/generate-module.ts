import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { generateModule } from './generator.js';
import { registerModule } from './register-module.js';

const moduleName = process.argv[2];

if (!moduleName) {
  console.error('❌ Error: Harap masukkan nama module!');
  console.log('Contoh: npm run generate:module nama-module');
  process.exit(1);
}

generateModule(moduleName)
  .then(async (moduleDirectory) => {
    console.log(`Module files are ready in ${moduleDirectory}`);
    const sharedDirectory = fileURLToPath(
      new URL('../../../../../packages/shared/', import.meta.url)
    );
    await new Promise<void>((resolve, reject) => {
      const build = spawn('npm run build', {
        cwd: sharedDirectory,
        shell: true,
        stdio: 'inherit',
      });
      build.once('error', reject);
      build.once('close', (code) => {
        if (code === 0) resolve();
        else
          reject(
            new Error(
              `Shared package build failed (exit code: ${String(code)})`
            )
          );
      });
    });
    try {
      await registerModule(moduleName);
    } catch (error) {
      throw new Error(
        `Module files were created, but registration failed. Register "${moduleName}" in apps/api/src/bootstrap.ts manually.`,
        { cause: error }
      );
    }
    console.log('Module registered in apps/api/src/bootstrap.ts.');
  })
  .catch((error: unknown) => {
    console.error('❌ Error:', error);
    process.exit(1);
  });
