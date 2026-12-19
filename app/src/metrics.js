// Metriche Prometheus della lobby (lette dallo stack di monitoring dell'edge stack).
//
// Sicurezza:
//  - le metriche NON passano mai da nginx/Traefik: sono servite da un server HTTP separato su
//    METRICS_PORT, raggiungibile solo dalla rete docker interna "edge-metrics" (Prometheus);
//  - ogni richiesta deve presentare il token METRICS_TOKEN (Authorization: Bearer), confrontato
//    a tempo costante; senza token configurato il server delle metriche non parte affatto;
//  - solo aggregati: nessun username, IP o id utente finisce nelle etichette.
import crypto from 'node:crypto';
import http from 'node:http';
import client from 'prom-client';
import { GAMES, GAME_IDS } from './games.js';

export const registry = new client.Registry();
client.collectDefaultMetrics({ register: registry });

const gameLabel = (id) => (Object.hasOwn(GAMES, id) ? id : 'altro');

// ------------------------------- HTTP ---------------------------------------
const httpDuration = new client.Histogram({
  name: 'lobby_http_request_duration_seconds',
  help: 'Durata delle richieste HTTP servite dalla lobby',
  labelNames: ['method', 'route', 'status'],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
  registers: [registry],
});

const METHODS = new Set(['GET', 'POST', 'HEAD', 'PUT', 'DELETE', 'PATCH', 'OPTIONS']);
// etichetta "route" a cardinalita' limitata: il percorso della rotta Express, mai l'URL reale
function routeOf(req) {
  if (req.route?.path) return `${req.baseUrl || ''}${req.route.path}`.slice(0, 64);
  if (req.originalUrl?.startsWith('/static/')) return '/static';
  return 'non-trovata';
}
export function httpMetrics(req, res, next) {
  const end = httpDuration.startTimer();
  res.once('finish', () => {
    end({
      method: METHODS.has(req.method) ? req.method : 'ALTRO',
      route: routeOf(req),
      status: `${Math.floor(res.statusCode / 100)}xx`,
    });
  });
  next();
}

// ---------------------------- autenticazione --------------------------------
const loginAttempts = new client.Counter({
  name: 'lobby_login_attempts_total',
  help: 'Tentativi di login (password) per esito',
  labelNames: ['result'],   // ok | need_2fa | failed | locked
  registers: [registry],
});
const twofaAttempts = new client.Counter({
  name: 'lobby_2fa_attempts_total',
  help: 'Secondo passaggio del login (codice 2FA o di recupero) per esito',
  labelNames: ['result'],   // ok | recovery_code | failed | locked | expired
  registers: [registry],
});
const authEvents = new client.Counter({
  name: 'lobby_auth_events_total',
  help: 'Eventi di sicurezza registrati nel database (auth_events)',
  labelNames: ['event'],
  registers: [registry],
});
const AUTH_EVENTS = new Set([
  'register', 'login', 'login_failed', 'login_password_ok', 'login_2fa', 'login_2fa_failed', 'login_recovery_code',
  'account_locked', 'logout', '2fa_enabled', '2fa_disabled', '2fa_recovery_regenerated', 'score_rejected',
]);

export const countLogin = (result) => loginAttempts.inc({ result });
export const count2fa = (result) => twofaAttempts.inc({ result });
export function countAuthEvent(event) {
  if (AUTH_EVENTS.has(event)) authEvents.inc({ event });
  else if (/^srv_(start|stop|update):/.test(event)) authEvents.inc({ event: event.split(':')[0] });
}

// -------------------------------- giochi ------------------------------------
const authChecks = new client.Counter({
  name: 'lobby_game_auth_checks_total',
  help: 'Controlli d\'accesso ai giochi esterni (forwardAuth di Traefik / auth_request di nginx)',
  labelNames: ['game', 'result'],   // allowed | anonymous | denied
  registers: [registry],
});
const launches = new client.Counter({
  name: 'lobby_game_launches_total',
  help: 'Giochi esterni aperti dalla lobby (pulsante GIOCA)',
  labelNames: ['game'],
  registers: [registry],
});
const runs = new client.Counter({
  name: 'lobby_game_runs_total',
  help: 'Partite dei giochi della lobby per fase',
  labelNames: ['game', 'phase'],    // started | finished | rejected
  registers: [registry],
});
const runDuration = new client.Histogram({
  name: 'lobby_game_run_duration_seconds',
  help: 'Durata delle partite concluse',
  labelNames: ['game'],
  buckets: [10, 30, 60, 120, 300, 600, 1200, 3600],
  registers: [registry],
});

