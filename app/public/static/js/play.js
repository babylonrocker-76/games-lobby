import { api, el, fmt, toast, initCsrf } from './common.js';
import { bindMusicToggle, pauseForGame, resumeAfterGame } from './music.js?v=6';
import { GAME_MODULES } from './games/index.js?v=18';
import { wantsTouchPad, mountTouchPad } from './touch-pad.js?v=5';

const $ = (id) => document.getElementById(id);
bindMusicToggle($('music-toggle'));

const gameId = decodeURIComponent(window.location.pathname.split('/').pop() || '');
const mod = Object.hasOwn(GAME_MODULES, gameId) ? GAME_MODULES[gameId] : null;
if (!mod) window.location.assign('/lobby');

let me = null;
let runId = null;
let hb = null;
let instance = null;
let best = 0;

// i giochi pensati per il telefono dichiarano uno schermo verticale (SIZE)
const size = mod?.SIZE || { w: 800, h: 450 };
const portrait = size.h > size.w;
$('screen').width = size.w;
$('screen').height = size.h;
$('frame').style.setProperty('--ar', String(size.w / size.h));
if (portrait) { $('frame').classList.add('portrait'); document.body.classList.add('play-portrait'); }
// pulsantiera touch in basso su telefono e tablet
if (wantsTouchPad() && mountTouchPad($('touch-pad'), mod?.TOUCH_PAD)) {
  $('touch-pad').hidden = false;
  document.body.classList.add('has-pad');
}

// ---------------------------- schermo intero --------------------------------
// Sempre a tutta pagina via CSS (body.fs); dove il browser lo consente (Android, tablet)
// anche il vero schermo intero, senza barre, con l'orientamento giusto per il gioco.
let nativeFs = false;
let paused = false; // partita ferma perche' si e' usciti dallo schermo intero a meta'
function enterFullscreen() {
  if (document.body.classList.contains('fs')) return;
  document.body.classList.add('fs');
  $('fs-exit').hidden = false;
  $('fs-enter').hidden = true;
  const root = document.documentElement;
  if (root.requestFullscreen && !document.fullscreenElement) {
    root.requestFullscreen({ navigationUI: 'hide' }).then(() => {
      nativeFs = true;
      window.screen.orientation?.lock?.(portrait ? 'portrait' : 'landscape').catch(() => {});
    }).catch(() => {});
  }
}
function exitFullscreen() {
  const wasFs = document.body.classList.contains('fs');
  document.body.classList.remove('fs');
  $('fs-exit').hidden = true;
  // sul telefono resta sempre un pulsante per tornare a schermo intero
  $('fs-enter').hidden = !document.body.classList.contains('has-pad');
  if (nativeFs && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  nativeFs = false;
  // uscita a partita in corso (spesso per sbaglio): il gioco si ferma e aspetta
  if (wasFs && instance && runId && !paused) pauseGame();
}
$('fs-exit').addEventListener('click', exitFullscreen);
$('fs-enter').addEventListener('click', () => { if (paused) resumeGame(); else enterFullscreen(); });
$('fs-enter').hidden = !document.body.classList.contains('has-pad');
// uscita col gesto "indietro" di Android: si torna anche alla pagina normale
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && nativeFs) { nativeFs = false; exitFullscreen(); } });

function pauseGame() {
  paused = true;
  instance.stop();
  $('ov-title').textContent = 'PAUSA';
  $('ov-text').textContent = 'Sei uscito dallo schermo intero';
  startBtn.hidden = true;
  resumeBtn.hidden = false;
  overlay.hidden = false;
  resumeBtn.focus();
}
function resumeGame() {
  // prima di tutto, finche' vale il tocco: il browser lo chiede per il vero schermo intero
  if (document.body.classList.contains('has-pad')) enterFullscreen();
  paused = false;
  resumeBtn.hidden = true;
  startBtn.hidden = false;
  overlay.hidden = true;
  if (instance && runId && !document.hidden) instance.start();
}

const overlay = $('overlay');
const startBtn = $('start-btn');
const resumeBtn = $('resume-btn');
resumeBtn.addEventListener('click', resumeGame);

function setOverlay(title, text, button) {
  $('ov-title').textContent = title;
  $('ov-text').textContent = text;
  startBtn.textContent = button;
  overlay.hidden = false;
  startBtn.focus();
}

