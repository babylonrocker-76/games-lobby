// NEON STACK - gioco originale a blocchi che cadono, pensato prima di tutto per lo smartphone.
// Incastra i pezzi, completa le righe, sali di livello. Comandi: gesti sul pozzo o pulsantiera touch (TOUCH_PAD).
import { createLoop, Input, glow, noGlow, sfx, bindPointers, buzz, audioCtx } from './engine.js';

export const SIZE = Object.freeze({ w: 450, h: 684 });
// pulsantiera touch sotto lo schermo (play.js): ogni tasto simula un tasto della tastiera
export const TOUCH_PAD = Object.freeze([
  { code: 'ArrowLeft', icon: 'left', color: '#00f0ff' },
  { code: 'ArrowRight', icon: 'right', color: '#00f0ff' },
  { code: 'ArrowDown', icon: 'down', color: '#c042ff' },
  { code: 'Space', icon: 'drop', color: '#ff2bd6' },
  { code: 'ArrowUp', icon: 'rotate', color: '#ffe100' },
  { code: 'KeyC', label: 'HOLD', color: '#c042ff' },
]);
const SW = SIZE.w;
const SH = SIZE.h;

const COLS = 10;
const ROWS = 20;
const HIDDEN = 2; // righe nascoste sopra il pozzo, dove nascono i pezzi
const TOTAL = ROWS + HIDDEN;
const CELL = 30;
const BX = 16;
const BY = 66;
const BW = COLS * CELL;
const BH = ROWS * CELL;
const PX = BX + BW + 14; // colonna laterale
const PW = SW - PX - 10;

// colori molto distanti tra loro sulla ruota dei colori: ogni pezzo si riconosce al volo
const PIECES = {
  I: { color: '#00f6ff', m: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]] },
  O: { color: '#fff200', m: [[1, 1], [1, 1]] },
  T: { color: '#ff1ee6', m: [[0, 1, 0], [1, 1, 1], [0, 0, 0]] },
  S: { color: '#6dff00', m: [[0, 1, 1], [1, 1, 0], [0, 0, 0]] },
  Z: { color: '#ff1a2e', m: [[1, 1, 0], [0, 1, 1], [0, 0, 0]] },
  J: { color: '#2b54ff', m: [[1, 0, 0], [1, 1, 1], [0, 0, 0]] },
  L: { color: '#ff7a00', m: [[0, 0, 1], [1, 1, 1], [0, 0, 0]] },
};
const TYPES = Object.keys(PIECES);
const KICKS = [[0, 0], [-1, 0], [1, 0], [0, -1], [-1, -1], [1, -1], [-2, 0], [2, 0]];
const LINE_NAMES = ['', 'SINGOLA', 'DOPPIA!', 'TRIPLA!', 'NEON STACK!'];
// colore e durata dell'effetto per 1, 2, 3, 4 righe
const TIERS = [null,
  { color: '#ffffff', time: 0.3 },
  { color: '#00f6ff', time: 0.42 },
  { color: '#fff200', time: 0.55 },
  { color: '#ff1ee6', time: 0.8 },
];
const RAINBOW = ['#ff1a2e', '#ff7a00', '#fff200', '#6dff00', '#00f6ff', '#2b54ff', '#ff1ee6'];

const rotCW = (m) => m.map((row, i) => row.map((_, j) => m[m.length - 1 - j][i]));
const rotCCW = (m) => m.map((row, i) => row.map((_, j) => m[j][m.length - 1 - i]));
const gravityFor = (level) => Math.max(0.06, 0.9 * 0.82 ** (level - 1));

const HOLD_BOX = { x: PX, y: BY, w: PW, h: 96 };

// ------------------------------ disegno ------------------------------------
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v) => Math.max(0, Math.min(255, Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f))));
  return `rgb(${c(n >> 16)},${c((n >> 8) & 255)},${c(n & 255)})`;
}

// generatore pseudo-casuale con seme: le scariche cambiano forma 24 volte al secondo, non a ogni fotogramma
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ogni blocco e' una piastrella di vetro scuro con nucleo acceso e bordo al neon: disegnata una volta e riusata
const sprites = new Map();
function cellSprite(color, size) {
  const key = `${color}|${size}`;
  let c = sprites.get(key);
  if (c) return c;
  const pad = Math.ceil(size * 0.3);
  c = document.createElement('canvas');
  c.width = c.height = size + pad * 2;
  const g = c.getContext('2d');
  const x = pad; const y = pad;
  // alone esterno
  g.shadowColor = color; g.shadowBlur = pad;
  g.fillStyle = color; g.fillRect(x + 1, y + 1, size - 2, size - 2);
  g.shadowBlur = 0;
  // fondo scuro: separa nettamente i blocchi vicini
  g.fillStyle = shade(color, -0.82); g.fillRect(x + 1, y + 1, size - 2, size - 2);
  // nucleo luminoso
  const core = g.createRadialGradient(x + size * 0.42, y + size * 0.4, size * 0.05, x + size / 2, y + size / 2, size * 0.6);
  core.addColorStop(0, shade(color, 0.55)); core.addColorStop(0.45, color); core.addColorStop(1, shade(color, -0.55));
  g.fillStyle = core;
  const ins = Math.max(3, Math.round(size * 0.17));
  g.fillRect(x + ins, y + ins, size - ins * 2, size - ins * 2);
  // bordo al neon e filo bianco interno
  g.strokeStyle = color; g.lineWidth = Math.max(1.5, size * 0.07);
  g.strokeRect(x + 1.5, y + 1.5, size - 3, size - 3);
  g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(x + 2.5, y + size - 4); g.lineTo(x + 2.5, y + 2.5); g.lineTo(x + size - 4, y + 2.5); g.stroke();
  // scintilla d'angolo
  g.fillStyle = '#fff';
  g.fillRect(x + ins, y + ins, Math.max(2, size * 0.1), Math.max(2, size * 0.1));
  sprites.set(key, c);
  return c;
}

