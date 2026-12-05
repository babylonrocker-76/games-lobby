import { createClient } from 'redis';
import { config } from './config.js';

export const redis = createClient({
  url: config.redisUrl,
  socket: {
    connectTimeout: 5_000,
    reconnectStrategy: (retries) => Math.min(retries * 200, 5_000),
  },
});

redis.on('error', (err) => console.error('[redis] errore:', err.message));

export async function connectRedis() {
  if (!redis.isOpen) await redis.connect();
}