async function loadBoard() {
  const { leaderboard } = await api(`/api/games/${encodeURIComponent(gameId)}/leaderboard`);
  const ol = $('board');
  ol.replaceChildren();
  if (!leaderboard.length) ol.append(el('li', { class: 'empty', text: 'Ancora nessun record' }));
  for (const r of leaderboard) {
    ol.append(el('li', { class: r.username === me.user.username ? 'me' : '' },
      el('span', { class: 'r', text: `#${r.rank}` }),
      el('span', { class: 'n', text: r.username }),
      el('span', { class: 's', text: fmt(r.score) })));
  }
}

async function onGameOver(score) {
  clearInterval(hb);
  resumeAfterGame();
  const id = runId; runId = null;
  setOverlay('GAME OVER', `PUNTEGGIO ${fmt(score)} - invio in corso...`, 'RIGIOCA');
  startBtn.disabled = true;
  try {
    const r = await api(`/api/games/${encodeURIComponent(gameId)}/finish`, { method: 'POST', body: { runId: id, score } });
    best = Math.max(best, r.best || 0);
    $('hud-best').textContent = `BEST ${fmt(best)}`;
    $('ov-text').textContent = `PUNTEGGIO ${fmt(score)} • RECORD ${fmt(r.best)} • POSIZIONE #${r.rank ?? '-'}`;
    loadBoard().catch(() => {});
  } catch (e) {
    $('ov-text').textContent = `PUNTEGGIO ${fmt(score)} - ${e.message}`;
  } finally {
    startBtn.disabled = false;
  }
}

async function startGame() {
  startBtn.disabled = true;
  // sul telefono la partita va a schermo intero, con i pulsanti touch in basso
  // (subito, finche' vale il tocco su START: il browser lo chiede per il vero schermo intero)
  if (document.body.classList.contains('has-pad')) enterFullscreen();
  pauseForGame(); // durante la partita si sente solo l'audio del gioco
  try {
    const r = await api(`/api/games/${encodeURIComponent(gameId)}/start`, { method: 'POST' });
    runId = r.runId;
  } catch (e) {
    resumeAfterGame();
    exitFullscreen();
    toast(e.message);
    startBtn.disabled = false;
    return;
  }
  instance?.destroy();
  $('hud-score').textContent = 'SCORE 0';
  instance = mod.createGame($('screen'), {
    onScore: (s) => { $('hud-score').textContent = `SCORE ${fmt(s)}`; },
    onLives: (n) => { $('hud-lives').textContent = n > 0 ? '♥'.repeat(Math.min(n, 9)) : ''; },
    onGameOver,
  });
  overlay.hidden = true;
  startBtn.disabled = false;
  instance.start();
  // sul telefono porta lo schermo di gioco tutto in vista
  // heartbeat: tiene aggiornato il conteggio "in partita" del game server in Redis
  clearInterval(hb);
  hb = setInterval(() => {
    if (runId) api(`/api/games/${encodeURIComponent(gameId)}/heartbeat`, { method: 'POST', body: { runId } }).catch(() => {});
  }, 30_000);
}

startBtn.addEventListener('click', startGame);
document.addEventListener('visibilitychange', () => {
  if (!instance || !runId || paused) return;
  if (document.hidden) instance.stop(); else instance.start();
});

async function main() {
  await initCsrf();
  me = await api('/api/me');
  const { games } = await api('/api/games');
  const game = games.find((g) => g.id === gameId);
  if (!game) { window.location.assign('/lobby'); return; }
  document.title = `${game.title} - NEON NIGHT ARCADE`;
  $('game-title').textContent = game.title;
  $('controls').textContent = game.controls;
  $('frame').style.setProperty('--c', game.color);
  best = me.bests[gameId]?.best || 0;
  $('hud-best').textContent = `BEST ${fmt(best)}`;
  // schermata di attesa animata
  const ctx = $('screen').getContext('2d');
  const attract = (ts) => { if (instance) return; mod.drawPreview(ctx, size.w, size.h, ts / 1000); requestAnimationFrame(attract); };
  requestAnimationFrame(attract);
  setOverlay(game.title, game.tagline, 'START');
  await loadBoard();
}

main().catch((e) => toast(e.message));
