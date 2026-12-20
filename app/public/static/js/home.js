import { api, initCsrf, el } from './common.js';
import { music, bindMusicToggle, wantsMusic } from './music.js?v=6';
import { startHall } from './hall.js';
import { GAME_MODULES } from './games/index.js?v=23';

const $ = (id) => document.getElementById(id);
const modal = $('auth-modal');
const loginForm = $('login-form');
const registerForm = $('register-form');
const errorBox = $('auth-error');

bindMusicToggle($('music-toggle'));
startHall($('hall'), { onReady: () => document.body.classList.add('powered') });

const led = (n, digits = 3) => String(Math.max(0, Number(n) || 0)).padStart(digits, '0');

function showTab(which) {
  const login = which === 'login';
  loginForm.hidden = !login;
  registerForm.hidden = login;
  twofaForm.hidden = true;
  $('tab-login').classList.toggle('active', login);
  $('tab-register').classList.toggle('active', !login);
  $('tab-login').setAttribute('aria-selected', String(login));
  $('tab-register').setAttribute('aria-selected', String(!login));
  errorBox.textContent = '';
  (login ? loginForm : registerForm).querySelector('input').focus();
}

async function openModal(tab = 'login') {
  // se e' gia' loggato, si va dritti in lobby
  try {
    const s = await api('/api/session');
    if (s.authenticated) { window.location.assign('/lobby'); return; }
  } catch { /* continua con il login */ }
  modal.hidden = false;
  showTab(tab);
}

function closeModal() { modal.hidden = true; }

// il gettone cade nella fessura prima di aprire il pannello di accesso
const coinDoor = $('insert-coin');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
coinDoor.addEventListener('click', () => {
  if (wantsMusic() && !music.playing) music.start();
  if (reducedMotion) { openModal(); return; }
  coinDoor.classList.remove('inserting');
  void coinDoor.offsetWidth; // riavvia l'animazione
  coinDoor.classList.add('inserting');
  setTimeout(() => openModal(), 520);
});
$('new-player').addEventListener('click', () => {
  if (wantsMusic() && !music.playing) music.start();
  openModal('register');
});
$('nav-login').addEventListener('click', (e) => { e.preventDefault(); openModal(); });
$('auth-close').addEventListener('click', closeModal);
modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !modal.hidden) closeModal();
  if (e.key === 'Enter' && modal.hidden && document.activeElement === document.body) openModal();
});
$('tab-login').addEventListener('click', () => showTab('login'));
$('tab-register').addEventListener('click', () => showTab('register'));

const twofaForm = $('twofa-form');

// secondo passaggio del login (2FA): nasconde username/password e chiede il codice
function showTwofa(on) {
  twofaForm.hidden = !on;
  loginForm.hidden = on;
  if (on) {
    twofaForm.reset();
    twofaForm.querySelector('button').disabled = false;
    twofaForm.querySelector('input').focus();
  }
}

async function submit(form, path, payload) {
  const btn = form.querySelector('button[type="submit"]');
  btn.disabled = true;
  errorBox.textContent = '';
  try {
    const res = await api(path, { method: 'POST', body: payload });
    errorBox.textContent = '';
    if (res.need2fa) { btn.disabled = false; showTwofa(true); return; }
    if (res.usedRecovery) errorBox.textContent = 'Hai usato un codice di recupero: generane di nuovi dalla lobby (2FA).';
    btn.textContent = 'GET READY...';
    setTimeout(() => window.location.assign(res.redirect || '/lobby'), 350);
  } catch (err) {
    errorBox.textContent = err.message;
    btn.disabled = false;
    if (form === twofaForm && /scadut|bloccato/i.test(err.message)) showTwofa(false);
  }
}

twofaForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const code = String(new FormData(twofaForm).get('code') || '').trim();
  submit(twofaForm, '/api/auth/2fa', { code });
});

loginForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const fd = new FormData(loginForm);
  submit(loginForm, '/api/auth/login', {
    username: String(fd.get('username') || '').trim(),
    password: String(fd.get('password') || ''),
  });
});

registerForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const fd = new FormData(registerForm);
  const username = String(fd.get('username') || '').trim();
  const password = String(fd.get('password') || '');
  if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) { errorBox.textContent = 'Username: 3-20 caratteri (lettere, numeri, _)'; return; }
  if (password.length < 12) { errorBox.textContent = 'La password deve avere almeno 12 caratteri'; return; }
  if (password !== fd.get('confirm')) { errorBox.textContent = 'Le password non coincidono'; return; }
  submit(registerForm, '/api/auth/register', { username, password });
});

async function loadStats() {
  try {
    const s = await api('/api/stats/public');
    $('st-online').textContent = led(s.online);
    $('st-players').textContent = led(s.players);
    $('st-plays').textContent = led(s.totalPlays);
  } catch { /* statistiche non critiche */ }
}

