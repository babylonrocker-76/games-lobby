import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import session from 'express-session';
import { RedisStore } from 'connect-redis';
import { z } from 'zod';

import { config } from './config.js';
import { migrate, pool } from './db.js';
import { redis, connectRedis } from './redis.js';
import { CATEGORIES, GAMES, GAME_IDS, canPlay, canLaunch, isPlayable, userRole, publicGame, externalLaunch } from './games.js';
import { issuePass, userIdFromPass, passDomain } from './gamepass.js';
import { getUserCached, metricsSnapshot } from './stats.js';
import {
  httpMetrics, startMetricsServer, setGaugeSource, countAuthCheck, countLaunch, countAuthEvent,
} from './metrics.js';
import {
  securityHeaders, permissionsPolicy, noStore, globalLimiter, apiLimiter, loginLimiter,
  registerLimiter, scoreLimiter, adminLimiter, csrfProtection, issueCsrfToken, requireJson,
  twofaLimiter, twofaSetupLimiter, chatLimiter, dmLimiter, forumLimiter,
} from './security.js';
import { listMessages, postMessage, deleteMessage, MAX_LEN as CHAT_MAX_LEN } from './chat.js';
import { listConversations, readConversation, sendMessage, setBlocked } from './dm.js';
import * as forum from './forum.js';
import { SCHEMA as FORUM_SCHEMA } from './forum.js';
import {
  initAuth, register, login, logout, requireAuthApi, requireAuthPage, optionalUser, verify2fa, checkPassword, logEvent,
} from './auth.js';
import * as twofa from './twofa.js';
import { invalidateUser } from './stats.js';
import { listServers, serverAction, listUpdates, checkUpdates, updateJob, startUpdate } from './orchestrator.js';
import { q } from './db.js';
import {
  lobbyStats, leaderboard, startRun, finishRun, heartbeat, touchExternalPlay, getPersonalBests, warmUpCache, startServerMonitor,
  onlinePlayers,
} from './stats.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(__dirname, '..', 'public');
const SESSION_COOKIE = config.isProd ? '__Host-sid' : 'sid';

// All'avvio (soprattutto su un'installazione nuova) DB e Redis possono metterci qualche
// secondo in piu' a essere pronti: si riprova con pazienza invece di uscire subito.
async function retry(name, fn, attempts = 30) {
  for (let i = 1; ; i++) {
    try { return await fn(); } catch (err) {
      // password sbagliata: inutile riprovare, serve un messaggio chiaro
      if (err.code === '28P01' || /WRONGPASS|NOAUTH|invalid username-password/i.test(err.message)) {
        console.error(`[avvio] ${name}: PASSWORD RIFIUTATA. Il volume dati e' stato creato con un altro .env `
          + "(nuova installazione sopra dati vecchi). Soluzioni: rimettere il vecchio .env, oppure "
          + "`docker compose down -v` per ripartire da zero (cancella i dati).");
        throw err;
      }
      if (i >= attempts) throw err;
      console.error(`[avvio] ${name} non pronto (${err.message}), nuovo tentativo ${i}/${attempts}...`);
      await new Promise((r) => setTimeout(r, Math.min(1000 * i, 5000)));
    }
  }
}
await retry('redis', connectRedis);
await retry('database', () => migrate(FORUM_SCHEMA));
await initAuth();
await warmUpCache();
startServerMonitor();
setGaugeSource(metricsSnapshot);
const metricsServer = startMetricsServer({ port: config.metricsPort, token: config.metricsToken });

const app = express();
app.set('trust proxy', config.trustProxy);
app.set('sessionCookieName', SESSION_COOKIE);
app.disable('x-powered-by');
app.set('etag', false);

// healthcheck interno (non esposto da nginx con informazioni sensibili)
app.get('/healthz', async (_req, res) => {
  try {
    await Promise.all([redis.ping(), pool.query('SELECT 1')]);
    res.json({ ok: true });
  } catch {
    res.status(503).json({ ok: false });
  }
});

app.use(httpMetrics);
app.use(securityHeaders);
app.use(permissionsPolicy);
app.use(globalLimiter);

