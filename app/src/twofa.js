// VERIFICA IN DUE PASSAGGI (2FA) con app di autenticazione (TOTP, RFC 6238: SHA-1, 6 cifre, 30 s).
//  - segreto TOTP cifrato nel DB con AES-256-GCM (chiave da TOTP_KEY, mai salvata nel DB);
//  - 10 codici di recupero monouso, salvati solo come hash SHA-256 (sono casuali ad alta entropia);
//  - ogni codice TOTP vale una volta sola (anti-replay: si ricorda l'ultimo intervallo usato);
//  - tentativi limitati per account: dopo 5 errori l'account si blocca come per la password;
//  - obbligatoria secondo REQUIRE_2FA: off | admin (default) | all.
import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { q } from './db.js';
import { redis } from './redis.js';

const ISSUER = 'NEON NIGHT ARCADE';
const STEP = 30;
const WINDOW = 1;          // tolleranza: +-1 intervallo (orologio del telefono non perfetto)
const RECOVERY_COUNT = 10;

// ------------------------------ configurazione ------------------------------
const rawKey = process.env.TOTP_KEY || '';
if (rawKey.length < 32) {
  console.error('[config] TOTP_KEY mancante o troppo corta (esegui scripts/init.sh)');
  process.exit(1);
}
const KEY = crypto.createHash('sha256').update('totp-enc-v1:' + rawKey).digest();

export const requireMode = ['off', 'admin', 'all'].includes(process.env.REQUIRE_2FA) ? process.env.REQUIRE_2FA : 'admin';
export function isRequiredFor(user) {
  return requireMode === 'all' || (requireMode === 'admin' && user.isAdmin === true);
}
// l'utente deve ancora attivare una 2FA obbligatoria: puo' solo attivarla o uscire
export const mustSetup = (user) => isRequiredFor(user) && user.totpEnabled !== true;

// ------------------------------ cifratura -----------------------------------
function encrypt(plain) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  const ct = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), ct.toString('base64')].join('.');
}
function decrypt(blob) {
  const [v, iv, tag, ct] = String(blob).split('.');
  if (v !== 'v1') throw new Error('formato segreto sconosciuto');
  const d = crypto.createDecipheriv('aes-256-gcm', KEY, Buffer.from(iv, 'base64'));
  d.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([d.update(Buffer.from(ct, 'base64')), d.final()]).toString('utf8');
}

// ------------------------------ TOTP ----------------------------------------
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function base32(buf) {
  let bits = 0, value = 0, out = '';
  for (const b of buf) {
    value = (value << 8) | b; bits += 8;
    while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}
function unbase32(s) {
  let bits = 0, value = 0; const out = [];
  for (const ch of s.replace(/=+$/, '')) {
    const i = B32.indexOf(ch);
    if (i < 0) throw new Error('base32 non valido');
    value = (value << 5) | i; bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}
function hotp(secret, counter) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac('sha1', unbase32(secret)).update(msg).digest();
  const off = h[h.length - 1] & 15;
  const n = ((h[off] & 127) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3];
  return String(n % 1_000_000).padStart(6, '0');
}
// restituisce l'intervallo che corrisponde al codice, oppure null
function matchStep(secret, code, now = Date.now()) {
  const cur = Math.floor(now / 1000 / STEP);
  for (let d = -WINDOW; d <= WINDOW; d++) {
    const a = Buffer.from(hotp(secret, cur + d));
    const b = Buffer.from(code);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) return cur + d;
  }
  return null;
}

const normCode = (c) => String(c || '').replace(/[\s-]/g, '');
const hashRecovery = (c) => crypto.createHash('sha256').update('recovery-v1:' + c.toUpperCase()).digest('hex');
function newRecoveryCodes() {
  // 10 caratteri base32 (50 bit) mostrati come XXXXX-XXXXX
  return Array.from({ length: RECOVERY_COUNT }, () => {
    const s = base32(crypto.randomBytes(7)).slice(0, 10);
    return `${s.slice(0, 5)}-${s.slice(5)}`;
  });
}

