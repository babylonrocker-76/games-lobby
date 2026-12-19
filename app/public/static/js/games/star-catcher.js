// STAR CATCHER - gioco originale: raccogli le stelle cadenti con il carrello al neon.
// Cinque settori stellari (ORIONE, LIRA, ANDROMEDA, DRAGO, FENICE) che poi ricominciano piu' veloci: ogni settore ha
// un obiettivo di stelle e chiude con un bonus (doppio se non hai preso colpi). Comete, stelle danzanti e stelle
// d'oro valgono di piu'; meteore, macigni che a terra si spezzano in schegge, piogge di meteore annunciate e buchi
// neri che inghiottono le stelle rendono la vita difficile. La catena di prese alza il moltiplicatore fino a x5,
// le capsule danno MAGNETE, SCUDO, LASER, CARRELLO LARGO, RALLENTA e VITA, le lettere N-O-V-A scatenano la SUPERNOVA
// (pioggia di sole stelle a punti doppi). Lo SCATTO e' veloce e per un attimo rende intoccabili.
import { W, H, createLoop, Input, buzz } from './engine.js';
import { createRetroAudio } from './retro-audio.js';

// pulsantiera touch sotto lo schermo (play.js): ogni tasto simula un tasto della tastiera
export const TOUCH_PAD = Object.freeze([
  { code: 'ArrowLeft', icon: 'left', color: '#00f0ff' },
  { code: 'ArrowRight', icon: 'right', color: '#00f0ff' },
  { code: 'Space', label: 'SCATTO', color: '#ff2bd6', wide: true },
]);

const TAU = Math.PI * 2;
const CART_Y = H - 40;
const FLOOR = H - 24;
const SONG = {
  bpm: 108, root: 45,
  prog: [[0, 'm'], [-4, 'M'], [3, 'M'], [-2, 'M']],
  arp: [0, 2, 1, 3, 2, 1, 3, 2],
  lead: [12, null, null, 15, null, null, 19, null, 17, null, 15, null, 12, null, null, null,
    10, null, null, 12, null, null, 15, null, 14, null, 12, null, 10, null, 7, null],
};

const SECTORS = [
  { name: 'ORIONE', sky: ['#05000f', '#2b0a5e', '#7a1a8c'], neb: '#ff2bd6', line: '#ff2bd6' },
  { name: 'LIRA', sky: ['#000510', '#06306e', '#0f6a8c'], neb: '#00f0ff', line: '#00f0ff' },
  { name: 'ANDROMEDA', sky: ['#0a0010', '#4a0b3c', '#a52a52'], neb: '#ff7b00', line: '#ff7b00' },
  { name: 'DRAGO', sky: ['#000a06', '#063a2a', '#1a7a50'], neb: '#39ff14', line: '#39ff14' },
  { name: 'FENICE', sky: ['#120300', '#5a1600', '#b8401a'], neb: '#ffe100', line: '#ffe100' },
];
// novita' presentate all'inizio di ogni settore del primo giro
const SECTOR_HINT = [
  'Prendi le stelle, evita le meteore. SCATTO = intoccabile per un attimo',
  'Arrivano i MACIGNI: a terra si spezzano in schegge',
  'BUCHI NERI: inghiottono le stelle. Il LASER li distrugge',
  'Stelle danzanti e piogge di meteore piu\' fitte',
  'Tutto insieme, piu\' veloce. Poi si ricomincia!',
];

const KINDS = {
  star: { pts: 10, r: 14, color: '#ffe100', good: true },
  comet: { pts: 25, r: 12, color: '#00f0ff', good: true },
  dancer: { pts: 30, r: 14, color: '#ff6bf0', good: true },
  gold: { pts: 50, r: 19, color: '#ff9d00', good: true },
  meteor: { r: 15, bad: true },
  boulder: { r: 27, bad: true },
  shard: { r: 9, bad: true },
  letter: { r: 16 },
  power: { r: 16 },
};
const POWERS = {
  magnet: { label: 'MAGNETE', letter: 'M', color: '#c042ff', dur: 10 },
  shield: { label: 'SCUDO', letter: 'S', color: '#00f0ff', dur: 0 },
  laser: { label: 'LASER', letter: 'L', color: '#ff3355', dur: 8 },
  wide: { label: 'CARRELLO LARGO', letter: 'W', color: '#39ff14', dur: 10 },
  slow: { label: 'RALLENTA', letter: 'R', color: '#7fd1ff', dur: 6 },
  life: { label: 'VITA EXTRA', letter: '+', color: '#ff2bd6', dur: 0 },
};
const TIMED = ['magnet', 'laser', 'wide', 'slow'];
const NOVA = ['N', 'O', 'V', 'A'];
const NOVA_TIME = 8;
const MAX_LIVES = 5;