// asset statici (solo lettura, nessun listing di directory, niente dotfile).
// JS e CSS vengono sempre rivalidati (ETag -> 304): dopo un aggiornamento il browser
// non resta con script vecchi in cache (es. pannello admin che non compare).
// Font e immagini cambiano di rado e restano in cache per un giorno.
app.use('/static', express.static(path.join(PUBLIC, 'static'), {
  dotfiles: 'deny', index: false, redirect: false, fallthrough: false, etag: true, lastModified: true,
  setHeaders(res, filePath) {
    res.setHeader('Cache-Control', /\.(js|css|html)$/.test(filePath) ? 'no-cache' : 'public, max-age=86400');
  },
}));

app.use(session({
  name: SESSION_COOKIE,
  store: new RedisStore({ client: redis, prefix: 'sess:', ttl: config.sessionTtlSeconds }),
  secret: config.sessionSecret,
  resave: false,
  saveUninitialized: false,  // nessuna sessione per visitatori anonimi (anti-DoS sulla memoria)
  rolling: true,
  unset: 'destroy',
  cookie: {
    httpOnly: true,
    secure: config.isProd,
    sameSite: 'strict',
    path: '/',
    maxAge: config.sessionTtlSeconds * 1000,
  },
}));

// body parser con limiti stretti; il forum ha testi piu' lunghi (3000 caratteri) e un tetto un po' piu' alto,
// comunque sotto il client_max_body_size di nginx (16k)
const jsonSmall = express.json({ limit: '4kb', strict: true, type: 'application/json' });
const jsonForum = express.json({ limit: '15kb', strict: true, type: 'application/json' });
app.use((req, res, next) => (req.path.startsWith('/api/forum/') ? jsonForum : jsonSmall)(req, res, next));

// ------------------------------- pagine -------------------------------------
const sendPage = (file) => (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.sendFile(path.join(PUBLIC, file));
};

app.get('/', sendPage('index.html'));
app.get('/lobby', requireAuthPage, sendPage('lobby.html'));
app.get('/forum', requireAuthPage, sendPage('forum.html'));

// Controllo d'accesso per i giochi esterni, chiamato a ogni richiesta verso il gioco:
//  - da nginx (auth_request, modalita' LAN): 204 = ok, 401 = non loggato, 403 = non autorizzato;
//  - da Traefik (forwardAuth, ?redirect=1): 204 = ok, altrimenti 302 verso il login o la lobby.
// Vale la sessione della lobby oppure il pass del gioco (sottodominio, vedi gamepass.js).
app.get('/auth-check/:gameId', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const game = Object.hasOwn(GAMES, req.params.gameId) ? GAMES[req.params.gameId] : null;
  if (!game) return res.sendStatus(404);
  let user = await optionalUser(req);
  if (!user) {
    const uid = await userIdFromPass(req, game.id);
    if (uid) user = await getUserCached(uid);
  }
  const redirect = req.query.redirect === '1';
  const origin = config.allowedOrigins[0];
  if (!user) {
    countAuthCheck(game.id, 'anonymous');
    return redirect ? res.redirect(302, `${origin}/?login=1`) : res.sendStatus(401);
  }
  if (!canLaunch(user, game) || twofa.mustSetup(user)) {
    countAuthCheck(game.id, 'denied');
    return redirect ? res.redirect(302, `${origin}/lobby?locked=${encodeURIComponent(game.id)}`) : res.sendStatus(403);
  }
  countAuthCheck(game.id, 'allowed');
  // il gioco esterno non manda heartbeat: ogni richiesta autorizzata conta come "sta giocando"
  touchExternalPlay(user.id, game.id).catch(() => {});
  return res.sendStatus(204);
});

// GIOCA su un gioco esterno con pass: crea il pass per quel gioco e apre il gioco
app.get('/launch/:gameId', requireAuthPage, async (req, res) => {
  const game = Object.hasOwn(GAMES, req.params.gameId) ? GAMES[req.params.gameId] : null;
  const launch = game && externalLaunch(game);
  if (!launch?.url || twofa.mustSetup(req.user)) return res.redirect(303, '/lobby');
  if (!canLaunch(req.user, game)) return res.redirect(303, '/lobby?locked=' + encodeURIComponent(game.id));
  if (launch.pass) {
    if (!passDomain) {
      console.error('[config] GAME_PASS_DOMAIN mancante: impossibile aprire ' + game.id);
      return res.redirect(303, '/lobby');
    }
    await issuePass(req, res, game.id);
  }
  countLaunch(game.id);
  res.setHeader('Cache-Control', 'no-store');
  return res.redirect(303, launch.url);
});
app.get('/play/:gameId', requireAuthPage, (req, res, next) => {
  const game = Object.hasOwn(GAMES, req.params.gameId) ? GAMES[req.params.gameId] : null;
  if (!game || !isPlayable(game) || twofa.mustSetup(req.user)) return res.redirect(303, '/lobby');
  if (!canPlay(req.user, game)) return res.redirect(303, '/lobby?locked=' + encodeURIComponent(game.id));
  return sendPage('play.html')(req, res, next);
});

