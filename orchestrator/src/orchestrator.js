// ORCHESTRATORE - servizio interno, NON esposto: lo chiama solo la lobby con un token.
// Accende e spegne i server dei giochi su richiesta, passando dalla guardia del socket Docker.
//   GET  /v1/servers                 stato dei server di gioco
//   POST /v1/servers/<gioco>/start   accende il server del gioco
//   POST /v1/servers/<gioco>/stop    spegne il server del gioco
//   GET  /v1/updates                 aggiornamenti disponibili dai repository dei giochi (via updater)
//   POST /v1/updates/check           ricontrolla adesso i repository
//   POST /v1/servers/<gioco>/update  aggiorna il gioco (git pull, build) e lo riavvia
//   GET  /v1/servers/<gioco>/update  avanzamento dell'aggiornamento
// Un gioco e' gestibile solo se: e' nella whitelist ALLOWED_GAMES e il suo container ha
// le etichette games-lobby.managed=true e games-lobby.game=<gioco>.
import http from 'node:http';
import { requiredEnv, checkBearer, send, GAME_ID, log } from './common.js';

const PORT = Number(process.env.PORT || 7000);
const TOKEN = requiredEnv('ORCH_TOKEN');
const GUARD_TOKEN = requiredEnv('GUARD_TOKEN');
const GUARD_URL = process.env.GUARD_URL || 'http://docker-guard:7100';
const ALLOWED = new Set((process.env.ALLOWED_GAMES || '').split(',').map((s) => s.trim()).filter((s) => GAME_ID.test(s)));
const UPDATER_URL = process.env.UPDATER_URL || '';
const UPDATER_TOKEN = process.env.UPDATER_TOKEN || '';
const COOLDOWN_MS = Number(process.env.ACTION_COOLDOWN_MS || 5000);
const lastAction = new Map(); // gioco -> timestamp: evita accensioni/spegnimenti a raffica

async function guard(method, path) {
  const r = await fetch(GUARD_URL + path, {
    method,
    headers: { Authorization: `Bearer ${GUARD_TOKEN}` },
    signal: AbortSignal.timeout(30_000),
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) {
    const err = new Error(body.error || `guardia: ${r.status}`);
    err.status = r.status === 404 ? 404 : 502;
    throw err;
  }
  return body;
}

async function servers() {
  const { containers } = await guard('GET', '/containers');
  return containers
    .filter((c) => c.game && ALLOWED.has(c.game))
    .map((c) => ({ game: c.game, title: c.title || c.game, container: c.name, state: c.state, status: c.status, _id: c.id }));
}

// updater facoltativo: senza URL e token la Sala macchine mostra solo accensione e spegnimento
async function updater(method, path) {
  if (!UPDATER_URL || !UPDATER_TOKEN) {
    const err = new Error('aggiornamenti non configurati (UPDATER_URL / UPDATER_TOKEN)');
    err.status = 503;
    throw err;
  }
  let r;
  try {
    r = await fetch(UPDATER_URL + path, { method, headers: { Authorization: `Bearer ${UPDATER_TOKEN}` }, signal: AbortSignal.timeout(30_000) });
  } catch {
    const err = new Error('updater non raggiungibile');
    err.status = 503;
    throw err;
  }
  const body = await r.json().catch(() => ({}));
  if (!r.ok) {
    const err = new Error(body.error || `updater: ${r.status}`);
    err.status = [400, 404, 409, 429].includes(r.status) ? r.status : 502;
    throw err;
  }
  return body;
}

const publicView = (s) => { const { _id, ...rest } = s; return rest; };

const server = http.createServer(async (req, res) => {
  try {
    if (req.url === '/healthz' && req.method === 'GET') return send(res, 200, { ok: true });
    if (!checkBearer(req, TOKEN)) return send(res, 401, { error: 'non autorizzato' });

    if (req.method === 'GET' && req.url === '/v1/servers') {
      return send(res, 200, { servers: (await servers()).map(publicView) });
    }

    if (req.method === 'GET' && req.url === '/v1/updates') {
      const r = await updater('GET', '/updates');
      return send(res, 200, { ...r, updates: r.updates.filter((u) => ALLOWED.has(u.game)) });
    }
    if (req.method === 'POST' && req.url === '/v1/updates/check') {
      return send(res, 202, await updater('POST', '/updates/check'));
    }
    const u = /^\/v1\/servers\/([^/]+)\/update$/.exec(req.url || '');
    if (u && (req.method === 'GET' || req.method === 'POST')) {
      const game = u[1];
      if (!GAME_ID.test(game) || !ALLOWED.has(game)) return send(res, 403, { error: 'gioco non in whitelist' });
      if (req.method === 'GET') return send(res, 200, await updater('GET', `/updates/${game}/job`));
      const r = await updater('POST', `/updates/${game}`);
      lastAction.set(game, Date.now());
      log('orchestrator_action', { action: 'update', game });
      return send(res, 202, r);
    }

    const m = /^\/v1\/servers\/([^/]+)\/(start|stop)$/.exec(req.url || '');
    if (req.method === 'POST' && m) {
      const [, game, action] = m;
      if (!GAME_ID.test(game) || !ALLOWED.has(game)) return send(res, 403, { error: 'gioco non in whitelist' });
      const now = Date.now();
      if (now - (lastAction.get(game) || 0) < COOLDOWN_MS) return send(res, 429, { error: 'attendi qualche secondo tra due comandi' });
      const target = (await servers()).find((s) => s.game === game);
      if (!target) return send(res, 404, { error: 'nessun container per questo gioco' });
      lastAction.set(game, now);
      const r = await guard('POST', `/containers/${target._id}/${action}`);
      const after = (await servers()).find((s) => s.game === game);
      log('orchestrator_action', { action, game, changed: r.changed });
      return send(res, 200, { ok: true, changed: r.changed, server: after ? publicView(after) : null });
    }

    return send(res, 404, { error: 'non trovato' });
  } catch (e) {
    log('orchestrator_error', { message: e.message });
    return send(res, e.status || 500, { error: e.status ? e.message : 'errore interno' });
  }
});

server.headersTimeout = 10_000;
server.requestTimeout = 40_000;
server.listen(PORT, () => log('orchestrator_listening', { port: PORT, allowed: [...ALLOWED] }));
process.on('SIGTERM', () => server.close(() => process.exit(0)));
