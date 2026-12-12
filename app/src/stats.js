// Statistiche lobby e "game server" cachate in Redis.
import crypto from 'node:crypto';
import { redis } from './redis.js';
import { q } from './db.js';
import { GAMES, GAME_IDS, PLAYABLE_IDS, externalLaunch } from './games.js';
import { countRun, observeRunDuration } from './metrics.js';

const ONLINE_WINDOW_MS = 120_000;   // utente "online" se attivo negli ultimi 2 minuti
const PLAYING_WINDOW_MS = 90_000;   // giocatore "in partita" se ha mandato heartbeat negli ultimi 90s
// Giochi esterni (es. Shogun): non mandano heartbeat. La lobby li vede solo dai controlli d'accesso
// di Traefik/nginx (/auth-check), che arrivano a ogni richiesta HTTP ma non dentro il websocket:
// un giocatore conta "in partita" (e online) se il gioco ha fatto una richiesta negli ultimi 10 minuti.
const EXTERNAL_PLAYING_WINDOW_MS = 10 * 60_000;
const playingWindow = (gameId) => (externalLaunch(GAMES[gameId]) ? EXTERNAL_PLAYING_WINDOW_MS : PLAYING_WINDOW_MS);
const RUN_TTL_S = 60 * 60;          // una partita puo' durare al massimo 1 ora
const STATS_CACHE_TTL_S = 5;
const startedAt = Date.now();

const K = {
  online: 'lobby:online',
  playing: (g) => `game:${g}:playing`,
  leaderboard: (g) => `game:${g}:leaderboard`,
  plays: (g) => `game:${g}:plays`,
  server: (g) => `gameserver:${g}`,
  run: (id) => `run:${id}`,
  userCache: (id) => `cache:user:${id}`,
  bestsCache: (id) => `cache:bests:${id}`,
  statsCache: 'cache:lobby:stats',
  totalPlays: 'lobby:total_plays',
};

// --------------------------- utenti (cache) ---------------------------------
export async function getUserCached(userId) {
  const key = K.userCache(userId);
  const cached = await redis.get(key);
  if (cached) return JSON.parse(cached);
  const { rows } = await q('SELECT id, username, tier, is_admin, totp_enabled, created_at FROM users WHERE id = $1', [userId]);
  if (!rows[0]) return null;
  const u = {
    id: Number(rows[0].id), username: rows[0].username, tier: rows[0].tier, isAdmin: rows[0].is_admin === true, totpEnabled: rows[0].totp_enabled === true, createdAt: rows[0].created_at,
  };
  await redis.set(key, JSON.stringify(u), { EX: 60 });
  return u;
}

export async function invalidateUser(userId) {
  await redis.del([K.userCache(userId), K.bestsCache(userId)]);
}

export async function getPersonalBests(userId) {
  const key = K.bestsCache(userId);
  const cached = await redis.get(key);
  if (cached) return JSON.parse(cached);
  const { rows } = await q(
    'SELECT game_id, MAX(score)::int AS best, COUNT(*)::int AS plays FROM scores WHERE user_id = $1 GROUP BY game_id',
    [userId],
  );
  const bests = {};
  for (const r of rows) bests[r.game_id] = { best: r.best, plays: r.plays };
  await redis.set(key, JSON.stringify(bests), { EX: 60 });
  return bests;
}

// ------------------------------ presenza ------------------------------------
export async function touchPresence(userId) {
  await redis.zAdd(K.online, { score: Date.now(), value: String(userId) });
}

export async function removePresence(userId) {
  await redis.zRem(K.online, String(userId));
  for (const g of GAME_IDS) await redis.zRem(K.playing(g), String(userId));
}

// Chi sta usando un gioco esterno (richiesta passata da /auth-check): conta come in partita e online.
export async function touchExternalPlay(userId, gameId) {
  await redis.zAdd(K.playing(gameId), { score: Date.now(), value: String(userId) });
}

// Utenti online = attivi nella lobby negli ultimi 2 minuti + chi sta giocando a un gioco esterno
// (mentre gioca non tocca la lobby). Sola lettura: nessuna scrittura su Redis.
async function onlineUsers(now) {
  const ids = new Set(await redis.zRangeByScore(K.online, now - ONLINE_WINDOW_MS, '+inf'));
  for (const g of GAME_IDS) {
    if (!externalLaunch(GAMES[g])) continue;
    for (const id of await redis.zRangeByScore(K.playing(g), now - EXTERNAL_PLAYING_WINDOW_MS, '+inf')) ids.add(id);
  }
  return ids.size;
}

// Un singolo giocatore e' online? (stessa regola di onlineUsers; sola lettura)
export async function isOnline(userId) {
  const now = Date.now();
  const id = String(userId);
  const seen = await redis.zScore(K.online, id);
  if (seen !== null && seen >= now - ONLINE_WINDOW_MS) return true;
  for (const g of GAME_IDS) {
    if (!externalLaunch(GAMES[g])) continue;
    const at = await redis.zScore(K.playing(g), id);
    if (at !== null && at >= now - EXTERNAL_PLAYING_WINDOW_MS) return true;
  }
  return false;
}

