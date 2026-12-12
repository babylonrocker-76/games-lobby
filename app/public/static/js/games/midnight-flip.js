// MIDNIGHT FLIP - flipper originale, pensato prima di tutto per lo smartphone.
// Tieni la pallina in gioco con le due palette, colpisci i bumper e accendi le tre corsie in alto
// per far salire il moltiplicatore. Comandi touch: tocca la meta' sinistra/destra dello schermo
// oppure usa i pulsanti in basso; LANCIO (tienilo premuto per caricare la molla).
import { createLoop, Input, glow, noGlow, sfx, bindPointers, buzz } from './engine.js';

export const SIZE = Object.freeze({ w: 450, h: 800 });
// pulsantiera touch sotto lo schermo (play.js): ogni tasto simula un tasto della tastiera
export const TOUCH_PAD = Object.freeze([
  { code: 'ArrowLeft', icon: 'left', color: '#ffe100', wide: true, side: 'l' },
  { code: 'Space', label: 'LANCIO', color: '#ff2bd6', wide: true, side: 'r' },
  { code: 'ArrowRight', icon: 'right', color: '#ffe100', wide: true, side: 'r' },
]);

const SW = SIZE.w;
const SH = SIZE.h;
const TAU = Math.PI * 2;
const R = 9; // raggio della pallina
const GRAVITY = 1100;
const MAX_V = 1650;
const SUBSTEPS = 12;
const LANE_X = 398; // muro tra campo e corsia di lancio
const LANE_OUT = 432;
const BALL_HOME = { x: (LANE_X + LANE_OUT) / 2, y: 748 };

// ------------------------------ tavolo -------------------------------------
// segmenti: [x1, y1, x2, y2, tipo]; tipo 'wall' | 'sling' (respinge) | 'gate' (solo fuori dalla corsia)
const SEGS = [];
const seg = (x1, y1, x2, y2, kind = 'wall') => SEGS.push({ x1, y1, x2, y2, kind });
(() => {
  // arco superiore
  const cx = (20 + LANE_OUT) / 2; const cy = 210; const rr = (LANE_OUT - 20) / 2;
  let px = 20; let py = cy;
  for (let a = 190; a <= 360; a += 10) {
    const x = cx + Math.cos((a * Math.PI) / 180) * rr; const y = cy + Math.sin((a * Math.PI) / 180) * rr;
    seg(px, py, x, y); px = x; py = y;
  }
  seg(20, cy, 20, 600);               // muro sinistro
  seg(20, 600, 118, 690);             // scivolo verso la paletta sinistra
  seg(LANE_X, 612, 312, 690);         // scivolo verso la paletta destra
  seg(LANE_X, 262, LANE_X, 790);      // muro della corsia di lancio
  seg(LANE_OUT, cy, LANE_OUT, 790);   // muro esterno
  seg(LANE_X, BALL_HOME.y + R, LANE_OUT, BALL_HOME.y + R); // molla: fondo della corsia
  seg(LANE_X, 262, LANE_OUT, 226, 'gate'); // chiude la corsia quando la pallina e' in gioco
  // slingshot (triangoli sopra le palette): il lato obliquo respinge
  // (sollevati dagli scivoli: sotto passa la pallina che scende dalle corsie esterne)
  seg(72, 512, 72, 586); seg(72, 586, 114, 616); seg(114, 616, 72, 512, 'sling');
  seg(358, 512, 358, 586); seg(358, 586, 316, 616); seg(316, 616, 358, 512, 'sling');
  // separatori delle corsie in alto
  for (const x of [112, 187, 262, 337]) seg(x, 92, x, 128);
})();
const BUMPERS = [{ x: 158, y: 248, r: 26 }, { x: 292, y: 248, r: 26 }, { x: 225, y: 335, r: 26 }];
const ROLLOVERS = [{ x: 150, y: 110 }, { x: 225, y: 110 }, { x: 300, y: 110 }];
const FLIP_LEN = 72;
const FLIP_R = 8;
const FLIPPERS = [
  { px: 130, py: 700, rest: 0.5, up: -0.45, side: -1 },
  { px: 300, py: 700, rest: Math.PI - 0.5, up: Math.PI + 0.45, side: 1 },
];

function closest(px, py, s) {
  const dx = s.x2 - s.x1; const dy = s.y2 - s.y1;
  const t = Math.max(0, Math.min(1, ((px - s.x1) * dx + (py - s.y1) * dy) / (dx * dx + dy * dy)));
  return [s.x1 + dx * t, s.y1 + dy * t];
}

