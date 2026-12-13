// ARMATA STELLARE - flipper di battaglia galattica, ambientazione originale pensata per lo smartphone.
// La flotta ribelle della Nebulosa di Vela attacca la corazzata ORDA NERA.
// Percorsi: orbita (corridoio a sinistra), rampa iperspaziale, squadriglia di 4 caccia (bersagli),
// hangar della corazzata (buca), corsie in alto con moltiplicatore, asteroidi (bumper), slingshot.
// Missioni: PATTUGLIA (3 orbite), INTERCETTA (abbatti la squadriglia), SALTO (3 rampe).
// Completate tutte e tre: ASSALTO ALLA CORAZZATA (super jackpot nell'hangar).
// Due rampe accendono l'ATTRACCO: 2 palline attraccate nell'hangar = MULTIBALL con jackpot sulla rampa.
import { createLoop, Input, glow, noGlow, sfx, bindPointers, buzz } from './engine.js';

export const SIZE = Object.freeze({ w: 450, h: 800 });
// pulsantiera touch sotto lo schermo (play.js): ogni tasto simula un tasto della tastiera
export const TOUCH_PAD = Object.freeze([
  { code: 'ArrowLeft', icon: 'left', color: '#ff8a00', wide: true, side: 'l' },
  { code: 'Space', label: 'LANCIO', color: '#3db8ff', wide: true, side: 'r' },
  { code: 'ArrowRight', icon: 'right', color: '#ff8a00', wide: true, side: 'r' },
]);

const SW = SIZE.w;
const SH = SIZE.h;
const TAU = Math.PI * 2;
const R = 9;
const GRAVITY = 1100;
const MAX_V = 1700;
const SUBSTEPS = 12;
const LANE_X = 398;
const LANE_OUT = 432;
const BALL_HOME = { x: (LANE_X + LANE_OUT) / 2, y: 748 };
const ORANGE = '#ff8a00';
const BLUE = '#3db8ff';
const RED = '#ff3355';
const GREEN = '#39ff14';

// ------------------------------ tavolo -------------------------------------
const SEGS = [];
const seg = (x1, y1, x2, y2, kind = 'wall', extra = {}) => SEGS.push({ x1, y1, x2, y2, kind, ...extra });
const ARC = { cx: (20 + LANE_OUT) / 2, cy: 210, r: (LANE_OUT - 20) / 2 };
(() => {
  let px = 20; let py = ARC.cy;
  for (let a = 190; a <= 360; a += 10) {
    const x = ARC.cx + Math.cos((a * Math.PI) / 180) * ARC.r; const y = ARC.cy + Math.sin((a * Math.PI) / 180) * ARC.r;
    seg(px, py, x, y); px = x; py = y;
  }
  seg(20, ARC.cy, 20, 600);
  seg(20, 600, 130, 700); // gli scivoli finiscono sul perno delle palette: niente tasche dove la pallina si ferma
  seg(LANE_X, 612, 300, 700);
  seg(LANE_X, 262, LANE_X, 790);
  seg(LANE_OUT, ARC.cy, LANE_OUT, 790);
  seg(LANE_X, BALL_HOME.y + R, LANE_OUT, BALL_HOME.y + R);
  seg(LANE_X, 262, LANE_OUT, 226, 'gate');
  // corridoio dell'orbita a sinistra: muro interno (la squadriglia e' montata sulla sua faccia destra)
  seg(58, 250, 58, 470);
  seg(58, 250, 82, 214);
  // slingshot
  seg(72, 512, 72, 586); seg(72, 586, 114, 616); seg(114, 616, 72, 512, 'sling');
  seg(358, 512, 358, 586); seg(358, 586, 316, 616); seg(316, 616, 358, 512, 'sling');
  // corsie in alto
  for (const x of [112, 187, 262, 337]) seg(x, 92, x, 128);
  // corridoio dell'orbita a destra (ingresso): il suo muro fa anche da lato destro dell'imbocco della rampa
  seg(362, 290, 362, 395);
  // imbocco della rampa iperspaziale
  seg(278, 382, 278, 412); seg(350, 382, 350, 412);
})();
// squadriglia: 4 caccia abbattibili sulla faccia del muro interno
const TARGETS = [0, 1, 2, 3].map((i) => ({ x: 61, y1: 292 + i * 32, y2: 314 + i * 32 }));
const BUMPERS = [{ x: 158, y: 250, r: 26 }, { x: 290, y: 250, r: 26 }, { x: 222, y: 332, r: 26 }];
const ROLLOVERS = [{ x: 150, y: 110 }, { x: 225, y: 110 }, { x: 300, y: 110 }];
const HANGAR = { x: 352, y: 186, r: 15 };
const RAMP_MOUTH = { x1: 282, x2: 346, y1: 380, y2: 404 };
// percorso (sopraelevato) della rampa: dall'imbocco, sopra la corazzata, giu' fino alla paletta sinistra
const RAMP_PATH = [[314, 392], [338, 250], [318, 150], [226, 92], [132, 150], [100, 260], [92, 420], [96, 560], [106, 650]];
const RAMP_TIME = 1.0;
const FLIP_LEN = 72;
const FLIP_R = 8;
const FLIPPERS = [
  { px: 130, py: 700, rest: 0.5, up: -0.45 },
  { px: 300, py: 700, rest: Math.PI - 0.5, up: Math.PI + 0.45 },
];
const MISSIONS = [
  { key: 'orbit', name: 'PATTUGLIA', need: 3 },
  { key: 'squad', name: 'INTERCETTA', need: 1 },
  { key: 'ramp', name: 'SALTO', need: 3 },
];