async function onlineCount() {
  const now = Date.now();
  await redis.zRemRangeByScore(K.online, '-inf', now - ONLINE_WINDOW_MS);
  return onlineUsers(now);
}

async function playingCount(gameId) {
  await redis.zRemRangeByScore(K.playing(gameId), '-inf', Date.now() - playingWindow(gameId));
  return redis.zCard(K.playing(gameId));
}

// ------------------------------- partite ------------------------------------
export async function startRun(user, gameId) {
  const runId = crypto.randomBytes(18).toString('base64url');
  await redis
    .multi()
    .hSet(K.run(runId), { userId: String(user.id), gameId, startedAt: String(Date.now()) })
    .expire(K.run(runId), RUN_TTL_S)
    .zAdd(K.playing(gameId), { score: Date.now(), value: String(user.id) })
    .exec();
  countRun(gameId, 'started');
  return runId;
}

export async function heartbeat(user, gameId, runId) {
  const run = await redis.hGetAll(K.run(runId));
  if (!run.userId || run.userId !== String(user.id) || run.gameId !== gameId) return false;
  await redis.zAdd(K.playing(gameId), { score: Date.now(), value: String(user.id) });
  return true;
}

export async function finishRun(user, gameId, runId, score) {
  // lettura + cancellazione atomica: un run puo' essere usato una sola volta (no replay)
  const [run] = await redis.multi().hGetAll(K.run(runId)).del(K.run(runId)).exec();
  if (!run || !run.userId || run.userId !== String(user.id) || run.gameId !== gameId) {
    const err = new Error('Partita non valida o scaduta.');
    err.status = 400;
    throw err;
  }
  const game = GAMES[gameId];
  const durationMs = Date.now() - Number(run.startedAt);
  const maxPlausible = game.basePoints + Math.ceil((durationMs / 1000) * game.maxPointsPerSecond);
  if (score > maxPlausible) {
    countRun(gameId, 'rejected');
    await q("INSERT INTO auth_events (user_id, event) VALUES ($1, 'score_rejected')", [user.id]);
    const err = new Error('Punteggio non plausibile: rifiutato.');
    err.status = 422;
    throw err;
  }

  await q('INSERT INTO scores (user_id, game_id, score, duration_ms) VALUES ($1, $2, $3, $4)', [
    user.id, gameId, score, Math.min(durationMs, 2_147_483_647),
  ]);
  countRun(gameId, 'finished');
  observeRunDuration(gameId, durationMs);

  await redis
    .multi()
    .zAdd(K.leaderboard(gameId), { score, value: user.username }, { comparison: 'GT' })
    .incr(K.plays(gameId))
    .incr(K.totalPlays)
    .zRem(K.playing(gameId), String(user.id))
    .del([K.bestsCache(user.id), K.statsCache])
    .exec();

  const rank = await redis.zRevRank(K.leaderboard(gameId), user.username);
  const best = await redis.zScore(K.leaderboard(gameId), user.username);
  return { score, best: Number(best), rank: rank === null ? null : rank + 1 };
}

// ----------------------------- classifiche ----------------------------------
export async function leaderboard(gameId, limit = 10) {
  const rows = await redis.zRangeWithScores(K.leaderboard(gameId), 0, limit - 1, { REV: true });
  return rows.map((r, i) => ({ rank: i + 1, username: r.value, score: r.score }));
}

// Ricostruisce classifiche e contatori da PostgreSQL se Redis e' vuoto (es. dopo un reset)
export async function warmUpCache() {
  for (const g of GAME_IDS) {
    if ((await redis.exists(K.leaderboard(g))) === 0) {
      const { rows } = await q(
        `SELECT u.username, MAX(s.score)::int AS best FROM scores s JOIN users u ON u.id = s.user_id
         WHERE s.game_id = $1 GROUP BY u.username ORDER BY best DESC LIMIT 500`,
        [g],
      );
      if (rows.length) await redis.zAdd(K.leaderboard(g), rows.map((r) => ({ score: r.best, value: r.username })));
    }
    if ((await redis.exists(K.plays(g))) === 0) {
      const { rows } = await q('SELECT COUNT(*)::int AS n FROM scores WHERE game_id = $1', [g]);
      await redis.set(K.plays(g), String(rows[0].n));
    }
  }
  if ((await redis.exists(K.totalPlays)) === 0) {
    const { rows } = await q('SELECT COUNT(*)::int AS n FROM scores');
    await redis.set(K.totalPlays, String(rows[0].n));
  }
}

// --------------------------- "game server" monitor --------------------------
// Ogni cabinato/gioco ha uno stato pubblicato in Redis (hash gameserver:<id>).
async function publishServerStatus() {
  for (const g of GAME_IDS) {
    const game = GAMES[g];
    const players = await playingCount(g);
    const load = players / game.capacity;
    const soon = !PLAYABLE_IDS.includes(g);
    await redis.hSet(K.server(g), {
      name: game.server,
      status: externalLaunch(game) ? 'ONLINE' : soon ? 'SOON' : load >= 1 ? 'FULL' : load > 0.75 ? 'BUSY' : 'ONLINE',
      players: String(players),
      capacity: String(game.capacity),
      uptimeS: String(Math.floor((Date.now() - startedAt) / 1000)),
      tickMs: String(16 + Math.round(Math.random() * 3)),
      updatedAt: String(Date.now()),
    });
    await redis.expire(K.server(g), 30);
  }
}