// ------------------------------ disegno ------------------------------------
let tableCache = null;
function tableImage() {
  if (tableCache) return tableCache;
  const c = document.createElement('canvas');
  c.width = SW; c.height = SH;
  const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, SH);
  bg.addColorStop(0, '#0b0221'); bg.addColorStop(1, '#1a0436');
  g.fillStyle = bg; g.fillRect(0, 0, SW, SH);
  // griglia del piano
  g.strokeStyle = 'rgba(255,43,214,0.06)'; g.lineWidth = 1;
  for (let y = 0; y < SH; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(SW, y); g.stroke(); }
  for (let x = 0; x < SW; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, SH); g.stroke(); }
  // luna al centro del tavolo
  g.save(); g.shadowColor = '#ff2bd6'; g.shadowBlur = 30;
  const moon = g.createLinearGradient(0, 410, 0, 510);
  moon.addColorStop(0, '#ffe100'); moon.addColorStop(1, '#ff2bd6');
  g.fillStyle = moon; g.globalAlpha = 0.22;
  g.beginPath(); g.arc(215, 470, 56, 0, TAU); g.fill();
  g.restore();
  g.globalAlpha = 0.35; g.fillStyle = '#ff2bd6';
  g.font = '15px "Press Start 2P", monospace'; g.textAlign = 'center';
  g.fillText('MIDNIGHT', 215, 548); g.fillText('FLIP', 215, 572);
  g.globalAlpha = 1;
  // muri
  g.save(); g.shadowColor = '#00f0ff'; g.shadowBlur = 12; g.lineCap = 'round';
  for (const s of SEGS) {
    if (s.kind === 'gate') continue;
    g.strokeStyle = s.kind === 'sling' ? '#ff2bd6' : '#00f0ff';
    g.lineWidth = s.kind === 'sling' ? 5 : 4;
    g.beginPath(); g.moveTo(s.x1, s.y1); g.lineTo(s.x2, s.y2); g.stroke();
  }
  g.restore();
  tableCache = c;
  return c;
}

