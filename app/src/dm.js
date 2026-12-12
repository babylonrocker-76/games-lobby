// Messaggi privati tra giocatori, conservati in Redis.
//
// Struttura in Redis (gli id utente non escono mai verso il client, solo gli username):
//  - dm:conv:<a>:<b>   lista JSON dei messaggi tra gli utenti a < b, il piu' recente in testa
//  - dm:inbox:<uid>    sorted set: id dell'altro giocatore -> ora dell'ultimo messaggio
//  - dm:unread:<uid>   hash: id dell'altro giocatore -> messaggi non letti
//  - dm:blocked:<uid>  set degli id che <uid> ha bloccato
//
// Sicurezza:
//  - solo utenti loggati (rotte con requireAuthApi); ognuno legge solo le proprie conversazioni,
//    la chiave della conversazione e' calcolata dagli id del server, mai dal client;
//  - testo ripulito come nella chat pubblica (cleanText) e mostrato solo via textContent;
//  - anti-spam: pausa minima tra due messaggi, rate limit per finestra (dmLimiter) e un tetto
//    alle conversazioni NUOVE aperte in un'ora (contro chi scrive a tutti);
//  - chiunque puo' bloccare un giocatore: da quel momento non gli puo' piu' scrivere;
//  - i messaggi scadono dopo RETENTION_S di inattivita' della conversazione;
//  - gli amministratori NON leggono i messaggi privati.
import crypto from 'node:crypto';
import { redis } from './redis.js';
import { q } from './db.js';
import { cleanText, MAX_LEN } from './chat.js';
import { getUserCached, isOnline } from './stats.js';
import { userRole } from './games.js';

export { MAX_LEN };
const MAX_KEPT = 100;               // messaggi conservati per conversazione
const MAX_CONVERSATIONS = 50;       // conversazioni tenute nell'elenco di ogni giocatore
const MIN_INTERVAL_MS = 1_000;      // pausa minima tra due messaggi privati dello stesso utente
const NEW_CONV_PER_HOUR = 10;       // conversazioni nuove che si possono aprire in un'ora
const RETENTION_S = 30 * 24 * 3600; // 30 giorni dall'ultimo messaggio

const K = {
  conv: (a, b) => (a < b ? `dm:conv:${a}:${b}` : `dm:conv:${b}:${a}`),
  inbox: (uid) => `dm:inbox:${uid}`,
  unread: (uid) => `dm:unread:${uid}`,
  blocked: (uid) => `dm:blocked:${uid}`,
  cooldown: (uid) => `dm:cooldown:${uid}`,
  newConv: (uid) => `dm:newconv:${uid}`,
  uidByName: (lower) => `cache:uid:${lower}`,
};

// username -> id (case insensitive), con cache breve
async function userIdByName(username) {
  const lower = username.toLowerCase();
  const cached = await redis.get(K.uidByName(lower));
  if (cached) return cached === '0' ? null : Number(cached);
  const { rows } = await q('SELECT id FROM users WHERE lower(username) = $1', [lower]);
  const id = rows[0] ? Number(rows[0].id) : null;
  await redis.set(K.uidByName(lower), String(id ?? 0), { EX: id ? 300 : 30 });
  return id;
}

async function resolvePeer(me, username) {
  const id = await userIdByName(username);
  if (!id) return { error: 'Giocatore inesistente.', status: 404 };
  if (id === me.id) return { error: 'Non puoi scrivere a te stesso.', status: 400 };
  const peer = await getUserCached(id);
  if (!peer) return { error: 'Giocatore inesistente.', status: 404 };
  return { peer };
}

const view = (m, myId) => ({ id: m.id, mine: m.from === myId, text: m.text, ts: m.ts });

function parse(row) {
  try { return JSON.parse(row); } catch { return null; }
}

// Elenco delle conversazioni (la piu' recente in alto) e totale dei non letti
export async function listConversations(me) {
  const peers = await redis.zRange(K.inbox(me.id), 0, MAX_CONVERSATIONS - 1, { REV: true });
  const unread = await redis.hGetAll(K.unread(me.id));
  const blocked = new Set(await redis.sMembers(K.blocked(me.id)));
  const out = [];
  let unreadTotal = 0;
  for (const pid of peers) {
    const peer = await getUserCached(Number(pid));
    const last = parse((await redis.lRange(K.conv(me.id, Number(pid)), 0, 0))[0]);
    if (!peer || !last) { // utente cancellato o conversazione scaduta: si ripulisce
      await redis.multi().zRem(K.inbox(me.id), pid).hDel(K.unread(me.id), pid).exec();
      continue;
    }
    const n = Number(unread[pid] || 0);
    unreadTotal += n;
    out.push({
      user: peer.username,
      role: userRole(peer),
      online: await isOnline(peer.id),
      blocked: blocked.has(pid),
      unread: n,
      last: view(last, me.id),
    });
  }
  return { conversations: out, unreadTotal };
}

