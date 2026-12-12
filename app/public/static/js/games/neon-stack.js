// NEON STACK - gioco originale a blocchi che cadono, pensato prima di tutto per lo smartphone.
// Incastra i pezzi, completa le righe, sali di livello. Comandi: gesti sul pozzo o pulsanti in basso.
import { createLoop, Input, glow, noGlow, sfx, bindPointers, buzz } from './engine.js';

export const SIZE = Object.freeze({ w: 450, h: 800 });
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
const BAR_Y = BY + BH + 14; // barra dei pulsanti
const BAR_H = SH - BAR_Y - 8;

const PIECES = {
  I: { color: '#00f0ff', m: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]] },
  O: { color: '#ffe100', m: [[1, 1], [1, 1]] },
  T: { color: '#c042ff', m: [[0, 1, 0], [1, 1, 1], [0, 0, 0]] },
  S: { color: '#39ff14', m: [[0, 1, 1], [1, 1, 0], [0, 0, 0]] },
  Z: { color: '#ff3355', m: [[1, 1, 0], [0, 1, 1], [0, 0, 0]] },
  J: { color: '#3d7bff', m: [[1, 0, 0], [1, 1, 1], [0, 0, 0]] },
  L: { color: '#ff8a00', m: [[0, 0, 1], [1, 1, 1], [0, 0, 0]] },
};
const TYPES = Object.keys(PIECES);
const KICKS = [[0, 0], [-1, 0], [1, 0], [0, -1], [-1, -1], [1, -1], [-2, 0], [2, 0]];
const LINE_NAMES = ['', 'SINGOLA', 'DOPPIA!', 'TRIPLA!', 'NEON STACK!'];

const rotCW = (m) => m.map((row, i) => row.map((_, j) => m[m.length - 1 - j][i]));
const rotCCW = (m) => m.map((row, i) => row.map((_, j) => m[j][m.length - 1 - i]));
const gravityFor = (level) => Math.max(0.06, 0.9 * 0.82 ** (level - 1));

const BUTTONS = (() => {
  const keys = ['left', 'right', 'soft', 'hard', 'rotate'];
  const gap = 8;
  const bw = (SW - 20 - gap * (keys.length - 1)) / keys.length;
  return keys.map((k, i) => ({ key: k, x: 10 + i * (bw + gap), y: BAR_Y, w: bw, h: BAR_H }));
})();
const HOLD_BOX = { x: PX, y: BY, w: PW, h: 96 };

// ------------------------------ disegno ------------------------------------
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v) => Math.max(0, Math.min(255, Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f))));
  return `rgb(${c(n >> 16)},${c((n >> 8) & 255)},${c(n & 255)})`;
}