export function startServerMonitor() {
  publishServerStatus().catch((e) => console.error('[monitor]', e.message));
  return setInterval(() => publishServerStatus().catch((e) => console.error('[monitor]', e.message)), 5_000);
}

// ------------------ giocatori online (pannello amministratore) ---------------
// Chi e' online e a cosa sta giocando. Sola lettura, come metricsSnapshot().
export async function onlinePlayers() {
  const now = Date.now();
  const seen = new Map(); // id -> ultimo segnale di vita nella lobby
  for (const r of await redis.zRangeByScoreWithScores(K.online, now - ONLINE_WINDOW_MS, '+inf')) {
    seen.set(r.value, r.score);
  }
  const playing = new Map(); // id -> { gameId, at }
  for (const g of GAME_IDS) {
    for (const r of await redis.zRangeByScoreWithScores(K.playing(g), now - playingWindow(g), '+inf')) {
      const cur = playing.get(r.value);
      if (!cur || r.score > cur.at) playing.set(r.value, { gameId: g, at: r.score });
    }
  }
  const ids = new Set([...seen.keys(), ...playing.keys()]);
  const out = [];
  for (const id of ids) {
    const u = await getUserCached(Number(id));
    if (!u) continue;
    const p = playing.get(id);
    out.push({
      username: u.username,
      role: u.isAdmin ? 'admin' : u.tier === 'premium' ? 'premium' : 'guest',
      lastSeen: Math.max(seen.get(id) || 0, p?.at || 0),
      game: p ? { id: p.gameId, title: GAMES[p.gameId].title, external: Boolean(externalLaunch(GAMES[p.gameId])) } : null,
    });
  }
  // prima chi gioca, poi in ordine alfabetico
  out.sort((a, b) => (Boolean(b.game) - Boolean(a.game)) || a.username.localeCompare(b.username));
  return out;
}

// --------------------- aggregati per le metriche (metrics.js) ----------------
// Sola lettura: a differenza di onlineCount() non ripulisce i set (nessuna scrittura da /metrics).
export async function metricsSnapshot() {
  const now = Date.now();
  const online = await onlineUsers(now);
  const playing = {};
  const plays = {};
  for (const g of GAME_IDS) {
    playing[g] = await redis.zCount(K.playing(g), now - playingWindow(g), '+inf');
    plays[g] = Number((await redis.get(K.plays(g))) || 0);
  }
  const { rows } = await q(`SELECT tier, is_admin, totp_enabled, COUNT(*)::int AS n FROM users GROUP BY 1, 2, 3`);
  const usersByTier = { guest: 0, premium: 0 };
  const usersByRole = { admin: 0, premium: 0, guest: 0 };
  const twofa = { admin: 0, user: 0 };
  let admins = 0;
  for (const r of rows) {
    usersByTier[r.tier] = (usersByTier[r.tier] || 0) + r.n;
    if (r.is_admin) admins += r.n;
    usersByRole[r.is_admin ? 'admin' : r.tier === 'premium' ? 'premium' : 'guest'] += r.n;
    if (r.totp_enabled) twofa[r.is_admin ? 'admin' : 'user'] += r.n;
  }
  return { online, playing, plays, usersByTier, usersByRole, twofa, admins };
}

// ------------------------------ stats lobby ---------------------------------
export async function lobbyStats() {
  const cached = await redis.get(K.statsCache);
  if (cached) return JSON.parse(cached);

  const { rows } = await q(
    "SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE tier = 'premium')::int AS premium FROM users",
  );
  const games = {};
  for (const g of GAME_IDS) {
    const [server, plays, top] = await Promise.all([
      redis.hGetAll(K.server(g)),
      redis.get(K.plays(g)),
      redis.zRangeWithScores(K.leaderboard(g), 0, 0, { REV: true }),
    ]);
    games[g] = {
      server: {
        name: server.name || GAMES[g].server,
        status: server.status || 'OFFLINE',
        players: Number(server.players || 0),
        capacity: Number(server.capacity || GAMES[g].capacity),
        tickMs: Number(server.tickMs || 0),
        uptimeS: Number(server.uptimeS || 0),
      },
      plays: Number(plays || 0),
      top: top[0] ? { username: top[0].value, score: top[0].score } : null,
    };
  }
  const stats = {
    online: await onlineCount(),
    players: rows[0].total,
    premium: rows[0].premium,
    totalPlays: Number((await redis.get(K.totalPlays)) || 0),
    games,
    generatedAt: Date.now(),
  };
  await redis.set(K.statsCache, JSON.stringify(stats), { EX: STATS_CACHE_TTL_S });
  return stats;
}
