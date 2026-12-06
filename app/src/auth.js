import argon2 from 'argon2';
import { z } from 'zod';
import { q } from './db.js';
import { redis } from './redis.js';
import { clearPass } from './gamepass.js';
import { GAME_IDS } from './games.js';
import { verifyCode, mustSetup } from './twofa.js';
import { config } from './config.js';
import { withHashSlot, issueCsrfToken } from './security.js';
import { getUserCached, touchPresence, removePresence } from './stats.js';
import { countLogin, count2fa, countAuthEvent } from './metrics.js';

// Parametri argon2id raccomandati da OWASP (m=19 MiB, t=2, p=1)
const ARGON_OPTS = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 };

// Hash fittizio: usato quando l'utente non esiste, cosi' i tempi di risposta
// non rivelano quali username sono registrati (no user enumeration via timing)
let dummyHash;
export async function initAuth() {
  dummyHash = await argon2.hash('dummy-password-never-valid-' + Date.now(), ARGON_OPTS);
}

const COMMON = new Set([
  'password1234', '123456789012', 'qwertyuiop12', 'iloveyou1234', 'password123!', 'administrator',
  'letmein12345', 'welcome12345', '1234567890ab', 'passwordpassword', 'qwerty123456', 'retrogaming1',
]);

const usernameSchema = z.string().trim().regex(/^[A-Za-z0-9_]{3,20}$/, 'Username: 3-20 caratteri, lettere, numeri o _');
const passwordSchema = z.string().min(12, 'La password deve avere almeno 12 caratteri').max(128, 'Password troppo lunga');

const registerSchema = z.strictObject({
  username: usernameSchema,
  password: passwordSchema,
});

const loginSchema = z.strictObject({
  username: z.string().trim().min(1).max(20),
  password: z.string().min(1).max(128),
});

function passwordProblems(username, password) {
  const lower = password.toLowerCase();
  if (COMMON.has(lower)) return 'Password troppo comune.';
  if (lower.includes(username.toLowerCase())) return 'La password non deve contenere lo username.';
  const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((r) => r.test(password)).length;
  if (classes < 3) return 'Usa almeno 3 tra: minuscole, maiuscole, numeri, simboli.';
  if (/^(.)\1+$/.test(password)) return 'Password troppo semplice.';
  return null;
}

export async function logEvent(userId, event, ip) {
  countAuthEvent(event);
  try {
    await q('INSERT INTO auth_events (user_id, event, ip) VALUES ($1, $2, $3)', [userId, event, ip || null]);
  } catch (e) {
    console.error('[auth] log evento fallito:', e.message);
  }
}

const regenerate = (req) => new Promise((res, rej) => req.session.regenerate((e) => (e ? rej(e) : res())));
const save = (req) => new Promise((res, rej) => req.session.save((e) => (e ? rej(e) : res())));
const destroy = (req) => new Promise((res) => req.session.destroy(() => res()));

function publicUser(u) {
  return { username: u.username, tier: u.tier };
}

// ------------------------------- handlers -----------------------------------
export async function register(req, res) {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Dati non validi.' });
  const { username, password } = parsed.data;
  const problem = passwordProblems(username, password);
  if (problem) return res.status(400).json({ error: problem });

  const hash = await withHashSlot(() => argon2.hash(password, ARGON_OPTS));
  let user;
  try {
    const { rows } = await q(
      "INSERT INTO users (username, password_hash, tier) VALUES ($1, $2, 'guest') RETURNING id, username, tier",
      [username, hash],
    );
    user = rows[0];
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'Username non disponibile.' });
    throw e;
  }
  await logEvent(user.id, 'register', req.ip);
  await startSession(req, res, user);
  return res.status(201).json({ ok: true, user: publicUser(user), redirect: '/lobby' });
}

export async function login(req, res) {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Credenziali non valide.' });
  const { username, password } = parsed.data;
  const lower = username.toLowerCase();
  const lockKey = `auth:lock:${lower}`;
  const failKey = `auth:fail:${lower}`;

  if (await redis.exists(lockKey)) {
    countLogin('locked');
    return res.status(429).json({ error: 'Troppi tentativi falliti: account bloccato temporaneamente.' });
  }

  const { rows } = await q('SELECT id, username, password_hash, tier, totp_enabled FROM users WHERE lower(username) = $1', [lower]);
  const user = rows[0];
  const ok = await withHashSlot(async () => {
    try {
      return (await argon2.verify(user ? user.password_hash : dummyHash, password)) && Boolean(user);
    } catch {
      return false;
    }
  });

  if (!ok) {
    const fails = await redis.incr(failKey);
    if (fails === 1) await redis.expire(failKey, config.loginLockSeconds);
    if (fails >= config.loginMaxFailuresPerAccount) {
      await redis.set(lockKey, '1', { EX: config.loginLockSeconds });
      await redis.del(failKey);
      if (user) await logEvent(user.id, 'account_locked', req.ip);
    }
    if (user) await logEvent(user.id, 'login_failed', req.ip);
    countLogin('failed');
    return res.status(401).json({ error: 'Credenziali non valide.' });
  }

  await redis.del(failKey);
  if (argon2.needsRehash(user.password_hash, ARGON_OPTS)) {
    const newHash = await withHashSlot(() => argon2.hash(password, ARGON_OPTS));
    await q('UPDATE users SET password_hash = $1 WHERE id = $2', [newHash, user.id]);
  }
  if (user.totp_enabled) {
    // password giusta, manca il secondo passaggio: sessione "in attesa" senza utente (5 minuti)
    await regenerate(req);
    req.session.pending2fa = { uid: Number(user.id), at: Date.now(), ua: String(req.get('user-agent') || '').slice(0, 200) };
    await save(req);
    await logEvent(user.id, 'login_password_ok', req.ip);
    countLogin('need_2fa');
    return res.json({ ok: true, need2fa: true });
  }
  await q('UPDATE users SET last_login_at = now() WHERE id = $1', [user.id]);
  await logEvent(user.id, 'login', req.ip);
  countLogin('ok');
  await startSession(req, res, user);
  return res.json({ ok: true, user: publicUser(user), redirect: '/lobby' });
}