function drawCell(ctx, x, y, size, color, alpha = 1) {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = shade(color, -0.45);
  ctx.fillRect(x + 1, y + 1, size - 2, size - 2);
  ctx.fillStyle = color;
  ctx.fillRect(x + 3, y + 3, size - 6, size - 6);
  ctx.fillStyle = shade(color, 0.55);
  ctx.fillRect(x + 3, y + 3, size - 6, Math.max(2, size * 0.14));
  ctx.fillRect(x + 3, y + 3, Math.max(2, size * 0.14), size - 6);
  ctx.globalAlpha = 1;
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

function backdrop(ctx, w, h, t) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#0b0221'); g.addColorStop(1, '#1a0436');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(255,43,214,0.07)'; ctx.lineWidth = 1;
  const off = (t * 12) % 40;
  for (let y = -40 + off; y < h; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
}

function drawIcon(ctx, key, cx, cy, r) {
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath();
  if (key === 'left') { ctx.moveTo(cx - r, cy); ctx.lineTo(cx + r * 0.6, cy - r); ctx.lineTo(cx + r * 0.6, cy + r); ctx.fill(); }
  else if (key === 'right') { ctx.moveTo(cx + r, cy); ctx.lineTo(cx - r * 0.6, cy - r); ctx.lineTo(cx - r * 0.6, cy + r); ctx.fill(); }
  else if (key === 'soft') { ctx.moveTo(cx, cy + r * 0.8); ctx.lineTo(cx - r, cy - r * 0.6); ctx.lineTo(cx + r, cy - r * 0.6); ctx.fill(); }
  else if (key === 'hard') {
    ctx.moveTo(cx, cy + r * 0.35); ctx.lineTo(cx - r, cy - r); ctx.lineTo(cx + r, cy - r); ctx.fill();
    ctx.fillRect(cx - r, cy + r * 0.6, r * 2, r * 0.35);
  } else if (key === 'rotate') {
    ctx.arc(cx, cy, r * 0.8, Math.PI * 0.9, Math.PI * 2.25); ctx.stroke();
    const a = Math.PI * 2.25; const ex = cx + Math.cos(a) * r * 0.8; const ey = cy + Math.sin(a) * r * 0.8;
    ctx.beginPath(); ctx.moveTo(ex + 9, ey - 6); ctx.lineTo(ex - 3, ey + 10); ctx.lineTo(ex - 9, ey - 8); ctx.fill();
  }
}

const BTN_COLORS = { left: '#00f0ff', right: '#00f0ff', soft: '#c042ff', hard: '#ff2bd6', rotate: '#ffe100' };
function drawButtons(ctx, held) {
  for (const b of BUTTONS) {
    const on = held.has(b.key);
    const col = BTN_COLORS[b.key];
    ctx.fillStyle = on ? shade(col, -0.25) : 'rgba(255,255,255,0.05)';
    ctx.strokeStyle = col; ctx.lineWidth = on ? 4 : 2;
    ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 14); ctx.fill(); ctx.stroke();
    drawIcon(ctx, b.key, b.x + b.w / 2, b.y + b.h / 2, 15);
  }
}

function label(ctx, text, x, y, color = '#00f0ff', size = 13, align = 'left') {
  ctx.font = `${size}px "Press Start 2P", monospace`;
  ctx.textAlign = align; ctx.textBaseline = 'top';
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}

