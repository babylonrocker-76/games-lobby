// Discussioni del forum gia' lette, ricordate nel browser (localStorage), per il segno NUOVO
// e per il numero sul pulsante FORUM della lobby. Alla prima visita tutto cio' che c'e' gia'
// conta come letto: si segnalano solo le novita' da quel momento in poi.
const KEY = 'forum.seen.v1';
const MAX_KEPT = 300;

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && typeof s.base === 'string' && s.t && typeof s.t === 'object') return s;
  } catch { /* storage corrotto o bloccato */ }
  const fresh = { base: new Date().toISOString(), t: {} };
  save(fresh);
  return fresh;
}

function save(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage pieno o bloccato */ }
}

// thread: { id, lastPostAt, lastUser }; me: username
export function isNew(thread, me) {
  if (thread.lastUser && me && thread.lastUser === me) return false;
  const s = load();
  const seen = s.t[thread.id] || s.base;
  return thread.lastPostAt > seen;
}

export function markSeen(thread) {
  const s = load();
  s.t[thread.id] = thread.lastPostAt;
  const ids = Object.keys(s.t);
  if (ids.length > MAX_KEPT) {
    // tiene i piu' recenti; la soglia base sale fino al piu' recente dei tolti, cosi' non tornano NUOVI
    ids.sort((a, b) => (s.t[a] < s.t[b] ? -1 : 1)).slice(0, ids.length - MAX_KEPT).forEach((id) => {
      if (s.t[id] > s.base) s.base = s.t[id];
      delete s.t[id];
    });
  }
  save(s);
}
