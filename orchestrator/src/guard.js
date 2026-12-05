// DOCKER GUARD - unico processo con accesso al socket Docker.
// Espone SOLO tre operazioni, e solo sui container con l'etichetta games-lobby.managed=true:
//   GET  /containers               elenco dei container gestiti
//   POST /containers/<id>/start    avvio
//   POST /containers/<id>/stop     arresto
// Tutto il resto dell'API Docker (create, exec, delete, inspect, archive, images, ...) e' irraggiungibile.
import http from 'node:http';
import { requiredEnv, checkBearer, send, CONTAINER_ID, log } from './common.js';

const PORT = Number(process.env.PORT || 7100);
const SOCKET = process.env.DOCKER_SOCKET || '/var/run/docker.sock';
const TOKEN = requiredEnv('GUARD_TOKEN');
const LABEL = 'games-lobby.managed=true';

function docker(method, path) {
  return new Promise((resolve, reject) => {
    const req = http.request({ socketPath: SOCKET, method, path, timeout: 20_000, headers: { Host: 'docker' } }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { body += c; if (body.length > 2_000_000) req.destroy(new Error('risposta troppo grande')); });
      res.on('end', () => resolve({ status: res.statusCode, body }));
    });
    req.on('timeout', () => req.destroy(new Error('timeout Docker')));
    req.on('error', reject);
    req.end();
  });
}

async function listManaged() {
  const filters = encodeURIComponent(JSON.stringify({ label: [LABEL] }));
  const r = await docker('GET', `/containers/json?all=1&filters=${filters}`);
  if (r.status !== 200) throw new Error(`Docker ha risposto ${r.status}`);
  return JSON.parse(r.body).map((c) => ({
    id: c.Id,
    name: (c.Names?.[0] || '').replace(/^\//, ''),
    game: c.Labels?.['games-lobby.game'] || null,
    title: c.Labels?.['games-lobby.title'] || null,
    state: c.State,            // running, exited, created, ...
    status: c.Status,          // es. "Up 5 minutes"
  }));
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.url === '/healthz' && req.method === 'GET') return send(res, 200, { ok: true });
    if (!checkBearer(req, TOKEN)) return send(res, 401, { error: 'non autorizzato' });

    if (req.method === 'GET' && req.url === '/containers') {
      return send(res, 200, { containers: await listManaged() });
    }

    const m = /^\/containers\/([^/]+)\/(start|stop)$/.exec(req.url || '');
    if (req.method === 'POST' && m) {
      const [, id, action] = m;
      if (!CONTAINER_ID.test(id)) return send(res, 400, { error: 'id non valido' });
      // il container deve essere tra quelli gestiti (etichetta verificata da Docker, non dal client)
      const target = (await listManaged()).find((c) => c.id === id);
      if (!target) return send(res, 404, { error: 'container non gestito' });
      const path = action === 'start' ? `/containers/${id}/start` : `/containers/${id}/stop?t=15`;
      const r = await docker('POST', path);
      if (r.status !== 204 && r.status !== 304) {
        log('guard_error', { action, id: id.slice(0, 12), status: r.status });
        return send(res, 502, { error: `Docker ha risposto ${r.status}` });
      }
      log('guard_action', { action, container: target.name });
      return send(res, 200, { ok: true, changed: r.status === 204 });
    }

    return send(res, 403, { error: 'operazione non consentita' });
  } catch (e) {
    log('guard_exception', { message: e.message });
    return send(res, 500, { error: 'errore interno' });
  }
});

server.headersTimeout = 10_000;
server.requestTimeout = 30_000;
server.maxHeadersCount = 30;
server.listen(PORT, () => log('guard_listening', { port: PORT }));
process.on('SIGTERM', () => server.close(() => process.exit(0)));