// orbita: su per il corridoio destro, sotto l'arco, giu' per il corridoio sinistro
const ORBIT_PATH = (() => {
  const pts = [[380, 380], [382, 240]];
  for (let a = 345; a >= 195; a -= 10) {
    const rr = ARC.r - 16;
    pts.push([ARC.cx + Math.cos((a * Math.PI) / 180) * rr, ARC.cy + Math.sin((a * Math.PI) / 180) * rr]);
  }
  pts.push([39, 260], [39, 470]);
  return pts;
})();
const ORBIT_TIME = 1.1;
function pathTool(path) {
  const len = [0];
  for (let i = 1; i < path.length; i++) len.push(len[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  return (f) => {
    const d = f * len[len.length - 1];
    let i = 1;
    while (i < len.length - 1 && len[i] < d) i++;
    const t = (d - len[i - 1]) / (len[i] - len[i - 1] || 1);
    return [path[i - 1][0] + (path[i][0] - path[i - 1][0]) * t, path[i - 1][1] + (path[i][1] - path[i - 1][1]) * t];
  };
}
const rampPoint = pathTool(RAMP_PATH);
const orbitPoint = pathTool(ORBIT_PATH);

function closest(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1; const dy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)));
  return [x1 + dx * t, y1 + dy * t];
}

// ------------------------------ disegno ------------------------------------
let tableCache = null;
function tableImage() {
  if (tableCache) return tableCache;
  const c = document.createElement('canvas');
  c.width = SW; c.height = SH;
  const g = c.getContext('2d');
  // spazio profondo con nebulosa e pianeta
  g.fillStyle = '#03010c'; g.fillRect(0, 0, SW, SH);
  const neb = g.createRadialGradient(120, 520, 10, 120, 520, 320);
  neb.addColorStop(0, 'rgba(61,184,255,0.22)'); neb.addColorStop(1, 'rgba(61,184,255,0)');
  g.fillStyle = neb; g.fillRect(0, 0, SW, SH);
  const neb2 = g.createRadialGradient(360, 300, 10, 360, 300, 260);
  neb2.addColorStop(0, 'rgba(255,51,85,0.16)'); neb2.addColorStop(1, 'rgba(255,51,85,0)');
  g.fillStyle = neb2; g.fillRect(0, 0, SW, SH);
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 160; i++) {
    const a = rnd(); g.fillStyle = a > 0.9 ? '#ffffff' : a > 0.6 ? '#9fd8ff' : '#55507a';
    g.fillRect(rnd() * SW, rnd() * SH, a > 0.9 ? 2 : 1, a > 0.9 ? 2 : 1);
  }
  const pl = g.createRadialGradient(196, 500, 6, 215, 520, 60);
  pl.addColorStop(0, '#ffcf8a'); pl.addColorStop(0.5, '#c4561a'); pl.addColorStop(1, '#2a0b05');
  g.fillStyle = pl; g.beginPath(); g.arc(215, 520, 52, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(255,207,138,0.5)'; g.lineWidth = 2;
  g.beginPath(); g.ellipse(215, 520, 86, 16, -0.25, 0, TAU); g.stroke();
  // corazzata ORDA NERA (sagoma originale) sotto l'arco
  g.save(); g.translate(226, 178);
  g.fillStyle = '#1c1f2e'; g.strokeStyle = '#4a5270'; g.lineWidth = 2;
  g.beginPath();
  g.moveTo(-96, 6); g.lineTo(-70, -14); g.lineTo(-22, -18); g.lineTo(-12, -30); g.lineTo(12, -30); g.lineTo(22, -18);
  g.lineTo(70, -14); g.lineTo(96, 6); g.lineTo(60, 18); g.lineTo(-60, 18); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = RED; for (let i = -4; i <= 4; i++) g.fillRect(i * 16 - 2, 2, 4, 3);
  g.fillStyle = BLUE; g.fillRect(-100, 2, 6, 8); g.fillRect(94, 2, 6, 8);
  g.restore();
  // rampa iperspaziale (sopraelevata, traslucida)
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = 'rgba(61,184,255,0.16)'; g.lineWidth = 30;
  g.beginPath(); RAMP_PATH.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
  g.shadowColor = BLUE; g.shadowBlur = 10; g.strokeStyle = 'rgba(61,184,255,0.55)'; g.lineWidth = 2;
  for (const off of [-15, 15]) {
    g.beginPath();
    RAMP_PATH.forEach(([x, y], i) => {
      const [nx, ny] = RAMP_PATH[Math.min(i + 1, RAMP_PATH.length - 1)]; const [qx, qy] = RAMP_PATH[Math.max(i - 1, 0)];
      const dx = nx - qx; const dy = ny - qy; const l = Math.hypot(dx, dy) || 1;
      const ox = (-dy / l) * off; const oy = (dx / l) * off;
      if (i) g.lineTo(x + ox, y + oy); else g.moveTo(x + ox, y + oy);
    });
    g.stroke();
  }
  g.restore();
  // muri
  g.save(); g.shadowColor = BLUE; g.shadowBlur = 12; g.lineCap = 'round';
  for (const s of SEGS) {
    if (s.kind === 'gate') continue;
    g.strokeStyle = s.kind === 'sling' ? ORANGE : '#7fd4ff';
    g.lineWidth = s.kind === 'sling' ? 5 : 4;
    g.beginPath(); g.moveTo(s.x1, s.y1); g.lineTo(s.x2, s.y2); g.stroke();
  }
  g.restore();
  // scritte del tavolo
  g.globalAlpha = 0.55; g.textAlign = 'center';
  g.font = '7px "Press Start 2P", monospace'; g.fillStyle = BLUE;
  g.font = '6px "Press Start 2P", monospace'; g.fillText('ORBITA', 380, 444);
  g.font = '7px "Press Start 2P", monospace';
  g.fillText('RAMPA', 314, 424);
  g.fillStyle = RED; g.fillText('HANGAR', HANGAR.x, HANGAR.y + 30);
  g.globalAlpha = 1;
  tableCache = c;
  return c;
}

