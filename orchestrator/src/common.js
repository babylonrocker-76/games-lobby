// Utility condivise da orchestratore e guardia.
import crypto from 'node:crypto';

export function requiredEnv(name, minLen = 32) {
  const v = process.env[name];
  if (!v || v.length < minLen) {
    console.error(`[config] ${name} mancante o troppo corto (min ${minLen} caratteri)`);
    process.exit(1);
  }
  return v;
}

// confronto a tempo costante del token "Bearer"
export function checkBearer(req, token) {
  const h = req.headers.authorization || '';
  const given = h.startsWith('Bearer ') ? h.slice(7) : '';
  const a = crypto.createHash('sha256').update(given).digest();
  const b = crypto.createHash('sha256').update(token).digest();
  return crypto.timingSafeEqual(a, b) && given.length > 0;
}

export function send(res, status, body) {
  const data = body === undefined ? '' : JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(data);
}

// id dei giochi e dei container: solo caratteri sicuri
export const GAME_ID = /^[a-z0-9][a-z0-9-]{1,31}$/;
export const CONTAINER_ID = /^[a-f0-9]{12,64}$/;

export function log(event, data = {}) {
  console.log(JSON.stringify({ t: new Date().toISOString(), event, ...data }));
}
