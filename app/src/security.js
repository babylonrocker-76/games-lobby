import crypto from 'node:crypto';
import helmet from 'helmet';
import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import { redis, redisReady } from './redis.js';
import { config } from './config.js';

// ---------------------------------------------------------------------------
// Header di sicurezza (CSP restrittiva: nessuno script inline, nessuna risorsa esterna)
// ---------------------------------------------------------------------------
export const securityHeaders = helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'"],
      imgSrc: ["'self'", 'data:'],
      fontSrc: ["'self'"],
      connectSrc: ["'self'"],
      mediaSrc: ["'self'"],
      objectSrc: ["'none'"],
      baseUri: ["'none'"],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
      upgradeInsecureRequests: [],
    },
  },
  crossOriginEmbedderPolicy: true,
  crossOriginOpenerPolicy: { policy: 'same-origin' },
  crossOriginResourcePolicy: { policy: 'same-origin' },
  referrerPolicy: { policy: 'no-referrer' },
  strictTransportSecurity: { maxAge: 63072000, includeSubDomains: true },
  xFrameOptions: { action: 'deny' },
});

export function permissionsPolicy(_req, res, next) {
  res.setHeader(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
  );
  next();
}

export function noStore(_req, res, next) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Pragma', 'no-cache');
  next();
}

// ---------------------------------------------------------------------------
// Rate limiting applicativo (secondo livello dopo nginx), condiviso via Redis
// ---------------------------------------------------------------------------
function makeLimiter({ prefix, windowMs, limit, keyGenerator, skipSuccessfulRequests = false, skip }) {
  return rateLimit({
    windowMs,
    ...(skip ? { skip } : {}),
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skipSuccessfulRequests,
    keyGenerator,
    message: { error: 'Troppe richieste: riprova piu\' tardi.' },
    store: new RedisStore({
      prefix: `rl:${prefix}:`,
      // aspetta la connessione: i limiter nascono all'import, prima che Redis sia pronto
      sendCommand: async (...args) => { await redisReady; return redis.sendCommand(args); },
    }),
  });
}

const ipKey = (req) => ipKeyGenerator(req.ip);

export const globalLimiter = makeLimiter({ prefix: 'global', windowMs: 60_000, limit: 600, keyGenerator: ipKey });
export const apiLimiter = makeLimiter({ prefix: 'api', windowMs: 60_000, limit: 240, keyGenerator: ipKey });
// Tentativi di login falliti per IP: 10 ogni 15 minuti (quelli riusciti non contano)
export const loginLimiter = makeLimiter({
  prefix: 'login', windowMs: 15 * 60_000, limit: 10, keyGenerator: ipKey, skipSuccessfulRequests: true,
});
// codici 2FA sbagliati per IP: 10 ogni 15 minuti (oltre al blocco per account)
export const twofaLimiter = makeLimiter({
  prefix: 'twofa', windowMs: 15 * 60_000, limit: 10, keyGenerator: ipKey, skipSuccessfulRequests: true,
});
export const twofaSetupLimiter = makeLimiter({ prefix: 'twofasetup', windowMs: 60 * 60_000, limit: 20, keyGenerator: ipKey });
export const registerLimiter = makeLimiter({ prefix: 'register', windowMs: 60 * 60_000, limit: 5, keyGenerator: ipKey });
// Invio punteggi: per utente
export const scoreLimiter = makeLimiter({
  prefix: 'score', windowMs: 60_000, limit: 30,
  keyGenerator: (req) => `u${req.session?.userId ?? ipKeyGenerator(req.ip)}`,
});

// Chat pubblica: al massimo 8 messaggi al minuto per utente (piu' la pausa minima in chat.js)
export const chatLimiter = makeLimiter({
  prefix: 'chat', windowMs: 60_000, limit: 8,
  keyGenerator: (req) => `u${req.session?.userId ?? ipKeyGenerator(req.ip)}`,
});

// Messaggi privati: al massimo 20 al minuto per utente (piu' pausa minima e tetto alle
// conversazioni nuove in dm.js); blocca/sblocca e' raro, va sotto lo stesso limite
export const dmLimiter = makeLimiter({
  prefix: 'dm', windowMs: 60_000, limit: 20,
  keyGenerator: (req) => `u${req.session?.userId ?? ipKeyGenerator(req.ip)}`,
});