function drawFlipper(ctx, f, angle, on) {
  const tx = f.px + Math.cos(angle) * FLIP_LEN; const ty = f.py + Math.sin(angle) * FLIP_LEN;
  ctx.save(); glow(ctx, '#ffe100', on ? 22 : 10);
  ctx.strokeStyle = '#ffe100'; ctx.lineCap = 'round'; ctx.lineWidth = FLIP_R * 2;
  ctx.beginPath(); ctx.moveTo(f.px, f.py); ctx.lineTo(tx, ty); ctx.stroke();
  noGlow(ctx);
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(f.px, f.py, 4, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawBumper(ctx, b, flash) {
  ctx.save(); glow(ctx, '#ff2bd6', flash > 0 ? 34 : 14);
  ctx.fillStyle = flash > 0 ? '#ffffff' : '#2b0a3d';
  ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#ff2bd6'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.stroke();
  noGlow(ctx);
  ctx.fillStyle = flash > 0 ? '#ff2bd6' : '#ffe100';
  ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.38, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawBall(ctx, x, y) {
  ctx.save(); glow(ctx, '#ffffff', 14);
  const g = ctx.createRadialGradient(x - 3, y - 3, 1, x, y, R);
  g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#8fa4c8');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.fill();
  noGlow(ctx); ctx.restore();
}

function label(ctx, text, x, y, color, size = 12, align = 'left') {
  ctx.font = `${size}px "Press Start 2P", monospace`;
  ctx.textAlign = align; ctx.textBaseline = 'top';
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}

export function drawPreview(ctx, w, h, t) {
  ctx.fillStyle = '#05000f'; ctx.fillRect(0, 0, w, h);
  const sc = Math.min(w / SW, h / SH);
  ctx.save();
  ctx.translate((w - SW * sc) / 2, (h - SH * sc) / 2); ctx.scale(sc, sc);
  ctx.drawImage(tableImage(), 0, 0);
  const pulse = Math.floor(t * 3) % 3;
  BUMPERS.forEach((b, i) => drawBumper(ctx, b, i === pulse ? 1 : 0));
  FLIPPERS.forEach((f, i) => drawFlipper(ctx, f, Math.sin(t * 4 + i * 2) > 0.6 ? f.up : f.rest, false));
  drawBall(ctx, 225 + Math.sin(t * 1.3) * 150, 420 + Math.sin(t * 2.1) * 260);
  ctx.restore();
}

// ------------------------------ gioco --------------------------------------
export function createGame(canvas, hooks) {
  const ctx = canvas.getContext('2d');
  const input = new Input(canvas);
  const s = {
    t: 0, score: 0, balls: 3, mult: 1, lanes: [false, false, false],
    ball: { x: BALL_HOME.x, y: BALL_HOME.y, vx: 0, vy: 0 }, inLane: true,
    charge: 0, charging: false, save: 0, over: false, drained: 0,
    flip: FLIPPERS.map((f) => ({ angle: f.rest, omega: 0 })),
    bumpFlash: [0, 0, 0], laneFlash: 0, fx: [], texts: [], trail: [], shake: 0,
    nextBall: 30000,
  };
  const touchFlip = [new Set(), new Set()];
  let touchLaunch = new Set();

  const pointers = bindPointers(canvas, SW, SH, {
    down(p) {
      if (s.inLane && p.x > LANE_X - 10 && p.y > 300) { touchLaunch.add(p.id); p.launch = true; return; }
      p.side = p.x < SW / 2 ? 0 : 1;
      touchFlip[p.side].add(p.id);
    },
    up(p) {
      if (p.launch) touchLaunch.delete(p.id);
      else touchFlip[p.side]?.delete(p.id);
    },
  });

  function addScore(n) {
    const pts = n * s.mult;
    s.score += pts;
    hooks.onScore?.(s.score);
    if (s.score >= s.nextBall) {
      s.nextBall += 50000; s.balls += 1; hooks.onLives?.(s.balls);
      popText('PALLINA EXTRA!', '#39ff14'); sfx('bonus');
    }
    return pts;
  }

  function burst(x, y, color, n = 10, speed = 220) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU; const v = 40 + Math.random() * speed;
      s.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.3 + Math.random() * 0.3, color });
    }
  }
  function popText(text, color, size = 16) {
    s.texts.push({ text, color, size, y: 430 + s.texts.length * 28, life: 1.6 });
  }

  function resetBall() {
    s.ball = { x: BALL_HOME.x, y: BALL_HOME.y, vx: 0, vy: 0 };
    s.inLane = true; s.charge = 0;
  }

  function drain() {
    if (s.save > 0) {
      popText('PALLINA SALVATA!', '#00f0ff'); sfx('bonus');
      resetBall(); s.save = 0;
      return;
    }
    s.balls -= 1; hooks.onLives?.(s.balls);
    s.shake = 0.4; sfx('hit'); buzz(80);
    s.mult = 1; s.lanes = [false, false, false];
    if (s.balls <= 0) { s.over = true; sfx('over'); hooks.onGameOver?.(s.score); return; }
    popText(`PALLINE ${s.balls}`, '#ff2bd6');
    s.drained = 1; // breve pausa prima della prossima pallina
  }

  function collideSeg(b, sg) {
    if (sg.kind === 'gate' && s.inLane) return;
    const [cx, cy] = closest(b.x, b.y, sg);
    let dx = b.x - cx; let dy = b.y - cy;
    const d = Math.hypot(dx, dy);
    if (d >= R || d === 0) return;
    dx /= d; dy /= d;
    b.x = cx + dx * R; b.y = cy + dy * R;
    const vn = b.vx * dx + b.vy * dy;
    if (vn < 0) {
      const e = 0.45;
      b.vx -= (1 + e) * vn * dx; b.vy -= (1 + e) * vn * dy;
      if (sg.kind === 'sling' && -vn > 80) {
        b.vx += dx * 520; b.vy += dy * 520;
        addScore(10); sfx('block'); burst(cx, cy, '#ff2bd6', 8);
      }
    }
  }

  function collideFlipper(b, f, st) {
    const tx = f.px + Math.cos(st.angle) * FLIP_LEN; const ty = f.py + Math.sin(st.angle) * FLIP_LEN;
    const [cx, cy] = closest(b.x, b.y, { x1: f.px, y1: f.py, x2: tx, y2: ty });
    let dx = b.x - cx; let dy = b.y - cy;
    const d = Math.hypot(dx, dy);
    const min = R + FLIP_R;
    if (d >= min || d === 0) return;
    dx /= d; dy /= d;
    b.x = cx + dx * min; b.y = cy + dy * min;
    // velocita' della superficie della paletta nel punto di contatto
    const svx = -st.omega * (cy - f.py); const svy = st.omega * (cx - f.px);
    const rvx = b.vx - svx; const rvy = b.vy - svy;
    const vn = rvx * dx + rvy * dy;
    if (vn < 0) {
      const e = 0.3;
      b.vx = svx + rvx - (1 + e) * vn * dx;
      b.vy = svy + rvy - (1 + e) * vn * dy;
    }
  }

  function step(dt) {
    const b = s.ball;
    // palette
    FLIPPERS.forEach((f, i) => {
      const st = s.flip[i];
      const held = i === 0
        ? input.isDown('ArrowLeft', 'KeyZ', 'ShiftLeft') || touchFlip[0].size > 0
        : input.isDown('ArrowRight', 'KeyM', 'ShiftRight', 'Slash') || touchFlip[1].size > 0;
      const target = held ? f.up : f.rest;
      const speed = held ? 20 : 11;
      const diff = target - st.angle;
      const stepA = Math.sign(diff) * Math.min(Math.abs(diff), speed * dt);
      st.angle += stepA;
      st.omega = stepA / dt;
    });
    if (s.inLane && b.y > BALL_HOME.y - 2 && Math.abs(b.vy) < 30) { b.vy = 0; b.y = BALL_HOME.y; return; }
    b.vy += GRAVITY * dt;
    b.vx *= 0.9997; b.vy *= 0.9997;
    const v = Math.hypot(b.vx, b.vy);
    if (v > MAX_V) { b.vx *= MAX_V / v; b.vy *= MAX_V / v; }
    b.x += b.vx * dt; b.y += b.vy * dt;
    for (const sg of SEGS) collideSeg(b, sg);
    FLIPPERS.forEach((f, i) => collideFlipper(b, f, s.flip[i]));
    BUMPERS.forEach((bm, i) => {
      const dx = b.x - bm.x; const dy = b.y - bm.y; const d = Math.hypot(dx, dy);
      if (d < bm.r + R && d > 0) {
        const nx = dx / d; const ny = dy / d;
        b.x = bm.x + nx * (bm.r + R); b.y = bm.y + ny * (bm.r + R);
        const out = Math.max(560, Math.hypot(b.vx, b.vy) * 0.9);
        b.vx = nx * out; b.vy = ny * out;
        if (s.bumpFlash[i] <= 0.05) {
          const pts = addScore(100);
          s.texts.push({ text: String(pts), color: '#ffe100', size: 10, x: bm.x, y: bm.y - 30, life: 0.7, small: true });
          sfx('pickup'); buzz(12); burst(bm.x + nx * bm.r, bm.y + ny * bm.r, '#ff2bd6', 10);
        }
        s.bumpFlash[i] = 0.12;
      }
    });
    if (s.inLane && b.y < 215) s.inLane = false;
    // corsie in alto: passarci sopra le accende, tutte accese = moltiplicatore
    ROLLOVERS.forEach((r, i) => {
      if (!s.lanes[i] && Math.abs(b.x - r.x) < 16 && Math.abs(b.y - r.y) < 14) {
        s.lanes[i] = true; addScore(50); sfx('jump');
        if (s.lanes.every(Boolean)) {
          s.mult = Math.min(5, s.mult + 1); s.lanes = [false, false, false]; s.laneFlash = 1;
          addScore(1000); popText(`MOLTIPLICATORE x${s.mult}`, '#39ff14', 14); sfx('level'); buzz(40);
        }
      }
    });
    if (b.y > SH + 20) drain();
  }

  function update(dt) {
    s.t += dt;
    s.shake = Math.max(0, s.shake - dt);
    s.save = Math.max(0, s.save - dt);
    s.laneFlash = Math.max(0, s.laneFlash - dt);
    for (let i = 0; i < 3; i++) s.bumpFlash[i] = Math.max(0, s.bumpFlash[i] - dt);
    for (const f of s.fx) { f.x += f.vx * dt; f.y += f.vy * dt; f.life -= dt; }
    s.fx = s.fx.filter((f) => f.life > 0);
    for (const tx of s.texts) { tx.life -= dt; tx.y -= (tx.small ? 40 : 20) * dt; }
    s.texts = s.texts.filter((tx) => tx.life > 0);
    if (s.over) { input.endFrame(); return; }
    if (s.drained > 0) {
      s.drained -= dt;
      if (s.drained <= 0) resetBall();
      input.endFrame();
      return;
    }

    // molla di lancio: tieni premuto per caricare, rilascia per lanciare
    const launchHeld = input.isDown('Space', 'ArrowDown', 'Enter') || touchLaunch.size > 0;
    const resting = s.inLane && s.ball.y >= BALL_HOME.y - 2 && Math.abs(s.ball.vy) < 30;
    if (resting && launchHeld) { s.charging = true; s.charge = Math.min(1, s.charge + dt * 1.2); }
    else if (s.charging) {
      s.charging = false;
      if (resting) {
        s.ball.vy = -(1320 + 360 * s.charge); s.save = 7;
        sfx('jump'); buzz(20);
      }
      s.charge = 0;
    }

    const sub = dt / SUBSTEPS;
    for (let i = 0; i < SUBSTEPS && !s.over && s.drained <= 0; i++) step(sub);
    s.trail.push({ x: s.ball.x, y: s.ball.y });
    if (s.trail.length > 8) s.trail.shift();
    input.endFrame();
  }

  function render() {
    ctx.save();
    if (s.shake > 0) ctx.translate((Math.random() - 0.5) * 14 * s.shake, (Math.random() - 0.5) * 14 * s.shake);
    ctx.drawImage(tableImage(), 0, 0);

    // corsie in alto
    ROLLOVERS.forEach((r, i) => {
      const on = s.lanes[i] || (s.laneFlash > 0 && Math.floor(s.laneFlash * 10) % 2 === 0);
      ctx.save(); if (on) glow(ctx, '#39ff14', 16);
      ctx.fillStyle = on ? '#39ff14' : '#1d4a12';
      ctx.beginPath(); ctx.arc(r.x, r.y, 7, 0, TAU); ctx.fill();
      noGlow(ctx); ctx.restore();
    });
    // moltiplicatore e punteggio
    label(ctx, `x${s.mult}`, 225, 150, s.mult > 1 ? '#39ff14' : '#4a6a42', 14, 'center');
    label(ctx, String(s.score).padStart(7, '0'), 14, 14, '#fff', 11);
    label(ctx, `PALLINE ${s.balls}`, SW - 14, 14, '#ffe100', 9, 'right');
    if (s.save > 0 && !s.inLane) label(ctx, 'SALVA PALLINA', 215, 760, '#00f0ff', 9, 'center');

    BUMPERS.forEach((bm, i) => drawBumper(ctx, bm, s.bumpFlash[i]));
    FLIPPERS.forEach((f, i) => drawFlipper(ctx, f, s.flip[i].angle, s.flip[i].omega !== 0));

    // molla
    const springY = BALL_HOME.y + R + 2 + s.charge * 22;
    ctx.fillStyle = s.charge > 0 ? '#ff2bd6' : '#7a1f6a';
    ctx.fillRect(LANE_X + 6, springY, LANE_OUT - LANE_X - 12, 8);
    ctx.strokeStyle = '#7a1f6a'; ctx.lineWidth = 2; ctx.beginPath();
    for (let y = springY + 8, k = 0; y < 788; y += 5, k++) ctx.lineTo(k % 2 ? LANE_X + 8 : LANE_OUT - 8, y);
    ctx.stroke();
    if (s.inLane && s.drained <= 0 && !s.over) {
      ctx.globalAlpha = 0.5 + 0.5 * Math.sin(s.t * 6);
      label(ctx, 'LANCIO', BALL_HOME.x, 620, '#ff2bd6', 7, 'center');
      ctx.globalAlpha = 1;
    }

    // pallina con scia
    if (s.drained <= 0 && !s.over) {
      s.trail.forEach((p, i) => {
        ctx.globalAlpha = (i / s.trail.length) * 0.25; ctx.fillStyle = '#00f0ff';
        ctx.beginPath(); ctx.arc(p.x, p.y, R * 0.8, 0, TAU); ctx.fill();
      });
      ctx.globalAlpha = 1;
      drawBall(ctx, s.ball.x, s.ball.y);
    }

    for (const f of s.fx) { ctx.globalAlpha = Math.min(1, f.life * 3); ctx.fillStyle = f.color; ctx.fillRect(f.x - 2, f.y - 2, 3, 3); }
    ctx.globalAlpha = 1;
    for (const tx of s.texts) {
      ctx.globalAlpha = Math.min(1, tx.life * 2);
      if (tx.small) label(ctx, tx.text, tx.x, tx.y, tx.color, tx.size, 'center');
      else { ctx.save(); glow(ctx, tx.color, 14); label(ctx, tx.text, 215, tx.y, tx.color, tx.size, 'center'); noGlow(ctx); ctx.restore(); }
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  const loop = createLoop(update, render);
  hooks.onLives?.(s.balls);
  render();
  return {
    start: () => loop.start(),
    stop: () => { loop.stop(); touchFlip.forEach((t) => t.clear()); touchLaunch = new Set(); },
    destroy: () => { loop.stop(); input.destroy(); pointers.destroy(); },
  };
}
