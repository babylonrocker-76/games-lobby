// Messaggi privati tra giocatori: elenco conversazioni, giocatori online, conversazione aperta.
// Tutto il testo arriva in pagina via textContent (el()), mai come HTML.
import { api, el, toast } from './common.js';

const $ = (id) => document.getElementById(id);
const MAX_LEN = 280;
const POLL_MS = 5_000;
const ONLINE_POLL_MS = 15_000;

let me = null;
let roleLabel = {};
let peer = null;          // username della conversazione aperta
let peerBlocked = false;
let lastSummary = new Map(); // username -> id dell'ultimo messaggio visto nell'elenco
let lastConvKey = '';
let lastUnread = -1;
let onlineTimer = null;
const baseTitle = document.title;

const hhmm = (ts) => new Date(ts).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
const dmTabOpen = () => !$('dm-view').hidden;
const mobile = () => window.matchMedia('(max-width: 700px)').matches;

// ------------------------------- non letti ----------------------------------
function setUnread(total, conversations) {
  for (const id of ['dm-badge', 'dm-badge-top']) {
    const b = $(id);
    b.hidden = total === 0;
    b.textContent = total > 99 ? '99+' : String(total);
  }
  $('dm-toggle').classList.toggle('has-unread', total > 0);
  document.title = total ? `(${total}) ${baseTitle}` : baseTitle;
  // avviso solo quando arriva qualcosa di nuovo e non lo si sta gia' leggendo
  if (lastUnread >= 0 && total > lastUnread) {
    const from = conversations.find((c) => c.unread > 0 && c.user !== peer);
    if (from) toast(`✉ Nuovo messaggio privato da ${from.user}`);
  }
  lastUnread = total;
}

// --------------------------- elenco conversazioni ---------------------------
function personRow(p, { unread = 0, sub = '' } = {}) {
  const btn = el('button', { type: 'button', class: `dm-item ${p.user === peer ? 'active' : ''} ${unread ? 'unread' : ''}` },
    el('span', { class: `dot ${p.online ? 'on' : ''}`, 'aria-hidden': 'true' }),
    el('span', { class: `tier ${p.role}`, text: roleLabel[p.role] || 'GUEST' }),
    el('span', { class: 'dm-name', text: p.user }),
    unread ? el('span', { class: 'dm-badge', text: String(unread), 'aria-label': `${unread} non letti` }) : null,
    sub ? el('span', { class: 'dm-last', text: sub }) : null);
  btn.addEventListener('click', () => openConversation(p.user));
  return el('li', {}, btn);
}

function renderList(conversations) {
  const list = $('dm-list');
  list.replaceChildren();
  if (!conversations.length) {
    list.append(el('li', { class: 'empty', text: 'Nessuna conversazione. Scrivi a qualcuno qui sotto!' }));
    return;
  }
  for (const c of conversations) {
    const prefix = c.blocked ? '⛔ ' : c.last.mine ? 'Tu: ' : '';
    list.append(personRow(c, { unread: c.unread, sub: `${prefix}${c.last.text}` }));
  }
}

async function refreshSummary() {
  try {
    const { conversations, unreadTotal } = await api('/api/dm');
    setUnread(unreadTotal, conversations);
    if (dmTabOpen()) renderList(conversations);
    // conversazione aperta: si ricarica solo se e' arrivato qualcosa
    const next = new Map(conversations.map((c) => [c.user.toLowerCase(), c.last.id]));
    if (peer && dmTabOpen() && next.get(peer.toLowerCase()) !== lastSummary.get(peer.toLowerCase())) {
      await loadConversation();
    }
    lastSummary = next;
  } catch { /* riprova al prossimo giro */ }
}

async function refreshOnline() {
  if (!dmTabOpen()) return;
  try {
    const { players } = await api('/api/players/online');
    $('dm-online-count').textContent = `(${players.length})`;
    const box = $('dm-online');
    box.replaceChildren();
    if (!players.length) box.append(el('li', { class: 'empty', text: 'Nessun altro giocatore online.' }));
    for (const p of players) box.append(personRow({ ...p, online: true }));
  } catch { /* riprova */ }
}

// ---------------------------- conversazione ---------------------------------
function renderConversation({ peer: p, messages }) {
  peer = p.user;
  peerBlocked = p.blocked;
  $('dm-pick').hidden = true;
  $('dm-conv-head').hidden = false;
  $('dm-log').hidden = false;
  $('dm-form').hidden = false;
  $('dm-layout').classList.add('open');
  $('dm-peer').textContent = p.user;
  const tier = $('dm-peer-tier');
  tier.className = `tier ${p.role}`;
  tier.textContent = roleLabel[p.role] || 'GUEST';
  $('dm-peer-status').textContent = p.online ? '● ONLINE' : 'OFFLINE';
  $('dm-peer-status').classList.toggle('on', p.online);
  const block = $('dm-block');
  block.textContent = p.blocked ? 'SBLOCCA' : 'BLOCCA';
  block.title = p.blocked ? 'Torna a ricevere i suoi messaggi' : 'Non ricevere piu\' messaggi da questo giocatore';
  $('dm-input').disabled = p.blocked;
  $('dm-input').placeholder = p.blocked ? 'Giocatore bloccato' : `Messaggio privato a ${p.user}...`;

  const key = `${p.user}|${p.blocked}|${messages.map((m) => m.id).join(',')}`;
  if (key === lastConvKey) return;
  lastConvKey = key;
  const log = $('dm-log');
  const atBottom = !log.childElementCount || log.scrollHeight - log.scrollTop - log.clientHeight < 40;
  log.replaceChildren();
  if (!messages.length) log.append(el('li', { class: 'empty', text: `Scrivi il primo messaggio a ${p.user}: lo vedrete solo voi due.` }));
  for (const m of messages) {
    log.append(el('li', { class: `chat-msg dm-msg ${m.mine ? 'me' : ''}` },
      el('span', { class: 'txt', text: m.text }),
      el('time', { datetime: new Date(m.ts).toISOString(), text: hhmm(m.ts) })));
  }
  if (atBottom) log.scrollTop = log.scrollHeight;
}