// ------------------------------ sprite pre-renderizzati -----------------------------
// l'alone (shadowBlur) per ogni oggetto a ogni frame costa troppo sui telefoni: si disegna una volta sola
const cache = new Map();
function sprite(key, size, draw) {
  let c = cache.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = size; c.height = size;
  const g = c.getContext('2d');
  g.translate(size / 2, size / 2);
  draw(g);
  cache.set(key, c);
  return c;
}
function starPath(g, r, points = 5, inner = 0.45) {
  g.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * TAU - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * inner;
    g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  g.closePath();
}
function starSprite(r, color, core = '#fff8c0') {
  return sprite(`star:${r}:${color}`, Math.ceil(r * 2 + 40), (g) => {
    g.shadowColor = color; g.shadowBlur = 16; g.fillStyle = color;
    starPath(g, r); g.fill();
    g.shadowBlur = 0; g.fillStyle = core; starPath(g, r * 0.45); g.fill();
  });
}
function rockSprite(r, color) {
  return sprite(`rock:${r}:${color}`, Math.ceil(r * 2 + 36), (g) => {
    g.shadowColor = color; g.shadowBlur = 18;
    const grad = g.createRadialGradient(-r * 0.3, -r * 0.3, 1, 0, 0, r * 1.1);
    grad.addColorStop(0, '#ffb36b'); grad.addColorStop(0.45, color); grad.addColorStop(1, '#5a0a1a');
    g.fillStyle = grad;
    g.beginPath();
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; const rr = r * (0.78 + ((i * 37) % 7) / 24); g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    g.closePath(); g.fill();
    g.shadowBlur = 0; g.fillStyle = 'rgba(60,0,10,0.55)';
    for (const [cx, cy, cr] of [[0.25, 0.1, 0.22], [-0.3, 0.3, 0.16], [0.05, -0.4, 0.13]]) { g.beginPath(); g.arc(cx * r, cy * r, cr * r, 0, TAU); g.fill(); }
  });
}
function capsuleSprite(letter, color) {
  return sprite(`cap:${letter}:${color}`, 64, (g) => {
    g.shadowColor = color; g.shadowBlur = 16;
    g.strokeStyle = color; g.lineWidth = 3; g.fillStyle = 'rgba(10,2,30,0.85)';
    g.beginPath();
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + Math.PI / 6; g.lineTo(Math.cos(a) * 17, Math.sin(a) * 17); }
    g.closePath(); g.fill(); g.stroke();
    g.shadowBlur = 8; g.fillStyle = color; g.font = 'bold 17px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(letter, 0, 1);
  });
}
function letterSprite(letter) {
  return sprite(`nova:${letter}`, 64, (g) => {
    g.shadowColor = '#ffffff'; g.shadowBlur = 18;
    const grad = g.createLinearGradient(0, -16, 0, 16);
    grad.addColorStop(0, '#ff2bd6'); grad.addColorStop(0.5, '#ffe100'); grad.addColorStop(1, '#00f0ff');
    g.fillStyle = grad; g.beginPath(); g.arc(0, 0, 17, 0, TAU); g.fill();
    g.shadowBlur = 0; g.fillStyle = '#12002a'; g.font = 'bold 20px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(letter, 0, 1);
  });
}

// sfondo di ogni settore (gradiente, nebulose, stelle lontane): disegnato una volta in un canvas a parte
function sectorBg(i) {
  const hit = cache.get(`bg:${i}`);
  if (hit) return hit;
  {
    const sec = SECTORS[i % SECTORS.length];
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, sec.sky[0]); grad.addColorStop(0.65, sec.sky[1]); grad.addColorStop(1, sec.sky[2]);
    g.fillStyle = grad; g.fillRect(0, 0, W, H);
    let seed = 7 + i * 131;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    g.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 5; k++) {
      const x = rnd() * W; const y = rnd() * H * 0.7; const r = 90 + rnd() * 160;
      const n = g.createRadialGradient(x, y, 0, x, y, r);
      n.addColorStop(0, `${sec.neb}2a`); n.addColorStop(1, `${sec.neb}00`);
      g.fillStyle = n; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    g.globalCompositeOperation = 'source-over';
    for (let k = 0; k < 140; k++) { g.fillStyle = `rgba(255,255,255,${0.15 + rnd() * 0.5})`; const s = rnd() < 0.1 ? 2 : 1; g.fillRect(rnd() * W, rnd() * H * 0.9, s, s); }
    // pianeta lontano
    const px = 120 + rnd() * 560; const py = 70 + rnd() * 120; const pr = 22 + rnd() * 26;
    const pg = g.createRadialGradient(px - pr * 0.4, py - pr * 0.4, 2, px, py, pr);
    pg.addColorStop(0, sec.neb); pg.addColorStop(1, sec.sky[0]);
    g.fillStyle = pg; g.globalAlpha = 0.55; g.beginPath(); g.arc(px, py, pr, 0, TAU); g.fill();
    g.strokeStyle = sec.neb; g.lineWidth = 1.5; g.beginPath(); g.ellipse(px, py, pr * 1.8, pr * 0.4, -0.3, 0, TAU); g.stroke();
    g.globalAlpha = 1;
    // suolo
    g.fillStyle = '#0b0220'; g.fillRect(0, FLOOR, W, H - FLOOR);
    g.fillStyle = sec.line; g.fillRect(0, FLOOR - 1, W, 2);
    g.globalAlpha = 0.35;
    for (let x = 0; x <= W; x += 40) { g.fillRect(x, FLOOR, 1, H - FLOOR); }
    g.globalAlpha = 1;
    cache.set(`bg:${i}`, c);
    return c;
  }
}

function drawSky(ctx, sector, t, speed = 1) {
  ctx.drawImage(sectorBg(sector % SECTORS.length), 0, 0);
  // stelle in movimento su tre piani di profondita'
  for (let i = 0; i < 48; i++) {
    const layer = i % 3;
    const x = (i * 197 + layer * 61) % W;
    const y = (i * 89 + t * (14 + layer * 22) * speed) % FLOOR;
    ctx.fillStyle = layer === 2 ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.45)';
    ctx.fillRect(x, y, layer === 2 ? 2 : 1, layer === 2 ? 3 + speed : 1 + speed);
  }
}