// --------------------------------- API --------------------------------------
const api = express.Router();
api.use(noStore, apiLimiter, requireJson, csrfProtection);

api.get('/csrf', (req, res) => res.json({ token: issueCsrfToken(req, res) }));

api.post('/auth/register', registerLimiter, register);
api.post('/auth/login', loginLimiter, login);
api.post('/auth/logout', logout);
api.post('/auth/2fa', twofaLimiter, verify2fa);

// ---- verifica in due passaggi: stato, attivazione, codici di recupero, disattivazione ----
const twofaCode = z.strictObject({ code: z.string().trim().min(6).max(16) });
const twofaDisable = z.strictObject({ code: z.string().trim().min(6).max(16), password: z.string().min(1).max(128) });

api.get('/2fa/status', requireAuthApi, async (req, res) => res.json(await twofa.status(req.user)));
api.post('/2fa/setup', requireAuthApi, twofaSetupLimiter, async (req, res) => {
  if (req.user.totpEnabled) return res.status(409).json({ error: 'La verifica in due passaggi e\' gia\' attiva.' });
  return res.json(await twofa.beginSetup(req.user));
});
api.post('/2fa/enable', requireAuthApi, twofaLimiter, async (req, res) => {
  const parsed = twofaCode.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Codice non valido.' });
  const r = await twofa.finishSetup(req.user, parsed.data.code);
  if (r.error) return res.status(400).json({ error: r.error });
  await invalidateUser(req.user.id);
  await logEvent(req.user.id, '2fa_enabled', req.ip);
  return res.json({ ok: true, recoveryCodes: r.recoveryCodes });
});
api.post('/2fa/recovery-codes', requireAuthApi, twofaLimiter, async (req, res) => {
  const parsed = twofaCode.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Codice non valido.' });
  if (!(await twofa.verifyCode(req.user.id, parsed.data.code)).ok) return res.status(401).json({ error: 'Codice non valido.' });
  const codes = await twofa.newRecovery(req.user);
  await logEvent(req.user.id, '2fa_recovery_regenerated', req.ip);
  return res.json({ ok: true, recoveryCodes: codes });
});
api.post('/2fa/disable', requireAuthApi, twofaLimiter, async (req, res) => {
  if (twofa.isRequiredFor(req.user)) return res.status(403).json({ error: 'Per il tuo account la verifica in due passaggi e\' obbligatoria.' });
  const parsed = twofaDisable.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Dati non validi.' });
  const okPw = await checkPassword(req.user.id, parsed.data.password);
  const okCode = okPw && (await twofa.verifyCode(req.user.id, parsed.data.code)).ok;
  if (!okPw || !okCode) return res.status(401).json({ error: 'Password o codice non validi.' });
  await twofa.disable(req.user);
  await invalidateUser(req.user.id);
  await logEvent(req.user.id, '2fa_disabled', req.ip);
  return res.json({ ok: true });
});

api.get('/session', async (req, res) => {
  const user = await optionalUser(req);
  res.json({ authenticated: Boolean(user), user: user ? { username: user.username, tier: user.tier, role: userRole(user) } : null });
});

api.get('/games', (_req, res) => res.json({ games: GAME_IDS.map((id) => publicGame(GAMES[id])), categories: CATEGORIES }));

// Statistiche pubbliche della home (solo aggregati)
api.get('/stats/public', async (_req, res) => {
  const s = await lobbyStats();
  res.json({ online: s.online, players: s.players, totalPlays: s.totalPlays });
});

api.get('/me', requireAuthApi, async (req, res) => {
  const bests = await getPersonalBests(req.user.id);
  res.json({
    user: { username: req.user.username, tier: req.user.tier, role: userRole(req.user), isAdmin: req.user.isAdmin === true, createdAt: req.user.createdAt },
    twofa: { enabled: req.user.totpEnabled === true, required: twofa.isRequiredFor(req.user), mustSetup: twofa.mustSetup(req.user) },
    bests,
  });
});

