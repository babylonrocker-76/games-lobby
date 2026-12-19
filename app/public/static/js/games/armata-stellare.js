// ARMATA STELLARE - flipper di battaglia galattica, ambientazione originale pensata per lo smartphone.
// La flotta ribelle della Nebulosa di Vela attacca la corazzata ORDA NERA.
// Percorsi: orbita (e orbita inversa) con spinner, rampa iperspaziale, tunnel WARP a portali,
// squadriglia di 4 caccia (bersagli), hangar della corazzata (buca), corsie in alto, asteroidi, slingshot.
// Missioni: PATTUGLIA (3 orbite), INTERCETTA (squadriglia), SALTO (3 rampe), WARP (2 tunnel), METEORE (40 asteroidi).
// Tutte e cinque: ASSALTO ALLA CORAZZATA (super jackpot nell'hangar), poi si sale di grado.
// Ogni missione vale un CRISTALLO; con 5 cristalli l'hangar scatena la TEMPESTA STELLARE: multiball a 5 palline.
// Altri bonus: multiball a 3 (attracco), ANOMALIA a tempo dopo il warp, combo, pioggia di meteore,
// scudo ricaricato, pallina extra accesa dalla combo x4, tiro d'asso, moltiplicatore fino a x5.
import { createLoop, Input, glow, noGlow, bindPointers, buzz } from './engine.js';
import { createPinballAudio } from './pinball-audio.js?v=1';
import { POSTER_H, seeded, cachedLayer, fitFont, drawLogo, drawPlate, drawCabinet, cabinetLayout, scanlines, vignette, throttled } from './pinball-poster.js?v=1';

export const SIZE = Object.freeze({ w: 450, h: 800 });
// pulsantiera touch sotto lo schermo (play.js): una barra a tutta larghezza, meta' sinistra = paletta sinistra,
// meta' destra = paletta destra (un pollice per parte); quando la pallina aspetta, la barra diventa il LANCIO
export const TOUCH_PAD = Object.freeze([
  { flipbar: true,
    l: { code: 'ArrowLeft', label: 'SINISTRA', color: '#ff8a00' },
    r: { code: 'ArrowRight', label: 'DESTRA', color: '#ff8a00' },
    c: { code: 'Space', label: 'LANCIO', color: '#3db8ff' } },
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
const GOLD = '#ffe100';
const VIOLET = '#c86bff';
const RANKS = ['CADETTO', 'PILOTA', 'CAPITANO', 'COMMODORO', 'AMMIRAGLIO', 'LEGGENDA'];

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
  // gli scivoli arrivano tangenti al perno delle palette: niente tasche dove la pallina si ferma
  seg(20, 600, 135.4, 694.1);
  seg(LANE_X, 612, 294.7, 694);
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
  // imbocco del tunnel warp (al centro, sotto l'asteroide basso)
  seg(202, 382, 202, 412); seg(240, 382, 240, 412);
})();
// squadriglia: 4 caccia abbattibili sulla faccia del muro interno
const TARGETS = [0, 1, 2, 3].map((i) => ({ x: 61, y1: 292 + i * 32, y2: 314 + i * 32 }));
const BUMPERS = [{ x: 158, y: 250, r: 26 }, { x: 290, y: 250, r: 26 }, { x: 222, y: 332, r: 26 }];
const ROLLOVERS = [{ x: 150, y: 110 }, { x: 225, y: 110 }, { x: 300, y: 110 }];
const HANGAR = { x: 352, y: 186, r: 15 };
const RAMP_MOUTH = { x1: 282, x2: 346, y1: 380, y2: 404 };
const WARP_MOUTH = { x1: 205, x2: 237, y2: 404 };
const WARP_OUT = { x: 226, y: 212 }; // il portale d'uscita si apre sotto la pancia della corazzata
const WARP_TIME = 0.8;
const SPINNER = { x: 380, y: 330 };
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
  { key: 'warp', name: 'WARP', need: 2 },
  { key: 'meteor', name: 'METEORE', need: 40 },
];
const freshProg = () => ({ orbit: 0, squad: 0, ramp: 0, warp: 0, meteor: 0 });

// orbita: su per il corridoio destro, sotto l'arco, giu' per il corridoio sinistro (al contrario per l'inversa)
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
// fondo (spazio e nebulose) e sovrapposizione del tavolo sono separati: in mezzo scorrono le stelle
let bgCache = null;
function bgImage() {
  if (bgCache) return bgCache;
  const c = document.createElement('canvas');
  c.width = SW; c.height = SH;
  const g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, SH);
  sky.addColorStop(0, '#05021a'); sky.addColorStop(0.55, '#03010c'); sky.addColorStop(1, '#0a0312');
  g.fillStyle = sky; g.fillRect(0, 0, SW, SH);
  const nebula = (x, y, r, rgb, a) => {
    const n = g.createRadialGradient(x, y, 4, x, y, r);
    n.addColorStop(0, `rgba(${rgb},${a})`); n.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = n; g.fillRect(0, 0, SW, SH);
  };
  nebula(120, 520, 320, '61,184,255', 0.2);
  nebula(360, 300, 260, '255,51,85', 0.15);
  nebula(240, 120, 200, '200,107,255', 0.14);
  nebula(330, 680, 180, '255,138,0', 0.08);
  bgCache = c;
  return c;
}

const STARS = (() => {
  let seed = 11;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  return Array.from({ length: 110 }, () => ({ x: rnd() * SW, y: rnd() * SH, z: 0.2 + rnd() * 0.8, tw: rnd() * TAU }));
})();
function drawStars(ctx, t, warp = 0) {
  for (const st of STARS) {
    const y = (st.y + t * (8 + 26 * st.z) * (1 + warp * 6)) % SH;
    const a = 0.35 + 0.45 * st.z * (0.75 + 0.25 * Math.sin(t * 3 + st.tw));
    ctx.globalAlpha = a;
    ctx.fillStyle = st.z > 0.85 ? '#ffffff' : st.z > 0.5 ? '#9fd8ff' : '#7a74b0';
    const sz = st.z > 0.85 ? 2 : 1;
    ctx.fillRect(st.x, y, sz, sz + warp * 10 * st.z);
  }
  ctx.globalAlpha = 1;
}

function offsetPath(g, path, off) {
  g.beginPath();
  path.forEach(([x, y], i) => {
    const [nx, ny] = path[Math.min(i + 1, path.length - 1)]; const [qx, qy] = path[Math.max(i - 1, 0)];
    const dx = nx - qx; const dy = ny - qy; const l = Math.hypot(dx, dy) || 1;
    const ox = (-dy / l) * off; const oy = (dx / l) * off;
    if (i) g.lineTo(x + ox, y + oy); else g.moveTo(x + ox, y + oy);
  });
}

let tableCache = null;
function tableImage() {
  if (tableCache) return tableCache;
  const c = document.createElement('canvas');
  c.width = SW; c.height = SH;
  const g = c.getContext('2d');
  // pianeta con anelli
  const pl = g.createRadialGradient(196, 500, 6, 215, 520, 60);
  pl.addColorStop(0, '#ffcf8a'); pl.addColorStop(0.5, '#c4561a'); pl.addColorStop(1, '#2a0b05');
  g.fillStyle = pl; g.beginPath(); g.arc(215, 520, 52, 0, TAU); g.fill();
  g.save(); g.beginPath(); g.arc(215, 520, 52, 0, TAU); g.clip();
  g.strokeStyle = 'rgba(80,20,0,0.35)'; g.lineWidth = 4;
  for (let k = -3; k <= 3; k++) { g.beginPath(); g.ellipse(215, 520 + k * 14, 60, 6, -0.25, 0, TAU); g.stroke(); }
  g.restore();
  g.strokeStyle = 'rgba(255,207,138,0.55)'; g.lineWidth = 2;
  g.beginPath(); g.ellipse(215, 520, 86, 16, -0.25, 0, TAU); g.stroke();
  g.strokeStyle = 'rgba(255,207,138,0.25)'; g.lineWidth = 5;
  g.beginPath(); g.ellipse(215, 520, 96, 19, -0.25, 0, TAU); g.stroke();
  // corazzata ORDA NERA (sagoma originale) sotto l'arco
  g.save(); g.translate(226, 178);
  const hull = g.createLinearGradient(0, -30, 0, 18);
  hull.addColorStop(0, '#3a4058'); hull.addColorStop(1, '#141724');
  g.fillStyle = hull; g.strokeStyle = '#5a6488'; g.lineWidth = 2;
  g.beginPath();
  g.moveTo(-96, 6); g.lineTo(-70, -14); g.lineTo(-22, -18); g.lineTo(-12, -30); g.lineTo(12, -30); g.lineTo(22, -18);
  g.lineTo(70, -14); g.lineTo(96, 6); g.lineTo(60, 18); g.lineTo(-60, 18); g.closePath(); g.fill(); g.stroke();
  g.strokeStyle = 'rgba(127,212,255,0.25)'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(-70, -6); g.lineTo(70, -6); g.moveTo(-50, 10); g.lineTo(50, 10); g.stroke();
  g.fillStyle = '#5a6488'; g.fillRect(-8, -38, 16, 8); g.fillRect(-2, -46, 4, 8);
  g.restore();
  // rampa iperspaziale (sopraelevata, traslucida)
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = 'rgba(61,184,255,0.14)'; g.lineWidth = 30;
  g.beginPath(); RAMP_PATH.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
  g.shadowColor = BLUE; g.shadowBlur = 10; g.strokeStyle = 'rgba(61,184,255,0.6)'; g.lineWidth = 2;
  for (const off of [-15, 15]) { offsetPath(g, RAMP_PATH, off); g.stroke(); }
  g.restore();
  // corridoio dell'orbita (guida tratteggiata)
  g.save(); g.setLineDash([3, 7]); g.strokeStyle = 'rgba(61,184,255,0.35)'; g.lineWidth = 2;
  g.beginPath(); ORBIT_PATH.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
  g.restore();
  // muri: alone + filo metallico
  g.save(); g.lineCap = 'round';
  for (const s of SEGS) {
    if (s.kind === 'gate') continue;
    g.shadowColor = s.kind === 'sling' ? ORANGE : BLUE; g.shadowBlur = 12;
    g.strokeStyle = s.kind === 'sling' ? ORANGE : '#4fb6ee';
    g.lineWidth = s.kind === 'sling' ? 6 : 5;
    g.beginPath(); g.moveTo(s.x1, s.y1); g.lineTo(s.x2, s.y2); g.stroke();
  }
  g.shadowBlur = 0;
  for (const s of SEGS) {
    if (s.kind === 'gate') continue;
    g.strokeStyle = s.kind === 'sling' ? '#ffe2b8' : '#d8f2ff'; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(s.x1, s.y1); g.lineTo(s.x2, s.y2); g.stroke();
  }
  g.restore();
  // scritte del tavolo
  g.globalAlpha = 0.6; g.textAlign = 'center'; g.textBaseline = 'top';
  g.font = '6px "Press Start 2P", monospace';
  g.fillStyle = BLUE; g.fillText('ORBITA', 380, 416); g.fillText('RAMPA', 314, 416);
  g.fillStyle = VIOLET; g.fillText('WARP', 220, 416);
  g.fillStyle = RED; g.fillText('HANGAR', HANGAR.x, HANGAR.y + 22);
  g.globalAlpha = 1;
  tableCache = c;
  return c;
}

