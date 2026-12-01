import { createClient, SimpleError } from 'redis';
import type { AppConfig } from './types/app.types.js';

const createRedisClient = (redisConfig: AppConfig['redis']) => {
  const client = createClient({
    url: `redis://${redisConfig.host}:${redisConfig.port.toString()}`,
    username: redisConfig.username,
    password: redisConfig.password,
  });

  client.on('connect', () => {
    console.log('Redis Client connected');
  });

  client.on('error', (error) => {
    if (error instanceof SimpleError) {
      if (error.message.includes('WRONGPASS')) {
        console.error('Redis Client:', error.message);

        process.exit(1);

        return;
      } else if (error.message.includes('ECONNREFUSED')) {
        console.error('Redis Client:', error.message);

        process.exit(1);

        return;
      }

      return;
    } else if (error instanceof Error) {
      if (error.message.includes('ECONNREFUSED')) {
        console.error('Redis Client:', error.message);

        process.exit(1);

        return;
      }
    }

    console.log('Unknown Redis Client Error', error);
  });

  return client;
};

export default createRedisClient;