function drawCart(ctx, x, y, w, color = '#ff2bd6', t = 0) {
  ctx.save();
  ctx.shadowColor = color; ctx.shadowBlur = 20;
  // vasca
  const grad = ctx.createLinearGradient(0, y - 24, 0, y);
  grad.addColorStop(0, 'rgba(255,43,214,0.05)'); grad.addColorStop(1, 'rgba(255,43,214,0.35)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.moveTo(x - w / 2, y - 22); ctx.lineTo(x - w / 2 + 10, y); ctx.lineTo(x + w / 2 - 10, y); ctx.lineTo(x + w / 2, y - 22); ctx.fill();
  ctx.strokeStyle = color; ctx.lineWidth = 4; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(x - w / 2, y - 22); ctx.lineTo(x - w / 2 + 10, y); ctx.lineTo(x + w / 2 - 10, y); ctx.lineTo(x + w / 2, y - 22); ctx.stroke();
  // bordo luminoso che scorre
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.globalAlpha = 0.6;
  ctx.beginPath(); ctx.moveTo(x - w / 2 + 8, y - 16); ctx.lineTo(x + w / 2 - 8, y - 16); ctx.stroke();
  ctx.globalAlpha = 1;
  // ruote
  ctx.fillStyle = '#00f0ff'; ctx.shadowColor = '#00f0ff'; ctx.shadowBlur = 12;
  for (const wx of [x - w / 2 + 14, x + w / 2 - 14]) {
    ctx.beginPath(); ctx.arc(wx, y + 6, 6, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#0b0221'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(wx + Math.cos(t * 12) * 5, y + 6 + Math.sin(t * 12) * 5); ctx.lineTo(wx - Math.cos(t * 12) * 5, y + 6 - Math.sin(t * 12) * 5); ctx.stroke();
  }
  ctx.restore();
}

function drawTail(ctx, x, y, vx, vy, len, color) {
  const sp = Math.hypot(vx, vy) || 1;
  const tx = x - (vx / sp) * len; const ty = y - (vy / sp) * len;
  const g = ctx.createLinearGradient(tx, ty, x, y);
  g.addColorStop(0, `${color}00`); g.addColorStop(1, `${color}aa`);
  ctx.strokeStyle = g; ctx.lineWidth = 8; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(x, y); ctx.stroke();
}

function drawItem(ctx, it, t) {
  const k = it.kind;
  const blit = (img, rot = 0, scale = 1) => {
    ctx.save(); ctx.translate(it.x, it.y); if (rot) ctx.rotate(rot); if (scale !== 1) ctx.scale(scale, scale);
    ctx.drawImage(img, -img.width / 2, -img.height / 2); ctx.restore();
  };
  if (k === 'meteor' || k === 'boulder' || k === 'shard') {
    if (k !== 'shard') drawTail(ctx, it.x, it.y, it.vx || 0, it.vy, it.r * 4, '#ff7b00');
    blit(rockSprite(it.r, k === 'boulder' ? '#d0303a' : '#ff3355'), it.rot);
  } else if (k === 'comet') {
    drawTail(ctx, it.x, it.y, it.vx, it.vy, 46, '#00f0ff');
    blit(starSprite(it.r, KINDS.comet.color, '#e0ffff'), it.rot);
  } else if (k === 'letter') {
    blit(letterSprite(it.letter), 0, 1 + Math.sin(t * 6) * 0.08);
  } else if (k === 'power') {
    const p = POWERS[it.power];
    blit(capsuleSprite(p.letter, p.color), Math.sin(t * 3 + it.phase) * 0.25);
  } else {
    const def = KINDS[k];
    blit(starSprite(def.r, def.color), it.rot, k === 'gold' ? 1 + Math.sin(t * 8) * 0.1 : 1);
  }
}

function drawHole(ctx, h, t) {
  ctx.save(); ctx.translate(h.x, h.y);
  const r = h.r * (1 + Math.sin(t * 5) * 0.05);
  const g = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 3.2);
  g.addColorStop(0, 'rgba(192,66,255,0.55)'); g.addColorStop(1, 'rgba(192,66,255,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r * 3.2, 0, TAU); ctx.fill();
  ctx.rotate(t * 2.4);
  ctx.strokeStyle = '#c042ff'; ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(0, 0, r * (1.1 + i * 0.35), i, i + 2.4); ctx.stroke(); }
  ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke();
  if (h.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${h.flash * 2})`; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); }
  ctx.restore();
}

export function drawPreview(ctx, w, h, t) {
  ctx.save(); ctx.scale(w / W, h / H);
  drawSky(ctx, 0, t);
  const kinds = ['star', 'comet', 'meteor', 'gold', 'dancer', 'star', 'boulder', 'star'];
  for (let i = 0; i < kinds.length; i++) {
    const y = ((t * 85 + i * 70) % (H + 60)) - 30;
    const x = 70 + ((i * 263) % (W - 140)) + (kinds[i] === 'dancer' ? Math.sin(t * 3) * 40 : 0);
    drawItem(ctx, { kind: kinds[i], x, y, r: KINDS[kinds[i]].r, rot: t * 2 + i, vx: kinds[i] === 'comet' ? 60 : 0, vy: 100, phase: i }, t);
  }
  const lx = 600 + Math.sin(t) * 30; const ly = ((t * 60) % (H + 60)) - 30;
  drawItem(ctx, { kind: 'letter', letter: 'N', x: lx, y: ly }, t);
  drawItem(ctx, { kind: 'power', power: 'magnet', x: 200, y: ((t * 70 + 200) % (H + 60)) - 30, phase: 0 }, t);
  drawCart(ctx, W / 2 + Math.sin(t * 1.6) * 220, CART_Y, 100, '#ff2bd6', t);
  ctx.fillStyle = '#39ff14'; ctx.font = 'bold 22px monospace'; ctx.textAlign = 'left';
  ctx.shadowColor = '#39ff14'; ctx.shadowBlur = 10;
  ctx.fillText('x3', 18, 36);
  ctx.restore();
}

export function createGame(canvas, hooks) {
  const ctx = canvas.getContext('2d');
  const input = new Input(canvas);
  const audio = createRetroAudio(SONG);
  const s = {
    t: 0, x: W / 2, vx: 0, dir: 1, w: 96, wNow: 96,
    items: [], fx: [], texts: [], beams: [], holes: [], warns: [],
    score: 0, lives: 3, chain: 0, mult: 1, bestChain: 0,
    sector: 0, caught: 0, goal: 20, sectorHit: false, phase: 'play', phaseT: 0,
    spawnT: 1, letterT: 7, powerT: 10, holeT: 12, stormT: 0, stormWaves: 0, stormDone: false,
    letters: new Set(), nova: 0,
    pw: { magnet: 0, laser: 0, wide: 0, slow: 0 }, shield: false, laserT: 0,
    inv: 0, dashT: 0, dashCd: 0, shake: 0, flash: 0, flashColor: '#ffffff',
    banner: null, over: false, musicMsg: 0,
  };
  const lap = () => Math.floor(s.sector / SECTORS.length);
  const diff = () => s.sector; // difficolta' che cresce per sempre

  function addScore(pts) {
    s.score += Math.round(pts);
    hooks.onScore?.(s.score);
  }
  function text(x, y, str, color = '#ffffff', size = 16, life = 0.9) {
    s.texts.push({ x, y, str, color, size, life, max: life });
  }
  function burst(x, y, color, n = 14, speed = 160) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU; const v = 40 + Math.random() * speed;
      s.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.4 + Math.random() * 0.4, color, size: 2 + Math.random() * 2 });
    }
    if (s.fx.length > 400) s.fx.splice(0, s.fx.length - 400);
  }
  function banner(title, sub = '', color = '#ffe100', time = 2.4) { s.banner = { title, sub, color, t: time, max: time }; }

  // ------------------------------------- comparsa oggetti -------------------------------------
  function spawnItem(kind, x, extra = {}) {
    const d = diff();
    const base = 125 + Math.min(d, 14) * 15 + Math.random() * 55;
    const vy = kind === 'comet' ? base * 1.65 : kind === 'boulder' ? base * 0.72 : kind === 'gold' ? base * 0.9
      : kind === 'letter' || kind === 'power' ? 105 : base;
    const r = KINDS[kind].r;
    const it = {
      kind, r, vy, vx: 0, rot: Math.random() * TAU, phase: Math.random() * TAU,
      x: x ?? r + 10 + Math.random() * (W - r * 2 - 20), y: -30, ...extra,
    };
    if (kind === 'comet') it.vx = (Math.random() < 0.5 ? -1 : 1) * (60 + Math.random() * 90);
    it.x0 = it.x;
    s.items.push(it);
    return it;
  }
  function pickKind() {
    const d = diff();
    if (s.nova > 0) { const r = Math.random(); return r < 0.12 ? 'gold' : r < 0.35 ? 'comet' : 'star'; }
    const meteorP = Math.min(0.42, 0.2 + d * 0.03);
    if (Math.random() < meteorP) return d >= 1 && Math.random() < Math.min(0.4, 0.2 + d * 0.025) ? 'boulder' : 'meteor';
    const g = Math.random();
    if (g < 0.06) return 'gold';
    if (g < 0.2) return 'comet';
    if (d >= 1 && g < 0.32) return 'dancer';
    return 'star';
  }
  function spawnInterval() {
    if (s.nova > 0) return 0.09;
    return Math.max(0.22, 0.6 - Math.min(diff(), 12) * 0.035) * (0.75 + Math.random() * 0.5);
  }

  function startStorm() {
    s.stormDone = true; s.stormWaves = 3 + Math.min(3, lap()); s.stormT = 1.2;
    banner('PIOGGIA DI METEORE!', 'Guarda i segnali rossi in alto', '#ff3355', 1.8);
    audio.play('warn');
  }
  function stormWave() {
    const cols = 3 + Math.min(3, Math.floor(diff() / 2));
    const used = [];
    for (let i = 0; i < cols; i++) {
      let x = 0; let tries = 0;
      do { x = 40 + Math.random() * (W - 80); tries++; } while (used.some((u) => Math.abs(u - x) < 90) && tries < 20);
      used.push(x);
      s.warns.push({ x, t: 0.9 });
    }
    audio.play('warn');
  }

  function startNova() {
    s.nova = NOVA_TIME; s.letters.clear();
    s.flash = 0.8; s.flashColor = '#fff6c0';
    for (const it of s.items) if (KINDS[it.kind].bad) { burst(it.x, it.y, '#ffe100', 8); it.kind = 'star'; it.r = KINDS.star.r; it.vx = 0; }
    banner('SUPERNOVA!', 'Solo stelle, punti doppi', '#ffe100', 2);
    audio.play('nova'); buzz(40);
  }

  function nextSector() {
    s.sector += 1; s.caught = 0; s.goal = 20 + s.sector * 5; s.sectorHit = false; s.stormDone = false;
    s.phase = 'play'; s.spawnT = 0.8;
    const sec = SECTORS[s.sector % SECTORS.length];
    const l = lap();
    const hint = l === 0 ? SECTOR_HINT[s.sector] : `Giro ${l + 1}: tutto piu' veloce`;
    banner(`SETTORE ${s.sector + 1} \u00b7 ${sec.name}${l ? ` ${'I'.repeat(Math.min(l + 1, 3))}` : ''}`, hint, sec.line, 3);
    audio.setEnergy(s.sector >= 1 ? 2 : 1);
    audio.setTempo(1 + Math.min(0.18, s.sector * 0.02));
  }
  function clearSector() {
    s.phase = 'clear'; s.phaseT = 3.2;
    const bonus = 300 * (s.sector + 1);
    const perfect = s.sectorHit ? 0 : 1000 * (lap() + 1);
    addScore(bonus + perfect);
    for (const it of s.items) if (KINDS[it.kind].bad) { burst(it.x, it.y, '#ffffff', 10); it.dead = true; }
    for (const h of s.holes) { burst(h.x, h.y, '#c042ff', 20); h.dead = true; }
    s.warns.length = 0; s.stormWaves = 0;
    banner(`${SECTORS[s.sector % SECTORS.length].name} COMPLETATO!`, `BONUS +${bonus}${perfect ? `   PERFETTO +${perfect}` : ''}`, '#39ff14', 3);
    audio.play('fanfare');
  }

  // ------------------------------------- prese e colpi -------------------------------------
  function catchGood(it) {
    s.chain += 1; s.bestChain = Math.max(s.bestChain, s.chain);
    const mult = Math.min(5, 1 + Math.floor(s.chain / 8));
    if (mult > s.mult) { text(s.x, CART_Y - 70, `CATENA x${mult}!`, '#39ff14', 22, 1.2); audio.play('multi', mult); }
    s.mult = mult;
    const pts = KINDS[it.kind].pts * s.mult * (s.nova > 0 ? 2 : 1);
    addScore(pts);
    text(it.x, it.y - 10, `+${pts}`, KINDS[it.kind].color, it.kind === 'gold' ? 20 : 15);
    burst(it.x, it.y, KINDS[it.kind].color, it.kind === 'gold' ? 26 : 12);
    audio.play(it.kind === 'gold' ? 'gold' : 'pickup', s.chain);
    if (s.phase === 'play') {
      s.caught += 1;
      if (s.caught >= s.goal) clearSector();
      else if (!s.stormDone && diff() >= 1 && s.caught >= Math.floor(s.goal / 2) && s.nova <= 0) startStorm();
    }
  }
  function catchPower(it) {
    const p = POWERS[it.power];
    if (it.power === 'shield') s.shield = true;
    else if (it.power === 'life') { s.lives = Math.min(MAX_LIVES, s.lives + 1); hooks.onLives?.(s.lives); audio.play('life'); }
    else s.pw[it.power] = p.dur;
    addScore(25);
    text(it.x, it.y - 14, p.label, p.color, 18, 1.2);
    burst(it.x, it.y, p.color, 20);
    if (it.power !== 'life') audio.play('power');
  }
  function catchLetter(it) {
    s.letters.add(it.letter);
    addScore(50 * s.mult);
    text(it.x, it.y - 14, `${NOVA.map((l) => (s.letters.has(l) ? l : '_')).join(' ')}`, '#ffe100', 20, 1.2);
    burst(it.x, it.y, '#ffffff', 22);
    audio.play('letter');
    if (NOVA.every((l) => s.letters.has(l))) startNova();
  }
  function hurt(x, y) {
    if (s.inv > 0 || s.dashT > 0 || s.over) return false;
    if (s.shield) {
      s.shield = false; s.inv = 0.5;
      text(s.x, CART_Y - 50, 'SCUDO!', '#00f0ff', 20);
      burst(x, y, '#00f0ff', 24); audio.play('shield');
      return true;
    }
    s.lives -= 1; s.sectorHit = true; s.inv = 1.4; s.shake = 0.35; s.flash = 0.35; s.flashColor = '#ff3355';
    if (s.chain >= 8) text(s.x, CART_Y - 60, 'CATENA PERSA', '#ff3355', 16);
    s.chain = 0; s.mult = 1;
    burst(x, y, '#ff3355', 26, 220);
    audio.play('hit'); buzz(60);
    hooks.onLives?.(s.lives);
    if (s.lives <= 0) {
      s.over = true; audio.play('over'); audio.stop();
      burst(s.x, CART_Y, '#ff2bd6', 60, 300);
      hooks.onGameOver?.(s.score);
    }
    return true;
  }

  // ------------------------------------- aggiornamento -------------------------------------
  function update(dt) {
    s.t += dt;
    for (const p of s.fx) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 200 * dt; p.life -= dt; }
    s.fx = s.fx.filter((p) => p.life > 0);
    for (const tx of s.texts) { tx.y -= 40 * dt; tx.life -= dt; }
    s.texts = s.texts.filter((tx) => tx.life > 0);
    s.shake = Math.max(0, s.shake - dt); s.flash = Math.max(0, s.flash - dt);
    if (s.banner) { s.banner.t -= dt; if (s.banner.t <= 0) s.banner = null; }
    if (input.wasPressed('KeyM')) { const on = audio.toggleMusic(); text(W / 2, 80, on ? 'MUSICA ON' : 'MUSICA OFF', '#00f0ff', 16); }
    if (s.over) { input.endFrame(); return; }

    // ---- carrello
    const left = input.isDown('ArrowLeft', 'KeyA'); const right = input.isDown('ArrowRight', 'KeyD');
    const want = (right ? 1 : 0) - (left ? 1 : 0);
    if (want) s.dir = want;
    s.dashCd = Math.max(0, s.dashCd - dt);
    if (input.wasPressed('Space', 'ShiftLeft', 'ShiftRight', 'ArrowUp', 'KeyW') && s.dashCd <= 0) {
      s.dashT = 0.2; s.dashCd = 0.85; audio.play('dash');
      if (input.pointer.active && input.pointer.down) s.dir = Math.sign(input.pointer.x - s.x) || s.dir;
    }
    if (s.dashT > 0) {
      s.dashT -= dt; s.x += s.dir * 1500 * dt;
      s.fx.push({ x: s.x - s.dir * s.wNow / 2, y: CART_Y - 10 + (Math.random() - 0.5) * 16, vx: -s.dir * 200, vy: 0, life: 0.25, color: '#ff2bd6', size: 3 });
    } else {
      s.vx += (want * 600 - s.vx) * Math.min(1, dt * 18);
      s.x += s.vx * dt;
      if (input.pointer.active && input.pointer.down) s.x += (input.pointer.x - s.x) * Math.min(1, dt * 14);
    }
    s.w = s.pw.wide > 0 ? 156 : 96;
    s.wNow += (s.w - s.wNow) * Math.min(1, dt * 8);
    s.x = Math.max(s.wNow / 2, Math.min(W - s.wNow / 2, s.x));
    s.inv = Math.max(0, s.inv - dt);

    // ---- potenziamenti a tempo
    for (const k of TIMED) if (s.pw[k] > 0) { s.pw[k] -= dt; if (s.pw[k] <= 0) { s.pw[k] = 0; text(s.x, CART_Y - 50, `${POWERS[k].label} FINITO`, '#888', 13); } }
    if (s.nova > 0) { s.nova -= dt; if (s.nova <= 0) { s.nova = 0; audio.setEnergy(s.sector >= 1 ? 2 : 1); } else audio.setEnergy(3); }
    const idt = dt * (s.pw.slow > 0 ? 0.5 : 1); // tempo degli oggetti

    // ---- fasi del settore e comparse
    if (s.phase === 'clear') {
      s.phaseT -= dt;
      if (s.phaseT <= 0) nextSector();
    } else {
      s.spawnT -= idt;
      if (s.spawnT <= 0) { spawnItem(pickKind()); s.spawnT = spawnInterval(); }
      if (s.nova <= 0) {
        s.letterT -= idt;
        if (s.letterT <= 0) {
          const missing = NOVA.filter((l) => !s.letters.has(l) && !s.items.some((it) => it.kind === 'letter' && it.letter === l));
          if (missing.length) spawnItem('letter', undefined, { letter: missing[Math.floor(Math.random() * missing.length)] });
          s.letterT = 5.5 + Math.random() * 4;
        }
      }
      s.powerT -= idt;
      if (s.powerT <= 0) {
        const pool = ['magnet', 'shield', 'laser', 'wide', 'slow', 'magnet', 'laser'];
        if (s.lives < MAX_LIVES && Math.random() < 0.22) pool.push('life', 'life', 'life', 'life');
        spawnItem('power', undefined, { power: pool[Math.floor(Math.random() * pool.length)] });
        s.powerT = 11 + Math.random() * 7;
      }
      if (diff() >= 2 && s.nova <= 0) {
        s.holeT -= idt;
        if (s.holeT <= 0 && s.holes.length < 1 + Math.floor(lap() / 2)) {
          const fromLeft = Math.random() < 0.5;
          s.holes.push({ x: fromLeft ? -40 : W + 40, y: 110 + Math.random() * 110, vx: (fromLeft ? 1 : -1) * (45 + Math.random() * 30), r: 20, hp: 6, flash: 0, eaten: 0 });
          s.holeT = Math.max(9, 18 - diff()) + Math.random() * 6;
          text(W / 2, 140, 'BUCO NERO IN ARRIVO', '#c042ff', 18, 1.4);
        }
      }
      if (s.stormWaves > 0) {
        s.stormT -= idt;
        if (s.stormT <= 0) { stormWave(); s.stormWaves -= 1; s.stormT = 1.25; }
      }
    }
    for (const wn of s.warns) {
      wn.t -= idt;
      if (wn.t <= 0) { spawnItem('meteor', wn.x, { vy: 380 + Math.min(diff(), 10) * 15 }); wn.done = true; }
    }
    s.warns = s.warns.filter((wn) => !wn.done);

    // ---- laser
    if (s.pw.laser > 0) {
      s.laserT -= dt;
      if (s.laserT <= 0) {
        s.laserT = 0.16;
        for (const off of [-0.32, 0.32]) s.beams.push({ x: s.x + off * s.wNow, y: CART_Y - 26 });
        audio.play('zap');
      }
    }
    for (const b of s.beams) {
      b.y -= 760 * dt;
      for (const it of s.items) {
        if (it.dead || !KINDS[it.kind].bad) continue;
        if (Math.abs(it.x - b.x) < it.r + 3 && Math.abs(it.y - b.y) < it.r + 10) {
          it.dead = true; b.dead = true;
          addScore(15 * s.mult); burst(it.x, it.y, '#ff7b00', 14); audio.play('boom');
          break;
        }
      }
      for (const h of s.holes) {
        if (!b.dead && Math.hypot(h.x - b.x, h.y - b.y) < h.r + 6) {
          b.dead = true; h.hp -= 1; h.flash = 0.12;
          if (h.hp <= 0) { h.dead = true; addScore(200 * s.mult); text(h.x, h.y, `BUCO NERO +${200 * s.mult}`, '#c042ff', 18, 1.2); burst(h.x, h.y, '#c042ff', 40, 260); audio.play('boom'); }
        }
      }
      if (b.y < -20) b.dead = true;
    }
    s.beams = s.beams.filter((b) => !b.dead);

    // ---- buchi neri: attraggono e inghiottono le stelle
    for (const h of s.holes) {
      h.x += h.vx * idt; h.flash = Math.max(0, h.flash - dt);
      if (h.x < -80 || h.x > W + 80) h.dead = true;
      for (const it of s.items) {
        if (it.dead || it.kind === 'shard') continue;
        const dx = h.x - it.x; const dy = h.y - it.y; const dd = Math.hypot(dx, dy);
        if (dd < 170) { const f = (1 - dd / 170) * 260 * idt; it.x += (dx / dd) * f; it.y += (dy / dd) * f * 0.6; }
        if (dd < h.r) { it.dead = true; burst(it.x, it.y, '#c042ff', 6, 60); if (KINDS[it.kind].good) h.eaten += 1; }
      }
    }
    s.holes = s.holes.filter((h) => !h.dead);

    // ---- oggetti che cadono
    const cartTop = CART_Y - 22;
    for (const it of s.items) {
      if (it.dead) continue;
      it.rot += idt * 2;
      if (it.kind === 'shard') {
        it.vy += 900 * idt; it.x += it.vx * idt; it.y += it.vy * idt;
        if (it.y + it.r > FLOOR) { it.y = FLOOR - it.r; it.vy = -Math.abs(it.vy) * 0.45; it.vx *= 0.85; }
        it.life -= idt;
        if (it.life <= 0 || it.x < -20 || it.x > W + 20) { it.dead = true; burst(it.x, it.y, '#ff7b00', 4, 60); }
      } else {
        it.y += it.vy * idt;
        if (it.kind === 'comet') {
          it.x += it.vx * idt;
          if (it.x < it.r || it.x > W - it.r) it.vx *= -1;
        } else if (it.kind === 'dancer') {
          it.x = Math.max(it.r, Math.min(W - it.r, it.x0 + Math.sin(s.t * 3 + it.phase) * 70));
        } else if (it.kind === 'letter' || it.kind === 'power') {
          it.x = Math.max(20, Math.min(W - 20, it.x0 + Math.sin(s.t * 1.6 + it.phase) * 30));
        }
        // magnete: le cose buone vengono verso il carrello
        if (s.pw.magnet > 0 && !KINDS[it.kind].bad && it.y > 60 && Math.abs(it.x - s.x) < 300) {
          it.x += (s.x - it.x) * Math.min(1, idt * 3.2);
          if (it.kind === 'dancer') it.x0 = it.x;
        }
      }
      // presa nel carrello
      const inX = Math.abs(it.x - s.x) < s.wNow / 2 + it.r * 0.4;
      const inY = it.y + it.r > cartTop && it.y - it.r < CART_Y + 6;
      if (inX && inY) {
        if (KINDS[it.kind].bad) {
          if (hurt(it.x, it.y)) it.dead = true;
        } else {
          it.dead = true;
          if (it.kind === 'power') catchPower(it);
          else if (it.kind === 'letter') catchLetter(it);
          else catchGood(it);
        }
        continue;
      }
      // a terra
      if (it.kind !== 'shard' && it.y - it.r > FLOOR - 4) {
        it.dead = true;
        if (it.kind === 'boulder') {
          s.shake = Math.max(s.shake, 0.18); audio.play('boom');
          burst(it.x, FLOOR - 6, '#ff7b00', 18);
          const n = 2 + Math.min(2, Math.floor(diff() / 3));
          for (let i = 0; i < n; i++) {
            const dir = i % 2 === 0 ? -1 : 1;
            s.items.push({ kind: 'shard', r: KINDS.shard.r, x: it.x, y: FLOOR - 12, vx: dir * (110 + Math.random() * 130), vy: -220 - Math.random() * 160, rot: 0, life: 1.8 });
          }
        } else if (it.kind === 'meteor') {
          burst(it.x, FLOOR - 4, '#ff7b00', 8, 90);
        } else if (KINDS[it.kind].good && s.nova <= 0) {
          if (s.chain >= 8) text(it.x, FLOOR - 30, 'CATENA PERSA', '#ff3355', 14);
          if (s.chain > 0) audio.play('lost');
          s.chain = 0; s.mult = 1;
        }
      }
    }
    s.items = s.items.filter((it) => !it.dead);
    input.endFrame();
  }

  // ------------------------------------- disegno -------------------------------------
  function render() {
    ctx.save();
    if (s.shake > 0) ctx.translate((Math.random() - 0.5) * 14 * s.shake / 0.35, (Math.random() - 0.5) * 10 * s.shake / 0.35);
    drawSky(ctx, s.sector, s.t, s.nova > 0 ? 3 : s.pw.slow > 0 ? 0.4 : 1);
    if (s.nova > 0) { // pioggia dorata sullo sfondo
      ctx.fillStyle = `rgba(255,225,0,${0.08 + Math.sin(s.t * 10) * 0.04})`; ctx.fillRect(0, 0, W, FLOOR);
    }
    for (const h of s.holes) drawHole(ctx, h, s.t);
    for (const wn of s.warns) {
      const a = Math.sin(wn.t * 30) > 0 ? 1 : 0.35;
      ctx.fillStyle = `rgba(255,51,85,${a})`;
      ctx.beginPath(); ctx.moveTo(wn.x - 12, 4); ctx.lineTo(wn.x + 12, 4); ctx.lineTo(wn.x, 24); ctx.fill();
      ctx.fillStyle = 'rgba(255,51,85,0.08)'; ctx.fillRect(wn.x - 14, 0, 28, FLOOR);
    }
    for (const it of s.items) drawItem(ctx, it, s.t);
    ctx.fillStyle = '#ff3355';
    for (const b of s.beams) { ctx.fillRect(b.x - 2, b.y - 14, 4, 18); }
    for (const p of s.fx) { ctx.globalAlpha = Math.min(1, p.life * 2); ctx.fillStyle = p.color; ctx.fillRect(p.x, p.y, p.size, p.size); }
    ctx.globalAlpha = 1;

    if (!s.over) {
      const blink = s.inv > 0 && Math.floor(s.t * 14) % 2 === 0;
      if (!blink) {
        if (s.dashT > 0) { ctx.globalAlpha = 0.35; drawCart(ctx, s.x - s.dir * 30, CART_Y, s.wNow, '#ff2bd6', s.t); ctx.globalAlpha = 1; }
        drawCart(ctx, s.x, CART_Y, s.wNow, s.nova > 0 ? '#ffe100' : s.pw.laser > 0 ? '#ff3355' : '#ff2bd6', s.t);
      }
      if (s.shield) {
        ctx.strokeStyle = `rgba(0,240,255,${0.6 + Math.sin(s.t * 8) * 0.25})`; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(s.x, CART_Y - 8, s.wNow / 2 + 14, 30, 0, Math.PI, TAU); ctx.stroke();
      }
      if (s.pw.magnet > 0) {
        ctx.strokeStyle = 'rgba(192,66,255,0.5)'; ctx.lineWidth = 1.5;
        for (let i = 0; i < 3; i++) { const r = ((s.t * 60 + i * 30) % 90) + 20; ctx.beginPath(); ctx.arc(s.x, CART_Y - 10, r, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); }
      }
    }
    for (const tx of s.texts) {
      ctx.globalAlpha = Math.min(1, tx.life / tx.max * 2);
      ctx.fillStyle = tx.color; ctx.font = `bold ${tx.size}px monospace`; ctx.textAlign = 'center';
      ctx.fillText(tx.str, tx.x, tx.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    drawHud();
    if (s.flash > 0) { ctx.globalAlpha = Math.min(0.5, s.flash); ctx.fillStyle = s.flashColor; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
  }

  function drawHud() {
    const sec = SECTORS[s.sector % SECTORS.length];
    ctx.textAlign = 'left'; ctx.font = 'bold 13px monospace'; ctx.fillStyle = sec.line;
    ctx.fillText(`SETTORE ${s.sector + 1} \u00b7 ${sec.name}`, 14, 20);
    // barra dell'obiettivo
    ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(14, 27, 170, 7);
    ctx.fillStyle = sec.line; ctx.fillRect(14, 27, 170 * Math.min(1, s.caught / s.goal), 7);
    ctx.fillStyle = '#ffffff'; ctx.font = '11px monospace'; ctx.fillText(`${Math.min(s.caught, s.goal)}/${s.goal} \u2605`, 190, 34);
    // moltiplicatore e catena
    if (s.mult > 1 || s.chain >= 3) {
      ctx.font = 'bold 24px monospace'; ctx.fillStyle = s.mult >= 5 ? '#ffe100' : '#39ff14';
      ctx.fillText(`x${s.mult}`, 14, 64);
      ctx.font = '11px monospace'; ctx.fillStyle = '#ffffff';
      ctx.fillText(`CATENA ${s.chain}`, 54, 56);
      ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(54, 60, 70, 4);
      ctx.fillStyle = '#39ff14'; ctx.fillRect(54, 60, s.mult >= 5 ? 70 : 70 * ((s.chain % 8) / 8), 4);
    }
    // lettere NOVA
    for (let i = 0; i < 4; i++) {
      const x = W - 122 + i * 28; const on = s.letters.has(NOVA[i]) || s.nova > 0;
      ctx.strokeStyle = on ? '#ffe100' : 'rgba(255,255,255,0.3)'; ctx.lineWidth = 2;
      ctx.strokeRect(x, 10, 22, 24);
      ctx.fillStyle = on ? '#ffe100' : 'rgba(255,255,255,0.3)'; ctx.font = 'bold 15px monospace'; ctx.textAlign = 'center';
      ctx.fillText(NOVA[i], x + 11, 28);
    }
    if (s.nova > 0) {
      ctx.fillStyle = '#ffe100'; ctx.fillRect(W - 122, 38, 106 * (s.nova / NOVA_TIME), 4);
    }
    // potenziamenti attivi
    let px = W / 2 - 110;
    ctx.textAlign = 'left';
    for (const k of TIMED) {
      if (s.pw[k] <= 0) continue;
      const p = POWERS[k];
      ctx.drawImage(capsuleSprite(p.letter, p.color), px - 22, -10, 44, 44);
      ctx.fillStyle = p.color; ctx.fillRect(px + 14, 18, 36 * (s.pw[k] / p.dur), 4);
      px += 58;
    }
    if (s.shield) { ctx.drawImage(capsuleSprite('S', '#00f0ff'), px - 22, -10, 44, 44); }
    // cooldown dello scatto
    if (s.dashCd > 0 && !s.over) {
      ctx.fillStyle = 'rgba(255,43,214,0.6)';
      ctx.fillRect(s.x - 20, CART_Y + 16, 40 * (1 - s.dashCd / 0.85), 3);
    }
    if (s.banner) {
      const b = s.banner; const k = Math.min(1, (b.max - b.t) * 4, b.t * 2.5);
      ctx.globalAlpha = k;
      ctx.fillStyle = 'rgba(5,0,15,0.55)'; ctx.fillRect(0, H / 2 - 62, W, 92);
      ctx.textAlign = 'center'; ctx.font = 'bold 34px monospace'; ctx.fillStyle = b.color;
      ctx.shadowColor = b.color; ctx.shadowBlur = 16;
      ctx.fillText(b.title, W / 2, H / 2 - 18);
      ctx.shadowBlur = 0;
      if (b.sub) { ctx.font = '15px monospace'; ctx.fillStyle = '#ffffff'; ctx.fillText(b.sub, W / 2, H / 2 + 14); }
      ctx.globalAlpha = 1;
    }
  }

  const loop = createLoop(update, render);
  hooks.onLives?.(s.lives);
  hooks.onScore?.(0);
  banner(`SETTORE 1 \u00b7 ${SECTORS[0].name}`, SECTOR_HINT[0], SECTORS[0].line, 3.2);
  render();
  return {
    start: () => { loop.start(); if (!s.over) audio.start(); },
    stop: () => { loop.stop(); audio.stop(); },
    destroy: () => { loop.stop(); input.destroy(); audio.destroy(); },
  };
}