export function drawPreview(ctx, w, h, t) {
  backdrop(ctx, w, h, t);
  const size = Math.min(h / 14, w / 10);
  const cols = Math.ceil(w / size);
  for (let c = 0; c < cols; c++) {
    const hgt = 2 + Math.floor((Math.sin(c * 1.7) + 1) * 2.2);
    for (let r = 0; r < hgt; r++) {
      if ((c * 7 + r * 3) % 11 === 0) continue;
      drawCell(ctx, c * size, h - (r + 1) * size, size, PIECES[TYPES[(c + r) % 7]].color);
    }
  }
  const cycle = (t * 2.2) % 9;
  const type = TYPES[Math.floor(t / (9 / 2.2)) % 7];
  ctx.save(); glow(ctx, PIECES[type].color, 18);
  drawMini(ctx, type, w / 2, cycle * size, size);
  noGlow(ctx); ctx.restore();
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
    fx: [], texts: [],
  };
  const held = new Set(); // pulsanti premuti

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
        if (p.m[i][j]) { burst(BX + (p.x + j + 0.5) * CELL, BY + (p.y + i - HIDDEN + 1) * CELL, PIECES[p.type].color, 3); break; }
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

  function popText(text, color, size = 20) {
    s.texts.push({ text, color, size, y: BY + BH * 0.42 + s.texts.length * 34, life: 1.3 });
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
    s.piece = null;
    if (above) { gameOver(); return; }
    const full = [];
    for (let r = 0; r < TOTAL; r++) if (grid[r].every(Boolean)) full.push(r);
    if (full.length) {
      s.clearing = { rows: full, t: 0.3 };
      for (const r of full) for (let c = 0; c < COLS; c += 2) burst(BX + (c + 0.5) * CELL, BY + (r - HIDDEN + 0.5) * CELL, grid[r][c], 3);
      sfx(full.length === 4 ? 'quad' : 'line'); buzz(full.length === 4 ? 60 : 25);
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
    if (quad && s.b2b) { pts = Math.round(pts * 1.5); popText('BACK TO BACK', '#ff8a00', 14); }
    s.b2b = quad;
    s.combo += 1;
    if (s.combo > 0) { pts += 50 * Math.min(s.combo, 10) * lvl; popText(`COMBO x${s.combo + 1}`, '#39ff14', 16); }
    if (n > 1) popText(LINE_NAMES[n], quad ? '#00f0ff' : '#ffe100', quad ? 22 : 20);
    if (grid.every((row) => row.every((c) => !c))) { pts += 1000 * lvl; popText('PERFETTO!', '#ff2bd6', 22); }
    addScore(pts);
    s.lines += n;
    const newLevel = 1 + Math.floor(s.lines / 10);
    if (newLevel > s.level) {
      s.level = newLevel; s.flash = 0.6;
      popText(`LIVELLO ${s.level}`, '#ff2bd6', 22);
      sfx('level');
    }
    if (quad) s.shake = 0.35;
    spawnNext();
  }

  // ------------------------------ comandi touch ------------------------------
  const inRect = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
  const playing = () => !s.over && !s.clearing && s.piece;
  const pointers = bindPointers(canvas, SW, SH, {
    down(p) {
      if (s.over) return;
      const b = BUTTONS.find((bb) => inRect(p, { x: bb.x - 4, y: bb.y - 10, w: bb.w + 8, h: bb.h + 18 }));
      if (b) {
        p.btn = b.key; held.add(b.key);
        if (b.key === 'rotate' && playing()) rotate(true);
        if (b.key === 'hard' && playing()) hardDrop();
        return;
      }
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
      if (p.btn) { if (![...pointers.active.values()].some((q) => q.btn === p.btn)) held.delete(p.btn); return; }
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
    for (const tx of s.texts) { tx.life -= dt; tx.y -= 28 * dt; }
    s.texts = s.texts.filter((tx) => tx.life > 0);
    if (s.over) { input.endFrame(); return; }

    if (s.clearing) {
      s.clearing.t -= dt;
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
    const left = input.isDown('ArrowLeft', 'KeyA') || held.has('left');
    const right = input.isDown('ArrowRight', 'KeyD') || held.has('right');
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
    const soft = input.isDown('ArrowDown', 'KeyS') || held.has('soft');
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

  function render() {
    ctx.save();
    if (s.shake > 0) ctx.translate((Math.random() - 0.5) * 16 * s.shake, (Math.random() - 0.5) * 16 * s.shake);
    backdrop(ctx, SW, SH, s.t);

    // intestazione
    label(ctx, 'NEON STACK', BX, 18, '#ff2bd6', 16);
    label(ctx, `LV ${s.level}`, BX + BW, 22, '#ffe100', 12, 'right');

    // pozzo
    ctx.save(); glow(ctx, s.flash > 0 ? '#ff2bd6' : '#00f0ff', 18);
    ctx.strokeStyle = s.flash > 0 ? '#ff2bd6' : '#00f0ff'; ctx.lineWidth = 3;
    ctx.strokeRect(BX - 3, BY - 3, BW + 6, BH + 6);
    noGlow(ctx); ctx.restore();
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(BX, BY, BW, BH);
    ctx.strokeStyle = 'rgba(0,240,255,0.06)'; ctx.lineWidth = 1;
    for (let c = 1; c < COLS; c++) { ctx.beginPath(); ctx.moveTo(BX + c * CELL, BY); ctx.lineTo(BX + c * CELL, BY + BH); ctx.stroke(); }
    for (let r = 1; r < ROWS; r++) { ctx.beginPath(); ctx.moveTo(BX, BY + r * CELL); ctx.lineTo(BX + BW, BY + r * CELL); ctx.stroke(); }

    for (let r = HIDDEN; r < TOTAL; r++) {
      for (let c = 0; c < COLS; c++) {
        if (grid[r][c]) drawCell(ctx, BX + c * CELL, BY + (r - HIDDEN) * CELL, CELL, grid[r][c]);
      }
    }
    if (s.clearing) {
      const a = 0.4 + 0.6 * Math.abs(Math.sin(s.clearing.t * 30));
      ctx.fillStyle = `rgba(255,255,255,${a})`;
      for (const r of s.clearing.rows) ctx.fillRect(BX, BY + (r - HIDDEN) * CELL, BW, CELL);
    }

    const p = s.piece;
    if (p) {
      // fantasma: dove cadra' il pezzo
      let gy = p.y;
      while (!collides(p.m, p.x, gy + 1)) gy += 1;
      const col = PIECES[p.type].color;
      ctx.strokeStyle = col; ctx.globalAlpha = 0.45; ctx.lineWidth = 2;
      p.m.forEach((row, i) => row.forEach((v, j) => {
        const r = gy + i;
        if (v && r >= HIDDEN) ctx.strokeRect(BX + (p.x + j) * CELL + 3, BY + (r - HIDDEN) * CELL + 3, CELL - 6, CELL - 6);
      }));
      ctx.globalAlpha = 1;
      const lockFade = grounded() ? 0.65 + 0.35 * Math.cos(s.lock * 18) : 1;
      p.m.forEach((row, i) => row.forEach((v, j) => {
        const r = p.y + i;
        if (v && r >= HIDDEN) drawCell(ctx, BX + (p.x + j) * CELL, BY + (r - HIDDEN) * CELL, CELL, col, lockFade);
      }));
    }

    // colonna laterale: riserva, prossimi, statistiche
    ctx.strokeStyle = s.canHold ? '#c042ff' : '#4a3366'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(HOLD_BOX.x, HOLD_BOX.y, HOLD_BOX.w, HOLD_BOX.h, 8); ctx.stroke();
    label(ctx, 'HOLD', PX + PW / 2, BY + 8, '#c042ff', 10, 'center');
    if (s.hold) drawMini(ctx, s.hold, PX + PW / 2, BY + 58, 18, s.canHold ? 1 : 0.35);

    const ny = BY + 112;
    ctx.strokeStyle = '#00f0ff';
    ctx.beginPath(); ctx.roundRect(PX, ny, PW, 236, 8); ctx.stroke();
    label(ctx, 'NEXT', PX + PW / 2, ny + 8, '#00f0ff', 10, 'center');
    s.queue.forEach((tp, i) => drawMini(ctx, tp, PX + PW / 2, ny + 62 + i * 64, i === 0 ? 20 : 15, i === 0 ? 1 : 0.7));

    const sy = ny + 252;
    label(ctx, 'PUNTI', PX, sy, '#ff2bd6', 9);
    label(ctx, String(s.score), PX, sy + 16, '#fff', 11);
    label(ctx, 'LINEE', PX, sy + 46, '#ff2bd6', 9);
    label(ctx, String(s.lines), PX, sy + 62, '#fff', 11);
    label(ctx, 'LIVELLO', PX, sy + 92, '#ff2bd6', 9);
    label(ctx, String(s.level), PX, sy + 108, '#fff', 11);
    // barra di avanzamento verso il prossimo livello
    ctx.fillStyle = '#2b1048'; ctx.fillRect(PX, sy + 132, PW, 8);
    ctx.fillStyle = '#ffe100'; ctx.fillRect(PX, sy + 132, PW * ((s.lines % 10) / 10), 8);

    // particelle e scritte
    for (const f of s.fx) { ctx.globalAlpha = Math.min(1, f.life * 2); ctx.fillStyle = f.color; ctx.fillRect(f.x - 2, f.y - 2, 4, 4); }
    ctx.globalAlpha = 1;
    for (const tx of s.texts) {
      ctx.globalAlpha = Math.min(1, tx.life * 2);
      ctx.save(); glow(ctx, tx.color, 16);
      label(ctx, tx.text, BX + BW / 2, tx.y, tx.color, tx.size, 'center');
      noGlow(ctx); ctx.restore();
    }
    ctx.globalAlpha = 1;

    drawButtons(ctx, held);
    ctx.restore();
  }

  const loop = createLoop(update, render);
  spawnNext();
  render();
  return {
    start: () => loop.start(),
    stop: () => { loop.stop(); held.clear(); },
    destroy: () => { loop.stop(); input.destroy(); pointers.destroy(); },
  };
}
