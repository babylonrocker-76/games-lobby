// Chat pubblica della lobby, conservata in Redis (ultimi MAX_KEPT messaggi).
//
// Sicurezza:
//  - solo utenti loggati possono leggere e scrivere (rotte con requireAuthApi);
//  - il testo viene ripulito (caratteri di controllo, invisibili, spazi multipli) e tagliato a
//    MAX_LEN caratteri; il frontend lo mostra solo via textContent, mai come HTML (niente XSS);
//  - anti-spam: un messaggio ogni MIN_INTERVAL_MS per utente (oltre al rate limit per finestra);
//  - gli amministratori possono cancellare qualsiasi messaggio.
import crypto from 'node:crypto';
import { redis } from './redis.js';

export const MAX_LEN = 280;
const MAX_KEPT = 100;          // messaggi conservati in Redis
const SEND_LIMIT = 50;         // messaggi mandati al client
const MIN_INTERVAL_MS = 2_000; // pausa minima tra due messaggi dello stesso utente

const K = {
  list: 'chat:messages',            // lista JSON, il piu' recente in testa
  cooldown: (uid) => `chat:cooldown:${uid}`,
};

// caratteri di controllo (anche gli a capo diventano spazi), zero-width,
// override di direzione del testo (usati per "nascondere" testo) e BOM
const STRIP = /[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁩﻿]/g;

export function cleanText(raw) {
  if (typeof raw !== 'string') return '';
  return raw.normalize('NFC').replace(STRIP, ' ').replace(/\s+/g, ' ').trim();
}

export async function listMessages() {
  const rows = await redis.lRange(K.list, 0, SEND_LIMIT - 1);
  const out = [];
  for (const r of rows) {
    try { out.push(JSON.parse(r)); } catch { /* voce corrotta: ignorata */ }
  }
  return out.reverse(); // dal piu' vecchio al piu' nuovo
}

// Ritorna { message } oppure { error, status }
export async function postMessage(user, role, raw) {
  const text = cleanText(raw);
  if (!text) return { error: 'Il messaggio e\' vuoto.', status: 400 };
  if ([...text].length > MAX_LEN) return { error: `Massimo ${MAX_LEN} caratteri.`, status: 400 };

  // un messaggio ogni MIN_INTERVAL_MS: SET NX con scadenza, atomico
  const ok = await redis.set(K.cooldown(user.id), '1', { NX: true, PX: MIN_INTERVAL_MS });
  if (ok !== 'OK') return { error: 'Piano! Aspetta un attimo prima di scrivere ancora.', status: 429 };

  const message = {
    id: crypto.randomBytes(9).toString('base64url'),
    user: user.username,
    role,
    text,
    ts: Date.now(),
  };
  await redis.multi().lPush(K.list, JSON.stringify(message)).lTrim(K.list, 0, MAX_KEPT - 1).exec();
  return { message };
}

export async function deleteMessage(id) {
  const rows = await redis.lRange(K.list, 0, -1);
  for (const r of rows) {
    let m;
    try { m = JSON.parse(r); } catch { continue; }
    if (m.id === id) return (await redis.lRem(K.list, 1, r)) > 0;
  }
  return false;
}