api.get('/lobby/stats', requireAuthApi, async (_req, res) => res.json(await lobbyStats()));

const gameParam = z.enum(GAME_IDS);
const runSchema = z.strictObject({ runId: z.string().regex(/^[A-Za-z0-9_-]{24}$/) });
const finishSchema = z.strictObject({
  runId: z.string().regex(/^[A-Za-z0-9_-]{24}$/),
  score: z.number().int().min(0).max(10_000_000),
});

function resolveGame(req, res) {
  const parsed = gameParam.safeParse(req.params.gameId);
  if (!parsed.success) {
    res.status(404).json({ error: 'Gioco inesistente.' });
    return null;
  }
  const game = GAMES[parsed.data];
  if (!isPlayable(game)) {
    res.status(409).json({ error: 'Gioco in arrivo: non ancora disponibile.' });
    return null;
  }
  if (req.user && !canPlay(req.user, game)) {
    res.status(403).json({ error: 'Gioco riservato agli utenti PREMIUM.' });
    return null;
  }
  return game;
}

api.get('/games/:gameId/leaderboard', requireAuthApi, async (req, res) => {
  const parsed = gameParam.safeParse(req.params.gameId);
  if (!parsed.success) return res.status(404).json({ error: 'Gioco inesistente.' });
  return res.json({ leaderboard: await leaderboard(parsed.data) });
});

api.post('/games/:gameId/start', requireAuthApi, scoreLimiter, async (req, res) => {
  const game = resolveGame(req, res);
  if (!game) return undefined;
  return res.json({ runId: await startRun(req.user, game.id), game: publicGame(game) });
});

api.post('/games/:gameId/heartbeat', requireAuthApi, async (req, res) => {
  const game = resolveGame(req, res);
  if (!game) return undefined;
  const parsed = runSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Richiesta non valida.' });
  return res.json({ ok: await heartbeat(req.user, game.id, parsed.data.runId) });
});

api.post('/games/:gameId/finish', requireAuthApi, scoreLimiter, async (req, res) => {
  const game = resolveGame(req, res);
  if (!game) return undefined;
  const parsed = finishSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Richiesta non valida.' });
  return res.json(await finishRun(req.user, game.id, parsed.data.runId, parsed.data.score));
});

// ------------------------ amministrazione: sala macchine --------------------
function requireAdmin(req, res, next) {
  if (req.user?.isAdmin !== true) return res.status(403).json({ error: 'Riservato agli amministratori.' });
  return next();
}

// ---------------------------- chat pubblica ---------------------------------
const chatPost = z.strictObject({ text: z.string().max(CHAT_MAX_LEN * 4) });
const chatId = z.string().regex(/^[A-Za-z0-9_-]{12}$/);

api.get('/chat', requireAuthApi, async (_req, res) => res.json({ messages: await listMessages(), maxLen: CHAT_MAX_LEN }));

api.post('/chat', requireAuthApi, chatLimiter, async (req, res) => {
  const parsed = chatPost.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Messaggio non valido.' });
  const r = await postMessage(req.user, userRole(req.user), parsed.data.text);
  if (r.error) return res.status(r.status).json({ error: r.error });
  return res.json({ message: r.message });
});

api.post('/chat/:id/delete', requireAuthApi, requireAdmin, adminLimiter, async (req, res) => {
  const id = chatId.safeParse(req.params.id);
  if (!id.success) return res.status(400).json({ error: 'Richiesta non valida.' });
  const removed = await deleteMessage(id.data);
  if (removed) await logEvent(req.user.id, 'chat_delete', req.ip);
  return res.json({ ok: removed });
});

// -------------------------------- forum -------------------------------------
const forumSection = z.enum(forum.SECTION_IDS);
const forumId = z.coerce.number().int().min(1).max(Number.MAX_SAFE_INTEGER);
const forumPage = z.union([z.literal('last'), z.coerce.number().int().min(1).max(10_000)]).catch(1);
const forumNew = z.strictObject({ title: z.string().max(forum.TITLE_MAX * 4), body: z.string().max(forum.BODY_MAX * 4) });
const forumReply = z.strictObject({ body: z.string().max(forum.BODY_MAX * 4) });
const forumFlag = z.strictObject({ value: z.boolean() });
const forumOut = (res, r) => (r.error ? res.status(r.status).json({ error: r.error }) : res.json(r));
function forumParam(schema, value, res, what = 'Non trovato.') {
  const p = schema.safeParse(value);
  if (!p.success) { res.status(404).json({ error: what }); return null; }
  return p.data;
}

