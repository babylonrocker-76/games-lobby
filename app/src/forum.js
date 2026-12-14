// Forum della lobby: sezioni fisse, discussioni e risposte, salvate in PostgreSQL
// (quindi nel backup notturno insieme a utenti e punteggi).
//
// Sezioni: tre generali (BAR DELLA SALA, ANNUNCI, IDEE E SEGNALAZIONI) e una per ogni gioco
// del catalogo, raggruppate per tipologia come nella lobby. Le sezioni sono definite qui nel
// codice: un gioco nuovo in games.js ha subito la sua sezione.
//
// Sicurezza:
//  - solo utenti loggati (rotte con requireAuthApi, 2FA obbligatoria compresa);
//  - titoli ripuliti come la chat (cleanText), testi ripuliti tenendo gli a capo;
//    il frontend mostra tutto via textContent, mai come HTML (niente XSS);
//  - anti-spam: pausa minima tra due messaggi, tetto alle discussioni nuove in un'ora,
//    rate limit per utente (forumLimiter) e corpo della richiesta limitato;
//  - nella sezione ANNUNCI solo gli amministratori aprono discussioni (tutti rispondono);
//  - gli amministratori fissano in alto, chiudono, eliminano discussioni e messaggi;
//    l'autore puo' eliminare i propri messaggi e la propria discussione finche' non ha risposte;
//  - agli utenti non arrivano mai gli id interni degli utenti, solo gli username.
import { pool, q } from './db.js';
import { redis } from './redis.js';
import { cleanText } from './chat.js';
import { CATEGORIES, GAMES, GAME_IDS } from './games.js';
import { userRole } from './games.js';