function label(ctx, text, x, y, color, size = 12, align = 'left') {
  ctx.font = `${size}px "Press Start 2P", monospace`;
  ctx.textAlign = align; ctx.textBaseline = 'top';
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}

// palette metalliche con bordo al neon
function drawFlipper(ctx, f, angle, on) {
  const tx = f.px + Math.cos(angle) * FLIP_LEN; const ty = f.py + Math.sin(angle) * FLIP_LEN;
  ctx.save(); glow(ctx, ORANGE, on ? 26 : 10);
  ctx.strokeStyle = ORANGE; ctx.lineCap = 'round'; ctx.lineWidth = FLIP_R * 2 + 2;
  ctx.beginPath(); ctx.moveTo(f.px, f.py); ctx.lineTo(tx, ty); ctx.stroke();
  noGlow(ctx);
  const nx = -Math.sin(angle) * FLIP_R; const ny = Math.cos(angle) * FLIP_R;
  const metal = ctx.createLinearGradient(f.px - nx, f.py - ny, f.px + nx, f.py + ny);
  metal.addColorStop(0, '#fff6e6'); metal.addColorStop(0.45, '#c9a27a'); metal.addColorStop(1, '#5a3510');
  ctx.strokeStyle = metal; ctx.lineWidth = FLIP_R * 2 - 3;
  ctx.beginPath(); ctx.moveTo(f.px, f.py); ctx.lineTo(tx, ty); ctx.stroke();
  ctx.fillStyle = '#e9eef8'; ctx.beginPath(); ctx.arc(f.px, f.py, 4, 0, TAU); ctx.fill();
  ctx.restore();
}

// asteroidi (bumper): roccia irregolare con anello di energia
const ROCK = Array.from({ length: 11 }, (_, i) => 0.78 + 0.22 * Math.abs(Math.sin(i * 2.3)));
function drawAsteroid(ctx, b, flash, t, hot) {
  ctx.save(); ctx.translate(b.x, b.y);
  const ring = hot ? RED : ORANGE;
  glow(ctx, ring, flash > 0 ? 34 : 12);
  ctx.strokeStyle = flash > 0 ? '#fff' : ring; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, 0, b.r, 0, TAU); ctx.stroke();
  noGlow(ctx);
  ctx.strokeStyle = `rgba(255,138,0,${0.25 + 0.2 * Math.sin(t * 5)})`; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(0, 0, b.r + 4, t * 2, t * 2 + 2); ctx.stroke();
  ctx.rotate(t * 0.4);
  const rock = ctx.createRadialGradient(-6, -6, 2, 0, 0, b.r);
  rock.addColorStop(0, flash > 0 ? '#fff0d8' : '#9a857a'); rock.addColorStop(1, flash > 0 ? '#ffb060' : '#3b2e2a');
  ctx.fillStyle = rock;
  ctx.beginPath();
  ROCK.forEach((k, i) => { const a = (i / ROCK.length) * TAU; const rr = b.r * 0.78 * k; if (i) ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); });
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.arc(-5, -4, 4, 0, TAU); ctx.arc(6, 5, 3, 0, TAU); ctx.fill();
  ctx.restore();
}

// caccia nemico (bersaglio della squadriglia), visto dall'alto
function drawFighter(ctx, tg, up, lit, t) {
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
  ctx.fillStyle = `rgba(61,184,255,${0.5 + 0.5 * Math.sin(t * 20 + cy)})`; ctx.fillRect(-9, -1, 3, 2);
  ctx.restore();
}

function drawBall(ctx, x, y, scale = 1, tint = '#8fa4c8') {
  ctx.save(); glow(ctx, '#ffffff', 14);
  const r = R * scale;
  const g = ctx.createRadialGradient(x - 3, y - 3, 1, x, y, r);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.6, '#d7e2f5'); g.addColorStop(1, tint);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  noGlow(ctx); ctx.restore();
}

// portale warp: anelli che ruotano
function drawPortal(ctx, x, y, rx, ry, t, power) {
  ctx.save(); ctx.translate(x, y);
  glow(ctx, VIOLET, 10 + power * 20);
  for (let k = 0; k < 3; k++) {
    ctx.strokeStyle = k === 1 ? '#ffffff' : VIOLET;
    ctx.globalAlpha = 0.35 + 0.25 * power + k * 0.1;
    ctx.lineWidth = 2;
    ctx.setLineDash([6 + k * 3, 5]);
    ctx.lineDashOffset = (k % 2 ? 1 : -1) * t * 40;
    ctx.beginPath(); ctx.ellipse(0, 0, rx - k * 5, ry - k * 2, 0, 0, TAU); ctx.stroke();
  }
  ctx.setLineDash([]);
  const core = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  core.addColorStop(0, `rgba(255,255,255,${0.25 + 0.4 * power})`); core.addColorStop(1, 'rgba(200,107,255,0)');
  ctx.globalAlpha = 1; ctx.fillStyle = core;
  ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, TAU); ctx.fill();
  noGlow(ctx); ctx.restore();
}

function arrow(ctx, x, y, color, on) {
  ctx.save();
  if (on) glow(ctx, color, 14);
  ctx.fillStyle = on ? color : 'rgba(255,255,255,0.12)';
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 9, y + 14); ctx.lineTo(x + 9, y + 14); ctx.closePath(); ctx.fill();
  noGlow(ctx); ctx.restore();
}

// luci della corazzata: inseguimento sui finestrini, allarme rosso durante l'assalto
function drawShipLights(ctx, t, alarm) {
  for (let i = -4; i <= 4; i++) {
    const on = alarm ? Math.floor(t * 8) % 2 === 0 : (Math.floor(t * 10) % 9) === i + 4 || Math.sin(t * 2 + i) > 0.6;
    ctx.fillStyle = on ? (alarm ? '#ffffff' : RED) : '#4a1018';
    ctx.fillRect(226 + i * 16 - 2, 180, 4, 3);
  }
  const eng = 0.6 + 0.4 * Math.sin(t * 30);
  ctx.save(); glow(ctx, BLUE, 12 * eng);
  ctx.fillStyle = BLUE; ctx.fillRect(126, 180, 6, 8); ctx.fillRect(320, 180, 6, 8);
  noGlow(ctx); ctx.restore();
  if (alarm) {
    ctx.save(); ctx.globalAlpha = 0.4 + 0.4 * Math.sin(t * 12); glow(ctx, RED, 24);
    ctx.strokeStyle = RED; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(130, 184); ctx.lineTo(156, 164); ctx.lineTo(204, 160); ctx.lineTo(214, 148); ctx.lineTo(238, 148); ctx.lineTo(248, 160);
    ctx.lineTo(296, 164); ctx.lineTo(322, 184); ctx.lineTo(286, 196); ctx.lineTo(166, 196); ctx.closePath(); ctx.stroke();
    noGlow(ctx); ctx.restore();
  }
}