// Forum: al massimo 10 scritture al minuto per utente (piu' pausa minima e tetto alle
// discussioni nuove in forum.js). Gli amministratori ne sono esenti, per moderare in fretta.
export const forumLimiter = makeLimiter({
  prefix: 'forum', windowMs: 60_000, limit: 10,
  skip: (req) => req.user?.isAdmin === true,
  keyGenerator: (req) => `u${req.session?.userId ?? ipKeyGenerator(req.ip)}`,
});

// Pannello amministrazione: per utente
export const adminLimiter = makeLimiter({
  prefix: 'admin', windowMs: 60_000, limit: 60,
  keyGenerator: (req) => `u${req.session?.userId ?? ipKeyGenerator(req.ip)}`,
});

// ---------------------------------------------------------------------------
// CSRF: token firmato (HMAC) legato alla sessione + doppio invio (cookie + header)
// + verifica Origin / Sec-Fetch-Site. I cookie sono comunque SameSite=Strict.
// ---------------------------------------------------------------------------
const CSRF_COOKIE = config.isProd ? '__Host-csrf' : 'csrf';
const csrfKey = crypto.createHash('sha256').update(`csrf:${config.sessionSecret}`).digest();

function binding(req) {
  return req.session?.userId ? `s:${req.sessionID}` : 'anon';
}

function sign(nonce, bind) {
  return crypto.createHmac('sha256', csrfKey).update(`${nonce}|${bind}`).digest('base64url');
}

function parseCookie(req, name) {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) return decodeURIComponent(part.slice(idx + 1).trim());
  }
  return null;
}

export function issueCsrfToken(req, res) {
  const nonce = crypto.randomBytes(24).toString('base64url');
  const token = `${nonce}.${sign(nonce, binding(req))}`;
  res.cookie(CSRF_COOKIE, token, {
    httpOnly: true,
    secure: config.isProd,
    sameSite: 'strict',
    path: '/',
    maxAge: config.sessionTtlSeconds * 1000,
  });
  return token;
}

function safeEqual(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

function sameOrigin(req) {
  const site = req.get('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') return false;
  const origin = req.get('origin');
  if (!origin) return true; // alcuni client non lo inviano su same-origin; il token resta obbligatorio
  return config.allowedOrigins.includes(origin.toLowerCase());
}

export function csrfProtection(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
  if (!sameOrigin(req)) return res.status(403).json({ error: 'Origine non consentita.' });
  const header = req.get('x-csrf-token');
  const cookie = parseCookie(req, CSRF_COOKIE);
  if (!header || !cookie || !safeEqual(header, cookie)) {
    return res.status(403).json({ error: 'Token CSRF non valido. Ricarica la pagina.' });
  }
  const [nonce, sig] = header.split('.');
  if (!nonce || !sig || !safeEqual(sig, sign(nonce, binding(req)))) {
    return res.status(403).json({ error: 'Token CSRF scaduto. Ricarica la pagina.' });
  }
  return next();
}

// ---------------------------------------------------------------------------
// Semaforo per argon2: evita che un flood di login saturi CPU/RAM (DoS)
// ---------------------------------------------------------------------------
let active = 0;
const waiting = [];

export async function withHashSlot(fn) {
  if (active >= config.maxConcurrentHashes) {
    if (waiting.length >= config.maxHashQueue) {
      const err = new Error('Server occupato');
      err.status = 503;
      throw err;
    }
    // lo slot viene ceduto direttamente da chi termina (vedi finally)
    await new Promise((resolve) => waiting.push(resolve));
  } else {
    active += 1;
  }
  try {
    return await fn();
  } finally {
    const nextInQueue = waiting.shift();
    if (nextInQueue) nextInQueue();
    else active -= 1;
  }
}

// Solo richieste JSON per le API in scrittura
export function requireJson(req, res, next) {
  if (req.method === 'POST' && !req.is('application/json')) {
    return res.status(415).json({ error: 'Content-Type non supportato.' });
  }
  return next();
}