async function loadConversation() {
  if (!peer) return;
  try {
    renderConversation(await api(`/api/dm/${encodeURIComponent(peer)}`));
  } catch (e) {
    toast(e.message);
    closeConversation();
  }
}

function closeConversation() {
  peer = null;
  lastConvKey = '';
  $('dm-layout').classList.remove('open');
  $('dm-pick').hidden = false;
  $('dm-conv-head').hidden = true;
  $('dm-log').hidden = true;
  $('dm-form').hidden = true;
}

async function openConversation(username) {
  showTab('dm');
  peer = username;
  lastConvKey = '';
  $('dm-log').replaceChildren();
  await loadConversation();
  await refreshSummary(); // aggiorna subito i non letti appena azzerati
  if (peer && !mobile()) $('dm-input').focus();
  if (peer && mobile()) $('dm-conv-head').scrollIntoView({ block: 'start', behavior: 'smooth' });
}

// -------------------------------- schede ------------------------------------
const HINT = {
  room: 'Saluta gli altri giocatori! Sii gentile: i messaggi sono visibili a tutti.',
  dm: 'Messaggi privati: li vedete solo tu e l\'altro giocatore. Puoi bloccare chi ti disturba.',
};

function showTab(which) {
  const dm = which === 'dm';
  $('room-view').hidden = dm;
  $('dm-view').hidden = !dm;
  $('tab-room').setAttribute('aria-selected', String(!dm));
  $('tab-dm').setAttribute('aria-selected', String(dm));
  $('tab-room').tabIndex = dm ? -1 : 0;
  $('tab-dm').tabIndex = dm ? 0 : -1;
  $('chat-hint').textContent = HINT[which];
  clearInterval(onlineTimer);
  if (dm) {
    refreshSummary();
    refreshOnline();
    onlineTimer = setInterval(() => { if (!document.hidden) refreshOnline(); }, ONLINE_POLL_MS);
  }
}

// ------------------------------ avvio ---------------------------------------
export function initDm(user, labels) {
  me = user;
  roleLabel = labels;
  $('dm-toggle').hidden = false;
  $('tab-room').addEventListener('click', () => showTab('room'));
  $('tab-dm').addEventListener('click', () => showTab('dm'));
  // frecce sinistra/destra tra le schede (pattern tablist)
  document.querySelector('.chat-tabs').addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const next = dmTabOpen() ? 'room' : 'dm';
    showTab(next);
    $(next === 'dm' ? 'tab-dm' : 'tab-room').focus();
  });
  $('dm-toggle').addEventListener('click', () => {
    showTab('dm');
    $('chat-panel').scrollIntoView({ block: 'start', behavior: 'smooth' });
  });
  $('dm-back').addEventListener('click', () => { closeConversation(); refreshSummary(); });

  $('dm-block').addEventListener('click', async () => {
    if (!peer) return;
    const btn = $('dm-block');
    btn.disabled = true;
    try {
      await api(`/api/dm/${encodeURIComponent(peer)}/block`, { method: 'POST', body: { blocked: !peerBlocked } });
      toast(peerBlocked ? `${peer} sbloccato.` : `${peer} bloccato: non potra' piu' scriverti.`);
      lastConvKey = '';
      await loadConversation();
      await refreshSummary();
    } catch (e) {
      toast(e.message);
    } finally {
      btn.disabled = false;
    }
  });

  const form = $('dm-form');
  const input = $('dm-input');
  const count = $('dm-count');
  const updateCount = () => {
    const left = MAX_LEN - [...input.value].length;
    count.textContent = String(left);
    count.classList.toggle('low', left < 20);
  };
  input.addEventListener('input', updateCount);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text || !peer) return;
    const btn = form.querySelector('button');
    btn.disabled = true;
    try {
      await api(`/api/dm/${encodeURIComponent(peer)}`, { method: 'POST', body: { text } });
      input.value = '';
      updateCount();
      lastConvKey = '';
      await loadConversation();
      $('dm-log').scrollTop = $('dm-log').scrollHeight;
      await refreshSummary();
    } catch (err) {
      toast(err.message);
    } finally {
      btn.disabled = false;
      input.focus();
    }
  });

  refreshSummary();
  setInterval(() => { if (!document.hidden) refreshSummary(); }, POLL_MS);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshSummary(); });
}

// Clic su un nome nella chat pubblica: apre la conversazione privata
export function openDm(username) {
  if (username === me?.username) return;
  openConversation(username);
  $('chat-panel').scrollIntoView({ block: 'start', behavior: 'smooth' });
}
