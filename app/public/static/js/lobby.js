import { initSecurityPanel } from './security-panel.js';
import { api, el, toast, fmt, initCsrf } from './common.js';
import { bindMusicToggle, pauseForGame } from './music.js?v=6';
import { GAME_MODULES } from './games/index.js?v=12';
import { initDm, openDm } from './dm.js?v=1';
import { isNew as forumIsNew } from './forum-seen.js?v=1';

const $ = (id) => document.getElementById(id);
bindMusicToggle($('music-toggle'));

// GIOCA: la musica della lobby sfuma per lasciare spazio a quella del gioco.
// I giochi esterni si aprono in un'altra scheda: la musica riprende al ritorno qui.
document.addEventListener('click', (e) => {
  const a = e.target.closest?.('a.play-btn');
  if (!a || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  pauseForGame({ untilReturn: a.target === '_blank' });
});

let me = null;
let games = [];
const sections = new Map();
const previews = [];

function serverBadge(server) {
  const b = el('span', { class: 'badge' });
  b.append(el('span', { class: `led ${server.status}` }), `${server.name} `, el('b', { text: server.status }));
  return b;
}

function renderBoard(ol, rows) {
  ol.replaceChildren();
  if (!rows.length) { ol.append(el('li', { class: 'empty', text: 'Nessun punteggio: sii il primo!' })); return; }
  for (const r of rows.slice(0, 3)) {
    const li = el('li', { class: r.username === me.user.username ? 'me' : '' },
      el('span', { class: 'r', text: `#${r.rank}` }),
      el('span', { class: 'n', text: r.username }),
      el('span', { class: 's', text: fmt(r.score) }));
    ol.append(li);
  }
}

// admin > premium > guest (l'admin vince sul profilo)
const ROLE_LABEL = { admin: '\u2605 ADMIN', premium: 'PREMIUM', guest: 'GUEST' };
const userRole = () => me.user.role || (me.user.isAdmin ? 'admin' : me.user.tier === 'premium' ? 'premium' : 'guest');
const hasPremiumAccess = () => userRole() !== 'guest';
const isAdmin = () => userRole() === 'admin';
// gioco in anteprima solo per gli admin: per tutti gli altri resta "in arrivo"
const adminOnlyFor = (game) => game.tier === 'admin' && !isAdmin();

const isSoon = (game) => game.status === 'coming-soon';

// ------------------------ sezioni apri/chiudi -------------------------------
// Ogni sezione ha un pulsante nell'intestazione; lo stato resta salvato nel browser.
const FOLD_KEY = 'lobby.folded.v1';
const folded = (() => { try { return new Set(JSON.parse(localStorage.getItem(FOLD_KEY) || '[]')); } catch { return new Set(); } })();
const foldables = new Map();
const saveFolded = () => { try { localStorage.setItem(FOLD_KEY, JSON.stringify([...folded])); } catch { /* storage pieno o bloccato */ } };

function setFolded(key, on) {
  const f = foldables.get(key);
  if (!f) return;
  if (on) folded.add(key); else folded.delete(key);
  f.section.classList.toggle('folded', on);
  f.btn.setAttribute('aria-expanded', String(!on));
  f.btn.title = on ? 'Apri la sezione' : 'Chiudi la sezione';
  saveFolded();
  updateFoldAll();
}

function makeFoldable(section, head, key) {
  const title = head.querySelector('h2');
  const btn = el('button', { type: 'button', class: 'fold-btn', 'aria-controls': section.id, 'aria-label': `Apri o chiudi ${title?.textContent || 'sezione'}` },
    el('span', { class: 'fold-ico', 'aria-hidden': 'true', text: '\u25BC' }));
  head.classList.add('foldable');
  head.prepend(btn);
  // anche il titolo apre/chiude (ma non i link o gli altri pulsanti dell'intestazione)
  head.addEventListener('click', (e) => {
    if (e.target.closest('a, input') || (e.target.closest('button') && e.target.closest('button') !== btn)) return;
    setFolded(key, !folded.has(key));
  });
  foldables.set(key, { section, btn });
  setFolded(key, folded.has(key));
}

// "CHIUDI TUTTI / APRI TUTTI" agisce solo sui gruppi di giochi
let foldAllBtn = null;
function updateFoldAll() {
  if (!foldAllBtn) return;
  const cats = [...foldables.keys()].filter((k) => k.startsWith('cat-'));
  const allFolded = cats.length > 0 && cats.every((k) => folded.has(k));
  foldAllBtn.textContent = allFolded ? '\u25BC APRI TUTTI' : '\u25B2 CHIUDI TUTTI';
  foldAllBtn.dataset.open = allFolded ? '1' : '';
}

// ------------------------ gruppi per tipologia ------------------------------
// Ogni tipologia ha un titolo e la sua griglia di schede; un gioco senza tipologia
// nota (es. lobby nuova con dati vecchi) finisce in "ALTRI GIOCHI".
const groups = new Map();

function buildGroups(categories, list) {
  const cats = [...(categories || [])];
  if (list.some((g) => !cats.some((c) => c.id === g.category))) {
    cats.push({ id: 'altri', title: 'ALTRI GIOCHI', subtitle: '', color: '#00f0ff' });
  }
  const nav = el('nav', { class: 'cat-nav', 'aria-label': 'Tipologie di gioco' });
  const box = $('games');
  box.replaceChildren(nav);
  const hof = el('a', { class: 'cat-chip hof-chip', href: '#hof-panel', text: '\uD83C\uDFC6 HALL OF FAME' });
  hof.addEventListener('click', () => setFolded('hof', false));
  nav.append(hof);
  for (const cat of cats) {
    const count = list.filter((g) => (cats.some((c) => c.id === g.category) ? g.category : 'altri') === cat.id).length;
    if (!count) continue;
    const head = el('header', { class: 'cat-head' },
      el('h2', { id: `cat-title-${cat.id}`, text: cat.title }),
      el('span', { class: 'cat-count', text: `${count} ${count === 1 ? 'GIOCO' : 'GIOCHI'}` }));
    if (cat.subtitle) head.append(el('p', { text: cat.subtitle }));
    const grid = el('div', { class: 'cat-games' });
    const group = el('section', { class: 'cat-group', id: `cat-${cat.id}`, 'aria-labelledby': `cat-title-${cat.id}` }, head, grid);
    group.style.setProperty('--cc', cat.color || '#00f0ff');
    box.append(group);
    groups.set(cat.id, grid);
    const link = el('a', { class: 'cat-chip', href: `#cat-${cat.id}` }, cat.title, el('b', { text: String(count) }));
    link.style.setProperty('--cc', cat.color || '#00f0ff');
    // la scorciatoia riapre il gruppo se era chiuso
    link.addEventListener('click', () => setFolded(`cat-${cat.id}`, false));
    nav.append(link);
    makeFoldable(group, head, `cat-${cat.id}`);
  }
  foldAllBtn = el('button', { type: 'button', class: 'cat-chip fold-all' });
  foldAllBtn.addEventListener('click', () => {
    const open = foldAllBtn.dataset.open === '1';
    for (const k of foldables.keys()) if (k.startsWith('cat-')) setFolded(k, !open);
  });
  nav.append(foldAllBtn);
  updateFoldAll();
}

const groupFor = (game) => groups.get(game.category) || groups.get('altri') || $('games');

// Testo breve sulla scheda; descrizione completa, comandi e caratteristiche in "PIU' INFO"
function moreInfo(game) {
  const more = el('details', { class: 'more' }, el('summary', { text: "PI\u00D9 INFO" }));
  if (game.tagline) more.append(el('p', { class: 'tagline', text: game.genre ? `${game.genre} \u00B7 ${game.tagline}` : game.tagline }));
  more.append(el('p', { class: 'desc', text: game.description }),
    el('p', { class: 'controls', text: `COMANDI: ${game.controls}` }));
  if (game.features?.length) {
    const features = el('div', { class: 'badges' });
    for (const f of game.features) features.append(el('span', { class: 'badge feature', text: f }));
    more.append(features);
  }
  return more;
}
const summaryOf = (game) => game.summary || game.tagline || '';

function buildSection(game) {
  if (isSoon(game) || game.status === 'external') return buildSoonSection(game);
  const locked = game.tier === 'premium' && !hasPremiumAccess();
  const section = el('section', { class: 'game-section', id: `game-${game.id}`, 'aria-labelledby': `title-${game.id}` });
  section.style.setProperty('--c', game.color);

  const canvas = el('canvas', { width: '400', height: '225', 'aria-hidden': 'true' });
  const art = el('div', { class: 'game-art' }, canvas);
  if (locked) art.append(el('span', { class: 'lock-overlay', text: '★ PREMIUM' }));

  const badges = el('div', { class: 'badges' });
  const info = el('div', { class: 'game-info' },
    el('h3', { id: `title-${game.id}`, text: game.title }),
    el('p', { class: 'summary', text: summaryOf(game) }),
    badges,
  );
  if (locked) {
    info.append(el('button', { class: 'play-btn locked', type: 'button', disabled: 'disabled', text: '🔒 SOLO PREMIUM' }));
  } else {
    info.append(el('a', { class: 'play-btn', href: `/play/${encodeURIComponent(game.id)}`, text: '▶ GIOCA' }));
  }
  info.append(moreInfo(game));

  const ol = el('ol');
  const pb = el('p', { class: 'pb' });
  const board = el('div', { class: 'board' }, el('h4', { text: 'HALL OF FAME' }), ol, pb);

  section.append(art, info, board);
  groupFor(game).append(section);

  const mod = GAME_MODULES[game.id];
  if (mod?.drawPreview) {
    const preview = { ctx: canvas.getContext('2d'), w: canvas.width, h: canvas.height, draw: mod.drawPreview };
    previews.push(preview);
    if (mod.PREVIEW_HD) fitPreview(canvas, preview);
  }

  sections.set(game.id, { badges, ol, pb });
}

// Locandine ad alta definizione: il canvas segue la dimensione reale della scheda (e la densita' dello schermo)
function fitPreview(canvas, preview) {
  new ResizeObserver(([entry]) => {
    const { width, height } = entry.contentRect;
    if (!width || !height) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    preview.w = canvas.width; preview.h = canvas.height;
  }).observe(canvas);
}

// Pulsante della scheda: gioco esterno avviabile (porta dedicata del proxy) o in arrivo
function launchButton(game) {
  if (game.status !== 'external' || adminOnlyFor(game)) {
    return el('button', { class: 'play-btn locked', type: 'button', disabled: 'disabled', text: '\u23F3 PROSSIMAMENTE' });
  }
  if (game.tier === 'premium' && !hasPremiumAccess()) {
    return el('button', { class: 'play-btn locked', type: 'button', disabled: 'disabled', text: '\uD83D\uDD12 SOLO PREMIUM' });
  }
  // sottodominio (o /launch/<id> per i giochi protetti dal pass) oppure porta dedicata del proxy (LAN)
  const target = String(game.launch?.url || '');
  const url = /^(https:\/\/|\/launch\/)/.test(target)
    ? target
    : `https://${window.location.hostname}:${Number(game.launch?.port)}/`;
  const text = game.tier === 'admin' ? '\u25B6 GIOCA (ANTEPRIMA ADMIN)' : '\u25B6 GIOCA';
  return el('a', { class: 'play-btn', href: url, target: '_blank', rel: 'noopener noreferrer', text });
}

// Scheda di un gioco in arrivo (solo informazioni) o esterno (si apre in una nuova scheda)
function buildSoonSection(game) {
  // "online" solo se l'utente puo' aprirlo e il gioco non e' in anteprima (coming soon)
  const live = game.status === 'external' && !game.preview;
  const open = game.status === 'external' && !adminOnlyFor(game);
  const section = el('section', { class: 'game-section soon', id: `game-${game.id}`, 'aria-labelledby': `title-${game.id}` });
  section.style.setProperty('--c', game.color);

  const art = el('div', { class: 'game-art' },
    el('img', { src: game.image, alt: `Schermata di ${game.title}`, loading: 'lazy', decoding: 'async' }),
    el('span', { class: live ? 'soon-ribbon live' : 'soon-ribbon', text: live ? 'ONLINE' : 'COMING SOON' }));

  const info = el('div', { class: 'game-info' },
    el('h3', { id: `title-${game.id}`, text: game.title }),
    el('p', { class: 'summary', text: summaryOf(game) }),
    launchButton(game),
    moreInfo(game),
  );

  const badges = el('div', { class: 'badges' });
  const board = el('div', { class: 'board' },
    el('h4', { text: 'SCHEDA' }),
    el('ol', {},
      el('li', {}, el('span', { class: 'n', text: 'GENERE' }), el('span', { class: 's', text: game.genre || '-' })),
      el('li', {}, el('span', { class: 'n', text: 'ACCESSO' }), el('span', { class: 's', text: game.tier === 'admin' ? 'SOLO ADMIN' : game.tier === 'premium' ? 'PREMIUM' : 'TUTTI' })),
      el('li', {}, el('span', { class: 'n', text: 'STATO' }), live
        ? el('span', { class: 's', text: 'DISPONIBILE' })
        : open ? el('span', { class: 's soon-text', text: 'ANTEPRIMA' })
        : el('span', { class: 's soon-text', text: 'IN ARRIVO' }))),
    badges);

  section.append(art, info, board);
  groupFor(game).append(section);
  sections.set(game.id, { badges, soon: true });
}

function updateSection(game, stats) {
  const s = sections.get(game.id);
  if (!s) return;
  if (s.soon) {
    s.badges.replaceChildren(serverBadge(stats.games[game.id].server));
    return;
  }
  const g = stats.games[game.id];
  s.badges.replaceChildren(
    serverBadge(g.server),
    el('span', { class: 'badge' }, 'GIOCATORI ', el('b', { text: `${g.server.players}/${g.server.capacity}` })),
    el('span', { class: 'badge' }, 'PARTITE ', el('b', { text: fmt(g.plays) })),
  );
  const best = me.bests[game.id];
  s.pb.replaceChildren('IL TUO RECORD: ', el('b', { text: best ? fmt(best.best) : '---' }), best ? ` (${best.plays} partite)` : '');
}

async function refreshStats() {
  try {
    const stats = await api('/api/lobby/stats');
    $('s-online').textContent = fmt(stats.online);
    $('s-players').textContent = fmt(stats.players);
    $('s-premium').textContent = fmt(stats.premium);
    $('s-plays').textContent = fmt(stats.totalPlays);
    $('s-playing').textContent = fmt(Object.values(stats.games).reduce((a, g) => a + g.server.players, 0));
    for (const game of games) updateSection(game, stats);
  } catch { /* riprova al prossimo giro */ }
}

async function refreshBoards() {
  await Promise.all(games.filter((g) => !isSoon(g)).map(async (g) => {
    try {
      const { leaderboard } = await api(`/api/games/${encodeURIComponent(g.id)}/leaderboard`);
      renderBoard(sections.get(g.id).ol, leaderboard);
      boards.set(g.id, leaderboard);
    } catch { /* ignora */ }
  }));
  renderHof();
}

// ------------------------ hall of fame ---------------------------------------
// I primi 3 di ogni gioco arcade integrato (con classifica), in una sezione apri/chiudi.
// Usa le stesse classifiche gia' scaricate per le schede: nessuna chiamata in piu'.
const boards = new Map();
const MEDALS = ['\uD83E\uDD47', '\uD83E\uDD48', '\uD83E\uDD49'];
const hofGames = () => games.filter((g) => g.category === 'arcade' && !g.status);

function renderHof() {
  const list = hofGames();
  const panel = $('hof-panel');
  if (!list.length) { panel.hidden = true; return; }
  panel.hidden = false;
  const grid = $('hof-grid');
  grid.replaceChildren();
  let podi = 0; let ori = 0;
  for (const g of list) {
    const rows = (boards.get(g.id) || []).slice(0, 3);
    const ol = el('ol');
    for (let i = 0; i < 3; i++) {
      const r = rows[i];
      const mine = r && r.username === me.user.username;
      if (mine) { podi += 1; if (i === 0) ori += 1; }
      ol.append(el('li', { class: `p${i + 1}${mine ? ' me' : ''}${r ? '' : ' empty'}` },
        el('span', { class: 'm', text: MEDALS[i], 'aria-label': `${i + 1}\u00B0 posto` }),
        el('span', { class: 'n', text: r ? r.username : '---' }),
        el('span', { class: 's', text: r ? fmt(r.score) : '' })));
    }
    const card = el('a', { class: 'hof-card', href: `/play/${encodeURIComponent(g.id)}`, title: `Gioca a ${g.title}` },
      el('h3', { text: g.title }), ol);
    card.style.setProperty('--c', g.color);
    grid.append(card);
  }
  $('hof-mine').textContent = podi
    ? `SEI SUL PODIO IN ${podi} ${podi === 1 ? 'GIOCO' : 'GIOCHI'}${ori ? `, PRIMO IN ${ori}` : ''}!`
    : 'NON SEI ANCORA SUL PODIO: GIOCA E ENTRA NELLA HALL OF FAME!';
  $('hof-mine').classList.toggle('on', podi > 0);
}

function animatePreviews(ts) {
  const t = ts / 1000;
  for (const p of previews) p.draw(p.ctx, p.w, p.h, t);
  requestAnimationFrame(animatePreviews);
}

// ----------------------- sala macchine (solo admin) -------------------------
const STATE_LABEL = { running: 'ACCESO', exited: 'SPENTO', created: 'SPENTO', restarting: 'RIAVVIO', paused: 'IN PAUSA', dead: 'GUASTO' };
let serversBusy = false;

function renderServers(servers) {
  const box = $('servers');
  box.replaceChildren();
  if (!servers.length) {
    box.append(el('p', { class: 'srv-empty', text: 'Nessun server di gioco gestito: aggiungi le etichette games-lobby.* ai container (vedi README).' }));
    return;
  }
  for (const srv of servers) {
    const on = srv.state === 'running';
    const btn = el('button', { class: `srv-btn ${on ? 'stop' : 'start'}`, type: 'button', text: on ? '\u23FB SPEGNI' : '\u25B6 ACCENDI' });
    btn.addEventListener('click', () => serverCommand(srv.game, on ? 'stop' : 'start', btn));
    box.append(el('div', { class: `srv ${on ? 'on' : 'off'}` },
      el('span', { class: `led ${on ? '' : 'FULL'}` }),
      el('div', { class: 'srv-info' },
        el('b', { text: srv.title }),
        el('span', { text: `${srv.container} \u00B7 ${srv.status}` })),
      el('span', { class: 'srv-state', text: STATE_LABEL[srv.state] || srv.state.toUpperCase() }),
      btn));
  }
}

async function refreshServers() {
  if (serversBusy) return;
  try {
    const { servers } = await api('/api/admin/servers');
    renderServers(servers);
  } catch (e) {
    $('servers').replaceChildren(el('p', { class: 'srv-empty', text: e.message }));
  }
}

async function serverCommand(game, action, btn) {
  serversBusy = true;
  btn.disabled = true;
  btn.textContent = action === 'start' ? 'ACCENSIONE...' : 'SPEGNIMENTO...';
  try {
    await api(`/api/admin/servers/${encodeURIComponent(game)}/${action}`, { method: 'POST' });
    toast(action === 'start' ? 'Server acceso.' : 'Server spento.');
  } catch (e) {
    toast(e.message);
  } finally {
    serversBusy = false;
    refreshServers();
  }
}

// ----------------------- giocatori online (solo admin) ----------------------
const ago = (ts) => {
  const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
  return s < 60 ? `${s}s fa` : `${Math.round(s / 60)} min fa`;
};

async function refreshOnline() {
  const box = $('online-list');
  try {
    const { players } = await api('/api/admin/online');
    $('online-count').textContent = `(${players.length})`;
    box.replaceChildren();
    if (!players.length) { box.append(el('p', { class: 'srv-empty', text: 'Nessun giocatore online.' })); return; }
    for (const p of players) {
      box.append(el('div', { class: `op ${p.game ? 'playing' : ''}` },
        el('span', { class: `tier ${p.role}`, text: ROLE_LABEL[p.role] || p.role.toUpperCase() }),
        el('span', { class: 'op-name', text: p.username }),
        el('span', { class: 'op-game', text: p.game ? `▶ ${p.game.title}` : 'IN LOBBY' }),
        el('span', { class: 'op-seen', text: ago(p.lastSeen) })));
    }
  } catch (e) {
    box.replaceChildren(el('p', { class: 'srv-empty', text: e.message }));
  }
}

// ------------------------------ chat pubblica -------------------------------
let chatLastKey = '';
const hhmm = (ts) => new Date(ts).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });

// il nome degli altri e' un pulsante: apre i messaggi privati con quel giocatore
function whoTag(user) {
  if (user === me.user.username) return el('b', { class: 'who', text: user });
  const b = el('button', { type: 'button', class: 'who who-btn', text: user, title: `Messaggio privato a ${user}` });
  b.addEventListener('click', () => openDm(user));
  return b;
}

function renderChat(messages) {
  // ridisegna solo se qualcosa e' cambiato (nuovi messaggi o cancellazioni)
  const key = messages.map((m) => m.id).join(',');
  if (key === chatLastKey) return;
  chatLastKey = key;
  const log = $('chat-log');
  // resta in fondo se l'utente era gia' in fondo (non lo sposta mentre rilegge i vecchi messaggi)
  const atBottom = !log.childElementCount || log.scrollHeight - log.scrollTop - log.clientHeight < 40;
  log.replaceChildren();
  if (!messages.length) log.append(el('li', { class: 'empty', text: 'Ancora nessun messaggio: rompi il ghiaccio!' }));
  for (const m of messages) {
    const li = el('li', { class: `chat-msg ${m.user === me.user.username ? 'me' : ''}` },
      el('time', { datetime: new Date(m.ts).toISOString(), text: hhmm(m.ts) }),
      el('span', { class: `tier ${m.role}`, text: ROLE_LABEL[m.role] || 'GUEST' }),
      whoTag(m.user),
      el('span', { class: 'txt', text: m.text }));
    if (me.user.isAdmin) {
      const del = el('button', { class: 'chat-del', type: 'button', title: 'Cancella messaggio', text: '✕' });
      del.addEventListener('click', () => deleteChat(m.id, del));
      li.append(del);
    }
    log.append(li);
  }
  if (atBottom) log.scrollTop = log.scrollHeight;
}