function drawCell(ctx, x, y, size, color, alpha = 1) {
  const sz = Math.round(size);
  const sp = cellSprite(color, sz);
  const pad = (sp.width - sz) / 2;
  ctx.globalAlpha = alpha;
  ctx.drawImage(sp, x - pad * (size / sz), y - pad * (size / sz), sp.width * (size / sz), sp.height * (size / sz));
  ctx.globalAlpha = 1;
}

// linea spezzata tipo fulmine tra due punti
function zagTo(ctx, x1, y1, x2, y2, amp, seg, rand) {
  const dx = x2 - x1; const dy = y2 - y1; const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len; const ny = dx / len;
  for (let k = 1; k < seg; k++) {
    const t = k / seg; const o = (rand() * 2 - 1) * amp;
    ctx.lineTo(x1 + dx * t + nx * o, y1 + dy * t + ny * o);
  }
  ctx.lineTo(x2, y2);
}

// fulmine a spostamento del punto medio, con rami
function boltPoints(x1, y1, x2, y2, rough, rand, depth = 5) {
  let pts = [[x1, y1], [x2, y2]];
  let off = rough;
  for (let d = 0; d < depth; d++) {
    const next = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1]; const [bx, by] = pts[i];
      const len = Math.hypot(bx - ax, by - ay) || 1;
      const o = (rand() * 2 - 1) * off;
      next.push([(ax + bx) / 2 + (-(by - ay) / len) * o, (ay + by) / 2 + ((bx - ax) / len) * o], pts[i]);
    }
    pts = next; off /= 2;
  }
  return pts;
}

function strokeElectric(ctx, color, width, alpha, draw) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.globalAlpha = alpha * 0.45; ctx.strokeStyle = color; ctx.lineWidth = width * 3.2;
  ctx.beginPath(); draw(); ctx.stroke();
  ctx.globalAlpha = alpha; ctx.lineWidth = width * 1.3;
  ctx.beginPath(); draw(); ctx.stroke();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1, width * 0.5);
  ctx.beginPath(); draw(); ctx.stroke();
  ctx.restore();
}

function drawMini(ctx, type, cx, cy, size, alpha = 1) {
  const { m, color } = PIECES[type];
  let minI = 9; let maxI = -1; let minJ = 9; let maxJ = -1;
  m.forEach((row, i) => row.forEach((v, j) => {
    if (v) { minI = Math.min(minI, i); maxI = Math.max(maxI, i); minJ = Math.min(minJ, j); maxJ = Math.max(maxJ, j); }
  }));
  const w = (maxJ - minJ + 1) * size; const h = (maxI - minI + 1) * size;
  m.forEach((row, i) => row.forEach((v, j) => {
    if (v) drawCell(ctx, cx - w / 2 + (j - minJ) * size, cy - h / 2 + (i - minI) * size, size, color, alpha);
  }));
}

function backdrop(ctx, w, h, t, pulse = 0) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#05010f'); g.addColorStop(1, pulse > 0 ? `rgb(${26 + pulse * 60},4,${54 + pulse * 40})` : '#14032a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(255,30,230,0.08)'; ctx.lineWidth = 1;
  const off = (t * 12) % 40;
  for (let y = -40 + off; y < h; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
}

function label(ctx, text, x, y, color = '#00f6ff', size = 13, align = 'left') {
  ctx.font = `${size}px "Press Start 2P", monospace`;
  ctx.textAlign = align; ctx.textBaseline = 'top';
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}

export function drawPreview(ctx, w, h, t) {
  backdrop(ctx, w, h, t);
  const size = Math.min(h / 14, w / 10);
  const cols = Math.ceil(w / size);
  const tops = [];
  for (let c = 0; c < cols; c++) {
    const hgt = 2 + Math.floor((Math.sin(c * 1.7) + 1) * 2.2);
    tops.push(hgt);
    for (let r = 0; r < hgt; r++) {
      if ((c * 7 + r * 3) % 11 === 0) continue;
      drawCell(ctx, c * size, h - (r + 1) * size, size, PIECES[TYPES[(c + r) % 7]].color);
    }
  }
  // scarica elettrica che corre sul profilo della pila
  const rand = rng(Math.floor(t * 24));
  strokeElectric(ctx, '#00f6ff', 1.6, 0.8, () => {
    ctx.moveTo(0, h - tops[0] * size);
    tops.forEach((hg, c) => {
      const y = h - hg * size;
      zagTo(ctx, c * size, y, (c + 1) * size, y, 2.5, 4, rand);
      if (c + 1 < tops.length) zagTo(ctx, (c + 1) * size, y, (c + 1) * size, h - tops[c + 1] * size, 2.5, 3, rand);
    });
  });
  const cycle = (t * 2.2) % 9;
  const type = TYPES[Math.floor(t / (9 / 2.2)) % 7];
  drawMini(ctx, type, w / 2, cycle * size, size);
}