initCsrf().catch(() => {});
loadStats();
setInterval(loadStats, 15000);
if (new URLSearchParams(window.location.search).has('login')) openModal();

// ------------------------- cabinati in sala ---------------------------------
const previews = [];

function cabinet(game) {
  const soon = game.status === 'coming-soon' || game.preview === true;
  const screen = el('div', { class: 'cab-screen' });
  const mod = GAME_MODULES[game.id];
  if (!soon && mod?.drawPreview) {
    const c = el('canvas', { width: '320', height: '240' });
    screen.append(c);
    previews.push({ ctx: c.getContext('2d'), draw: mod.drawPreview });
  } else if (game.image) {
    screen.append(el('img', { src: game.image, alt: '', loading: 'lazy', decoding: 'async' }));
  }
  const label = soon
    ? el('span', { class: 'cab-label soon', text: 'COMING SOON' })
    : game.tier === 'premium'
      ? el('span', { class: 'cab-label premium', text: '\u2605 PREMIUM' })
      : el('span', { class: 'cab-label free', text: 'FREE PLAY' });
  const panel = el('div', { class: 'cab-panel', 'aria-hidden': 'true' }, el('span', { class: 'stick' }), el('i'), el('i'));
  const door = el('div', { class: 'cab-door', 'aria-hidden': 'true' }, el('span'), el('span'));
  const body = el('div', { class: 'cab-body' }, el('div', { class: 'cab-marquee', text: game.title }), screen, panel, door);
  const cab = el('button', { class: 'cab', type: 'button', 'aria-label': `${game.title}: ${game.tagline}` },
    body, el('div', { class: 'cab-floor', 'aria-hidden': 'true' }), label);
  cab.style.setProperty('--c', game.color);
  cab.addEventListener('click', () => {
    if (wantsMusic() && !music.playing) music.start();
    openModal();
  });
  return cab;
}

// Scritta scorrevole in fondo alla home: nasce dal catalogo vero (/api/games), cosi' segue
// da sola i giochi nuovi, quelli rinominati e quelli che escono da "IN ARRIVO".
// Nell'HTML resta un testo di riserva, mostrato se l'API non risponde.
const TICKER_EXTRA = [
  'HALL OF FAME: I PRIMI 3 DI OGNI CABINATO',
  'FORUM DELLA SALA CON UNA SEZIONE PER OGNI GIOCO',
  'CHAT DELLA LOBBY E MESSAGGI PRIVATI',
  'GUEST GRATIS, NESSUN GETTONE RICHIESTO',
  'NO CHEATERS ALLOWED',
];

function tickerItems(games, categories = []) {
  // aperto al pubblico: integrato nella lobby o esterno gia' attivo, e non riservato agli admin
  const open = (g) => (!g.status || g.status === 'external') && g.tier !== 'admin';
  const name = (g) => (g.tier === 'premium' ? `${g.title} (PREMIUM)` : g.title);
  const items = [];
  const known = new Set(categories.map((c) => c.id));
  const groups = [...categories, { id: null, title: 'ALTRI GIOCHI' }];
  for (const cat of groups) {
    const list = games.filter((g) => open(g) && (cat.id ? g.category === cat.id : !known.has(g.category)));
    if (list.length) items.push(`${cat.title}: ${list.map(name).join(', ')}`);
  }
  const soon = games.filter((g) => !open(g)).map((g) => g.title);
  if (soon.length) items.push(`IN ARRIVO: ${soon.join(', ')}`);
  return [...items, ...TICKER_EXTRA];
}

function renderTicker(games, categories) {
  const span = $('ticker');
  if (!span || !games.length) return;
  const text = `\u2605 ${tickerItems(games, categories).join(' \u2605 ')} \u2605`;
  span.textContent = text;
  // velocita' costante: piu' testo = piu' tempo per attraversare lo schermo
  span.style.animationDuration = `${Math.max(32, Math.round(text.length * 0.14))}s`;
}

// Nella home si vedono solo i cabinati ad accesso libero per tutti (tier guest, gia' giocabili):
// niente premium, niente "coming soon", niente anteprime admin.
const isFreeForAll = (g) => g.tier === 'guest' && (!g.status || g.status === 'external') && !g.preview;

// La sezione e' a scomparsa: chiusa di base sul telefono, aperta sui computer; la scelta resta
// ricordata. I cabinati (e le loro anteprime animate) si costruiscono solo alla prima apertura,
// e le anteprime si disegnano solo mentre la sezione e' aperta e sullo schermo.
const CABS_KEY = 'nna-home-cabs-open';
const cabRow = $('cab-row');
const cabToggle = $('cab-toggle');
let freeGames = [];
let cabsBuilt = false;
let cabsVisible = false;
let previewRaf = 0;