async function refreshChat() {
  try {
    const { messages } = await api('/api/chat');
    renderChat(messages);
  } catch { /* riprova al prossimo giro */ }
}

async function deleteChat(id, btn) {
  btn.disabled = true;
  try {
    await api(`/api/chat/${encodeURIComponent(id)}/delete`, { method: 'POST' });
    await refreshChat();
  } catch (e) {
    btn.disabled = false;
    toast(e.message);
  }
}

function initChat() {
  $('chat-panel').hidden = false;
  makeFoldable($('chat-panel'), $('chat-panel').querySelector('.admin-head'), 'chat');
  // MESSAGGI in alto o un nome cliccato: la chat si riapre
  $('dm-toggle').addEventListener('click', () => setFolded('chat', false));
  const form = $('chat-form');
  const input = $('chat-input');
  const count = $('chat-count');
  const updateCount = () => {
    const left = 280 - [...input.value].length;
    count.textContent = String(left);
    count.classList.toggle('low', left < 20);
  };
  input.addEventListener('input', updateCount);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    const btn = form.querySelector('button');
    btn.disabled = true;
    try {
      await api('/api/chat', { method: 'POST', body: { text } });
      input.value = '';
      updateCount();
      chatLastKey = '';
      await refreshChat();
      $('chat-log').scrollTop = $('chat-log').scrollHeight;
    } catch (err) {
      toast(err.message);
    } finally {
      btn.disabled = false;
      input.focus();
    }
  });
  refreshChat();
  setInterval(() => { if (!document.hidden) refreshChat(); }, 5_000);
}

