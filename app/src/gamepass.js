// PASS DEI GIOCHI ESTERNI su un sottodominio (es. shogun.babylonrocker.eu).
//
// Il cookie di sessione della lobby (__Host-sid) vale solo per il nome della lobby: il browser non lo
// manda ad altri sottodomini. Quando un utente loggato preme GIOCA, la lobby crea un "pass":
//   - un token casuale in un cookie HttpOnly/Secure valido per il dominio padre (GAME_PASS_DOMAIN);
//   - in Redis: token -> { sessione, utente, gioco, user-agent }.
// Traefik (forwardAuth) chiede alla lobby /auth-check/<gioco> a ogni richiesta verso il gioco:
// il pass vale solo per quel gioco, solo finche' la sessione della lobby esiste (logout = pass morto),
// solo dallo stesso browser (user-agent), e tiene viva la sessione mentre si gioca.
import crypto from 'node:crypto';
import { redis } from './redis.js';
import { config } from './config.js';

// un cookie per gioco: aprire un gioco non invalida il pass dell'altro
const passCookie = (gameId) => `__Secure-gl_pass_${gameId}`;
const PREFIX = 'gpass:';
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

export const passDomain = (() => {
  const d = String(process.env.GAME_PASS_DOMAIN || '').trim().toLowerCase();
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(d) ? d : '';
})();

const ua = (req) => String(req.get('user-agent') || '').slice(0, 200);

function readCookie(req, name) {
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}

function cookieOptions() {
  return {
    domain: passDomain,
    path: '/',
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    // cookie di sessione del browser: la scadenza vera e' in Redis, rinnovata mentre si gioca
  };
}

// crea il pass per un gioco (chiamato da /launch/:gameId, utente gia' autenticato e autorizzato)
export async function issuePass(req, res, gameId) {
  const old = readCookie(req, passCookie(gameId));
  if (old && TOKEN_RE.test(old)) await redis.del(PREFIX + old);
  const token = crypto.randomBytes(32).toString('base64url');
  const data = JSON.stringify({ sid: req.sessionID, uid: req.user.id, game: gameId, ua: ua(req) });
  await redis.set(PREFIX + token, data, { EX: config.sessionTtlSeconds });
  res.cookie(passCookie(gameId), token, cookieOptions());
}

// restituisce l'id utente se il pass della richiesta e' valido per il gioco, altrimenti null
export async function userIdFromPass(req, gameId) {
  const token = readCookie(req, passCookie(gameId));
  if (!token || !TOKEN_RE.test(token)) return null;
  const raw = await redis.get(PREFIX + token);
  if (!raw) return null;
  let p;
  try { p = JSON.parse(raw); } catch { return null; }
  if (p.game !== gameId || p.ua !== ua(req)) return null;
  // la sessione della lobby deve esistere ancora (logout o scadenza = pass non valido)
  if (!(await redis.exists('sess:' + p.sid))) {
    await redis.del(PREFIX + token);
    return null;
  }
  // si sta giocando: pass e sessione restano vivi
  await Promise.all([
    redis.expire(PREFIX + token, config.sessionTtlSeconds),
    redis.expire('sess:' + p.sid, config.sessionTtlSeconds),
  ]);
  return p.uid;
}

export function clearPass(req, res, gameIds) {
  for (const id of gameIds) {
    const token = readCookie(req, passCookie(id));
    if (token && TOKEN_RE.test(token)) redis.del(PREFIX + token).catch(() => {});
    if (passDomain) res.clearCookie(passCookie(id), { domain: passDomain, path: '/', secure: true });
  }
}