export const TITLE_MIN = 4;
export const TITLE_MAX = 80;
export const BODY_MIN = 2;
export const BODY_MAX = 3000;
export const PAGE_SIZE = 20;
const MIN_INTERVAL_MS = 15_000;  // pausa minima tra due messaggi dello stesso utente
const NEW_THREADS_PER_HOUR = 5;  // discussioni nuove per utente in un'ora (gli admin no)

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS forum_threads (
  id            BIGSERIAL PRIMARY KEY,
  section       VARCHAR(32)  NOT NULL,
  user_id       BIGINT REFERENCES users(id) ON DELETE SET NULL,
  title         VARCHAR(${TITLE_MAX}) NOT NULL,
  pinned        BOOLEAN      NOT NULL DEFAULT false,
  locked        BOOLEAN      NOT NULL DEFAULT false,
  reply_count   INTEGER      NOT NULL DEFAULT 0,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
  last_post_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
  last_user_id  BIGINT REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS forum_threads_section_idx ON forum_threads (section, pinned DESC, last_post_at DESC);
CREATE INDEX IF NOT EXISTS forum_threads_last_idx ON forum_threads (last_post_at DESC);

CREATE TABLE IF NOT EXISTS forum_posts (
  id          BIGSERIAL PRIMARY KEY,
  thread_id   BIGINT      NOT NULL REFERENCES forum_threads(id) ON DELETE CASCADE,
  user_id     BIGINT REFERENCES users(id) ON DELETE SET NULL,
  body        TEXT        NOT NULL CHECK (char_length(body) <= ${BODY_MAX}),
  deleted     VARCHAR(8)  CHECK (deleted IN ('author', 'mod')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS forum_posts_thread_idx ON forum_posts (thread_id, id);
`;

// ------------------------------ sezioni -------------------------------------
const GENERAL = [
  { id: 'generale', title: 'BAR DELLA SALA', subtitle: 'Chiacchiere libere tra giocatori', color: '#ff2bd6' },
  { id: 'annunci', title: 'ANNUNCI', subtitle: 'Novita\' della sala: scrivono gli admin, rispondono tutti', color: '#ffe100', adminOnly: true },
  { id: 'idee', title: 'IDEE E SEGNALAZIONI', subtitle: 'Proposte, giochi che vorresti, problemi da sistemare', color: '#39ff14' },
];

const SECTIONS = new Map();
for (const s of GENERAL) SECTIONS.set(s.id, { ...s, group: 'sala' });
for (const id of GAME_IDS) {
  const g = GAMES[id];
  SECTIONS.set(id, {
    id, title: g.title, subtitle: g.tagline || g.summary || '', color: g.color || '#00f0ff',
    group: CATEGORIES.some((c) => c.id === g.category) ? g.category : 'altri', game: true,
  });
}
export const SECTION_IDS = [...SECTIONS.keys()];

const GROUPS = [
  { id: 'sala', title: 'LA SALA', color: '#ff2bd6' },
  ...CATEGORIES.map((c) => ({ id: c.id, title: c.title, color: c.color })),
  { id: 'altri', title: 'ALTRI GIOCHI', color: '#00f0ff' },
];

const publicSection = (s) => ({
  id: s.id, title: s.title, subtitle: s.subtitle, color: s.color, group: s.group,
  adminOnly: s.adminOnly === true, game: s.game === true,
});

const canOpenIn = (user, section) => !section.adminOnly || user.isAdmin === true;

// ------------------------------ testo ---------------------------------------
// Come cleanText della chat, ma tiene gli a capo (al massimo una riga vuota di fila)
const STRIP_ML = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f​-‏‪-‮⁠-⁩﻿]/g;
export function cleanBody(raw) {
  if (typeof raw !== 'string') return '';
  return raw.normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(STRIP_ML, ' ')
    .split('\n').map((l) => l.replace(/[  ]+/g, ' ').trimEnd()).join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const len = (s) => [...s].length;

function checkTitle(raw) {
  const title = cleanText(raw);
  if (len(title) < TITLE_MIN) return { error: `Il titolo deve avere almeno ${TITLE_MIN} caratteri.` };
  if (len(title) > TITLE_MAX) return { error: `Il titolo puo' avere al massimo ${TITLE_MAX} caratteri.` };
  return { title };
}

function checkBody(raw) {
  const body = cleanBody(raw);
  if (len(body) < BODY_MIN) return { error: 'Il messaggio e\' vuoto.' };
  if (len(body) > BODY_MAX) return { error: `Massimo ${BODY_MAX} caratteri.` };
  return { body };
}

// pausa minima tra due messaggi (SET NX con scadenza, atomico); gli admin non hanno pausa
async function cooldown(user) {
  if (user.isAdmin === true) return true;
  const ok = await redis.set(`forum:cooldown:${user.id}`, '1', { NX: true, PX: MIN_INTERVAL_MS });
  return ok === 'OK';
}

async function newThreadQuota(user) {
  if (user.isAdmin === true) return true;
  const key = `forum:newthreads:${user.id}`;
  const [count] = await redis.multi().incr(key).expire(key, 3600, 'NX').exec();
  return Number(count) <= NEW_THREADS_PER_HOUR;
}

const roleOf = (row, prefix = '') => (row[`${prefix}username`]
  ? userRole({ isAdmin: row[`${prefix}is_admin`] === true, tier: row[`${prefix}tier`] })
  : null);

const toIso = (d) => (d ? new Date(d).toISOString() : null);

function threadView(r) {
  return {
    id: Number(r.id),
    section: r.section,
    title: r.title,
    pinned: r.pinned,
    locked: r.locked,
    replies: Number(r.reply_count),
    createdAt: toIso(r.created_at),
    lastPostAt: toIso(r.last_post_at),
    author: r.username ?? null,
    authorRole: roleOf(r),
    lastUser: r.l_username ?? null,
  };
}

const THREAD_COLS = `t.id, t.section, t.title, t.pinned, t.locked, t.reply_count, t.created_at, t.last_post_at,
  a.username, a.is_admin, a.tier, l.username AS l_username`;
const THREAD_JOIN = 'FROM forum_threads t LEFT JOIN users a ON a.id = t.user_id LEFT JOIN users l ON l.id = t.last_user_id';

// ------------------------------ lettura -------------------------------------
export async function overview() {
  const [counts, lasts] = await Promise.all([
    q(`SELECT section, count(*)::int AS threads, sum(reply_count + 1)::int AS posts
         FROM forum_threads GROUP BY section`),
    q(`SELECT DISTINCT ON (t.section) ${THREAD_COLS} ${THREAD_JOIN}
         ORDER BY t.section, t.last_post_at DESC`),
  ]);
  const bySection = new Map(counts.rows.map((r) => [r.section, r]));
  const lastBy = new Map(lasts.rows.map((r) => [r.section, threadView(r)]));
  const sections = SECTION_IDS.map((id) => ({
    ...publicSection(SECTIONS.get(id)),
    threads: bySection.get(id)?.threads ?? 0,
    posts: bySection.get(id)?.posts ?? 0,
    last: lastBy.get(id) ?? null,
  }));
  const groups = GROUPS.filter((g) => sections.some((s) => s.group === g.id));
  return { groups, sections, limits: { titleMax: TITLE_MAX, bodyMax: BODY_MAX } };
}

export async function latest(limit = 5) {
  const { rows } = await q(`SELECT ${THREAD_COLS} ${THREAD_JOIN} ORDER BY t.last_post_at DESC LIMIT $1`, [limit]);
  return rows.map((r) => ({ ...threadView(r), sectionTitle: SECTIONS.get(r.section)?.title ?? r.section }));
}

export async function listThreads(user, sectionId, page) {
  const section = SECTIONS.get(sectionId);
  const [{ rows: [{ n }] }, { rows }] = await Promise.all([
    q('SELECT count(*)::int AS n FROM forum_threads WHERE section = $1', [sectionId]),
    q(`SELECT ${THREAD_COLS} ${THREAD_JOIN} WHERE t.section = $1
         ORDER BY t.pinned DESC, t.last_post_at DESC LIMIT $2 OFFSET $3`,
    [sectionId, PAGE_SIZE, (page - 1) * PAGE_SIZE]),
  ]);
  return {
    section: { ...publicSection(section), canPost: canOpenIn(user, section) },
    threads: rows.map(threadView),
    page,
    pages: Math.max(1, Math.ceil(n / PAGE_SIZE)),
    total: n,
  };
}

export async function readThread(user, threadId, page) {
  const { rows: [t] } = await q(`SELECT ${THREAD_COLS}, t.user_id ${THREAD_JOIN} WHERE t.id = $1`, [threadId]);
  if (!t) return { error: 'Discussione inesistente o eliminata.', status: 404 };
  const total = Number(t.reply_count) + 1;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const p = page === 'last' ? pages : Math.min(page, pages);
  const { rows } = await q(
    `SELECT p.id, p.body, p.deleted, p.created_at, p.user_id, u.username, u.is_admin, u.tier
       FROM forum_posts p LEFT JOIN users u ON u.id = p.user_id
      WHERE p.thread_id = $1 ORDER BY p.id LIMIT $2 OFFSET $3`,
    [threadId, PAGE_SIZE, (p - 1) * PAGE_SIZE],
  );
  const admin = user.isAdmin === true;
  const isFirstPage = p === 1;
  const posts = rows.map((r, i) => {
    const mine = r.user_id !== null && Number(r.user_id) === user.id;
    const first = isFirstPage && i === 0;
    return {
      id: Number(r.id),
      n: (p - 1) * PAGE_SIZE + i + 1,
      author: r.username ?? null,
      role: roleOf(r),
      mine,
      first,
      body: r.deleted ? null : r.body,
      deleted: r.deleted ?? null,
      createdAt: toIso(r.created_at),
      canDelete: !first && !r.deleted && (admin || mine),
    };
  });
  const mineThread = t.user_id !== null && Number(t.user_id) === user.id;
  return {
    thread: {
      ...threadView(t),
      sectionTitle: SECTIONS.get(t.section)?.title ?? t.section,
      canReply: !t.locked || admin,
      canModerate: admin,
      canDelete: admin || (mineThread && Number(t.reply_count) === 0),
    },
    posts,
    page: p,
    pages,
  };
}

// ------------------------------ scrittura -----------------------------------
async function tx(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const r = await fn(client);
    await client.query('COMMIT');
    return r;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function createThread(user, sectionId, rawTitle, rawBody) {
  const section = SECTIONS.get(sectionId);
  if (!canOpenIn(user, section)) return { error: 'In questa sezione aprono discussioni solo gli amministratori.', status: 403 };
  const t = checkTitle(rawTitle);
  if (t.error) return { error: t.error, status: 400 };
  const b = checkBody(rawBody);
  if (b.error) return { error: b.error, status: 400 };
  if (!(await cooldown(user))) return { error: 'Piano! Aspetta qualche secondo prima di scrivere ancora.', status: 429 };
  if (!(await newThreadQuota(user))) return { error: 'Hai aperto troppe discussioni: riprova tra un po\'.', status: 429 };

  const id = await tx(async (c) => {
    const { rows: [row] } = await c.query(
      `INSERT INTO forum_threads (section, user_id, title, last_user_id) VALUES ($1, $2, $3, $2) RETURNING id`,
      [sectionId, user.id, t.title],
    );
    await c.query('INSERT INTO forum_posts (thread_id, user_id, body) VALUES ($1, $2, $3)', [row.id, user.id, b.body]);
    return Number(row.id);
  });
  return { id };
}

export async function reply(user, threadId, rawBody) {
  const b = checkBody(rawBody);
  if (b.error) return { error: b.error, status: 400 };
  const { rows: [t] } = await q('SELECT locked FROM forum_threads WHERE id = $1', [threadId]);
  if (!t) return { error: 'Discussione inesistente o eliminata.', status: 404 };
  if (t.locked && user.isAdmin !== true) return { error: 'Discussione chiusa: non si puo\' piu\' rispondere.', status: 423 };
  if (!(await cooldown(user))) return { error: 'Piano! Aspetta qualche secondo prima di scrivere ancora.', status: 429 };

  return tx(async (c) => {
    const { rows: [row] } = await c.query(
      `UPDATE forum_threads SET reply_count = reply_count + 1, last_post_at = now(), last_user_id = $2
        WHERE id = $1 AND (NOT locked OR $3) RETURNING reply_count`,
      [threadId, user.id, user.isAdmin === true],
    );
    if (!row) return { error: 'Discussione chiusa o eliminata.', status: 409 };
    const { rows: [p] } = await c.query(
      'INSERT INTO forum_posts (thread_id, user_id, body) VALUES ($1, $2, $3) RETURNING id',
      [threadId, user.id, b.body],
    );
    return { id: Number(p.id), page: Math.ceil((Number(row.reply_count) + 1) / PAGE_SIZE) };
  });
}

// ----------------------------- moderazione ----------------------------------
export async function setFlag(threadId, flag, value) {
  const col = flag === 'pinned' ? 'pinned' : 'locked'; // mai interpolato input utente
  const { rowCount } = await q(`UPDATE forum_threads SET ${col} = $2 WHERE id = $1`, [threadId, value]);
  return rowCount > 0 ? { ok: true, [col]: value } : { error: 'Discussione inesistente.', status: 404 };
}

export async function deleteThread(user, threadId) {
  const admin = user.isAdmin === true;
  const { rows: [t] } = await q('SELECT section, user_id, reply_count FROM forum_threads WHERE id = $1', [threadId]);
  if (!t) return { error: 'Discussione inesistente.', status: 404 };
  const mine = t.user_id !== null && Number(t.user_id) === user.id;
  if (!admin && !(mine && Number(t.reply_count) === 0)) {
    return { error: 'Puoi eliminare solo le tue discussioni senza risposte.', status: 403 };
  }
  await q('DELETE FROM forum_threads WHERE id = $1', [threadId]);
  return { ok: true, section: t.section, byMod: admin && !mine };
}

export async function deletePost(user, postId) {
  const admin = user.isAdmin === true;
  const { rows: [p] } = await q(
    `SELECT p.user_id, p.deleted, p.id = (SELECT min(id) FROM forum_posts WHERE thread_id = p.thread_id) AS first
       FROM forum_posts p WHERE p.id = $1`,
    [postId],
  );
  if (!p) return { error: 'Messaggio inesistente.', status: 404 };
  if (p.first) return { error: 'Il primo messaggio si toglie eliminando la discussione.', status: 400 };
  if (p.deleted) return { ok: true };
  const mine = p.user_id !== null && Number(p.user_id) === user.id;
  if (!admin && !mine) return { error: 'Non puoi eliminare questo messaggio.', status: 403 };
  await q('UPDATE forum_posts SET deleted = $2, body = \'\' WHERE id = $1', [postId, mine ? 'author' : 'mod']);
  return { ok: true, byMod: !mine };
}