api.get('/forum', requireAuthApi, async (_req, res) => res.json(await forum.overview()));
api.get('/forum/latest', requireAuthApi, async (_req, res) => res.json({ threads: await forum.latest(5) }));

api.get('/forum/s/:section', requireAuthApi, async (req, res) => {
  const section = forumParam(forumSection, req.params.section, res, 'Sezione inesistente.');
  if (!section) return undefined;
  const page = forumPage.parse(req.query.page ?? 1);
  return res.json(await forum.listThreads(req.user, section, page === 'last' ? 1 : page));
});

api.post('/forum/s/:section', requireAuthApi, forumLimiter, async (req, res) => {
  const section = forumParam(forumSection, req.params.section, res, 'Sezione inesistente.');
  if (!section) return undefined;
  const parsed = forumNew.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Richiesta non valida.' });
  return forumOut(res, await forum.createThread(req.user, section, parsed.data.title, parsed.data.body));
});

api.get('/forum/t/:id', requireAuthApi, async (req, res) => {
  const id = forumParam(forumId, req.params.id, res, 'Discussione inesistente.');
  if (!id) return undefined;
  return forumOut(res, await forum.readThread(req.user, id, forumPage.parse(req.query.page ?? 1)));
});

api.post('/forum/t/:id', requireAuthApi, forumLimiter, async (req, res) => {
  const id = forumParam(forumId, req.params.id, res, 'Discussione inesistente.');
  if (!id) return undefined;
  const parsed = forumReply.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Richiesta non valida.' });
  return forumOut(res, await forum.reply(req.user, id, parsed.data.body));
});

api.post('/forum/t/:id/delete', requireAuthApi, forumLimiter, async (req, res) => {
  const id = forumParam(forumId, req.params.id, res, 'Discussione inesistente.');
  if (!id) return undefined;
  const r = await forum.deleteThread(req.user, id);
  if (r.byMod) await logEvent(req.user.id, 'forum_thread_delete', req.ip);
  return forumOut(res, r);
});

for (const [action, flag] of [['pin', 'pinned'], ['lock', 'locked']]) {
  api.post(`/forum/t/:id/${action}`, requireAuthApi, requireAdmin, adminLimiter, async (req, res) => {
    const id = forumParam(forumId, req.params.id, res, 'Discussione inesistente.');
    if (!id) return undefined;
    const parsed = forumFlag.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Richiesta non valida.' });
    const r = await forum.setFlag(id, flag, parsed.data.value);
    if (!r.error) await logEvent(req.user.id, `forum_${action}_${parsed.data.value ? 'on' : 'off'}`, req.ip);
    return forumOut(res, r);
  });
}

api.post('/forum/p/:id/delete', requireAuthApi, forumLimiter, async (req, res) => {
  const id = forumParam(forumId, req.params.id, res, 'Messaggio inesistente.');
  if (!id) return undefined;
  const r = await forum.deletePost(req.user, id);
  if (r.byMod) await logEvent(req.user.id, 'forum_post_delete', req.ip);
  return forumOut(res, r);
});

// --------------------------- messaggi privati -------------------------------
const dmUser = z.string().regex(/^[A-Za-z0-9_]{3,20}$/);
const dmBlock = z.strictObject({ blocked: z.boolean() });

function dmPeer(req, res) {
  const p = dmUser.safeParse(req.params.username);
  if (!p.success) { res.status(404).json({ error: 'Giocatore inesistente.' }); return null; }
  return p.data;
}
const dmReply = (res, r) => (r.error ? res.status(r.status).json({ error: r.error }) : res.json(r));

api.get('/dm', requireAuthApi, async (req, res) => res.json(await listConversations(req.user)));

api.get('/dm/:username', requireAuthApi, async (req, res) => {
  const peer = dmPeer(req, res);
  if (!peer) return undefined;
  return dmReply(res, await readConversation(req.user, peer));
});

api.post('/dm/:username', requireAuthApi, dmLimiter, async (req, res) => {
  const peer = dmPeer(req, res);
  if (!peer) return undefined;
  const parsed = chatPost.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Messaggio non valido.' });
  return dmReply(res, await sendMessage(req.user, peer, parsed.data.text));
});