$('logout').addEventListener('click', async () => {
  try { const r = await api('/api/auth/logout', { method: 'POST' }); window.location.assign(r.redirect || '/'); } catch { window.location.assign('/'); }
});

// Dal forum: #messaggi apre i messaggi privati, #dm=<nome> la conversazione con quel giocatore
function openFromHash() {
  const h = decodeURIComponent(window.location.hash.slice(1));
  if (h === 'messaggi') $('dm-toggle').click();
  else if (/^dm=[A-Za-z0-9_]{3,20}$/.test(h)) { setFolded('chat', false); openDm(h.slice(3)); }
  else return;
  history.replaceState(null, '', '/lobby');
}

// FORUM in alto: quante delle ultime discussioni hanno novita' dall'ultima lettura
async function refreshForumBadge() {
  try {
    const { threads } = await api('/api/forum/latest');
    const n = threads.filter((t) => forumIsNew(t, me.user.username)).length;
    const b = $('forum-badge');
    b.hidden = n === 0;
    b.textContent = n >= threads.length && n >= 5 ? `${n}+` : String(n);
    $('forum-toggle').classList.toggle('has-unread', n > 0);
    $('forum-toggle').title = n ? `Forum della sala: ${n} discussioni con novita'` : 'Forum della sala';
  } catch { /* riprova al prossimo giro */ }
}

