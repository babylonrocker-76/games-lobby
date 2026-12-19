// Client dell'orchestratore interno (rete Docker "control", token condiviso).
import { config } from './config.js';
import { redis } from './redis.js';

const CACHE_KEY = 'cache:orch:servers';

async function call(method, path) {
  if (!config.orchUrl || !config.orchToken) {
    const err = new Error('Orchestratore non configurato.');
    err.status = 503;
    err.expose = true;
    throw err;
  }
  let r;
  try {
    r = await fetch(config.orchUrl + path, {
      method,
      headers: { Authorization: `Bearer ${config.orchToken}` },
      signal: AbortSignal.timeout(45_000),
    });
  } catch {
    const err = new Error('Orchestratore non raggiungibile.');
    err.status = 503;
    err.expose = true;
    throw err;
  }
  const body = await r.json().catch(() => ({}));
  if (!r.ok) {
    const err = new Error(body.error ? `Orchestratore: ${body.error}` : `Orchestratore: errore ${r.status}`);
    err.status = [400, 403, 404, 409, 429, 503].includes(r.status) ? r.status : 502;
    err.expose = true;
    throw err;
  }
  return body;
}

// stato dei server cachato in Redis per qualche secondo
export async function listServers() {
  const cached = await redis.get(CACHE_KEY);
  if (cached) return JSON.parse(cached);
  const { servers } = await call('GET', '/v1/servers');
  await redis.set(CACHE_KEY, JSON.stringify(servers), { EX: 3 });
  return servers;
}

export async function serverAction(game, action) {
  const res = await call('POST', `/v1/servers/${encodeURIComponent(game)}/${action}`);
  await redis.del(CACHE_KEY);
  return res;
}

// ---- aggiornamenti dei giochi dai loro repository (updater dietro l'orchestratore)
export const listUpdates = () => call('GET', '/v1/updates');
export const checkUpdates = () => call('POST', '/v1/updates/check');
export const updateJob = (game) => call('GET', `/v1/servers/${encodeURIComponent(game)}/update`);
export async function startUpdate(game) {
  const res = await call('POST', `/v1/servers/${encodeURIComponent(game)}/update`);
  await redis.del(CACHE_KEY);
  return res;
}