function label(ctx, text, x, y, color, size = 12, align = 'left') {
  ctx.font = `${size}px "Press Start 2P", monospace`;
  ctx.textAlign = align; ctx.textBaseline = 'top';
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}

function drawFlipper(ctx, f, angle, on) {
  const tx = f.px + Math.cos(angle) * FLIP_LEN; const ty = f.py + Math.sin(angle) * FLIP_LEN;
  ctx.save(); glow(ctx, ORANGE, on ? 24 : 10);
  ctx.strokeStyle = ORANGE; ctx.lineCap = 'round'; ctx.lineWidth = FLIP_R * 2;
  ctx.beginPath(); ctx.moveTo(f.px, f.py); ctx.lineTo(tx, ty); ctx.stroke();
  noGlow(ctx);
  ctx.strokeStyle = '#ffe2b8'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(f.px, f.py); ctx.lineTo(tx, ty); ctx.stroke();
  ctx.restore();
}

// asteroidi (bumper): roccia irregolare con anello di energia
const ROCK = Array.from({ length: 11 }, (_, i) => 0.78 + 0.22 * Math.abs(Math.sin(i * 2.3)));
function drawAsteroid(ctx, b, flash, t) {
  ctx.save(); ctx.translate(b.x, b.y);
  glow(ctx, ORANGE, flash > 0 ? 34 : 12);
  ctx.strokeStyle = flash > 0 ? '#fff' : ORANGE; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, 0, b.r, 0, TAU); ctx.stroke();
  noGlow(ctx);
  ctx.rotate(t * 0.4);
  ctx.fillStyle = flash > 0 ? '#ffd9a8' : '#5b4a44';
  ctx.beginPath();
  ROCK.forEach((k, i) => { const a = (i / ROCK.length) * TAU; const rr = b.r * 0.78 * k; if (i) ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); });
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.arc(-5, -4, 4, 0, TAU); ctx.arc(6, 5, 3, 0, TAU); ctx.fill();
  ctx.restore();
}

// caccia nemico (bersaglio della squadriglia), visto dall'alto
function drawFighter(ctx, tg, up, lit) {
  const cy = (tg.y1 + tg.y2) / 2;
  ctx.save(); ctx.translate(tg.x + 8, cy);
  if (!up) {
    ctx.globalAlpha = 0.35; ctx.fillStyle = '#444';
    ctx.fillRect(-6, -2, 6, 4);
    ctx.restore(); return;
  }
  glow(ctx, lit ? GREEN : RED, 10);
  ctx.fillStyle = lit ? GREEN : RED;
  ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-6, -10); ctx.lineTo(-2, 0); ctx.lineTo(-6, 10); ctx.closePath(); ctx.fill();
  noGlow(ctx);
  ctx.fillStyle = '#fff'; ctx.fillRect(0, -1.5, 5, 3);
  ctx.restore();
}

function drawBall(ctx, x, y, scale = 1) {
  ctx.save(); glow(ctx, '#ffffff', 14);
  const r = R * scale;
  const g = ctx.createRadialGradient(x - 3, y - 3, 1, x, y, r);
  g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#8fa4c8');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  noGlow(ctx); ctx.restore();
}

export function drawPreview(ctx, w, h, t) {
  ctx.fillStyle = '#03010c'; ctx.fillRect(0, 0, w, h);
  const sc = Math.min(w / SW, h / SH);
  ctx.save();
  ctx.translate((w - SW * sc) / 2, (h - SH * sc) / 2); ctx.scale(sc, sc);
  ctx.drawImage(tableImage(), 0, 0);
  const pulse = Math.floor(t * 3) % 3;
  BUMPERS.forEach((b, i) => drawAsteroid(ctx, b, i === pulse ? 1 : 0, t));
  TARGETS.forEach((tg, i) => drawFighter(ctx, tg, true, (Math.floor(t * 4) % 4) === i));
  FLIPPERS.forEach((f, i) => drawFlipper(ctx, f, Math.sin(t * 4 + i * 2) > 0.6 ? f.up : f.rest, false));
  const [rx, ry] = rampPoint((t * 0.5) % 1);
  drawBall(ctx, rx, ry, 1.3);
  ctx.restore();
}