// ------------------------------ gioco --------------------------------------
export function createGame(canvas, hooks) {
  const ctx = canvas.getContext('2d');
  const input = new Input(canvas);
  const grid = Array.from({ length: TOTAL }, () => Array(COLS).fill(null));
  const s = {
    t: 0, score: 0, lines: 0, level: 1, combo: -1, b2b: false,
    piece: null, hold: null, canHold: true, queue: [], bag: [],
    fall: 0, lock: 0, lockMoves: 0, clearing: null, over: false,
    dir: 0, das: 0, soft: false, shake: 0, flash: 0,
    fx: [], texts: [], bolts: [], rings: [], sparks: [],
    flashA: 0, flashColor: '#fff', rainbow: 0, pulse: 0,
  };

  const nextType = () => {
    if (!s.bag.length) {
      s.bag = [...TYPES];
      for (let i = s.bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [s.bag[i], s.bag[j]] = [s.bag[j], s.bag[i]]; }
    }
    return s.bag.pop();
  };
  while (s.queue.length < 3) s.queue.push(nextType());

  function collides(m, x, y) {
    for (let i = 0; i < m.length; i++) {
      for (let j = 0; j < m.length; j++) {
        if (!m[i][j]) continue;
        const bx = x + j; const by = y + i;
        if (bx < 0 || bx >= COLS || by >= TOTAL) return true;
        if (by >= 0 && grid[by][bx]) return true;
      }
    }
    return false;
  }

  function spawn(type) {
    const m = PIECES[type].m.map((r) => [...r]);
    s.piece = { type, m, x: Math.floor((COLS - m.length) / 2), y: 1 };
    s.fall = 0; s.lock = 0; s.lockMoves = 0;
    if (collides(s.piece.m, s.piece.x, s.piece.y)) gameOver();
  }

  function spawnNext() {
    s.queue.push(nextType());
    spawn(s.queue.shift());
    s.canHold = true;
  }

  function gameOver() {
    if (s.over) return;
    s.over = true; s.piece = null; s.shake = 0.5;
    sfx('over'); buzz(120);
    hooks.onGameOver?.(s.score);
  }

  const grounded = () => s.piece && collides(s.piece.m, s.piece.x, s.piece.y + 1);
  function afterMove() {
    if (grounded() && s.lockMoves < 15) { s.lock = 0; s.lockMoves += 1; }
  }

  function move(dx) {
    const p = s.piece;
    if (!p || collides(p.m, p.x + dx, p.y)) return false;
    p.x += dx; sfx('move'); afterMove();
    return true;
  }

  function rotate(cw = true) {
    const p = s.piece;
    if (!p || p.type === 'O') return;
    const m = cw ? rotCW(p.m) : rotCCW(p.m);
    for (const [kx, ky] of KICKS) {
      if (!collides(m, p.x + kx, p.y + ky)) {
        p.m = m; p.x += kx; p.y += ky; sfx('rotate'); afterMove();
        return;
      }
    }
  }

  function softStep() {
    const p = s.piece;
    if (!p || collides(p.m, p.x, p.y + 1)) return false;
    p.y += 1; s.fall = 0; addScore(1);
    return true;
  }

  function hardDrop() {
    const p = s.piece;
    if (!p) return;
    let n = 0;
    while (!collides(p.m, p.x, p.y + 1)) { p.y += 1; n += 1; }
    addScore(n * 2);
    s.shake = Math.max(s.shake, 0.12);
    for (let j = 0; j < p.m.length; j++) {
      for (let i = p.m.length - 1; i >= 0; i--) {
        if (p.m[i][j]) {
          const x = BX + (p.x + j + 0.5) * CELL; const y = BY + (p.y + i - HIDDEN + 1) * CELL;
          burst(x, y, PIECES[p.type].color, 4);
          // scia elettrica della caduta
          if (n > 1) s.bolts.push({ x1: x, y1: Math.max(BY, y - n * CELL), x2: x, y2: y, color: PIECES[p.type].color, life: 0.16, max: 0.16, w: 1.2, rough: 5 });
          break;
        }
      }
    }
    sfx('drop'); buzz(10);
    lockPiece();
  }

  function holdPiece() {
    if (!s.piece || !s.canHold) return;
    const cur = s.piece.type;
    if (s.hold) spawn(s.hold); else spawnNext();
    s.hold = cur; s.canHold = false;
    sfx('rotate');
  }

  function addScore(n) {
    if (n <= 0) return;
    s.score += n;
    hooks.onScore?.(s.score);
  }

  function burst(x, y, color, n = 8) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2; const v = 40 + Math.random() * 220;
      s.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0.5 + Math.random() * 0.3, color });
    }
  }

  function popText(text, color, size = 20, glitch = false) {
    s.texts.push({ text, color, size, glitch, y: BY + BH * 0.4 + s.texts.length * 40, life: 1.3 + (glitch ? 0.4 : 0), age: 0 });
  }

  const rowY = (r) => BY + (r - HIDDEN + 0.5) * CELL;

  // effetti speciali crescenti: singola < doppia < tripla < NEON STACK
  function clearFx(rows) {
    const n = rows.length; const tier = TIERS[n];
    const T = tier.time;
    const ys = rows.map(rowY);
    for (const y of ys) s.bolts.push({ x1: BX - 8, y1: y, x2: BX + BW + 8, y2: y, color: tier.color, life: T, max: T, w: 1.2 + n * 0.4, rough: 4 + n * 4 });
    for (const r of rows) for (let c = 0; c < COLS; c += 2) burst(BX + (c + 0.5) * CELL, rowY(r), grid[r][c], 2 + n);
    if (n >= 2) {
      for (const y of ys) s.rings.push({ x: BX + BW / 2, y, r: 8, vr: 420 + n * 160, life: 0.5, max: 0.5, color: tier.color, w: 2 + n });
      s.shake = Math.max(s.shake, 0.15);
      s.flashA = Math.max(s.flashA, 0.12); s.flashColor = tier.color;
    }
    if (n >= 3) {
      // fulmini che piombano dall'alto sulle righe
      for (let k = 0; k < n + 1; k++) {
        const y = ys[k % ys.length];
        s.bolts.push({ x1: BX + Math.random() * BW, y1: BY - 20, x2: BX + Math.random() * BW, y2: y, color: tier.color, life: T + 0.1, max: T + 0.1, w: 2, rough: 60 });
      }
      s.shake = Math.max(s.shake, 0.28);
      s.flashA = 0.3; s.flashColor = tier.color;
    }
    if (n === 4) {
      // tempesta: fulmini da ogni lato, onda d'urto, fontana arcobaleno, griglia che cambia colore
      for (let k = 0; k < 6; k++) {
        const y = ys[k % 4];
        const fromSide = k >= 4;
        s.bolts.push({
          x1: fromSide ? PX + PW / 2 : BX + (k + 0.5) * (BW / 4), y1: fromSide ? BY + 150 + k * 60 : 0,
          x2: BX + Math.random() * BW, y2: y, color: RAINBOW[(k * 2) % 7], life: 0.9, max: 0.9, w: 2.4, rough: 70,
        });
      }
      const cy = (ys[0] + ys[3]) / 2;
      s.rings.push({ x: BX + BW / 2, y: cy, r: 10, vr: 900, life: 0.7, max: 0.7, color: '#ffffff', w: 8 });
      s.rings.push({ x: BX + BW / 2, y: cy, r: 4, vr: 600, life: 0.8, max: 0.8, color: '#ff1ee6', w: 5 });
      for (let i = 0; i < 80; i++) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.6; const v = 250 + Math.random() * 420;
        s.fx.push({ x: BX + BW / 2, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.8 + Math.random() * 0.6, color: RAINBOW[i % 7] });
      }
      s.shake = 0.5; s.flashA = 0.6; s.flashColor = '#ffffff'; s.rainbow = 1.8; s.pulse = 1;
    }
  }

  function clearSound(n) {
    try {
      const c = audioCtx(); const t0 = c.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568];
      const count = n + 1 + (n === 4 ? 1 : 0);
      for (let i = 0; i < count; i++) {
        const o = c.createOscillator(); const g = c.createGain();
        const t = t0 + i * 0.055;
        o.type = n >= 3 ? 'sawtooth' : 'square';
        o.frequency.setValueAtTime(notes[i], t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.055, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18 + n * 0.05);
        o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.45);
      }
      // crepitio elettrico: rumore filtrato a scatti
      const len = 0.12 + n * 0.12;
      const buf = c.createBuffer(1, Math.floor(c.sampleRate * len), c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (Math.random() < 0.25 ? 1 : 0.15);
      const src = c.createBufferSource(); src.buffer = buf;
      const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2400;
      const g = c.createGain();
      g.gain.setValueAtTime(0.04 + n * 0.02, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
      src.connect(hp).connect(g).connect(c.destination); src.start(t0);
      if (n === 4) {
        const o = c.createOscillator(); const gl = c.createGain();
        o.type = 'sawtooth'; o.frequency.setValueAtTime(110, t0); o.frequency.exponentialRampToValueAtTime(35, t0 + 0.7);
        gl.gain.setValueAtTime(0.12, t0); gl.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.75);
        o.connect(gl).connect(c.destination); o.start(t0); o.stop(t0 + 0.8);
      }
    } catch { /* audio non disponibile */ }
  }

  function lockPiece() {
    const p = s.piece;
    if (!p) return;
    let above = false;
    p.m.forEach((row, i) => row.forEach((v, j) => {
      if (!v) return;
      const by = p.y + i;
      if (by < HIDDEN) above = true;
      if (by >= 0) grid[by][p.x + j] = PIECES[p.type].color;
    }));
    // lampo elettrico sul pezzo appena incastrato
    s.sparks.push({ m: p.m, x: p.x, y: p.y, color: PIECES[p.type].color, life: 0.22, max: 0.22 });
    s.piece = null;
    if (above) { gameOver(); return; }
    const full = [];
    for (let r = 0; r < TOTAL; r++) if (grid[r].every(Boolean)) full.push(r);
    if (full.length) {
      const T = TIERS[full.length].time;
      s.clearing = { rows: full, t: T, T };
      clearFx(full);
      clearSound(full.length); buzz([0, 25, 40, 60, 90][full.length]);
    } else {
      s.combo = -1;
      spawnNext();
    }
  }

  function finishClear() {
    const rows = s.clearing.rows;
    s.clearing = null;
    for (const r of rows) { grid.splice(r, 1); grid.unshift(Array(COLS).fill(null)); }
    const n = rows.length;
    const lvl = Math.min(s.level, 20); // il moltiplicatore dei punti si ferma al livello 20
    let pts = [0, 100, 300, 500, 800][n] * lvl;
    const quad = n === 4;
    if (quad && s.b2b) { pts = Math.round(pts * 1.5); popText('BACK TO BACK', '#ff7a00', 14); }
    s.b2b = quad;
    s.combo += 1;
    if (s.combo > 0) { pts += 50 * Math.min(s.combo, 10) * lvl; popText(`COMBO x${s.combo + 1}`, '#6dff00', 16); }
    if (n > 1) popText(LINE_NAMES[n], TIERS[n].color, [0, 0, 22, 24, 26][n], n >= 3);
    if (grid.every((row) => row.every((c) => !c))) { pts += 1000 * lvl; popText('PERFETTO!', '#ff1ee6', 22, true); s.rainbow = Math.max(s.rainbow, 1.5); }
    addScore(pts);
    s.lines += n;
    const newLevel = 1 + Math.floor(s.lines / 10);
    if (newLevel > s.level) {
      s.level = newLevel; s.flash = 0.6;
      popText(`LIVELLO ${s.level}`, '#ff1ee6', 22);
      sfx('level');
    }
    spawnNext();
  }

  // ------------------------------ comandi touch ------------------------------
  const inRect = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
  const playing = () => !s.over && !s.clearing && s.piece;
  const pointers = bindPointers(canvas, SW, SH, {
    down(p) {
      if (s.over) return;
      if (inRect(p, HOLD_BOX)) { if (playing()) holdPiece(); p.used = true; return; }
      p.board = true; p.ax = p.x; p.ay = p.y; p.moved = false;
    },
    move(p) {
      if (!p.board || !playing()) return;
      const STEP = 24;
      while (p.x - p.ax >= STEP) { move(1); p.ax += STEP; p.moved = true; }
      while (p.ax - p.x >= STEP) { move(-1); p.ax -= STEP; p.moved = true; }
      // trascinamento lento verso il basso = discesa veloce controllata
      if (p.y - p.ay >= 28 && Math.abs(p.y - p.y0) > Math.abs(p.x - p.x0)) {
        while (p.y - p.ay >= 28) { softStep(); p.ay += 28; }
        p.moved = true;
      } else if (p.ay - p.y > 28) p.ay = p.y;
    },
    up(p, cancelled) {
      if (!p.board || cancelled || !playing()) return;
      const dt = performance.now() - p.t0;
      const dx = p.x - p.x0; const dy = p.y - p.y0;
      if (dt < 300 && dy > 70 && dy > Math.abs(dx) * 1.5) hardDrop();
      else if (dt < 300 && dy < -60 && -dy > Math.abs(dx) * 1.5) holdPiece();
      else if (!p.moved && Math.hypot(dx, dy) < 16 && dt < 400) rotate(true);
    },
  });

  // ------------------------------ ciclo --------------------------------------
  function update(dt) {
    s.t += dt;
    s.shake = Math.max(0, s.shake - dt);
    s.flash = Math.max(0, s.flash - dt);
    for (const f of s.fx) { f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 520 * dt; f.life -= dt; }
    s.fx = s.fx.filter((f) => f.life > 0);
    for (const tx of s.texts) { tx.life -= dt; tx.age += dt; tx.y -= 28 * dt; }
    s.texts = s.texts.filter((tx) => tx.life > 0);
    for (const b of s.bolts) b.life -= dt;
    s.bolts = s.bolts.filter((b) => b.life > 0);
    for (const r of s.rings) { r.life -= dt; r.r += r.vr * dt; }
    s.rings = s.rings.filter((r) => r.life > 0);
    for (const sp of s.sparks) sp.life -= dt;
    s.sparks = s.sparks.filter((sp) => sp.life > 0);
    s.flashA = Math.max(0, s.flashA - dt * 2.2);
    s.rainbow = Math.max(0, s.rainbow - dt);
    s.pulse = Math.max(0, s.pulse - dt * 0.8);
    if (s.over) { input.endFrame(); return; }

    if (s.clearing) {
      s.clearing.t -= dt;
      // scintille sul fronte che si disintegra
      const front = (1 - Math.max(0, s.clearing.t) / s.clearing.T) * 1.25;
      for (const r of s.clearing.rows) {
        for (const side of [-1, 1]) {
          const x = BX + BW / 2 + side * front * (BW / 2);
          if (x > BX && x < BX + BW && Math.random() < 0.6) burst(x, rowY(r), '#ffffff', 1);
        }
      }
      if (s.clearing.t <= 0) finishClear();
      input.endFrame();
      return;
    }
    if (!s.piece) spawnNext();
    if (s.over) { input.endFrame(); return; }

    // tasti singoli
    if (input.wasPressed('ArrowUp', 'KeyX', 'KeyW')) rotate(true);
    if (input.wasPressed('KeyZ', 'ControlLeft')) rotate(false);
    if (input.wasPressed('KeyC', 'ShiftLeft', 'ShiftRight')) holdPiece();
    if (input.wasPressed('Space')) { hardDrop(); input.endFrame(); return; }
    if (!s.piece) { input.endFrame(); return; }

    // movimento laterale con ripetizione automatica (DAS)
    const left = input.isDown('ArrowLeft', 'KeyA');
    const right = input.isDown('ArrowRight', 'KeyD');
    const dir = left === right ? 0 : (left ? -1 : 1);
    let stepped = 0;
    if (dir !== s.dir) {
      s.dir = dir;
      if (dir) { move(dir); s.das = 0.17; stepped = dir; }
    } else if (dir) {
      s.das -= dt;
      while (s.das <= 0) { move(dir); s.das += 0.05; }
    }
    // tocco di tasto piu' breve di un fotogramma: conta comunque come un passo
    if (stepped !== -1 && input.wasPressed('ArrowLeft', 'KeyA')) move(-1);
    if (stepped !== 1 && input.wasPressed('ArrowRight', 'KeyD')) move(1);

    // gravita'
    const soft = input.isDown('ArrowDown', 'KeyS');
    const interval = soft ? Math.min(gravityFor(s.level), 0.035) : gravityFor(s.level);
    s.fall += dt;
    while (s.fall >= interval && s.piece) {
      s.fall -= interval;
      if (!collides(s.piece.m, s.piece.x, s.piece.y + 1)) {
        s.piece.y += 1;
        if (soft) addScore(1);
      } else break;
    }
    if (s.piece && grounded()) {
      s.lock += dt;
      if (s.lock >= 0.5 || s.lockMoves >= 15) { sfx('drop'); lockPiece(); }
    } else s.lock = 0;
    input.endFrame();
  }

  // contorno di un insieme di celle (lati che non confinano con altre celle dell'insieme)
  function outline(has, cells, out) {
    for (const [c, r] of cells) {
      const x = BX + c * CELL; const y = BY + (r - HIDDEN) * CELL;
      if (!has(c, r - 1)) out.push([x, y, x + CELL, y]);
      if (!has(c, r + 1)) out.push([x, y + CELL, x + CELL, y + CELL]);
      if (!has(c - 1, r)) out.push([x, y, x, y + CELL]);
      if (!has(c + 1, r)) out.push([x + CELL, y, x + CELL, y + CELL]);
    }
    return out;
  }
  const pieceCells = (m, px, py) => {
    const cells = [];
    m.forEach((row, i) => row.forEach((v, j) => { if (v && py + i >= HIDDEN) cells.push([px + j, py + i]); }));
    return cells;
  };
  const cellSet = (cells) => { const k = new Set(cells.map(([c, r]) => r * COLS + c)); return (c, r) => c >= 0 && c < COLS && k.has(r * COLS + c); };

  function zapEdges(edges, color, width, alpha, amp, rand, share = 1) {
    if (!edges.length) return;
    strokeElectric(ctx, color, width, alpha, () => {
      for (const [x1, y1, x2, y2] of edges) {
        if (share < 1 && rand() > share) continue;
        ctx.moveTo(x1, y1); zagTo(ctx, x1, y1, x2, y2, amp, 4, rand);
      }
    });
  }

  function render() {
    ctx.save();
    if (s.shake > 0) ctx.translate((Math.random() - 0.5) * 18 * s.shake, (Math.random() - 0.5) * 18 * s.shake);
    backdrop(ctx, SW, SH, s.t, s.pulse);
    const rand = rng(Math.floor(s.t * 24));
    const rainbowCol = RAINBOW[Math.floor(s.t * 14) % 7];

    // intestazione
    ctx.save(); glow(ctx, s.rainbow > 0 ? rainbowCol : '#ff1ee6', 12);
    label(ctx, 'NEON STACK', BX, 18, s.rainbow > 0 ? rainbowCol : '#ff1ee6', 16);
    noGlow(ctx); ctx.restore();
    label(ctx, `LV ${s.level}`, BX + BW, 22, '#fff200', 12, 'right');

    // pozzo: bordo al neon, arcobaleno dopo un NEON STACK
    const frameCol = s.rainbow > 0 ? rainbowCol : (s.flash > 0 ? '#ff1ee6' : '#00f6ff');
    ctx.save(); glow(ctx, frameCol, s.rainbow > 0 ? 30 : 18);
    ctx.strokeStyle = frameCol; ctx.lineWidth = 3;
    ctx.strokeRect(BX - 3, BY - 3, BW + 6, BH + 6);
    noGlow(ctx); ctx.restore();
    if (s.rainbow > 0) {
      zapEdges([[BX - 3, BY - 3, BX + BW + 3, BY - 3], [BX - 3, BY + BH + 3, BX + BW + 3, BY + BH + 3],
        [BX - 3, BY - 3, BX - 3, BY + BH + 3], [BX + BW + 3, BY - 3, BX + BW + 3, BY + BH + 3]], rainbowCol, 1.6, Math.min(1, s.rainbow), 5, rand);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.62)'; ctx.fillRect(BX, BY, BW, BH);
    ctx.strokeStyle = 'rgba(0,246,255,0.06)'; ctx.lineWidth = 1;
    for (let c = 1; c < COLS; c++) { ctx.beginPath(); ctx.moveTo(BX + c * CELL, BY); ctx.lineTo(BX + c * CELL, BY + BH); ctx.stroke(); }
    for (let r = 1; r < ROWS; r++) { ctx.beginPath(); ctx.moveTo(BX, BY + r * CELL); ctx.lineTo(BX + BW, BY + r * CELL); ctx.stroke(); }

    const clearingRows = new Set(s.clearing ? s.clearing.rows : []);
    for (let r = HIDDEN; r < TOTAL; r++) {
      if (clearingRows.has(r)) continue;
      for (let c = 0; c < COLS; c++) {
        if (grid[r][c]) drawCell(ctx, BX + c * CELL, BY + (r - HIDDEN) * CELL, CELL, grid[r][c]);
      }
    }
    // la superficie della pila e' percorsa da piccole scariche del colore di ogni blocco
    const filled = (c, r) => c >= 0 && c < COLS && r >= HIDDEN && r < TOTAL && !!grid[r][c] && !clearingRows.has(r);
    const byColor = new Map();
    for (let r = HIDDEN; r < TOTAL; r++) {
      if (clearingRows.has(r)) continue;
      for (let c = 0; c < COLS; c++) {
        const col = grid[r][c];
        if (!col) continue;
        const x = BX + c * CELL; const y = BY + (r - HIDDEN) * CELL;
        let list = byColor.get(col);
        if (!list) byColor.set(col, list = []);
        if (!filled(c, r - 1)) list.push([x, y, x + CELL, y]);
        if (c > 0 && !filled(c - 1, r)) list.push([x, y, x, y + CELL]);
        if (c < COLS - 1 && !filled(c + 1, r)) list.push([x + CELL, y, x + CELL, y + CELL]);
      }
    }
    for (const [col, edges] of byColor) zapEdges(edges, col, 1, 0.75, 1.8, rand, 0.45);

    // righe che si disintegrano dal centro verso i lati
    if (s.clearing) {
      const prog = 1 - Math.max(0, s.clearing.t) / s.clearing.T;
      const front = prog * 1.25;
      for (const r of s.clearing.rows) {
        const y = BY + (r - HIDDEN) * CELL;
        for (let c = 0; c < COLS; c++) {
          const dist = Math.abs(c + 0.5 - COLS / 2) / (COLS / 2);
          if (dist < front - 0.2) continue;
          const x = BX + c * CELL;
          if (dist < front) {
            ctx.fillStyle = '#ffffff'; ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2);
          } else {
            drawCell(ctx, x, y, CELL, grid[r][c]);
            ctx.fillStyle = `rgba(255,255,255,${0.25 + 0.35 * Math.abs(Math.sin(s.t * 40 + c))})`;
            ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2);
          }
        }
      }
    }

    // lampo sui pezzi appena incastrati
    for (const sp of s.sparks) {
      const cells = pieceCells(sp.m, sp.x, sp.y);
      zapEdges(outline(cellSet(cells), cells, []), sp.color, 1.6, sp.life / sp.max, 3.5, rand);
    }

    const p = s.piece;
    if (p) {
      // fantasma: dove cadra' il pezzo, disegnato come una gabbia elettrica tenue
      let gy = p.y;
      while (!collides(p.m, p.x, gy + 1)) gy += 1;
      const col = PIECES[p.type].color;
      const ghost = pieceCells(p.m, p.x, gy);
      ctx.fillStyle = col; ctx.globalAlpha = 0.08;
      for (const [c, r] of ghost) ctx.fillRect(BX + c * CELL, BY + (r - HIDDEN) * CELL, CELL, CELL);
      ctx.globalAlpha = 1;
      zapEdges(outline(cellSet(ghost), ghost, []), col, 0.9, 0.4, 1.2, rand);
      const lockFade = grounded() ? 0.65 + 0.35 * Math.cos(s.lock * 18) : 1;
      p.m.forEach((row, i) => row.forEach((v, j) => {
        const r = p.y + i;
        if (v && r >= HIDDEN) drawCell(ctx, BX + (p.x + j) * CELL, BY + (r - HIDDEN) * CELL, CELL, col, lockFade);
      }));
      // il pezzo in caduta e' avvolto da una scarica continua
      const cells = pieceCells(p.m, p.x, p.y);
      zapEdges(outline(cellSet(cells), cells, []), col, 1.4, 0.95 * lockFade, 2.6, rand);
    }

    // colonna laterale: riserva, prossimi, statistiche
    ctx.strokeStyle = s.canHold ? '#ff1ee6' : '#4a3366'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(HOLD_BOX.x, HOLD_BOX.y, HOLD_BOX.w, HOLD_BOX.h, 8); ctx.stroke();
    label(ctx, 'HOLD', PX + PW / 2, BY + 8, '#ff1ee6', 10, 'center');
    if (s.hold) drawMini(ctx, s.hold, PX + PW / 2, BY + 58, 18, s.canHold ? 1 : 0.35);

    const ny = BY + 112;
    ctx.strokeStyle = '#00f6ff';
    ctx.beginPath(); ctx.roundRect(PX, ny, PW, 236, 8); ctx.stroke();
    label(ctx, 'NEXT', PX + PW / 2, ny + 8, '#00f6ff', 10, 'center');
    s.queue.forEach((tp, i) => drawMini(ctx, tp, PX + PW / 2, ny + 62 + i * 64, i === 0 ? 20 : 15, i === 0 ? 1 : 0.7));

    const sy = ny + 252;
    label(ctx, 'PUNTI', PX, sy, '#ff1ee6', 9);
    label(ctx, String(s.score), PX, sy + 16, '#fff', 11);
    label(ctx, 'LINEE', PX, sy + 46, '#ff1ee6', 9);
    label(ctx, String(s.lines), PX, sy + 62, '#fff', 11);
    label(ctx, 'LIVELLO', PX, sy + 92, '#ff1ee6', 9);
    label(ctx, String(s.level), PX, sy + 108, '#fff', 11);
    // barra di avanzamento verso il prossimo livello
    ctx.fillStyle = '#2b1048'; ctx.fillRect(PX, sy + 132, PW, 8);
    ctx.fillStyle = '#fff200'; ctx.fillRect(PX, sy + 132, PW * ((s.lines % 10) / 10), 8);

    // fulmini e onde d'urto
    s.bolts.forEach((b, k) => {
      const br = rng(Math.floor(s.t * 24) * 131 + k * 977);
      const pts = boltPoints(b.x1, b.y1, b.x2, b.y2, b.rough, br);
      const a = Math.min(1, (b.life / b.max) * 1.6);
      strokeElectric(ctx, b.color, b.w, a, () => {
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (const [x, y] of pts) ctx.lineTo(x, y);
        // un paio di rami
        for (let q = 0; q < 2 && b.rough > 20; q++) {
          const [sx, sy2] = pts[Math.floor(pts.length * (0.25 + br() * 0.5))];
          const end = boltPoints(sx, sy2, sx + (br() - 0.5) * 120, sy2 + 30 + br() * 70, b.rough * 0.4, br, 3);
          ctx.moveTo(sx, sy2);
          for (const [x, y] of end) ctx.lineTo(x, y);
        }
      });
    });
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const r of s.rings) {
      ctx.globalAlpha = r.life / r.max; ctx.strokeStyle = r.color; ctx.lineWidth = r.w * (r.life / r.max) + 1;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); ctx.stroke();
    }
    // particelle come scie luminose
    ctx.lineCap = 'round'; ctx.lineWidth = 3;
    for (const f of s.fx) {
      ctx.globalAlpha = Math.min(1, f.life * 2); ctx.strokeStyle = f.color;
      ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x - f.vx * 0.025, f.y - f.vy * 0.025); ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha = 1;

    // lampo a tutto schermo
    if (s.flashA > 0) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = s.flashA; ctx.fillStyle = s.flashColor; ctx.fillRect(-20, -20, SW + 40, SH + 40);
      ctx.restore();
    }

    // scritte: entrano con uno scatto, le piu' importanti con effetto glitch
    for (const tx of s.texts) {
      ctx.save();
      ctx.font = `${tx.size}px "Press Start 2P", monospace`;
      const fit = (BW - 12) / Math.max(1, ctx.measureText(tx.text).width); // mai piu' largo del pozzo
      const pop = Math.min(fit, tx.age < 0.18 ? 1.9 - (tx.age / 0.18) * 0.9 : 1 + 0.04 * Math.sin(tx.age * 12));
      const cx = BX + BW / 2; const cy = tx.y + tx.size / 2;
      ctx.globalAlpha = Math.min(1, tx.life * 2);
      ctx.translate(cx, cy); ctx.scale(pop, pop);
      if (tx.glitch) {
        const j = (rand() - 0.5) * 6;
        ctx.globalCompositeOperation = 'lighter';
        label(ctx, tx.text, -3 + j, -tx.size / 2, '#ff1a2e', tx.size, 'center');
        label(ctx, tx.text, 3 - j, -tx.size / 2, '#00f6ff', tx.size, 'center');
        ctx.globalCompositeOperation = 'source-over';
      }
      const col = tx.glitch && tx.text === 'NEON STACK!' ? rainbowCol : tx.color;
      glow(ctx, col, 18);
      label(ctx, tx.text, 0, -tx.size / 2, tx.glitch ? '#ffffff' : col, tx.size, 'center');
      noGlow(ctx);
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    ctx.restore();
  }

  const loop = createLoop(update, render);
  spawnNext();
  render();
  return {
    start: () => loop.start(),
    stop: () => loop.stop(),
    destroy: () => { loop.stop(); input.destroy(); pointers.destroy(); },
  };
}