api.post('/dm/:username/block', requireAuthApi, dmLimiter, async (req, res) => {
  const peer = dmPeer(req, res);
  if (!peer) return undefined;
  const parsed = dmBlock.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Richiesta non valida.' });
  return dmReply(res, await setBlocked(req.user, peer, parsed.data.blocked));
});

// Chi e' online, per scegliere a chi scrivere: solo nome e ruolo (cosa sta giocando resta agli admin)
api.get('/players/online', requireAuthApi, async (req, res) => {
  const players = (await onlinePlayers())
    .filter((p) => p.username !== req.user.username)
    .map((p) => ({ user: p.username, role: p.role }))
    .sort((a, b) => a.user.localeCompare(b.user));
  res.json({ players });
});

api.get('/admin/online', requireAuthApi, requireAdmin, adminLimiter, async (_req, res) => {
  res.json({ players: await onlinePlayers() });
});

api.get('/admin/servers', requireAuthApi, requireAdmin, adminLimiter, async (_req, res) => {
  res.json({ servers: await listServers() });
});

const serverGame = z.string().regex(/^[a-z0-9][a-z0-9-]{1,31}$/);
// prima della rotta generica :game/:action, che altrimenti cattura anche "update" e la rifiuta
api.post('/admin/servers/:game/update', requireAuthApi, requireAdmin, adminLimiter, async (req, res) => {
  const game = serverGame.safeParse(req.params.game);
  if (!game.success) return res.status(400).json({ error: 'Richiesta non valida.' });
  const result = await startUpdate(game.data);
  countAuthEvent(`srv_update:${game.data}`);
  await q('INSERT INTO auth_events (user_id, event, ip) VALUES ($1, $2, $3)', [
    req.user.id, `srv_update:${game.data}`.slice(0, 32), req.ip || null,
  ]);
  return res.json(result);
});

api.post('/admin/servers/:game/:action', requireAuthApi, requireAdmin, adminLimiter, async (req, res) => {
  const game = serverGame.safeParse(req.params.game);
  const action = z.enum(['start', 'stop']).safeParse(req.params.action);
  if (!game.success || !action.success) return res.status(400).json({ error: 'Richiesta non valida.' });
  const result = await serverAction(game.data, action.data);
  countAuthEvent(`srv_${action.data}:${game.data}`);
  await q('INSERT INTO auth_events (user_id, event, ip) VALUES ($1, $2, $3)', [
    req.user.id, `srv_${action.data}:${game.data}`.slice(0, 32), req.ip || null,
  ]);
  return res.json(result);
});

// aggiornamenti dei server dei giochi dai loro repository git (controllo, git pull + build, riavvio)
api.get('/admin/updates', requireAuthApi, requireAdmin, adminLimiter, async (_req, res) => res.json(await listUpdates()));

api.post('/admin/updates/check', requireAuthApi, requireAdmin, adminLimiter, async (_req, res) => res.json(await checkUpdates()));

api.get('/admin/servers/:game/update', requireAuthApi, requireAdmin, adminLimiter, async (req, res) => {
  const game = serverGame.safeParse(req.params.game);
  if (!game.success) return res.status(400).json({ error: 'Richiesta non valida.' });
  return res.json(await updateJob(game.data));
});

app.use('/api', api);

// ------------------------------ 404 / errori --------------------------------
app.use((req, res) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'Non trovato.' });
  return res.status(404).sendFile(path.join(PUBLIC, '404.html'));
});

// nessun dettaglio interno (stack trace, query) viene mai restituito al client
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, _next) => {
  const status = Number.isInteger(err.status) && err.status >= 400 && err.status < 600 ? err.status : 500;
  if (status >= 500) console.error('[error]', req.method, req.path, err.message);
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Richiesta troppo grande.' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'JSON non valido.' });
  const message = (status < 500 && err.expose !== false) || err.expose === true ? err.message : 'Errore interno.';
  if (req.path.startsWith('/api/')) return res.status(status).json({ error: message });
  return res.status(status).send('Errore');
});

const server = app.listen(config.port, () => console.log(`[arcade] in ascolto sulla porta ${config.port}`));
// timeout lato Node contro connessioni lente
server.headersTimeout = 15_000;
server.requestTimeout = 20_000;
server.keepAliveTimeout = 20_000;

const shutdown = () => {
  console.log('[arcade] arresto...');
  metricsServer?.close();
  server.close(async () => {
    await Promise.allSettled([redis.quit(), pool.end()]);
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