// ------------------------------ gioco --------------------------------------
export function createGame(canvas, hooks) {
  const ctx = canvas.getContext('2d');
  const input = new Input(canvas);
  const s = {
    t: 0, score: 0, ballsLeft: 3, mult: 1, lanes: [false, false, false],
    balls: [], charge: 0, charging: false, save: 0, over: false, drained: 0,
    flip: FLIPPERS.map((f) => ({ angle: f.rest, omega: 0, held: false })),
    targets: [true, true, true, true],
    prog: { orbit: 0, squad: 0, ramp: 0 }, done: [false, false, false], level: 1,
    assault: false, lockLit: false, locked: 0, rampsForLock: 0, multiball: false, jackpot: 10000,
    skillLane: -1, skillLive: false, saveGiven: false,
    bumpHits: 0, bonus: 0, nextBall: 100000, squadReset: 0,
    bumpFlash: [0, 0, 0], hangarFlash: 0, laneFlash: 0,
    fx: [], texts: [], banner: null, shake: 0,
  };
  const touchFlip = [new Set(), new Set()];
  let touchLaunch = new Set();

  const pointers = bindPointers(canvas, SW, SH, {
    down(p) {
      if (s.balls.some((b) => b.st === 'lane') && p.x > LANE_X - 10 && p.y > 300) { touchLaunch.add(p.id); p.launch = true; return; }
      p.side = p.x < SW / 2 ? 0 : 1;
      touchFlip[p.side].add(p.id);
    },
    up(p) {
      if (p.launch) touchLaunch.delete(p.id);
      else touchFlip[p.side]?.delete(p.id);
    },
  });

  // ------------------------------ punteggio e messaggi ----------------------
  function addScore(n, mult = true) {
    const pts = Math.round(n * (mult ? s.mult : 1));
    s.score += pts;
    hooks.onScore?.(s.score);
    if (s.score >= s.nextBall) {
      s.nextBall += 150000; s.ballsLeft += 1; hooks.onLives?.(s.ballsLeft);
      callout('PALLINA EXTRA!', GREEN);
    }
    return pts;
  }
  function burst(x, y, color, n = 10, speed = 220) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU; const v = 40 + Math.random() * speed;
      s.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.3 + Math.random() * 0.35, color });
    }
  }
  function callout(text, color, sub = '') {
    s.banner = { text, color, sub, life: 2.2 };
  }
  function floatPts(x, y, pts, color) {
    s.texts.push({ text: String(pts), color, x, y, life: 0.8 });
  }

  // ------------------------------ palline -----------------------------------
  function laneBall() {
    s.balls.push({ x: BALL_HOME.x, y: BALL_HOME.y, vx: 0, vy: 0, st: 'lane', trail: [], rt: 0, hold: 0 });
    s.skillLane = Math.floor(Math.random() * 3); s.skillLive = true;
  }
  const inPlay = () => s.balls.filter((b) => b.st !== 'gone');

  function ejectFromHangar(b, delay = 0) {
    b.st = 'held'; b.hold = delay; b.x = HANGAR.x; b.y = HANGAR.y; b.vx = 0; b.vy = 0;
  }

  // ------------------------------ regole ------------------------------------
  function missionProgress(key) {
    const i = MISSIONS.findIndex((m) => m.key === key);
    if (s.done[i] || s.assault) return;
    s.prog[key] += 1;
    if (s.prog[key] >= MISSIONS[i].need) {
      s.done[i] = true;
      const pts = addScore(5000 * s.level);
      callout(`MISSIONE ${MISSIONS[i].name}`, GREEN, `COMPLETATA +${pts}`);
      sfx('level'); buzz(40);
      if (s.done.every(Boolean)) {
        s.assault = true;
        callout('ASSALTO ALLA CORAZZATA', RED, "MISSIONI COMPLETATE: COLPISCI L'HANGAR!");
      }
    }
  }

  function onOrbit(b) {
    b.st = 'orbit'; b.rt = 0;
    const pts = addScore(2000);
    callout('ORBITA', BLUE, `+${pts}`); sfx('ufo');
    missionProgress('orbit');
  }

  function onRamp(b) {
    b.st = 'ramp'; b.rt = 0;
    sfx('jump'); buzz(15);
    if (s.multiball) {
      const pts = addScore(s.jackpot, false);
      callout('JACKPOT!', '#ffe100', `+${pts}`); sfx('quad'); buzz(60);
      s.jackpot += 5000;
      return;
    }
    const pts = addScore(1500);
    missionProgress('ramp');
    s.rampsForLock += 1;
    if (!s.lockLit && s.rampsForLock >= 2) {
      s.lockLit = true; s.rampsForLock = 0;
      callout('ATTRACCO PRONTO', BLUE, "ENTRA NELL'HANGAR");
    } else if (!s.banner || s.banner.life < 1.6) callout('SALTO IPERSPAZIALE', BLUE, `+${pts}`);
  }

  function onHangar(b) {
    s.hangarFlash = 1; burst(HANGAR.x, HANGAR.y, RED, 16); buzz(30);
    if (s.assault) {
      const pts = addScore(50000 * s.level, false);
      callout('CORAZZATA DISTRUTTA!', '#ffe100', `SUPER JACKPOT +${pts}`); sfx('quad'); buzz(150); s.shake = 0.8;
      for (let i = 0; i < 6; i++) burst(226 + (Math.random() - 0.5) * 180, 175 + (Math.random() - 0.5) * 40, i % 2 ? ORANGE : RED, 20, 300);
      s.assault = false; s.done = [false, false, false]; s.prog = { orbit: 0, squad: 0, ramp: 0 }; s.level += 1;
      s.targets = [true, true, true, true];
      ejectFromHangar(b, 1.5);
      return;
    }
    if (s.lockLit && !s.multiball) {
      s.locked += 1; s.lockLit = false;
      if (s.locked >= 2) {
        // multiball: le palline attraccate ripartono insieme a questa
        s.locked = 0; s.multiball = true; s.jackpot = 10000; s.save = 10;
        callout('MULTIBALL!', '#ffe100', 'JACKPOT SULLA RAMPA'); sfx('level'); buzz(100);
        ejectFromHangar(b, 0.6);
        for (let i = 0; i < 2; i++) {
          s.balls.push({ x: HANGAR.x, y: HANGAR.y, vx: 0, vy: 0, st: 'held', hold: 1.2 + i * 0.6, trail: [], rt: 0 });
        }
        return;
      }
      callout(`PALLINA ATTRACCATA ${s.locked}`, BLUE, 'NUOVA PALLINA AL LANCIO');
      sfx('bonus');
      b.st = 'gone';
      laneBall();
      return;
    }
    const pts = addScore(2500);
    callout('HANGAR', RED, `+${pts}`); sfx('bonus');
    ejectFromHangar(b, 1.0);
  }

  function onTarget(i) {
    s.targets[i] = false;
    const pts = addScore(500);
    floatPts(TARGETS[i].x + 20, TARGETS[i].y1, pts, GREEN);
    sfx('boom'); burst(TARGETS[i].x + 8, (TARGETS[i].y1 + TARGETS[i].y2) / 2, RED, 12);
    if (s.targets.every((t) => !t)) {
      const p2 = addScore(5000);
      callout('SQUADRIGLIA ABBATTUTA', GREEN, `+${p2}`);
      missionProgress('squad');
      s.squadReset = 1.5; // la squadriglia torna dopo un attimo
    }
  }

  function onRollover(i) {
    if (s.skillLive) {
      s.skillLive = false;
      if (i === s.skillLane) { const pts = addScore(10000, false); callout("TIRO D'ASSO!", '#ffe100', `+${pts}`); sfx('bonus'); }
    }
    if (s.lanes[i]) { addScore(100); return; }
    s.lanes[i] = true; addScore(500); sfx('jump');
    if (s.lanes.every(Boolean)) {
      s.mult = Math.min(5, s.mult + 1); s.lanes = [false, false, false]; s.laneFlash = 1;
      addScore(2000); callout(`MOLTIPLICATORE x${s.mult}`, GREEN); sfx('level');
    }
  }

  function loseBall() {
    // bonus di fine pallina
    const bonus = addScore(s.bonus, true);
    s.bonus = 0;
    s.ballsLeft -= 1; hooks.onLives?.(s.ballsLeft);
    s.shake = 0.4; sfx('hit'); buzz(80);
    s.mult = 1; s.lanes = [false, false, false]; s.lockLit = false;
    if (s.ballsLeft <= 0) { s.over = true; callout('FINE MISSIONE', RED, `BONUS +${bonus}`); sfx('over'); hooks.onGameOver?.(s.score); return; }
    callout(`BONUS +${bonus}`, ORANGE, `PALLINE ${s.ballsLeft}`);
    s.drained = 1.4;
  }

  function drain(b) {
    b.st = 'gone';
    if (s.save > 0) {
      callout('SCUDO DEFLETTORE', BLUE, 'PALLINA SALVATA'); sfx('bonus');
      if (s.multiball) ejectFromHangar(b, 0.5); else { s.save = 0; laneBall(); }
      return;
    }
    const left = s.balls.filter((x) => x.st !== 'gone' && x !== b);
    if (left.length) {
      if (s.multiball && left.length === 1) { s.multiball = false; callout('FINE MULTIBALL', ORANGE); }
      return;
    }
    s.multiball = false;
    loseBall();
  }

  // ------------------------------ fisica ------------------------------------
  function collideSeg(b, sg) {
    if (sg.kind === 'gate' && b.st === 'lane') return;
    const [cx, cy] = closest(b.x, b.y, sg.x1, sg.y1, sg.x2, sg.y2);
    let dx = b.x - cx; let dy = b.y - cy;
    const d = Math.hypot(dx, dy);
    if (d >= R || d === 0) return;
    dx /= d; dy /= d;
    b.x = cx + dx * R; b.y = cy + dy * R;
    const vn = b.vx * dx + b.vy * dy;
    if (vn < 0) {
      b.vx -= 1.45 * vn * dx; b.vy -= 1.45 * vn * dy;
      if (sg.kind === 'sling' && -vn > 80) {
        b.vx += dx * 520; b.vy += dy * 520;
        addScore(50); s.bonus += 50; sfx('block'); burst(cx, cy, ORANGE, 8);
      }
    }
  }

  function collideTargets(b) {
    TARGETS.forEach((tg, i) => {
      if (!s.targets[i]) return;
      const [cx, cy] = closest(b.x, b.y, tg.x, tg.y1, tg.x, tg.y2);
      const dx = b.x - cx; const dy = b.y - cy; const d = Math.hypot(dx, dy);
      if (d >= R + 3 || d === 0) return;
      const nx = dx / d; const ny = dy / d;
      b.x = cx + nx * (R + 3); b.y = cy + ny * (R + 3);
      const vn = b.vx * nx + b.vy * ny;
      if (vn < 0) { b.vx -= 1.5 * vn * nx; b.vy -= 1.5 * vn * ny; }
      onTarget(i);
    });
  }

  function collideFlipper(b, f, st) {
    const tx = f.px + Math.cos(st.angle) * FLIP_LEN; const ty = f.py + Math.sin(st.angle) * FLIP_LEN;
    const [cx, cy] = closest(b.x, b.y, f.px, f.py, tx, ty);
    let dx = b.x - cx; let dy = b.y - cy;
    const d = Math.hypot(dx, dy);
    const min = R + FLIP_R;
    if (d >= min || d === 0) return;
    dx /= d; dy /= d;
    b.x = cx + dx * min; b.y = cy + dy * min;
    const svx = -st.omega * (cy - f.py); const svy = st.omega * (cx - f.px);
    const rvx = b.vx - svx; const rvy = b.vy - svy;
    const vn = rvx * dx + rvy * dy;
    if (vn < 0) { b.vx = svx + rvx - 1.3 * vn * dx; b.vy = svy + rvy - 1.3 * vn * dy; }
  }

  function stepBall(b, dt) {
    if (b.st === 'lane' && b.y > BALL_HOME.y - 2 && Math.abs(b.vy) < 30) { b.vy = 0; b.y = BALL_HOME.y; return; }
    b.vy += GRAVITY * dt;
    b.vx *= 0.9997; b.vy *= 0.9997;
    const v = Math.hypot(b.vx, b.vy);
    if (v > MAX_V) { b.vx *= MAX_V / v; b.vy *= MAX_V / v; }
    const py = b.y;
    b.x += b.vx * dt; b.y += b.vy * dt;
    for (const sg of SEGS) collideSeg(b, sg);
    collideTargets(b);
    FLIPPERS.forEach((f, i) => collideFlipper(b, f, s.flip[i]));
    BUMPERS.forEach((bm, i) => {
      const dx = b.x - bm.x; const dy = b.y - bm.y; const d = Math.hypot(dx, dy);
      if (d < bm.r + R && d > 0) {
        const nx = dx / d; const ny = dy / d;
        b.x = bm.x + nx * (bm.r + R); b.y = bm.y + ny * (bm.r + R);
        const out = Math.max(560, Math.hypot(b.vx, b.vy) * 0.9);
        b.vx = nx * out; b.vy = ny * out;
        if (s.bumpFlash[i] <= 0.05) {
          const pts = addScore(100); s.bonus += 100; s.bumpHits += 1;
          floatPts(bm.x, bm.y - 34, pts, ORANGE);
          sfx('pickup'); buzz(10); burst(bm.x + nx * bm.r, bm.y + ny * bm.r, ORANGE, 10);
          if (s.bumpHits % 25 === 0) { const p2 = addScore(5000); callout('CAMPO DI ASTEROIDI', ORANGE, `+${p2}`); }
        }
        s.bumpFlash[i] = 0.12;
      }
    });
    if (b.st === 'lane' && b.y < 215) b.st = 'play';
    if (b.st !== 'play') return;
    // orbita: sale veloce in un corridoio laterale, gira sotto l'arco e scende dall'altro
    if (b.x > 362 && b.x < LANE_X && b.y > 290 && b.y < 385 && b.vy < -420) { onOrbit(b); return; }
    // rampa: imbocco attraversato verso l'alto con abbastanza velocita'
    if (b.x > RAMP_MOUTH.x1 && b.x < RAMP_MOUTH.x2 && py >= RAMP_MOUTH.y2 - 4 && b.y < RAMP_MOUTH.y2 && b.vy < -320) { onRamp(b); return; }
    // hangar
    if (Math.hypot(b.x - HANGAR.x, b.y - HANGAR.y) < HANGAR.r - 2) { onHangar(b); return; }
    ROLLOVERS.forEach((r, i) => {
      const inside = Math.abs(b.x - r.x) < 16 && Math.abs(b.y - r.y) < 14;
      if (inside && !b[`ro${i}`]) onRollover(i);
      b[`ro${i}`] = inside;
    });
    if (b.y > SH + 20) drain(b);
  }

  function collideBalls(list) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i]; const c = list[j];
        const dx = c.x - a.x; const dy = c.y - a.y; const d = Math.hypot(dx, dy);
        if (d === 0 || d >= R * 2) continue;
        const nx = dx / d; const ny = dy / d; const push = (R * 2 - d) / 2;
        a.x -= nx * push; a.y -= ny * push; c.x += nx * push; c.y += ny * push;
        const rv = (c.vx - a.vx) * nx + (c.vy - a.vy) * ny;
        if (rv < 0) { a.vx += rv * nx; a.vy += rv * ny; c.vx -= rv * nx; c.vy -= rv * ny; }
      }
    }
  }

  function update(dt) {
    s.t += dt;
    s.shake = Math.max(0, s.shake - dt);
    s.save = Math.max(0, s.save - dt);
    s.laneFlash = Math.max(0, s.laneFlash - dt);
    s.hangarFlash = Math.max(0, s.hangarFlash - dt);
    if (s.squadReset > 0) { s.squadReset -= dt; if (s.squadReset <= 0) s.targets = [true, true, true, true]; }
    for (let i = 0; i < 3; i++) s.bumpFlash[i] = Math.max(0, s.bumpFlash[i] - dt);
    for (const f of s.fx) { f.x += f.vx * dt; f.y += f.vy * dt; f.life -= dt; }
    s.fx = s.fx.filter((f) => f.life > 0);
    for (const tx of s.texts) { tx.life -= dt; tx.y -= 40 * dt; }
    s.texts = s.texts.filter((tx) => tx.life > 0);
    if (s.banner) { s.banner.life -= dt; if (s.banner.life <= 0) s.banner = null; }
    if (s.over) { input.endFrame(); return; }
    if (s.drained > 0) {
      s.drained -= dt;
      if (s.drained <= 0) { s.balls = []; s.saveGiven = false; laneBall(); }
      input.endFrame();
      return;
    }
    if (!s.balls.length) laneBall();

    // palette (con cambio corsia: premendo si spostano le corsie accese)
    FLIPPERS.forEach((f, i) => {
      const st = s.flip[i];
      const held = i === 0
        ? input.isDown('ArrowLeft', 'KeyZ', 'ShiftLeft') || touchFlip[0].size > 0
        : input.isDown('ArrowRight', 'KeyM', 'ShiftRight', 'Slash') || touchFlip[1].size > 0;
      if (held && !st.held) {
        sfx('move');
        const l = s.lanes;
        s.lanes = i === 0 ? [l[1], l[2], l[0]] : [l[2], l[0], l[1]];
      }
      st.held = held;
    });

    // molla di lancio
    const launchHeld = input.isDown('Space', 'ArrowDown', 'Enter') || touchLaunch.size > 0;
    const laneB = s.balls.find((b) => b.st === 'lane' && b.y >= BALL_HOME.y - 2 && Math.abs(b.vy) < 30);
    if (laneB && launchHeld) { s.charging = true; s.charge = Math.min(1, s.charge + dt * 1.2); }
    else if (s.charging) {
      s.charging = false;
      if (laneB) {
        laneB.vy = -(1320 + 360 * s.charge);
        if (!s.multiball && !s.saveGiven) { s.save = 7; s.saveGiven = true; } // scudo una sola volta per pallina
        sfx('jump'); buzz(20);
      }
      s.charge = 0;
    }

    // palline nell'hangar e sulla rampa
    for (const b of s.balls) {
      if (b.st === 'held') {
        b.hold -= dt;
        if (b.hold <= 0) { b.st = 'play'; b.x = HANGAR.x - 18; b.y = HANGAR.y + 14; b.vx = -280 - Math.random() * 120; b.vy = 220; sfx('drop'); }
      } else if (b.st === 'ramp') {
        b.rt += dt / RAMP_TIME;
        const [x, y] = rampPoint(Math.min(1, b.rt));
        b.x = x; b.y = y;
        if (b.rt >= 1) { b.st = 'play'; b.vx = 70; b.vy = 260; }
      } else if (b.st === 'orbit') {
        b.rt += dt / ORBIT_TIME;
        const [x, y] = orbitPoint(Math.min(1, b.rt));
        b.x = x; b.y = y;
        if (b.rt >= 1) { b.st = 'play'; b.vx = 20; b.vy = 420; }
      }
    }

    const sub = dt / SUBSTEPS;
    for (let k = 0; k < SUBSTEPS; k++) {
      FLIPPERS.forEach((f, i) => {
        const st = s.flip[i];
        const target = st.held ? f.up : f.rest;
        const speed = st.held ? 20 : 11;
        const diff = target - st.angle;
        const stepA = Math.sign(diff) * Math.min(Math.abs(diff), speed * sub);
        st.angle += stepA; st.omega = stepA / sub;
      });
      const moving = s.balls.filter((b) => b.st === 'play' || b.st === 'lane');
      for (const b of moving) stepBall(b, sub);
      if (moving.length > 1) collideBalls(moving.filter((b) => b.st === 'play'));
      if (s.over || s.drained > 0) break;
    }
    s.balls = s.balls.filter((b) => b.st !== 'gone');
    for (const b of s.balls) { b.trail.push({ x: b.x, y: b.y }); if (b.trail.length > 8) b.trail.shift(); }
    input.endFrame();
  }

  // ------------------------------ rendering ---------------------------------
  function render() {
    ctx.save();
    if (s.shake > 0) ctx.translate((Math.random() - 0.5) * 14 * s.shake, (Math.random() - 0.5) * 14 * s.shake);
    ctx.drawImage(tableImage(), 0, 0);
    const blink = Math.floor(s.t * 6) % 2 === 0;

    // corsie in alto (quella del tiro d'asso lampeggia)
    ROLLOVERS.forEach((r, i) => {
      const on = s.lanes[i] || (s.laneFlash > 0 && blink) || (s.skillLive && i === s.skillLane && blink);
      ctx.save(); if (on) glow(ctx, GREEN, 16);
      ctx.fillStyle = on ? GREEN : '#1d4a12';
      ctx.beginPath(); ctx.arc(r.x, r.y, 7, 0, TAU); ctx.fill();
      noGlow(ctx); ctx.restore();
    });
    label(ctx, `x${s.mult}`, 226, 136, s.mult > 1 ? GREEN : '#4a6a42', 11, 'center');

    // hangar della corazzata
    const hangarHot = s.assault || (s.lockLit && !s.multiball);
    ctx.save(); glow(ctx, RED, s.hangarFlash > 0 || (hangarHot && blink) ? 26 : 8);
    ctx.fillStyle = '#0a0004'; ctx.strokeStyle = hangarHot ? (s.assault ? RED : BLUE) : '#7a2030'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(HANGAR.x, HANGAR.y, HANGAR.r, 0, TAU); ctx.fill(); ctx.stroke();
    noGlow(ctx); ctx.restore();
    if (hangarHot && blink) label(ctx, s.assault ? 'ASSALTO' : 'ATTRACCO', HANGAR.x, HANGAR.y - 32, s.assault ? RED : BLUE, 7, 'center');

    // freccia della rampa (accesa quando vale di piu')
    const rampHot = s.multiball || (!s.lockLit && s.rampsForLock === 1);
    ctx.fillStyle = rampHot && blink ? '#ffe100' : 'rgba(61,184,255,0.5)';
    ctx.beginPath(); ctx.moveTo(314, 360); ctx.lineTo(304, 376); ctx.lineTo(324, 376); ctx.fill();
    // freccia dell'orbita
    ctx.fillStyle = !s.done[0] && blink ? BLUE : 'rgba(61,184,255,0.4)';
    ctx.beginPath(); ctx.moveTo(380, 410); ctx.lineTo(371, 426); ctx.lineTo(389, 426); ctx.fill();

    BUMPERS.forEach((bm, i) => drawAsteroid(ctx, bm, s.bumpFlash[i], s.t));
    TARGETS.forEach((tg, i) => drawFighter(ctx, tg, s.targets[i], false));
    FLIPPERS.forEach((f, i) => drawFlipper(ctx, f, s.flip[i].angle, s.flip[i].held));

    // pannello missioni (sopra il pianeta)
    MISSIONS.forEach((m, i) => {
      const x = 92 + i * 92; const y = 432;
      const done = s.done[i];
      ctx.fillStyle = done ? GREEN : s.assault ? RED : 'rgba(255,255,255,0.08)';
      ctx.fillRect(x - 40, y, 80, 18);
      label(ctx, m.name, x, y + 5, done ? '#03010c' : '#cfe8ff', 6, 'center');
      const p = Math.min(m.need, s.prog[m.key]);
      if (m.need > 1) for (let k = 0; k < m.need; k++) { ctx.fillStyle = k < p || done ? GREEN : '#333'; ctx.fillRect(x - 12 + k * 10, y + 22, 7, 3); }
    });
    // spie d'attracco
    for (let k = 0; k < 2; k++) {
      ctx.fillStyle = k < s.locked ? BLUE : '#1b2a3a';
      ctx.beginPath(); ctx.arc(205 + k * 20, 600, 5, 0, TAU); ctx.fill();
    }

    // molla
    const springY = BALL_HOME.y + R + 2 + s.charge * 22;
    ctx.fillStyle = s.charge > 0 ? BLUE : '#1f4a66';
    ctx.fillRect(LANE_X + 6, springY, LANE_OUT - LANE_X - 12, 8);
    ctx.strokeStyle = '#1f4a66'; ctx.lineWidth = 2; ctx.beginPath();
    for (let y = springY + 8, k = 0; y < 788; y += 5, k++) ctx.lineTo(k % 2 ? LANE_X + 8 : LANE_OUT - 8, y);
    ctx.stroke();

    // palline (quella sulla rampa e' sopraelevata: piu' grande)
    if (s.drained <= 0) {
      for (const b of s.balls) {
        if (b.st === 'gone' || b.st === 'held') continue;
        b.trail.forEach((p, i) => {
          ctx.globalAlpha = (i / b.trail.length) * 0.25; ctx.fillStyle = BLUE;
          ctx.beginPath(); ctx.arc(p.x, p.y, R * 0.8, 0, TAU); ctx.fill();
        });
        ctx.globalAlpha = 1;
        drawBall(ctx, b.x, b.y, b.st === 'ramp' ? 1.35 : 1);
      }
    }

    for (const f of s.fx) { ctx.globalAlpha = Math.min(1, f.life * 3); ctx.fillStyle = f.color; ctx.fillRect(f.x - 2, f.y - 2, 3, 3); }
    ctx.globalAlpha = 1;
    for (const tx of s.texts) { ctx.globalAlpha = Math.min(1, tx.life * 2); label(ctx, tx.text, tx.x, tx.y, tx.color, 9, 'center'); }
    ctx.globalAlpha = 1;

    // intestazione
    label(ctx, String(s.score).padStart(8, '0'), 14, 14, '#fff', 11);
    label(ctx, `PALLINE ${s.ballsLeft}`, SW - 14, 14, ORANGE, 9, 'right');
    if (s.save > 0 && s.balls.some((b) => b.st === 'play')) label(ctx, 'SCUDO DEFLETTORE', 215, 762, BLUE, 8, 'center');
    if (s.balls.some((b) => b.st === 'lane') && s.drained <= 0 && !s.over && blink) label(ctx, 'LANCIO', BALL_HOME.x, 620, BLUE, 7, 'center');

    // messaggio grande
    if (s.banner) {
      const a = Math.min(1, s.banner.life * 2);
      ctx.globalAlpha = a * 0.75; ctx.fillStyle = '#03010c'; ctx.fillRect(40, 466, 350, 50);
      ctx.globalAlpha = a;
      ctx.save(); glow(ctx, s.banner.color, 14);
      label(ctx, s.banner.text, 215, 474, s.banner.color, s.banner.text.length > 16 ? 10 : 13, 'center');
      noGlow(ctx); ctx.restore();
      if (s.banner.sub) label(ctx, s.banner.sub, 215, 498, "#ffffff", s.banner.sub.length > 30 ? 6 : 8, 'center');
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  const loop = createLoop(update, render);
  hooks.onLives?.(s.ballsLeft);
  laneBall();
  callout('ARMATA STELLARE', ORANGE, 'TIENI PREMUTO LANCIO');
  render();
  return {
    start: () => loop.start(),
    stop: () => { loop.stop(); touchFlip.forEach((t) => t.clear()); touchLaunch = new Set(); },
    destroy: () => { loop.stop(); input.destroy(); pointers.destroy(); },
  };
}
