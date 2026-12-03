try {
  if (import.meta.dirname.includes('dist')) {
    process.loadEnvFile('.env.production');

    console.log('Environment variables loaded from .env.production');
  } else {
    process.loadEnvFile('.env.development');

    console.log('Environment variables loaded from .env.development');
  }
} catch (error: unknown) {
  if (error instanceof Error) {
    if (error.message.includes('no such file or directory')) {
      console.warn(
        '⚠️  Warning: Environment variables file not found. Using default values.'
      );
    } else {
      console.error('❌ Error:', error.message);
      process.exit(1);
    }
  } else {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}