// frecce che scorrono sulla rampa
function drawRampChevrons(ctx, t, hot) {
  ctx.save();
  ctx.strokeStyle = hot ? GOLD : 'rgba(61,184,255,0.55)'; ctx.lineWidth = 2;
  for (let k = 0; k < 9; k++) {
    const f = (k / 9 + t * 0.35) % 1;
    const [x, y] = rampPoint(f); const [x2, y2] = rampPoint(Math.min(1, f + 0.01));
    const a = Math.atan2(y2 - y, x2 - x);
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    ctx.globalAlpha = 0.3 + 0.7 * Math.sin(f * Math.PI);
    ctx.beginPath(); ctx.moveTo(-4, -7); ctx.lineTo(3, 0); ctx.lineTo(-4, 7); ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

let dotCache = null;
function dotPattern(ctx) {
  if (!dotCache) {
    const c = document.createElement('canvas'); c.width = 3; c.height = 3;
    const g = c.getContext('2d'); g.fillStyle = 'rgba(255,138,0,0.18)'; g.fillRect(0, 0, 2, 2);
    dotCache = c;
  }
  return ctx.createPattern(dotCache, 'repeat');
}

// tavolo animato (schermata d'attesa e mini tavolo della locandina)
function drawTableScene(ctx, t) {
  ctx.drawImage(bgImage(), 0, 0);
  drawStars(ctx, t);
  ctx.drawImage(tableImage(), 0, 0);
  drawRampChevrons(ctx, t, false);
  drawShipLights(ctx, t, Math.floor(t / 3) % 2 === 1);
  drawPortal(ctx, 220, 396, 22, 7, t, 0.5);
  drawPortal(ctx, WARP_OUT.x, WARP_OUT.y, 18, 6, t, 0.5);
  const pulse = Math.floor(t * 3) % 3;
  BUMPERS.forEach((b, i) => drawAsteroid(ctx, b, i === pulse ? 1 : 0, t, false));
  TARGETS.forEach((tg, i) => drawFighter(ctx, tg, true, (Math.floor(t * 4) % 4) === i, t));
  for (let k = 0; k < 5; k++) {
    const cx = 175 + k * 20; const on = k <= Math.floor(t * 1.5) % 6 - 1;
    ctx.fillStyle = on ? VIOLET : '#2a1838';
    ctx.beginPath(); ctx.moveTo(cx, 588); ctx.lineTo(cx + 6, 596); ctx.lineTo(cx, 604); ctx.lineTo(cx - 6, 596); ctx.closePath(); ctx.fill();
  }
  FLIPPERS.forEach((f, i) => drawFlipper(ctx, f, Math.sin(t * 4 + i * 2) > 0.6 ? f.up : f.rest, false));
  const [rx, ry] = rampPoint((t * 0.5) % 1);
  drawBall(ctx, rx, ry, 1.3);
  const [ox, oy] = orbitPoint((t * 0.4 + 0.5) % 1);
  drawBall(ctx, ox, oy, 1, VIOLET);
}

// caccia ribelle (vista laterale) per la locandina
function drawRebel(ctx, x, y, sc, t) {
  ctx.save(); ctx.translate(x, y); ctx.scale(sc, sc);
  const fl = 0.6 + 0.4 * Math.sin(t * 40 + x);
  ctx.save(); glow(ctx, BLUE, 12);
  ctx.fillStyle = `rgba(61,184,255,${fl})`;
  ctx.beginPath(); ctx.moveTo(-14, -3); ctx.lineTo(-26 - 8 * fl, 0); ctx.lineTo(-14, 3); ctx.closePath(); ctx.fill();
  noGlow(ctx); ctx.restore();
  const hull = ctx.createLinearGradient(0, -8, 0, 8);
  hull.addColorStop(0, '#ffe2b8'); hull.addColorStop(1, '#b85a00');
  ctx.fillStyle = hull;
  ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(-4, -5); ctx.lineTo(-14, -4); ctx.lineTo(-14, 4); ctx.lineTo(-4, 5); ctx.closePath(); ctx.fill();
  ctx.fillStyle = ORANGE;
  ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(-12, -13); ctx.lineTo(-8, -4); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(-12, 13); ctx.lineTo(-8, 4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = BLUE; ctx.fillRect(2, -2, 6, 3);
  ctx.restore();
}

// ------------------------------ locandina -----------------------------------------
// locandina orizzontale per le schede della lobby e i cabinati della sala:
// la corazzata ORDA NERA attaccata dalla squadriglia ribelle e, a destra, il cabinato del flipper
function paintSpace(g, W, H) {
  const r = seeded(7);
  const sky = g.createLinearGradient(0, 0, W, H);
  sky.addColorStop(0, '#0a0420'); sky.addColorStop(0.5, '#05021a'); sky.addColorStop(1, '#0c0314');
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  // nebulosa: tante nuvole morbide lungo una fascia diagonale
  g.globalCompositeOperation = 'lighter';
  const cols = ['200,107,255', '255,51,140', '61,184,255', '255,138,0'];
  for (let i = 0; i < 70; i++) {
    const p = r();
    const x = p * W * 1.1 - W * 0.05 + (r() - 0.5) * 60; const y = H * (0.95 - p * 0.85) + (r() - 0.5) * 70;
    const rad = 18 + r() * 55; const c = cols[i % 7 === 0 ? 3 : Math.floor(r() * 3)];
    const n = g.createRadialGradient(x, y, 0, x, y, rad);
    n.addColorStop(0, `rgba(${c},${0.05 + r() * 0.08})`); n.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = n; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  g.globalCompositeOperation = 'source-over';
  // polvere scura che taglia la nebulosa
  for (let i = 0; i < 18; i++) {
    const p = r(); const x = p * W; const y = H * (0.9 - p * 0.8) + (r() - 0.5) * 30; const rad = 10 + r() * 26;
    const n = g.createRadialGradient(x, y, 0, x, y, rad);
    n.addColorStop(0, 'rgba(3,1,12,0.45)'); n.addColorStop(1, 'rgba(3,1,12,0)');
    g.fillStyle = n; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // stelle fisse, alcune con le punte
  for (let i = 0; i < 320; i++) {
    const x = r() * W; const y = r() * H; const z = r();
    g.fillStyle = z > 0.9 ? '#ffffff' : z > 0.6 ? '#bfe4ff' : '#8f86c8';
    g.globalAlpha = 0.25 + z * 0.65;
    const s = z > 0.97 ? 0.9 : 0.45;
    g.fillRect(x, y, s, s);
    if (z > 0.985) {
      g.globalAlpha = 0.5; g.fillRect(x - 3, y + 0.2, 6.9, 0.35); g.fillRect(x + 0.2, y - 3, 0.35, 6.9);
    }
  }
  g.globalAlpha = 1;
  // gigante gassoso con anelli in basso a sinistra
  const px = W * 0.06; const py = H * 0.98; const pr = 78;
  planetRing(g, px, py, pr, true);
  g.save(); g.beginPath(); g.arc(px, py, pr, 0, TAU); g.clip();
  const pl = g.createRadialGradient(px + pr * 0.35, py - pr * 0.45, pr * 0.05, px, py, pr);
  pl.addColorStop(0, '#ffd9a0'); pl.addColorStop(0.35, '#e07a32'); pl.addColorStop(0.75, '#7a2a12'); pl.addColorStop(1, '#2a0b05');
  g.fillStyle = pl; g.fillRect(px - pr, py - pr, pr * 2, pr * 2);
  for (let i = 0; i < 14; i++) {
    const by = py - pr + (i / 14) * pr * 2 + (r() - 0.5) * 4;
    g.fillStyle = i % 2 ? 'rgba(255,220,170,0.12)' : 'rgba(80,20,10,0.18)';
    g.beginPath(); g.ellipse(px, by, pr * 1.2, 2 + r() * 4, -0.18, 0, TAU); g.fill();
  }
  const sh = g.createRadialGradient(px + pr * 0.5, py - pr * 0.6, pr * 0.4, px + pr * 0.1, py - pr * 0.1, pr * 1.25);
  sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(4,1,10,0.85)');
  g.fillStyle = sh; g.fillRect(px - pr, py - pr, pr * 2, pr * 2);
  g.restore();
  g.save(); glow(g, '#ffb070', 10); g.strokeStyle = 'rgba(255,190,130,0.55)'; g.lineWidth = 1.2;
  g.beginPath(); g.arc(px, py, pr, -Math.PI * 0.62, -Math.PI * 0.02); g.stroke(); noGlow(g); g.restore();
  planetRing(g, px, py, pr, false);
  // velo scuro sotto al titolo
  const veil = g.createLinearGradient(0, 120, 0, H);
  veil.addColorStop(0, 'rgba(3,1,12,0)'); veil.addColorStop(0.5, 'rgba(3,1,12,0.5)'); veil.addColorStop(1, 'rgba(3,1,12,0.7)');
  g.fillStyle = veil; g.fillRect(0, 120, W, H - 120);
}
// anelli del pianeta: meta' dietro e meta' davanti
function planetRing(g, px, py, pr, back) {
  g.save();
  g.translate(px, py); g.rotate(-0.2);
  g.beginPath(); g.rect(-pr * 2, back ? -pr : 0, pr * 4, pr); g.clip();
  for (const [rr, a, wd] of [[1.55, 0.35, 5], [1.75, 0.22, 3], [1.95, 0.15, 2]]) {
    g.strokeStyle = `rgba(255,200,150,${a})`; g.lineWidth = wd;
    g.beginPath(); g.ellipse(0, 0, pr * rr, pr * rr * 0.2, 0, 0, TAU); g.stroke();
  }
  g.restore();
}

// la corazzata ORDA NERA di profilo, con la prua verso sinistra
function drawDreadnought(ctx, x, y, sc, t, hits = true) {
  ctx.save(); ctx.translate(x, y); ctx.scale(sc, sc);
  // motori
  const fl = 0.75 + 0.25 * Math.sin(t * 30);
  for (const ey of [-6, 2, 10]) {
    const eg = ctx.createRadialGradient(178, ey, 0, 178, ey, 16 * fl);
    eg.addColorStop(0, 'rgba(220,245,255,0.95)'); eg.addColorStop(0.3, 'rgba(61,184,255,0.7)'); eg.addColorStop(1, 'rgba(61,184,255,0)');
    ctx.fillStyle = eg; ctx.beginPath(); ctx.ellipse(186, ey, 22 * fl, 7, 0, 0, TAU); ctx.fill();
  }
  // scafo
  const hull = ctx.createLinearGradient(0, -22, 0, 20);
  hull.addColorStop(0, '#7b809a'); hull.addColorStop(0.35, '#3a3d52'); hull.addColorStop(0.6, '#1c1d2b'); hull.addColorStop(1, '#08080f');
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.moveTo(0, 2); ctx.lineTo(40, -6); ctx.lineTo(110, -14); ctx.lineTo(118, -22); ctx.lineTo(150, -22); ctx.lineTo(158, -14);
  ctx.lineTo(176, -12); ctx.lineTo(180, 16); ctx.lineTo(120, 18); ctx.lineTo(60, 12); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(200,210,255,0.35)'; ctx.lineWidth = 0.6; ctx.stroke();
  // ponte di comando
  ctx.fillStyle = '#2c2f42';
  ctx.beginPath(); ctx.moveTo(124, -22); ctx.lineTo(128, -34); ctx.lineTo(146, -34); ctx.lineTo(150, -22); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#4a4e66'; ctx.fillRect(130, -38, 12, 4); ctx.fillRect(135, -46, 2, 8);
  // piastre dello scafo
  ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 0.5;
  for (let px = 30; px < 176; px += 13) { ctx.beginPath(); ctx.moveTo(px, -6 - px * 0.06); ctx.lineTo(px - 4, 14); ctx.stroke(); }
  ctx.beginPath(); ctx.moveTo(20, 3); ctx.lineTo(176, 0); ctx.stroke();
  // luci dei ponti
  for (let i = 0; i < 26; i++) {
    const lx = 26 + i * 5.8; const ly = -3 - (lx > 110 ? 7 : lx * 0.05) + (i % 3) * 5;
    const on = Math.sin(t * 1.5 + i * 2.3) > -0.3;
    ctx.fillStyle = on ? (i % 5 === 0 ? '#ffd9a0' : '#ff6a5a') : '#3a1418';
    ctx.fillRect(lx, ly, 1.6, 0.9);
  }
  for (let i = 0; i < 4; i++) { ctx.fillStyle = Math.sin(t * 2 + i) > 0 ? '#9fe0ff' : '#2a4a5a'; ctx.fillRect(129 + i * 4, -31, 2.2, 1.4); }
  // torrette
  for (const tx of [56, 84, 100]) {
    ctx.fillStyle = '#4a4e66'; ctx.beginPath(); ctx.arc(tx, -6 - tx * 0.04, 3.2, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#2a2c3c'; ctx.fillRect(tx - 9, -9 - tx * 0.04, 8, 1.4);
  }
  // occhio rosso a prua
  ctx.save(); glow(ctx, RED, 8); ctx.fillStyle = RED;
  ctx.beginPath(); ctx.arc(14, 2, 1.8 + Math.sin(t * 6) * 0.4, 0, TAU); ctx.fill(); noGlow(ctx); ctx.restore();
  // colpi a segno sullo scafo
  if (hits) {
    for (let k = 0; k < 3; k++) {
      const ph = (t * 0.8 + k * 0.33) % 1;
      if (ph > 0.3) continue;
      const hx = 50 + k * 42; const hy = 8 + (k % 2) * 4; const rr = 4 + ph * 22;
      const eg = ctx.createRadialGradient(hx, hy, 0, hx, hy, rr);
      eg.addColorStop(0, `rgba(255,250,220,${1 - ph * 3})`); eg.addColorStop(0.35, `rgba(255,150,40,${0.9 - ph * 3})`); eg.addColorStop(1, 'rgba(255,60,20,0)');
      ctx.fillStyle = eg; ctx.beginPath(); ctx.arc(hx, hy, rr, 0, TAU); ctx.fill();
    }
  }
  ctx.restore();
}

// vetro dipinto della testata
function drawBackglass(g, w, h, t) {
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#1a0638'); sky.addColorStop(0.6, '#3a0a3a'); sky.addColorStop(1, '#ff5e00');
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(255,255,255,${0.3 + (i % 5) * 0.12})`; g.fillRect((i * 37.7) % w, (i * 19.3) % (h * 0.7), 0.6, 0.6); }
  // pianeta all'orizzonte
  const pg = g.createRadialGradient(w / 2, h * 1.9, h * 0.6, w / 2, h * 1.9, h * 1.15);
  pg.addColorStop(0, '#ffcf8a'); pg.addColorStop(0.8, '#c4561a'); pg.addColorStop(1, 'rgba(196,86,26,0)');
  g.fillStyle = pg; g.fillRect(0, 0, w, h);
  drawDreadnought(g, w * 0.2, h * 0.4, w / 260, t, false);
  for (let k = 0; k < 3; k++) drawRebel(g, w * (0.12 + k * 0.1), h * (0.62 + (k % 2) * 0.1), w / 460, t);
  g.save();
  const logo = 'ARMATA STELLARE';
  const ls = fitFont(g, logo, w * 0.92, h * 0.16);
  g.textAlign = 'center'; g.textBaseline = 'top';
  g.fillStyle = '#2a0c00'; g.fillText(logo, w / 2 + 1, h * 0.07 + 1);
  glow(g, ORANGE, 6);
  const gr = g.createLinearGradient(0, h * 0.07, 0, h * 0.07 + ls);
  gr.addColorStop(0, '#fff3d0'); gr.addColorStop(1, '#ff7a00');
  g.fillStyle = gr; g.fillText(logo, w / 2, h * 0.07);
  noGlow(g); g.restore();
}

const POSTER_DMD = [
  { text: 'TEMPESTA STELLARE' }, { score: 2750000 }, { text: '5 PALLINE!', blink: true }, { text: 'WARP  ANOMALIA  COMBO' },
];

function drawPoster(ctx, w, h, t) {
  if (throttled(ctx, t)) return;
  const k = h / POSTER_H; const W = w / k; const H = POSTER_H;
  ctx.save();
  ctx.drawImage(cachedLayer('armata-space', w, h, paintSpace), 0, 0);
  ctx.scale(k, k);
  const L = cabinetLayout(W);
  // stelle che scorrono in profondita'
  for (const st of STARS) {
    const x = W - (((st.x / SW) * W + t * (6 + 40 * st.z)) % (W + 20));
    const y = (st.y / SH) * H;
    ctx.globalAlpha = 0.25 + 0.6 * st.z;
    ctx.fillStyle = st.z > 0.85 ? '#ffffff' : '#9fd8ff';
    ctx.fillRect(x, y, 0.6 + st.z * st.z * 5, st.z > 0.85 ? 0.8 : 0.5);
  }
  ctx.globalAlpha = 1;
  // la corazzata e la squadriglia che la attacca
  const ds = Math.max(0.55, Math.min(1.1, (L.left + 30) / 185));
  const dx = 8 + Math.sin(t * 0.3) * 3; const dy = 46 + Math.sin(t * 0.5) * 1.5;
  drawDreadnought(ctx, dx, dy, ds, t);
  for (let k2 = 0; k2 < 3; k2++) {
    const fx = L.left * (0.18 + 0.26 * k2) + Math.sin(t * 1.1 + k2 * 2) * 8;
    const fy = 104 + k2 * 7 + Math.sin(t * 1.7 + k2) * 4;
    // raffiche laser verso la pancia della corazzata
    const shot = (t * 1.4 + k2 * 0.37) % 1;
    const tx = dx + (50 + k2 * 42) * ds; const ty = dy + 10 * ds;
    ctx.save(); glow(ctx, RED, 6); ctx.strokeStyle = '#ff6a7a'; ctx.lineWidth = 1.1; ctx.globalAlpha = 1 - shot;
    const lx = fx + (tx - fx) * shot; const ly = fy + (ty - fy) * shot;
    const ang = Math.atan2(ty - fy, tx - fx);
    ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + Math.cos(ang) * 9, ly + Math.sin(ang) * 9); ctx.stroke();
    noGlow(ctx); ctx.restore();
    ctx.save(); ctx.translate(fx, fy); ctx.rotate(ang * 0.35);
    drawRebel(ctx, 0, 0, 0.62 + 0.1 * k2, t);
    ctx.restore();
  }

  // il cabinato
  drawCabinet(ctx, k, {
    ...L, sw: SW, sh: SH, t, scene: drawTableScene, backglass: drawBackglass,
    dmd: POSTER_DMD, dmdColor: '#ff8a1a', neon: ORANGE, neon2: 'rgba(61,184,255,0.8)', halo: 'rgba(200,107,255,0.35)',
  });

  // titolo, targhetta, vignettatura e linee di scansione non cambiano: uno strato in cache
  ctx.restore();
  ctx.drawImage(cachedLayer('armata-front', w, h, paintFront, true), 0, 0);
}
// titolo in basso a sinistra con la targhetta del sottotitolo
function paintFront(g, W, H) {
  const L = cabinetLayout(W);
  const avail = L.left - 10;
  const fs = Math.min(24, avail / 8.3);
  const ty = H - 25 - fs * 1.28 - fs * 0.2 - 4;
  drawLogo(g, ['ARMATA', 'STELLARE'], 9, ty, fs, {
    depth: '#3a1400', edge: '#1a0600', glow: ORANGE, top: '#fffbe8', mid: '#ffc566', mid2: '#ff9a1a', bot: '#ff4e00',
  });
  drawPlate(g, 'FLIPPER DI BATTAGLIA GALATTICA', 9, H - 21, avail, 7, BLUE);
  vignette(g, W, H);
  const k = g.getTransform().d;
  scanlines(g, W * k, H * k, k);
}

// la lobby disegna la locandina alla risoluzione reale dello schermo (non a 400x225 ingrandito)
export const PREVIEW_HD = true;

export function drawPreview(ctx, w, h, t) {
  if (w > h) { drawPoster(ctx, w, h, t); return; }
  ctx.fillStyle = '#03010c'; ctx.fillRect(0, 0, w, h);
  const sc = Math.min(w / SW, h / SH);
  ctx.save();
  ctx.translate((w - SW * sc) / 2, (h - SH * sc) / 2); ctx.scale(sc, sc);
  drawTableScene(ctx, t);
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
    prog: freshProg(), done: MISSIONS.map(() => false), level: 1,
    assault: false, lockLit: false, locked: 0, rampsForLock: 0, multiball: false, jackpot: 10000,
    crystals: 0, storm: false, stormJackpots: 0,
    hurry: null, combo: { n: 0, t: -9 }, comboCrystal: false, extraLit: false, extraGiven: false,
    meteor: 0, streaks: [], spin: { a: 0, v: 0, acc: 0 },
    skillLane: -1, skillLive: false, saveGiven: false,
    bumpHits: 0, bonus: 0, nextBall: 300000, squadReset: 0,
    bumpFlash: [0, 0, 0], hangarFlash: 0, laneFlash: 0, warpFlash: 0,
    fx: [], texts: [], banner: null, shake: 0, flash: null,
  };
  const snd = createPinballAudio(); // effetti sonori del tavolo (pinball-audio.js)
  const touchFlip = [new Set(), new Set()];
  let touchLaunch = new Set();

  // barra touch dei flipper (touch-pad.js): le dice cosa fare (palette, lancio, bomba); la manda solo se cambia
  let padKey = '';
  function padState(d) {
    const k = JSON.stringify(d);
    if (k === padKey) return;
    padKey = k;
    window.dispatchEvent(new CustomEvent('pad-flipbar', { detail: d }));
  }
  function padLaunch(laneB) {
    if (!laneB) { padState({ mode: 'flip' }); return; }
    const fill = Math.round(s.charge * 20) / 20;
    // pallina pronta e nessun'altra sul tavolo: tutta la barra e' la molla; durante il multiball resta al centro
    if (s.balls.some((b) => b.st !== 'lane' && b.st !== 'gone')) padState({ mode: 'center', label: 'LANCIO', sub: 'TIENI', fill });
    else padState({ mode: 'launch', label: 'LANCIO', fill });
  }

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
      s.nextBall += 600000; s.ballsLeft += 1; hooks.onLives?.(s.ballsLeft);
      callout('PALLINA EXTRA!', GREEN, 'PUNTEGGIO RAGGIUNTO', 2); snd.extraBall();
    }
    return pts;
  }
  function burst(x, y, color, n = 10, speed = 220) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU; const v = 40 + Math.random() * speed;
      s.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.3 + Math.random() * 0.35, color });
    }
    if (s.fx.length > 400) s.fx.splice(0, s.fx.length - 400);
  }
  // i messaggi importanti non vengono coperti subito da quelli minori
  function callout(text, color, sub = '', prio = 1) {
    if (s.banner && s.banner.prio > prio && s.banner.life > 0.9) return;
    s.banner = { text, color, sub, life: 2.2, prio };
  }
  function flash(color, life = 0.35) { s.flash = { color, life, max: life }; }
  function floatPts(x, y, pts, color) {
    s.texts.push({ text: String(pts), color, x, y, life: 0.8 });
  }

  // ------------------------------ palline -----------------------------------
  function laneBall() {
    s.balls.push({ x: BALL_HOME.x, y: BALL_HOME.y, vx: 0, vy: 0, st: 'lane', trail: [], rt: 0, hold: 0 });
    s.skillLane = Math.floor(Math.random() * 3); s.skillLive = true;
  }
  const multi = () => s.multiball || s.storm;

  function ejectFromHangar(b, delay = 0) {
    b.st = 'held'; b.hold = delay; b.x = HANGAR.x; b.y = HANGAR.y; b.vx = 0; b.vy = 0;
  }

  // ------------------------------ regole ------------------------------------
  function addCrystal(n, why) {
    const before = s.crystals;
    s.crystals = Math.min(5, s.crystals + n);
    if (s.crystals >= 5 && before < 5) {
      callout('TEMPESTA PRONTA', VIOLET, "5 CRISTALLI: ENTRA NELL'HANGAR", 3);
      snd.stormReady(); flash(VIOLET);
    } else if (s.crystals > before) {
      snd.crystal();
      s.texts.push({ text: `CRISTALLO ${why}`, color: VIOLET, x: 215, y: 580, life: 1.2 });
    }
  }

  function missionProgress(key) {
    const i = MISSIONS.findIndex((m) => m.key === key);
    if (s.done[i] || s.assault) return;
    s.prog[key] += 1;
    if (s.prog[key] >= MISSIONS[i].need) {
      s.done[i] = true;
      const pts = addScore(5000 * s.level);
      callout(`MISSIONE ${MISSIONS[i].name}`, GREEN, `COMPLETATA +${pts}`, 2);
      snd.mission(); buzz(40);
      addCrystal(1, 'MISSIONE');
      if (key === 'meteor') { s.meteor = 30; snd.meteorStart(); callout('PIOGGIA DI METEORE', ORANGE, 'ASTEROIDI x3 PER 30 SECONDI', 2); }
      if (s.done.every(Boolean)) {
        s.assault = true;
        callout('ASSALTO ALLA CORAZZATA', RED, "MISSIONI COMPLETATE: COLPISCI L'HANGAR!", 3);
        flash(RED); snd.assault();
      }
    }
  }

  // tiri maggiori in fila entro 4 secondi
  function combo() {
    s.combo.n = s.t - s.combo.t < 4 ? s.combo.n + 1 : 1;
    s.combo.t = s.t;
    const n = s.combo.n;
    if (n < 2) return;
    const pts = addScore(1500 * Math.min(n, 5)); // valore massimo da x5 in su
    s.texts.push({ text: `COMBO x${n} +${pts}`, color: GOLD, x: 215, y: 400, life: 1.1 });
    snd.combo(n);
    if (n === 3 && !s.comboCrystal) { s.comboCrystal = true; addCrystal(1, 'COMBO'); }
    if (n === 4 && !s.extraGiven && !s.extraLit) {
      s.extraLit = true;
      callout('PALLINA EXTRA ACCESA', GREEN, "COMBO x4: VAI ALL'HANGAR", 2);
    }
  }

  function stormJackpot(x, y) {
    s.stormJackpots += 1;
    const pts = addScore(15000 * s.level, false);
    callout('JACKPOT TEMPESTA', VIOLET, `+${pts}`, 2);
    snd.jackpot(true); buzz(50); flash(VIOLET, 0.25);
    burst(x, y, VIOLET, 18, 280);
  }

  function onOrbit(b, reverse) {
    b.st = 'orbit'; b.rt = 0; b.rev = reverse;
    s.spin.v = 18 + Math.random() * 8;
    const pts = addScore(reverse ? 3500 : 2000);
    snd.orbit(reverse);
    if (s.hurry) {
      const hp = addScore(s.hurry.v, false);
      callout('ANOMALIA CATTURATA', VIOLET, `+${hp}`, 3);
      flash(VIOLET); snd.hurryCapture(); buzz(80);
      s.hurry = null;
    } else callout(reverse ? 'ORBITA INVERSA' : 'ORBITA', BLUE, `+${pts}`);
    if (s.storm) stormJackpot(380, 380);
    missionProgress('orbit');
    combo();
  }

  function onWarp(b) {
    b.st = 'warp'; b.rt = 0; s.warpFlash = 1;
    const pts = addScore(2000);
    snd.warp(); buzz(25);
    burst(220, 396, VIOLET, 16, 200);
    if (s.storm) stormJackpot(220, 396);
    else if (!s.hurry && !s.multiball) {
      s.hurry = { v: 20000 * s.level, t: 20 };
      callout('ANOMALIA SPAZIALE', VIOLET, 'CATTURALA CON UN ORBITA!', 2); snd.hurry();
    } else callout('SALTO WARP', VIOLET, `+${pts}`);
    missionProgress('warp');
    combo();
  }

  function onRamp(b) {
    b.st = 'ramp'; b.rt = 0;
    snd.ramp(); buzz(15);
    if (s.storm) { stormJackpot(314, 380); combo(); return; }
    if (s.multiball) {
      const pts = addScore(s.jackpot, false);
      callout('JACKPOT!', GOLD, `+${pts}`, 2); snd.jackpot(false); buzz(60); flash(GOLD, 0.2);
      s.jackpot += 5000;
      combo();
      return;
    }
    const pts = addScore(1500);
    missionProgress('ramp');
    s.rampsForLock += 1;
    if (!s.lockLit && s.rampsForLock >= 2) {
      s.lockLit = true; s.rampsForLock = 0;
      callout('ATTRACCO PRONTO', BLUE, "ENTRA NELL'HANGAR", 2);
    } else callout('SALTO IPERSPAZIALE', BLUE, `+${pts}`);
    combo();
  }

  function startStorm(b) {
    s.storm = true; s.crystals = 0; s.save = 30; s.stormJackpots = 0;
    s.lockLit = false;
    callout('TEMPESTA STELLARE', VIOLET, '5 PALLINE - OGNI TIRO E JACKPOT', 3);
    snd.storm(); buzz(150); flash(VIOLET, 0.6); s.shake = 0.6;
    for (let i = 0; i < 8; i++) burst(226 + (Math.random() - 0.5) * 300, 300 + (Math.random() - 0.5) * 300, VIOLET, 14, 260);
    ejectFromHangar(b, 0.8);
    for (let i = 0; i < 4; i++) {
      s.balls.push({ x: HANGAR.x, y: HANGAR.y, vx: 0, vy: 0, st: 'held', hold: 1.3 + i * 0.5, trail: [], rt: 0 });
    }
  }

  function onHangar(b) {
    s.hangarFlash = 1; burst(HANGAR.x, HANGAR.y, RED, 16); buzz(30); snd.hangar();
    if (s.extraLit) {
      s.extraLit = false; s.extraGiven = true; s.ballsLeft += 1; hooks.onLives?.(s.ballsLeft);
      callout('PALLINA EXTRA!', GREEN, 'UNA PALLINA IN PIU', 2); snd.extraBall();
    }
    if (s.assault) {
      const pts = addScore(50000 * s.level, false);
      callout('CORAZZATA DISTRUTTA!', GOLD, `SUPER JACKPOT +${pts}`, 3); snd.superJackpot(); snd.rankUp(); buzz(150); s.shake = 0.8;
      flash('#ffffff', 0.5);
      for (let i = 0; i < 6; i++) burst(226 + (Math.random() - 0.5) * 180, 175 + (Math.random() - 0.5) * 40, i % 2 ? ORANGE : RED, 20, 300);
      s.assault = false; s.done = MISSIONS.map(() => false); s.prog = freshProg(); s.level += 1;
      s.targets = [true, true, true, true];
      addCrystal(2, 'ASSALTO');
      s.texts.push({ text: `GRADO: ${RANKS[Math.min(RANKS.length - 1, s.level - 1)]}`, color: GOLD, x: 215, y: 540, life: 2.4 });
      ejectFromHangar(b, 1.5);
      return;
    }
    if (s.storm) { stormJackpot(HANGAR.x, HANGAR.y); ejectFromHangar(b, 0.6); combo(); return; }
    if (s.crystals >= 5 && !s.multiball) { startStorm(b); return; }
    if (s.lockLit && !s.multiball) {
      s.locked += 1; s.lockLit = false;
      if (s.locked >= 2) {
        // multiball: le palline attraccate ripartono insieme a questa
        s.locked = 0; s.multiball = true; s.jackpot = 10000; s.save = 10;
        callout('MULTIBALL!', GOLD, 'JACKPOT SULLA RAMPA', 3); snd.multiball(); buzz(100); flash(GOLD, 0.4);
        ejectFromHangar(b, 0.6);
        for (let i = 0; i < 2; i++) {
          s.balls.push({ x: HANGAR.x, y: HANGAR.y, vx: 0, vy: 0, st: 'held', hold: 1.2 + i * 0.6, trail: [], rt: 0 });
        }
        return;
      }
      callout(`PALLINA ATTRACCATA ${s.locked}`, BLUE, 'NUOVA PALLINA AL LANCIO', 2);
      snd.lock(s.locked);
      b.st = 'gone';
      laneBall();
      return;
    }
    const pts = addScore(2500);
    callout('HANGAR', RED, `+${pts}`);
    combo();
    ejectFromHangar(b, 1.0);
  }

  function onTarget(i) {
    s.targets[i] = false;
    const pts = addScore(500);
    floatPts(TARGETS[i].x + 20, TARGETS[i].y1, pts, GREEN);
    snd.target(i); burst(TARGETS[i].x + 8, (TARGETS[i].y1 + TARGETS[i].y2) / 2, RED, 12);
    if (s.targets.every((t) => !t)) {
      const p2 = addScore(5000);
      callout('SQUADRIGLIA ABBATTUTA', GREEN, `+${p2}`); snd.squadDown();
      if (s.storm) stormJackpot(70, 350);
      missionProgress('squad');
      combo();
      s.squadReset = 1.5; // la squadriglia torna dopo un attimo
    }
  }

  function onRollover(i) {
    if (s.skillLive) {
      s.skillLive = false;
      if (i === s.skillLane) { const pts = addScore(10000, false); callout("TIRO D'ASSO!", GOLD, `+${pts}`, 2); snd.skillShot(); }
    }
    if (s.lanes[i]) { addScore(100); return; }
    s.lanes[i] = true; addScore(500); snd.rollover(i);
    if (s.lanes.every(Boolean)) {
      s.mult = Math.min(5, s.mult + 1); s.lanes = [false, false, false]; s.laneFlash = 1;
      addScore(2000);
      if (s.mult >= 3 && !multi()) {
        s.save = Math.max(s.save, 10);
        callout(`MOLTIPLICATORE x${s.mult}`, GREEN, 'SCUDO RICARICATO 10 SECONDI');
      } else callout(`MOLTIPLICATORE x${s.mult}`, GREEN);
      snd.lanesComplete(s.mult);
    }
  }

  function loseBall() {
    // bonus di fine pallina
    const bonus = addScore(s.bonus, true);
    s.bonus = 0;
    s.ballsLeft -= 1; hooks.onLives?.(s.ballsLeft);
    s.shake = 0.4; buzz(80);
    s.mult = 1; s.lanes = [false, false, false]; s.lockLit = false;
    s.hurry = null; s.combo = { n: 0, t: -9 }; s.meteor = 0;
    if (s.ballsLeft <= 0) { s.over = true; callout('FINE MISSIONE', RED, `BONUS +${bonus}`, 3); snd.gameOver(); hooks.onGameOver?.(s.score); return; }
    callout(`BONUS +${bonus}`, ORANGE, `PALLINE ${s.ballsLeft}`, 3); snd.drain();
    s.drained = 1.4;
  }

  function drain(b) {
    b.st = 'gone';
    if (s.save > 0) {
      callout('SCUDO DEFLETTORE', BLUE, 'PALLINA SALVATA');
      snd.save();
      if (multi()) ejectFromHangar(b, 0.5); else { s.save = 0; laneBall(); }
      return;
    }
    const left = s.balls.filter((x) => x.st !== 'gone' && x !== b);
    if (left.length) {
      if (left.length === 1) {
        if (s.storm) { s.storm = false; callout('FINE TEMPESTA', VIOLET, `${s.stormJackpots} JACKPOT`, 2); snd.multiballEnd(); }
        if (s.multiball) { s.multiball = false; callout('FINE MULTIBALL', ORANGE); snd.multiballEnd(); }
      }
      return;
    }
    s.multiball = false; s.storm = false;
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
        addScore(50); s.bonus += 50; snd.sling(cx); burst(cx, cy, ORANGE, 8);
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
          const pts = addScore(s.meteor > 0 ? 300 : 100); s.bonus += 100; s.bumpHits += 1;
          floatPts(bm.x, bm.y - 34, pts, s.meteor > 0 ? RED : ORANGE);
          snd.bumper(i, bm.x, s.meteor > 0); buzz(10); burst(bm.x + nx * bm.r, bm.y + ny * bm.r, ORANGE, 10);
          missionProgress('meteor');
          if (s.bumpHits % 25 === 0) { const p2 = addScore(5000); callout('CAMPO DI ASTEROIDI', ORANGE, `+${p2}`); }
        }
        s.bumpFlash[i] = 0.12;
      }
    });
    if (b.st === 'lane' && b.y < 215) b.st = 'play';
    if (b.st !== 'play') return;
    // orbita: sale veloce nel corridoio destro, gira sotto l'arco e scende dall'altro
    if (b.x > 362 && b.x < LANE_X && b.y > 290 && b.y < 385 && b.vy < -420) { onOrbit(b, false); return; }
    // orbita inversa: su per il corridoio sinistro
    if (b.x > 22 && b.x < 56 && b.y > 300 && b.y < 440 && b.vy < -420) { onOrbit(b, true); return; }
    // rampa e warp: imbocco attraversato verso l'alto con abbastanza velocita'
    const up = py >= RAMP_MOUTH.y2 - 4 && b.y < RAMP_MOUTH.y2 && b.vy < -320;
    if (up && b.x > RAMP_MOUTH.x1 && b.x < RAMP_MOUTH.x2) { onRamp(b); return; }
    if (up && b.x > WARP_MOUTH.x1 && b.x < WARP_MOUTH.x2) { onWarp(b); return; }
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
    snd.setMode(s.storm ? 'storm' : s.multiball ? 'multiball' : 'normal');
    s.shake = Math.max(0, s.shake - dt);
    s.save = Math.max(0, s.save - dt);
    s.laneFlash = Math.max(0, s.laneFlash - dt);
    s.hangarFlash = Math.max(0, s.hangarFlash - dt);
    s.warpFlash = Math.max(0, s.warpFlash - dt * 1.5);
    if (s.flash) { s.flash.life -= dt; if (s.flash.life <= 0) s.flash = null; }
    if (s.squadReset > 0) { s.squadReset -= dt; if (s.squadReset <= 0) s.targets = [true, true, true, true]; }
    for (let i = 0; i < 3; i++) s.bumpFlash[i] = Math.max(0, s.bumpFlash[i] - dt);
    for (const f of s.fx) { f.x += f.vx * dt; f.y += f.vy * dt; f.life -= dt; }
    s.fx = s.fx.filter((f) => f.life > 0);
    for (const tx of s.texts) { tx.life -= dt; tx.y -= 40 * dt; }
    s.texts = s.texts.filter((tx) => tx.life > 0);
    if (s.banner) { s.banner.life -= dt; if (s.banner.life <= 0) s.banner = null; }
    // spinner dell'orbita: ogni giro completo vale punti
    if (s.spin.v > 0.3) {
      s.spin.a += s.spin.v * dt * TAU; s.spin.acc += s.spin.v * dt;
      s.spin.v *= Math.exp(-dt * 0.9);
      while (s.spin.acc >= 1) { s.spin.acc -= 1; addScore(200); snd.spinner(s.spin.v); }
    } else s.spin.v = 0;
    // pioggia di meteore: scie sullo sfondo
    for (const m of s.streaks) { m.x += m.vx * dt; m.y += m.vy * dt; m.life -= dt; }
    s.streaks = s.streaks.filter((m) => m.life > 0);
    if (s.meteor > 0) {
      s.meteor -= dt;
      if (Math.random() < dt * 8) s.streaks.push({ x: Math.random() * SW + 80, y: -20, vx: -220 - Math.random() * 120, vy: 380 + Math.random() * 200, life: 1.8 });
      if (s.meteor <= 0) callout('FINE PIOGGIA DI METEORE', ORANGE);
    }
    if (s.over) { input.endFrame(); return; }
    // anomalia: il valore scende finche' non la catturi con un'orbita
    if (s.hurry) {
      s.hurry.t -= dt; s.hurry.v = Math.max(2500 * s.level, s.hurry.v - 800 * s.level * dt);
      if (s.hurry.t <= 0) { s.hurry = null; callout('ANOMALIA SVANITA', '#888'); snd.hurryLost(); }
    }
    if (s.drained > 0) {
      s.drained -= dt;
      if (s.drained <= 0) { s.balls = []; s.saveGiven = false; s.comboCrystal = false; laneBall(); }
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
        snd.flipper(i);
        const l = s.lanes;
        s.lanes = i === 0 ? [l[1], l[2], l[0]] : [l[2], l[0], l[1]];
      }
      st.held = held;
    });

    // molla di lancio
    const launchHeld = input.isDown('Space', 'ArrowDown', 'Enter') || touchLaunch.size > 0;
    const laneB = s.balls.find((b) => b.st === 'lane' && b.y >= BALL_HOME.y - 2 && Math.abs(b.vy) < 30);
    if (laneB && launchHeld) { s.charging = true; s.charge = Math.min(1, s.charge + dt * 1.2); snd.charge(s.charge); }
    else if (s.charging) {
      s.charging = false;
      if (laneB) {
        laneB.vy = -(1320 + 360 * s.charge);
        if (!multi() && !s.saveGiven) { s.save = 7; s.saveGiven = true; } // scudo una sola volta per pallina
        snd.launch(s.charge); buzz(20);
      } else snd.chargeStop();
      s.charge = 0;
    }
    padLaunch(laneB);

    // palline nell'hangar, sulla rampa, in orbita e nel tunnel warp
    for (const b of s.balls) {
      if (b.st === 'held') {
        b.hold -= dt;
        if (b.hold <= 0) { b.st = 'play'; b.x = HANGAR.x - 18; b.y = HANGAR.y + 14; b.vx = -280 - Math.random() * 120; b.vy = 220; snd.eject(); }
      } else if (b.st === 'ramp') {
        b.rt += dt / RAMP_TIME;
        const [x, y] = rampPoint(Math.min(1, b.rt));
        b.x = x; b.y = y;
        if (b.rt >= 1) { b.st = 'play'; b.vx = 70; b.vy = 260; }
      } else if (b.st === 'orbit') {
        b.rt += dt / ORBIT_TIME;
        const f = Math.min(1, b.rt);
        const [x, y] = orbitPoint(b.rev ? 1 - f : f);
        b.x = x; b.y = y;
        if (b.rt >= 1) { b.st = 'play'; if (b.rev) { b.vx = 0; b.vy = 300; } else { b.vx = 20; b.vy = 420; } }
      } else if (b.st === 'warp') {
        b.rt += dt / WARP_TIME;
        if (b.rt >= 1) {
          b.st = 'play'; b.x = WARP_OUT.x; b.y = WARP_OUT.y;
          b.vx = (Math.random() - 0.5) * 360; b.vy = 80;
          s.warpFlash = 1; burst(WARP_OUT.x, WARP_OUT.y, VIOLET, 18, 240); snd.warpOut();
        }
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
    ctx.drawImage(bgImage(), 0, 0);
    drawStars(ctx, s.t, s.storm ? 0.6 : s.warpFlash * 0.8);
    // scie della pioggia di meteore (dietro al tavolo)
    for (const m of s.streaks) {
      ctx.globalAlpha = Math.min(1, m.life);
      const grd = ctx.createLinearGradient(m.x, m.y, m.x - m.vx * 0.12, m.y - m.vy * 0.12);
      grd.addColorStop(0, '#ffd9a8'); grd.addColorStop(1, 'rgba(255,138,0,0)');
      ctx.strokeStyle = grd; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(m.x - m.vx * 0.12, m.y - m.vy * 0.12); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.drawImage(tableImage(), 0, 0);
    const blink = Math.floor(s.t * 6) % 2 === 0;

    drawShipLights(ctx, s.t, s.assault);
    const rampHot = s.multiball || s.storm || (!s.lockLit && s.rampsForLock === 1);
    drawRampChevrons(ctx, s.t, rampHot);

    // corsie in alto (quella del tiro d'asso lampeggia)
    ROLLOVERS.forEach((r, i) => {
      const on = s.lanes[i] || (s.laneFlash > 0 && blink) || (s.skillLive && i === s.skillLane && blink);
      ctx.save(); if (on) glow(ctx, GREEN, 16);
      ctx.fillStyle = on ? GREEN : '#1d4a12';
      ctx.beginPath(); ctx.arc(r.x, r.y, 7, 0, TAU); ctx.fill();
      noGlow(ctx); ctx.restore();
    });
    label(ctx, `x${s.mult}`, 226, 66, s.mult > 1 ? GREEN : '#4a6a42', 9, 'center');

    // hangar della corazzata: il colore dice cosa succede se ci entri
    let hot = null;
    if (s.assault) hot = ['ASSALTO', RED];
    else if (s.storm) hot = ['JACKPOT', VIOLET];
    else if (s.crystals >= 5 && !s.multiball) hot = ['TEMPESTA', VIOLET];
    else if (s.lockLit && !s.multiball) hot = ['ATTRACCO', BLUE];
    else if (s.extraLit) hot = ['EXTRA', GREEN];
    ctx.save(); glow(ctx, hot ? hot[1] : RED, s.hangarFlash > 0 || (hot && blink) ? 26 : 8);
    ctx.fillStyle = '#0a0004'; ctx.strokeStyle = hot ? hot[1] : '#7a2030'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(HANGAR.x, HANGAR.y, HANGAR.r, 0, TAU); ctx.fill(); ctx.stroke();
    noGlow(ctx); ctx.restore();
    if (hot && blink) label(ctx, hot[0], HANGAR.x, HANGAR.y - 30, hot[1], 7, 'center');

    // spinner all'ingresso dell'orbita
    const sh = Math.abs(Math.cos(s.spin.a));
    ctx.save(); if (s.spin.v > 1) glow(ctx, BLUE, 12);
    ctx.fillStyle = s.spin.v > 1 ? '#d8f2ff' : '#3a6a88';
    ctx.fillRect(SPINNER.x - 13, SPINNER.y - 1 - sh * 5, 26, 2 + sh * 10);
    noGlow(ctx); ctx.restore();
    ctx.fillStyle = '#7fd4ff'; ctx.fillRect(SPINNER.x - 16, SPINNER.y - 1, 3, 2); ctx.fillRect(SPINNER.x + 13, SPINNER.y - 1, 3, 2);

    // portali warp
    drawPortal(ctx, 220, 396, 22, 7, s.t, s.warpFlash || (s.done[3] ? 0.2 : 0.5));
    drawPortal(ctx, WARP_OUT.x, WARP_OUT.y, 18, 6, s.t * 1.4, s.warpFlash);

    // frecce dei tiri: lampeggiano quando il tiro fa avanzare qualcosa
    arrow(ctx, 380, 394, s.hurry ? VIOLET : BLUE, (s.hurry || !s.done[0] || s.storm) && blink);
    arrow(ctx, 314, 362, rampHot ? GOLD : BLUE, (rampHot || !s.done[2]) && blink);
    arrow(ctx, 220, 362, VIOLET, (!s.done[3] || s.storm || !s.hurry) && !blink);

    BUMPERS.forEach((bm, i) => drawAsteroid(ctx, bm, s.bumpFlash[i], s.t, s.meteor > 0));
    TARGETS.forEach((tg, i) => drawFighter(ctx, tg, s.targets[i], !s.done[1] && blink && i === Math.floor(s.t * 5) % 4, s.t));
    FLIPPERS.forEach((f, i) => drawFlipper(ctx, f, s.flip[i].angle, s.flip[i].held));

    // pannello missioni (sopra il pianeta)
    MISSIONS.forEach((m, i) => {
      const x = 72 + i * 72; const y = 432;
      const done = s.done[i];
      ctx.fillStyle = done ? GREEN : s.assault ? (blink ? RED : '#55101c') : 'rgba(255,255,255,0.08)';
      ctx.fillRect(x - 33, y, 66, 16);
      ctx.strokeStyle = done ? GREEN : 'rgba(127,212,255,0.35)'; ctx.lineWidth = 1; ctx.strokeRect(x - 33, y, 66, 16);
      label(ctx, m.name, x, y + 5, done ? '#03010c' : '#cfe8ff', 5, 'center');
      const p = Math.min(m.need, s.prog[m.key]);
      if (m.need > 5) {
        ctx.fillStyle = '#333'; ctx.fillRect(x - 25, y + 20, 50, 3);
        ctx.fillStyle = ORANGE; ctx.fillRect(x - 25, y + 20, done ? 50 : (50 * p) / m.need, 3);
      } else if (m.need > 1) {
        for (let k = 0; k < m.need; k++) { ctx.fillStyle = k < p || done ? GREEN : '#333'; ctx.fillRect(x - m.need * 5 + 2 + k * 10, y + 20, 7, 3); }
      }
    });
    // cristalli (5 = tempesta) e spie d'attracco
    for (let k = 0; k < 5; k++) {
      const on = k < s.crystals;
      const cx = 175 + k * 20; const cy = 596;
      ctx.save(); if (on) glow(ctx, VIOLET, s.crystals >= 5 && blink ? 22 : 10);
      ctx.fillStyle = on ? VIOLET : '#2a1838';
      ctx.beginPath(); ctx.moveTo(cx, cy - 8); ctx.lineTo(cx + 6, cy); ctx.lineTo(cx, cy + 8); ctx.lineTo(cx - 6, cy); ctx.closePath(); ctx.fill();
      if (on) { ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(cx - 2, cy - 4, 2, 3); }
      noGlow(ctx); ctx.restore();
    }
    for (let k = 0; k < 2; k++) {
      ctx.fillStyle = k < s.locked ? BLUE : '#1b2a3a';
      ctx.beginPath(); ctx.arc(205 + k * 20, 618, 4, 0, TAU); ctx.fill();
    }

    // molla
    const springY = BALL_HOME.y + R + 2 + s.charge * 22;
    ctx.fillStyle = s.charge > 0 ? BLUE : '#1f4a66';
    ctx.fillRect(LANE_X + 6, springY, LANE_OUT - LANE_X - 12, 8);
    ctx.strokeStyle = '#1f4a66'; ctx.lineWidth = 2; ctx.beginPath();
    for (let y = springY + 8, k = 0; y < 788; y += 5, k++) ctx.lineTo(k % 2 ? LANE_X + 8 : LANE_OUT - 8, y);
    ctx.stroke();

    // palline (quella sulla rampa e' sopraelevata: piu' grande; nel warp e' invisibile)
    if (s.drained <= 0) {
      for (const b of s.balls) {
        if (b.st === 'gone' || b.st === 'held' || b.st === 'warp') continue;
        b.trail.forEach((p, i) => {
          ctx.globalAlpha = (i / b.trail.length) * 0.25; ctx.fillStyle = s.storm ? VIOLET : BLUE;
          ctx.beginPath(); ctx.arc(p.x, p.y, R * 0.8, 0, TAU); ctx.fill();
        });
        ctx.globalAlpha = 1;
        drawBall(ctx, b.x, b.y, b.st === 'ramp' ? 1.35 : 1, s.storm ? VIOLET : '#8fa4c8');
      }
    }

    for (const f of s.fx) { ctx.globalAlpha = Math.min(1, f.life * 3); ctx.fillStyle = f.color; ctx.fillRect(f.x - 2, f.y - 2, 3, 3); }
    ctx.globalAlpha = 1;
    for (const tx of s.texts) { ctx.globalAlpha = Math.min(1, tx.life * 2); label(ctx, tx.text, tx.x, tx.y, tx.color, tx.text.length > 12 ? 7 : 9, 'center'); }
    ctx.globalAlpha = 1;

    // intestazione
    label(ctx, String(s.score).padStart(8, '0'), 14, 14, '#fff', 11);
    label(ctx, `PALLINE ${s.ballsLeft}`, SW - 14, 14, ORANGE, 9, 'right');
    if (s.hurry) label(ctx, `ANOMALIA ${Math.round(s.hurry.v)} > ORBITA`, 14, 30, blink ? VIOLET : '#fff', 7);
    else label(ctx, `${RANKS[Math.min(RANKS.length - 1, s.level - 1)]} - LIV ${s.level}`, 14, 30, '#8aa0c0', 7);
    if (s.storm) label(ctx, 'TEMPESTA', SW - 14, 30, VIOLET, 7, 'right');
    else if (s.meteor > 0) label(ctx, `METEORE ${Math.ceil(s.meteor)}`, SW - 14, 30, ORANGE, 7, 'right');
    else if (s.multiball) label(ctx, 'MULTIBALL', SW - 14, 30, GOLD, 7, 'right');
    if (s.combo.n >= 2 && s.t - s.combo.t < 4) {
      ctx.fillStyle = 'rgba(255,225,0,0.25)'; ctx.fillRect(14, 44, 80 * (1 - (s.t - s.combo.t) / 4), 3);
      label(ctx, `COMBO x${s.combo.n}`, 14, 50, GOLD, 7);
    }
    if (s.save > 0 && s.balls.some((b) => b.st === 'play')) label(ctx, `SCUDO DEFLETTORE ${Math.ceil(s.save)}`, 215, 762, BLUE, 7, 'center');
    if (s.balls.some((b) => b.st === 'lane') && s.drained <= 0 && !s.over && blink) label(ctx, 'LANCIO', BALL_HOME.x, 620, BLUE, 7, 'center');

    // messaggio grande: pannello a matrice di punti che entra zoomando
    if (s.banner) {
      const age = 2.2 - s.banner.life;
      const a = Math.min(1, s.banner.life * 2);
      const sc = Math.min(1, 0.55 + age * 5);
      ctx.save(); ctx.translate(215, 494); ctx.scale(sc, sc); ctx.translate(-215, -494);
      ctx.globalAlpha = a * 0.85; ctx.fillStyle = '#05020c'; ctx.fillRect(30, 466, 370, 54);
      ctx.fillStyle = dotPattern(ctx); ctx.fillRect(30, 466, 370, 54);
      ctx.strokeStyle = s.banner.color; ctx.lineWidth = 1.5; ctx.strokeRect(30, 466, 370, 54);
      ctx.globalAlpha = a;
      ctx.save(); glow(ctx, s.banner.color, 14);
      label(ctx, s.banner.text, 215, 476, s.banner.color, s.banner.text.length > 18 ? 9 : s.banner.text.length > 14 ? 11 : 13, 'center');
      noGlow(ctx); ctx.restore();
      if (s.banner.sub) label(ctx, s.banner.sub, 215, 500, '#ffffff', s.banner.sub.length > 28 ? 6 : 8, 'center');
      ctx.restore();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    // lampo a tutto schermo sugli eventi grandi
    if (s.flash) {
      ctx.globalAlpha = (s.flash.life / s.flash.max) * 0.35; ctx.fillStyle = s.flash.color; ctx.fillRect(0, 0, SW, SH);
      ctx.globalAlpha = 1;
    }
  }

  const loop = createLoop(update, render);
  hooks.onLives?.(s.ballsLeft);
  laneBall();
  callout('ARMATA STELLARE', ORANGE, 'TIENI PREMUTO LANCIO', 1);
  render();
  return {
    start: () => { loop.start(); if (s.t === 0) snd.start(); },
    stop: () => { loop.stop(); snd.stopAll(); touchFlip.forEach((t) => t.clear()); touchLaunch = new Set(); },
    destroy: () => { loop.stop(); snd.close(); input.destroy(); pointers.destroy(); padState({ mode: 'flip' }); },
  };
}