const codeSchema = z.strictObject({ code: z.string().trim().min(6).max(16) });

// secondo passaggio del login: codice dell'app di autenticazione o codice di recupero
export async function verify2fa(req, res) {
  const parsed = codeSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Codice non valido.' });
  const p = req.session?.pending2fa;
  const ua = String(req.get('user-agent') || '').slice(0, 200);
  if (!p || Date.now() - p.at > 5 * 60_000 || p.ua !== ua) {
    if (p) await destroy(req);
    count2fa('expired');
    return res.status(401).json({ error: 'Login scaduto: inserisci di nuovo username e password.', restart: true });
  }
  const { rows } = await q('SELECT id, username, tier FROM users WHERE id = $1', [p.uid]);
  const user = rows[0];
  if (!user) { await destroy(req); return res.status(401).json({ error: 'Login scaduto.', restart: true }); }
  const lower = user.username.toLowerCase();
  if (await redis.exists(`auth:lock:${lower}`)) {
    await destroy(req);
    count2fa('locked');
    return res.status(429).json({ error: 'Troppi tentativi falliti: account bloccato temporaneamente.', restart: true });
  }
  const r = await verifyCode(user.id, parsed.data.code);
  if (!r.ok) {
    const failKey = `auth:2fafail:${user.id}`;
    const fails = await redis.incr(failKey);
    if (fails === 1) await redis.expire(failKey, config.loginLockSeconds);
    await logEvent(user.id, 'login_2fa_failed', req.ip);
    if (fails >= config.loginMaxFailuresPerAccount) {
      await redis.set(`auth:lock:${lower}`, '1', { EX: config.loginLockSeconds });
      await redis.del(failKey);
      await logEvent(user.id, 'account_locked', req.ip);
      await destroy(req);
      count2fa('locked');
      return res.status(429).json({ error: 'Troppi codici sbagliati: account bloccato temporaneamente.', restart: true });
    }
    count2fa('failed');
    return res.status(401).json({ error: 'Codice non valido.' });
  }
  await redis.del(`auth:2fafail:${user.id}`);
  await q('UPDATE users SET last_login_at = now() WHERE id = $1', [user.id]);
  await logEvent(user.id, r.usedRecovery ? 'login_recovery_code' : 'login_2fa', req.ip);
  count2fa(r.usedRecovery ? 'recovery_code' : 'ok');
  await startSession(req, res, user);
  return res.json({ ok: true, user: publicUser(user), redirect: '/lobby', usedRecovery: r.usedRecovery });
}

// controllo della password per le operazioni sensibili (es. disattivare la 2FA)
export async function checkPassword(userId, password) {
  const { rows } = await q('SELECT password_hash FROM users WHERE id = $1', [userId]);
  if (!rows[0] || typeof password !== 'string' || password.length > 128) return false;
  return withHashSlot(async () => {
    try { return await argon2.verify(rows[0].password_hash, password); } catch { return false; }
  });
}

async function startSession(req, res, user) {
  // nuova sessione dopo l'autenticazione: previene session fixation
  await regenerate(req);
  req.session.userId = Number(user.id);
  req.session.createdAt = Date.now();
  req.session.ua = String(req.get('user-agent') || '').slice(0, 200);
  await save(req);
  issueCsrfToken(req, res);
  await touchPresence(user.id);
}

export async function logout(req, res) {
  const userId = req.session?.userId;
  if (userId) {
    await removePresence(userId);
    await logEvent(userId, 'logout', req.ip);
  }
  clearPass(req, res, GAME_IDS);   // i pass dei giochi esterni muoiono con la sessione
  await destroy(req);
  res.clearCookie(req.app.get('sessionCookieName'), { path: '/' });
  return res.json({ ok: true, redirect: '/' });
}

// ------------------------------ middleware ----------------------------------
async function loadUser(req) {
  const id = req.session?.userId;
  if (!id) return null;
  // sessione legata allo user-agent: un cookie rubato e usato da un altro client viene invalidato
  if (req.session.ua !== String(req.get('user-agent') || '').slice(0, 200)) {
    await destroy(req);
    return null;
  }
  const user = await getUserCached(id);
  if (!user) {
    await destroy(req);
    return null;
  }
  return user;
}

// con la 2FA obbligatoria ancora da attivare si puo' solo attivarla, vedere il proprio profilo o uscire
const SETUP_ALLOWED = /^\/(me|session|2fa\/[a-z-]+|auth\/logout)$/;

export async function requireAuthApi(req, res, next) {
  const user = await loadUser(req);
  if (!user) return res.status(401).json({ error: 'Sessione scaduta: effettua di nuovo il login.' });
  if (mustSetup(user) && !SETUP_ALLOWED.test(req.path)) {
    return res.status(403).json({ error: 'Attiva la verifica in due passaggi per continuare.', setup2fa: true });
  }
  req.user = user;
  touchPresence(user.id).catch(() => {});
  return next();
}

export async function requireAuthPage(req, res, next) {
  const user = await loadUser(req);
  if (!user) return res.redirect(303, '/?login=1');
  req.user = user;
  touchPresence(user.id).catch(() => {});
  return next();
}

export async function optionalUser(req) {
  return loadUser(req);
}