// Messaggi di una conversazione (dal piu' vecchio al piu' nuovo); la segna come letta
export async function readConversation(me, username) {
  const r = await resolvePeer(me, username);
  if (r.error) return r;
  const { peer } = r;
  const rows = await redis.lRange(K.conv(me.id, peer.id), 0, MAX_KEPT - 1);
  await redis.hDel(K.unread(me.id), String(peer.id));
  return {
    peer: {
      user: peer.username,
      role: userRole(peer),
      online: await isOnline(peer.id),
      blocked: Boolean(await redis.sIsMember(K.blocked(me.id), String(peer.id))),
    },
    messages: rows.map(parse).filter(Boolean).map((m) => view(m, me.id)).reverse(),
  };
}

// Ritorna { message } oppure { error, status }
export async function sendMessage(me, username, raw) {
  const text = cleanText(raw);
  if (!text) return { error: 'Il messaggio e\' vuoto.', status: 400 };
  if ([...text].length > MAX_LEN) return { error: `Massimo ${MAX_LEN} caratteri.`, status: 400 };

  const r = await resolvePeer(me, username);
  if (r.error) return r;
  const { peer } = r;
  const myId = String(me.id);
  const peerId = String(peer.id);

  if (await redis.sIsMember(K.blocked(me.id), peerId)) {
    return { error: 'Hai bloccato questo giocatore: sbloccalo per scrivergli.', status: 403 };
  }
  if (await redis.sIsMember(K.blocked(peer.id), myId)) {
    return { error: 'Questo giocatore non accetta i tuoi messaggi.', status: 403 };
  }

  const ok = await redis.set(K.cooldown(me.id), '1', { NX: true, PX: MIN_INTERVAL_MS });
  if (ok !== 'OK') return { error: 'Piano! Aspetta un attimo prima di scrivere ancora.', status: 429 };

  // conversazione nuova (mai scritta e mai ricevuta): conta nel tetto orario
  const known = (await redis.zScore(K.inbox(me.id), peerId)) !== null;
  if (!known) {
    const [count] = await redis.multi().incr(K.newConv(me.id)).expire(K.newConv(me.id), 3600, 'NX').exec();
    if (Number(count) > NEW_CONV_PER_HOUR) {
      return { error: 'Hai aperto troppe conversazioni nuove: riprova tra un po\'.', status: 429 };
    }
  }

  const message = { id: crypto.randomBytes(9).toString('base64url'), from: me.id, text, ts: Date.now() };
  const conv = K.conv(me.id, peer.id);
  await redis.multi()
    .lPush(conv, JSON.stringify(message))
    .lTrim(conv, 0, MAX_KEPT - 1)
    .expire(conv, RETENTION_S)
    .zAdd(K.inbox(me.id), { score: message.ts, value: peerId })
    .zAdd(K.inbox(peer.id), { score: message.ts, value: myId })
    // tiene solo le conversazioni piu' recenti
    .zRemRangeByRank(K.inbox(me.id), 0, -(MAX_CONVERSATIONS + 1))
    .zRemRangeByRank(K.inbox(peer.id), 0, -(MAX_CONVERSATIONS + 1))
    .expire(K.inbox(me.id), RETENTION_S)
    .expire(K.inbox(peer.id), RETENTION_S)
    .hIncrBy(K.unread(peer.id), myId, 1)
    .expire(K.unread(peer.id), RETENTION_S)
    .exec();
  return { message: view(message, me.id) };
}

export async function setBlocked(me, username, blocked) {
  const r = await resolvePeer(me, username);
  if (r.error) return r;
  const peerId = String(r.peer.id);
  if (blocked) {
    await redis.multi().sAdd(K.blocked(me.id), peerId).hDel(K.unread(me.id), peerId).exec();
  } else {
    await redis.sRem(K.blocked(me.id), peerId);
  }
  return { blocked };
}