function previewLoop(ts) {
  previewRaf = 0;
  if (cabRow.hidden || !cabsVisible || document.hidden) return;
  for (const p of previews) p.draw(p.ctx, 320, 240, ts / 1000);
  previewRaf = requestAnimationFrame(previewLoop);
}
function kickPreviews() {
  if (!previewRaf && previews.length) previewRaf = requestAnimationFrame(previewLoop);
}

function setCabsOpen(open, remember = false) {
  if (open && !cabsBuilt && freeGames.length) {
    cabRow.replaceChildren(...freeGames.map(cabinet));
    cabsBuilt = true;
  }
  cabRow.hidden = !open;
  cabToggle.setAttribute('aria-expanded', String(open));
  cabToggle.querySelector('.cab-toggle-text').textContent = open ? 'NASCONDI I CABINATI' : 'MOSTRA I CABINATI';
  if (remember) { try { localStorage.setItem(CABS_KEY, open ? '1' : '0'); } catch { /* storage non disponibile */ } }
  if (open) kickPreviews();
}

function cabsOpenByDefault() {
  try {
    const saved = localStorage.getItem(CABS_KEY);
    if (saved === '1' || saved === '0') return saved === '1';
  } catch { /* storage non disponibile */ }
  return !window.matchMedia('(max-width: 760px)').matches;
}

cabToggle.addEventListener('click', () => {
  const open = cabRow.hidden;
  setCabsOpen(open, true);
  if (!open) $('cabinati').scrollIntoView({ block: 'start', behavior: reducedMotion ? 'auto' : 'smooth' });
});
if ('IntersectionObserver' in window) {
  new IntersectionObserver((entries) => {
    cabsVisible = entries.some((en) => en.isIntersecting);
    if (cabsVisible) kickPreviews();
  }).observe(cabRow);
} else {
  cabsVisible = true;
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) kickPreviews(); });

async function loadCabinets() {
  try {
    const { games, categories } = await api('/api/games');
    renderTicker(games, categories);
    freeGames = games.filter(isFreeForAll);
    $('st-cabs').textContent = led(games.length, 2);
    $('cab-count').textContent = String(freeGames.length);
    if (!freeGames.length) { cabToggle.hidden = true; return; }
    setCabsOpen(cabsOpenByDefault());
  } catch { /* non critico */ }
}

// ------------------------ visualizzatore musicale ---------------------------
const eq = $('eq');
const eqCtx = eq.getContext('2d');
const bins = new Uint8Array(32);
function drawEq(ts) {
  const on = music.levels(bins);
  eqCtx.clearRect(0, 0, eq.width, eq.height);
  const bars = 12; const bw = eq.width / bars;
  for (let i = 0; i < bars; i++) {
    const v = on ? bins[i + 1] / 255 : 0.08 + 0.05 * Math.sin(ts / 400 + i);
    const bh = Math.max(3, v * eq.height);
    const g = eqCtx.createLinearGradient(0, eq.height, 0, 0);
    g.addColorStop(0, '#00f0ff'); g.addColorStop(0.6, '#ff2bd6'); g.addColorStop(1, '#ffe100');
    eqCtx.fillStyle = g;
    eqCtx.fillRect(i * bw + 2, eq.height - bh, bw - 4, bh);
  }
  requestAnimationFrame(drawEq);
}
requestAnimationFrame(drawEq);
loadCabinets();

// barra superiore opaca quando si scorre la pagina
const nav = document.querySelector('.home-nav');
const onScroll = () => nav.classList.toggle('scrolled', window.scrollY > 40);
window.addEventListener('scroll', onScroll, { passive: true });
onScroll();

// parallax leggero di insegna e pannello col mouse
const hall = $('top');
if (!reducedMotion && window.matchMedia('(pointer: fine)').matches) {
  let raf = 0;
  hall.addEventListener('pointermove', (e) => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const r = hall.getBoundingClientRect();
      hall.style.setProperty('--px', (((e.clientX - r.left) / r.width) * 2 - 1).toFixed(3));
      hall.style.setProperty('--py', (((e.clientY - r.top) / r.height) * 2 - 1).toFixed(3));
    });
  });
}

// le sezioni sotto la sala entrano in scena durante lo scorrimento
const revealables = document.querySelectorAll('.band .section-title, .band .section-sub, .cab-toggle, .feat');
if ('IntersectionObserver' in window && !reducedMotion) {
  const io = new IntersectionObserver((entries) => {
    for (const en of entries) if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
  }, { threshold: 0.15 });
  revealables.forEach((n) => { n.classList.add('reveal'); io.observe(n); });
}