async function main() {
  await initCsrf();
  me = await api('/api/me');
  $('player-name').textContent = me.user.username;
  $('avatar').textContent = me.user.username.charAt(0).toUpperCase();
  const tier = $('player-tier');
  const role = userRole();
  tier.textContent = ROLE_LABEL[role];
  tier.className = `tier ${role}`;
  if (role === 'admin') tier.title = `Amministratore (profilo ${me.user.tier.toUpperCase()})`;

  // 2FA obbligatoria ancora da attivare: solo il pannello sicurezza, poi si ricarica la lobby
  if (me.twofa?.mustSetup) {
    document.querySelector('.lobby-sub').hidden = true;
    document.querySelector('.stats-bar').hidden = true;
    await initSecurityPanel(me, { forced: true, onActivated: () => window.location.reload() });
    return;
  }
  initSecurityPanel(me);

  const catalog = await api('/api/games');
  games = catalog.games;
  buildGroups(catalog.categories, games);
  games.forEach(buildSection);
  requestAnimationFrame(animatePreviews);
  makeFoldable($('hof-panel'), $('hof-panel').querySelector('.admin-head'), 'hof');
  await Promise.all([refreshStats(), refreshBoards()]);
  setInterval(refreshStats, 10_000);
  setInterval(refreshBoards, 30_000);

  if (me.user.isAdmin) {
    $('admin-panel').hidden = false;
    makeFoldable($('admin-panel'), $('admin-panel').querySelector('.admin-head'), 'admin');
    refreshServers();
    refreshOnline();
    setInterval(refreshServers, 10_000);
    setInterval(refreshOnline, 10_000);
  }
  initChat();
  initDm(me.user, ROLE_LABEL);
  openFromHash();
  refreshForumBadge();
  setInterval(() => { if (!document.hidden) refreshForumBadge(); }, 60_000);

  const locked = new URLSearchParams(window.location.search).get('locked');
  if (locked) {
    const g = games.find((x) => x.id === locked);
    toast(g?.tier === 'admin' ? 'Questo cabinato e\' in arrivo: presto sara\' aperto a tutti.' : 'Questo cabinato e\' riservato ai giocatori PREMIUM.');
  }
}

main().catch((e) => toast(e.message));