export const countAuthCheck = (game, result) => authChecks.inc({ game: gameLabel(game), result });
export const countLaunch = (game) => launches.inc({ game: gameLabel(game) });
export const countRun = (game, phase) => runs.inc({ game: gameLabel(game), phase });
export const observeRunDuration = (game, ms) => runDuration.observe({ game: gameLabel(game) }, ms / 1000);

// ---------------------- valori letti a ogni raccolta ------------------------
// fn() restituisce i valori; gli errori (DB o Redis giu') non rompono /metrics: la serie
// lobby_metrics_collect_errors_total sale e il pannello resta all'ultimo valore.
const collectErrors = new client.Counter({
  name: 'lobby_metrics_collect_errors_total',
  help: 'Errori nel leggere gli aggregati della lobby durante una raccolta',
  labelNames: ['source'],
  registers: [registry],
});

let gaugeSource = null;
export function setGaugeSource(fn) { gaugeSource = fn; }

let cache = { at: 0, value: null };
async function snapshot() {
  if (!gaugeSource) return null;
  if (Date.now() - cache.at < 10_000 && cache.value) return cache.value;
  try {
    cache = { at: Date.now(), value: await gaugeSource() };
  } catch (e) {
    collectErrors.inc({ source: 'aggregati' });
    console.error('[metrics] aggregati non disponibili:', e.message);
  }
  return cache.value;
}

function gauge(name, help, labelNames, pick) {
  return new client.Gauge({
    name, help, labelNames, registers: [registry],
    async collect() {
      const s = await snapshot();
      if (!s) return;
      this.reset();
      pick(s, this);
    },
  });
}
gauge('lobby_users_online', 'Utenti attivi nella lobby negli ultimi 2 minuti o dentro un gioco esterno', [], (s, g) => g.set(s.online));
gauge('lobby_players_in_game', 'Giocatori in partita per gioco (heartbeat negli ultimi 90s; giochi esterni: richiesta negli ultimi 10 minuti)', ['game'], (s, g) => {
  for (const id of GAME_IDS) g.set({ game: id }, s.playing[id] || 0);
});
gauge('lobby_users', 'Utenti registrati per profilo', ['tier'], (s, g) => {
  for (const [tier, n] of Object.entries(s.usersByTier)) g.set({ tier }, n);
});
gauge('lobby_users_by_role', 'Utenti registrati per ruolo nella lobby (admin vince su premium/guest)', ['role'], (s, g) => {
  for (const [role, n] of Object.entries(s.usersByRole)) g.set({ role }, n);
});
gauge('lobby_users_2fa_enabled', 'Utenti con la verifica in due passaggi attiva', ['role'], (s, g) => {
  g.set({ role: 'admin' }, s.twofa.admin);
  g.set({ role: 'utente' }, s.twofa.user);
});
gauge('lobby_admins', 'Amministratori registrati', [], (s, g) => g.set(s.admins));
gauge('lobby_game_plays', 'Partite registrate in totale per gioco', ['game'], (s, g) => {
  for (const id of GAME_IDS) g.set({ game: id }, s.plays[id] || 0);
});

// ---------------------------- server /metrics -------------------------------
export function startMetricsServer({ port, token }) {
  if (!port || !token) {
    console.log('[metrics] METRICS_TOKEN non impostato: metriche disattivate');
    return null;
  }
  if (token.length < 32) {
    console.error('[metrics] METRICS_TOKEN troppo corto (minimo 32 caratteri): metriche disattivate');
    return null;
  }
  const expected = crypto.createHash('sha256').update(`Bearer ${token}`).digest();
  const server = http.createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const got = crypto.createHash('sha256').update(String(req.headers.authorization || '')).digest();
    if (!crypto.timingSafeEqual(got, expected)) {
      res.writeHead(401, { 'Content-Type': 'text/plain' });
      return res.end('non autorizzato\n');
    }
    if (req.method !== 'GET' || req.url.split('?')[0] !== '/metrics') {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      return res.end('non trovato\n');
    }
    try {
      const body = await registry.metrics();
      res.writeHead(200, { 'Content-Type': registry.contentType });
      return res.end(body);
    } catch (e) {
      console.error('[metrics]', e.message);
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      return res.end('errore\n');
    }
  });
  server.headersTimeout = 5_000;
  server.requestTimeout = 10_000;
  server.keepAliveTimeout = 30_000;
  server.maxHeadersCount = 20;
  server.listen(port, () => console.log(`[metrics] metriche Prometheus sulla porta ${port} (solo rete interna, con token)`));
  return server;
}