// ------------------------------ dati utente ---------------------------------
async function loadRow(userId) {
  const { rows } = await q('SELECT username, totp_secret, totp_enabled, totp_recovery FROM users WHERE id = $1', [userId]);
  return rows[0] || null;
}

export async function status(user) {
  const row = await loadRow(user.id);
  return {
    enabled: row?.totp_enabled === true,
    required: isRequiredFor(user),
    recoveryLeft: row?.totp_recovery?.length || 0,
  };
}

// Verifica un codice TOTP o di recupero. { ok, usedRecovery }
export async function verifyCode(userId, rawCode) {
  const row = await loadRow(userId);
  if (!row?.totp_enabled || !row.totp_secret) return { ok: false };
  const code = normCode(rawCode);
  if (/^\d{6}$/.test(code)) {
    const step = matchStep(decrypt(row.totp_secret), code);
    if (step === null) return { ok: false };
    // anti-replay: ogni intervallo vale una volta sola
    const lastKey = `totp:last:${userId}`;
    const last = Number(await redis.get(lastKey) || 0);
    if (step <= last) return { ok: false };
    await redis.set(lastKey, String(step), { EX: STEP * (2 * WINDOW + 2) });
    return { ok: true, usedRecovery: false };
  }
  if (/^[A-Z2-7]{10}$/i.test(code)) {
    const h = hashRecovery(code);
    // rimozione atomica: un codice di recupero non puo' essere usato due volte
    const { rowCount } = await q(
      'UPDATE users SET totp_recovery = array_remove(totp_recovery, $2) WHERE id = $1 AND $2 = ANY(totp_recovery)',
      [userId, h],
    );
    return { ok: rowCount === 1, usedRecovery: rowCount === 1 };
  }
  return { ok: false };
}

// 1. inizio attivazione: segreto provvisorio (10 minuti) + QR
export async function beginSetup(user) {
  const secret = base32(crypto.randomBytes(20));
  await redis.set(`totp:setup:${user.id}`, encrypt(secret), { EX: 600 });
  const label = encodeURIComponent(`${ISSUER}:${user.username}`);
  const uri = `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(ISSUER)}&algorithm=SHA1&digits=6&period=${STEP}`;
  const qr = await QRCode.toDataURL(uri, { errorCorrectionLevel: 'M', margin: 2, width: 240 });
  return { secret, uri, qr };
}

// 2. conferma con il primo codice: salva il segreto e restituisce i codici di recupero (mostrati una volta)
export async function finishSetup(user, rawCode) {
  const blob = await redis.get(`totp:setup:${user.id}`);
  if (!blob) return { error: 'Attivazione scaduta: ricomincia.' };
  const secret = decrypt(blob);
  const step = matchStep(secret, normCode(rawCode));
  if (step === null) return { error: 'Codice non valido: controlla l\'ora del telefono e riprova.' };
  const codes = newRecoveryCodes();
  await q(
    'UPDATE users SET totp_secret = $2, totp_enabled = true, totp_recovery = $3 WHERE id = $1',
    [user.id, encrypt(secret), codes.map((c) => hashRecovery(normCode(c)))],
  );
  await redis.set(`totp:last:${user.id}`, String(step), { EX: STEP * (2 * WINDOW + 2) });
  await redis.del(`totp:setup:${user.id}`);
  return { recoveryCodes: codes };
}

export async function newRecovery(user) {
  const codes = newRecoveryCodes();
  await q('UPDATE users SET totp_recovery = $2 WHERE id = $1 AND totp_enabled', [user.id, codes.map((c) => hashRecovery(normCode(c)))]);
  return codes;
}

export async function disable(user) {
  await q('UPDATE users SET totp_secret = NULL, totp_enabled = false, totp_recovery = NULL WHERE id = $1', [user.id]);
}
