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

let resolveReady;
// si risolve quando Redis e' connesso: chi usa Redis gia' all'import (rate limiter) aspetta questa promessa
export const redisReady = new Promise((r) => { resolveReady = r; });

export async function connectRedis() {
  if (!redis.isReady) {
    if (!redis.isOpen) await redis.connect();
    else await new Promise((r) => redis.once('ready', r)); // connessione gia' in corso
  }
  resolveReady();
}
