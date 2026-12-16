// ULTIMO BASTIONE - grafica: campo di battaglia, mura, torri, eroe, mostri e boss.
// Tutto disegnato con il canvas (nessuna immagine esterna). Gli sprite vengono disegnati una volta
// sola in una cache, con la loro versione bianca (lampo quando vengono colpiti).

export const W = 450;
export const H = 800;
export const WALL_Y = 600; // fronte delle mura: qui i mostri si fermano e attaccano
export const WALK_Y = 652; // camminamento dell'eroe
export const SLOT_X = Object.freeze([45, 135, 225, 315, 405]);
export const SLOT_Y = 606;
const TAU = Math.PI * 2;

export const GOLD = '#ffd23a';
export const ACID = '#9dff3a';
export const BLOOD = '#b7ff4a';

export function rng(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

// ------------------------------ sprite in cache -------------------------------
const cache = new Map();
function tint(src, color) {
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
  const g = c.getContext('2d');
  g.drawImage(src, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
  return c;
}
export function sprite(key, w, h, draw) {
  let s = cache.get(key);
  if (s) return s;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.translate(w / 2, h / 2); draw(g);
  s = { c, w, h, white: null };
  cache.set(key, s);
  return s;
}
export function blit(ctx, s, x, y, { rot = 0, sc = 1, flash = false, alpha = 1, flip = false } = {}) {
  if (flash && !s.white) s.white = tint(s.c, '#ffffff');
  ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot);
  if (sc !== 1 || flip) ctx.scale(flip ? -sc : sc, sc);
  if (alpha < 1) ctx.globalAlpha = alpha;
  ctx.drawImage(flash ? s.white : s.c, -s.w / 2, -s.h / 2);
  ctx.restore();
}

function ell(g, x, y, rx, ry, fill, rot = 0) { g.fillStyle = fill; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); g.fill(); }
function circ(g, x, y, r, fill) { g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
function radial(g, x, y, r, stops) {
  const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
  stops.forEach(([o, c]) => gr.addColorStop(o, c));
  return gr;
}
function eyes(g, x, y, gap, r, color) {
  g.save(); g.shadowColor = color; g.shadowBlur = r * 4;
  circ(g, x - gap, y, r, color); circ(g, x + gap, y, r, color);
  g.restore();
  circ(g, x - gap, y, r * 0.45, '#fff'); circ(g, x + gap, y, r * 0.45, '#fff');
}
function poly(g, pts, fill, stroke) {
  g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.stroke(); }
}

// ------------------------------ mostri ----------------------------------------
// ogni mostro ha 2 fotogrammi di camminata (f = 0 / 1); guardano verso il basso (verso le mura)
const MONSTER_ART = {
  ratto(g, f) {
    const s = f ? 1 : -1;
    g.strokeStyle = '#6b5049'; g.lineWidth = 2.5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(0, -8); g.quadraticCurveTo(7 * s, -16, 2 * s, -22); g.stroke();
    g.lineWidth = 2; g.strokeStyle = '#3a2a26';
    for (const [lx, ly, d] of [[-7, -3, 1], [7, -3, -1], [-7, 5, -1], [7, 5, 1]]) {
      g.beginPath(); g.moveTo(lx * 0.6, ly); g.lineTo(lx, ly + 3 * d * s); g.stroke();
    }
    ell(g, 0, 0, 7, 10, radial(g, 0, 0, 10, [[0, '#9a8580'], [1, '#4c3a36']]));
    ell(g, 0, 8, 5, 5, '#7d6863');
    ell(g, -4, 4, 2.5, 3, '#c78f8a'); ell(g, 4, 4, 2.5, 3, '#c78f8a');
    circ(g, 0, 13, 1.6, '#ff8aa0');
    eyes(g, 0, 8, 2.4, 1.2, '#ff2b2b');
  },
  predone(g, f) {
    const s = f ? 1 : -1;
    ell(g, -5, 9 + s * 2, 3, 4, '#2f4a1f'); ell(g, 5, 9 - s * 2, 3, 4, '#2f4a1f');
    ell(g, 0, 0, 10, 9, radial(g, 0, 0, 11, [[0, '#7da64a'], [1, '#33501e']]));
    // mazza
    g.save(); g.translate(10, 2 + s); g.rotate(0.5 + s * 0.15);
    g.fillStyle = '#5a3a1e'; g.fillRect(-1.5, -14, 3, 16);
    circ(g, 0, -14, 4.5, '#6e4a26'); g.fillStyle = '#ccc';
    for (const a of [0, 2, 4]) { g.beginPath(); g.arc(Math.cos(a) * 4.5, -14 + Math.sin(a) * 4.5, 1.2, 0, TAU); g.fill(); }
    g.restore();
    ell(g, -10, 1, 3, 3, '#5f8a3a');
    // cappuccio
    g.fillStyle = '#4a2f5c'; g.beginPath(); g.ellipse(0, -1, 9, 8, 0, Math.PI, TAU); g.fill();
    ell(g, 0, 3, 7, 5.5, '#88b357');
    poly(g, [[-7, 1], [-14, -2], [-7, 4]], '#88b357'); poly(g, [[7, 1], [14, -2], [7, 4]], '#88b357');
    eyes(g, 0, 3, 3, 1.5, '#ffe93a');
    g.fillStyle = '#1b2a10'; g.fillRect(-2.5, 6, 5, 1.5);
  },
  bruto(g, f) {
    const s = f ? 1 : -1;
    ell(g, -8, 15 + s * 2, 5, 6, '#2b3324'); ell(g, 8, 15 - s * 2, 5, 6, '#2b3324');
    ell(g, 0, 0, 17, 15, radial(g, 0, 0, 18, [[0, '#6f8a5a'], [1, '#2d3d22']]));
    // spalline chiodate
    for (const sx of [-1, 1]) {
      ell(g, sx * 13, -2, 7, 6, '#4f4a46');
      g.fillStyle = '#c9c2b8';
      for (let i = 0; i < 3; i++) poly(g, [[sx * (9 + i * 4), -6], [sx * (10 + i * 4), -13], [sx * (12 + i * 4), -6]], '#c9c2b8');
    }
    // ascia
    g.save(); g.translate(-17, 6 - s * 2); g.rotate(-0.4 - s * 0.12);
    g.fillStyle = '#4a321c'; g.fillRect(-2, -18, 4, 26);
    poly(g, [[0, -18], [-11, -22], [-13, -11], [0, -9]], '#9aa3ab'); poly(g, [[-11, -22], [-13, -11], [-11, -12]], '#dfe6ea');
    g.restore();
    ell(g, 16, 6 + s * 2, 5, 5, '#6f8a5a');
    // testa
    ell(g, 0, 7, 9, 8, '#7f9c64');
    poly(g, [[-6, 11], [-5, 16], [-3, 11]], '#fff8d8'); poly(g, [[6, 11], [5, 16], [3, 11]], '#fff8d8');
    eyes(g, 0, 5, 3.6, 1.7, '#ff4a1f');
    g.fillStyle = '#3c2a1a'; g.fillRect(-6, 1, 12, 2);
  },
  scarabeo(g, f) {
    const s = f ? 1 : -1;
    g.strokeStyle = '#1a1c26'; g.lineWidth = 2.6; g.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const y = -6 + i * 7; const k = (i % 2 ? s : -s) * 3;
      g.beginPath(); g.moveTo(-10, y); g.lineTo(-18, y + k); g.lineTo(-20, y + k + 5); g.stroke();
      g.beginPath(); g.moveTo(10, y); g.lineTo(18, y - k); g.lineTo(20, y - k + 5); g.stroke();
    }
    ell(g, 0, -2, 14, 15, radial(g, 0, -2, 16, [[0, '#6a86c0'], [0.5, '#2b3a6a'], [1, '#121733']]));
    g.strokeStyle = '#0a0d1e'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, -17); g.lineTo(0, 10); g.stroke();
    g.strokeStyle = 'rgba(160,200,255,0.55)'; g.lineWidth = 1.5;
    g.beginPath(); g.ellipse(-5, -6, 4, 8, 0.3, 3.6, 5.2); g.stroke();
    g.beginPath(); g.ellipse(5, -6, 4, 8, -0.3, 4.2, 5.8); g.stroke();
    // placche
    g.strokeStyle = 'rgba(0,0,0,0.45)';
    for (const y of [-8, 0]) { g.beginPath(); g.moveTo(-12, y); g.quadraticCurveTo(0, y + 4, 12, y); g.stroke(); }
    ell(g, 0, 12, 8, 6, '#1e2440');
    g.fillStyle = '#c0c8d8';
    poly(g, [[-5, 15], [-9, 22], [-2, 17]], '#c0c8d8'); poly(g, [[5, 15], [9, 22], [2, 17]], '#c0c8d8');
    eyes(g, 0, 12, 3.4, 1.4, '#36e0ff');
  },
  arpia(g, f) {
    const a = f ? 0.5 : -0.25;
    for (const sx of [-1, 1]) {
      g.save(); g.scale(sx, 1); g.rotate(a);
      g.fillStyle = '#3a1f4f';
      g.beginPath(); g.moveTo(3, -2); g.lineTo(22, -10); g.lineTo(20, -4); g.lineTo(25, 0); g.lineTo(18, 2); g.lineTo(20, 7); g.lineTo(5, 4); g.closePath(); g.fill();
      g.strokeStyle = '#8a4fb3'; g.lineWidth = 1; g.beginPath(); g.moveTo(3, -1); g.lineTo(22, -10); g.moveTo(4, 1); g.lineTo(25, 0); g.moveTo(4, 3); g.lineTo(20, 7); g.stroke();
      g.restore();
    }
    ell(g, 0, 0, 6, 9, radial(g, 0, 0, 9, [[0, '#a15dd0'], [1, '#3a1f4f']]));
    poly(g, [[-3, -8], [-5, -14], [-1, -9]], '#c48ae8'); poly(g, [[3, -8], [5, -14], [1, -9]], '#c48ae8');
    ell(g, 0, 5, 4, 4, '#b06fdc');
    eyes(g, 0, 4, 2, 1.1, '#ff3df2');
    poly(g, [[-2, 9], [0, 13], [2, 9]], '#f2e6b0');
  },
  sputacido(g, f) {
    const p = f ? 1.06 : 0.96;
    ell(g, -8, 12, 4, 4, '#3d4a1c'); ell(g, 8, 12, 4, 4, '#3d4a1c');
    g.save(); g.scale(p, 2 - p);
    ell(g, 0, -2, 14, 13, radial(g, 0, -2, 15, [[0, '#d8ff6a'], [0.45, '#79a82a'], [1, '#2c3d12']]));
    g.restore();
    for (const [x, y, r] of [[-6, -8, 3], [5, -10, 2.4], [8, -2, 2], [-9, 2, 2]]) {
      g.save(); g.shadowColor = ACID; g.shadowBlur = 6; circ(g, x, y, r, '#c6ff4a'); g.restore();
    }
    ell(g, 0, 8, 7, 5, '#4d6a1a');
    ell(g, 0, 10, 4.5, 3.2, '#160f05');
    g.save(); g.shadowColor = ACID; g.shadowBlur = 8; circ(g, 0, 11, 1.8, ACID); g.restore();
    eyes(g, 0, 3, 4, 1.4, '#ffef3a');
  },
  melma(g, f) {
    const p = f ? 1.08 : 0.94;
    g.save(); g.scale(2 - p, p);
    g.globalAlpha = 0.9;
    ell(g, 0, 0, 17, 15, radial(g, 0, 0, 17, [[0, '#ffb0f0'], [0.5, '#d23ac0'], [1, '#55104d']]));
    g.globalAlpha = 1;
    ell(g, -5, -6, 5, 3, 'rgba(255,255,255,0.45)', -0.4);
    for (const [x, y] of [[4, -3], [-6, 4], [7, 6]]) circ(g, x, y, 2.3, 'rgba(80,10,60,0.6)');
    g.restore();
    eyes(g, 0, 4, 4, 1.6, '#fff13a');
  },
  mini(g, f) { // melmina, nata dalla melma
    const p = f ? 1.1 : 0.92;
    g.save(); g.scale(2 - p, p);
    ell(g, 0, 0, 9, 8, radial(g, 0, 0, 9, [[0, '#ffb0f0'], [0.5, '#d23ac0'], [1, '#55104d']]));
    g.restore();
    eyes(g, 0, 2, 2.4, 1.1, '#fff13a');
  },
  troll(g, f) {
    const s = f ? 1 : -1;
    ell(g, -12, 24 + s * 3, 8, 9, '#3a4452'); ell(g, 12, 24 - s * 3, 8, 9, '#3a4452');
    ell(g, 0, 0, 28, 24, radial(g, 0, 0, 30, [[0, '#8da2b8'], [0.6, '#56677c'], [1, '#2a3340']]));
    // pelliccia
    g.fillStyle = '#5e4630';
    g.beginPath(); g.ellipse(0, -8, 24, 12, 0, Math.PI, TAU); g.fill();
    for (let i = -20; i <= 20; i += 5) poly(g, [[i - 3, -8], [i, -1], [i + 3, -8]], '#5e4630');
    // braccia enormi
    ell(g, -27, 8 + s * 3, 10, 13, '#6c7f95'); ell(g, 27, 8 - s * 3, 10, 13, '#6c7f95');
    ell(g, -28, 19 + s * 3, 8, 7, '#8da2b8'); ell(g, 28, 19 - s * 3, 8, 7, '#8da2b8');
    // clava di pietra
    g.save(); g.translate(30, 20 - s * 3); g.rotate(0.3);
    g.fillStyle = '#4a321c'; g.fillRect(-3, -4, 6, 24);
    ell(g, 0, 22, 9, 8, '#7a7268'); ell(g, -2, 20, 4, 3, '#9a9288');
    g.restore();
    // testa con corna
    poly(g, [[-10, 4], [-22, -6], [-12, 8]], '#e8dcc0'); poly(g, [[10, 4], [22, -6], [12, 8]], '#e8dcc0');
    ell(g, 0, 10, 13, 11, '#7d92a8');
    eyes(g, 0, 8, 5, 2.2, '#ff7a1a');
    g.fillStyle = '#20262e'; g.fillRect(-7, 14, 14, 3);
    poly(g, [[-6, 15], [-4, 21], [-2, 15]], '#f5edd2'); poly(g, [[6, 15], [4, 21], [2, 15]], '#f5edd2');
  },
};
export const MONSTER_SIZE = { ratto: 50, predone: 50, bruto: 64, scarabeo: 60, arpia: 60, sputacido: 52, melma: 50, mini: 30, troll: 96 };
export function monsterSprite(kind, frame) {
  const sz = MONSTER_SIZE[kind];
  return sprite(`m:${kind}:${frame}`, sz, sz, (g) => MONSTER_ART[kind](g, frame));
}

// ------------------------------ boss ------------------------------------------
const BOSS_ART = {
  golem(g, f) {
    const s = f ? 1 : -1;
    ell(g, -20, 40 + s * 3, 14, 12, '#3b3631'); ell(g, 20, 40 - s * 3, 14, 12, '#3b3631');
    const rock = (x, y, w, h, c) => {
      g.fillStyle = c; g.beginPath();
      g.moveTo(x - w, y - h * 0.6); g.lineTo(x - w * 0.6, y - h); g.lineTo(x + w * 0.7, y - h * 0.9); g.lineTo(x + w, y - h * 0.2);
      g.lineTo(x + w * 0.8, y + h); g.lineTo(x - w * 0.7, y + h * 0.9); g.closePath(); g.fill();
    };
    rock(0, 0, 44, 36, '#5c554c');
    rock(-4, -6, 34, 26, '#7a7266');
    rock(-44, 10 + s * 4, 16, 22, '#615a50'); rock(44, 10 - s * 4, 16, 22, '#615a50');
    rock(-46, 34 + s * 4, 14, 11, '#7a7266'); rock(46, 34 - s * 4, 14, 11, '#7a7266');
    // crepe di lava
    g.save(); g.shadowColor = '#ff6a1f'; g.shadowBlur = 10; g.strokeStyle = '#ffb020'; g.lineWidth = 2.2;
    g.beginPath(); g.moveTo(-20, -20); g.lineTo(-8, -4); g.lineTo(-14, 10); g.moveTo(12, -24); g.lineTo(6, -6); g.lineTo(18, 8); g.lineTo(10, 22);
    g.moveTo(-40, 2); g.lineTo(-48, 16); g.moveTo(40, 4); g.lineTo(47, 18); g.stroke();
    g.restore();
    rock(0, 22, 18, 14, '#6b6358');
    g.save(); g.shadowColor = '#ff6a1f'; g.shadowBlur = 16; circ(g, -8, 20, 4, '#ffd040'); circ(g, 8, 20, 4, '#ffd040'); g.restore();
    circ(g, -8, 20, 1.8, '#fff'); circ(g, 8, 20, 1.8, '#fff');
    g.fillStyle = '#ff7a1f'; g.fillRect(-7, 29, 14, 3);
    // muschio
    for (const [x, y] of [[-24, -18], [20, -14], [-30, 20]]) ell(g, x, y, 6, 3, 'rgba(90,130,60,0.8)');
  },
  regina(g, f) {
    const a = f ? 0.25 : -0.15;
    for (const sx of [-1, 1]) {
      for (let k = 0; k < 2; k++) {
        g.save(); g.scale(sx, 1); g.rotate(a + k * 0.35 - 0.2);
        g.globalAlpha = 0.55; ell(g, 42, -10 + k * 18, 40, 13, '#c9a8ff'); g.globalAlpha = 1;
        g.strokeStyle = 'rgba(80,40,140,0.8)'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(6, -10 + k * 18); g.lineTo(80, -10 + k * 18); g.moveTo(30, -4 + k * 18); g.lineTo(60, -18 + k * 18); g.stroke();
        g.restore();
      }
    }
    // addome
    ell(g, 0, -32, 20, 30, radial(g, 0, -32, 30, [[0, '#ffd34a'], [0.5, '#b86a10'], [1, '#3a1d08']]));
    g.strokeStyle = '#2a1404'; g.lineWidth = 4;
    for (const y of [-48, -36, -24]) { g.beginPath(); g.moveTo(-18, y); g.quadraticCurveTo(0, y + 6, 18, y); g.stroke(); }
    // torace e testa
    ell(g, 0, 6, 18, 16, radial(g, 0, 6, 18, [[0, '#7a4fb8'], [1, '#2a1448']]));
    ell(g, 0, 28, 14, 12, '#4a2c78');
    poly(g, [[-8, 36], [-14, 50], [-3, 40]], '#e8e0ff'); poly(g, [[8, 36], [14, 50], [3, 40]], '#e8e0ff');
    // corona
    g.save(); g.shadowColor = '#ff3df2'; g.shadowBlur = 10;
    poly(g, [[-12, 18], [-10, 8], [-5, 15], [0, 4], [5, 15], [10, 8], [12, 18]], '#ff74f4');
    g.restore();
    for (const [x, y] of [[-6, 27], [6, 27], [-11, 31], [11, 31]]) { g.save(); g.shadowColor = '#ff3df2'; g.shadowBlur = 8; circ(g, x, y, 2.6, '#ff3df2'); g.restore(); }
  },
  behemoth(g, f) {
    const s = f ? 1 : -1;
    for (const [x, y, d] of [[-40, -20, 1], [40, -20, -1], [-44, 22, -1], [44, 22, 1]]) ell(g, x, y + d * s * 5, 13, 16, '#2a2420');
    ell(g, 0, 0, 48, 50, radial(g, 0, 0, 52, [[0, '#8a4a3a'], [0.6, '#4a2620'], [1, '#1c0e0c']]));
    // corazza a placche
    g.strokeStyle = '#140806'; g.lineWidth = 3;
    for (let i = -2; i <= 2; i++) { g.beginPath(); g.ellipse(0, -10 + i * 14, 42 - Math.abs(i) * 6, 10, 0, Math.PI, TAU); g.fillStyle = i % 2 ? '#5a3a30' : '#6b4636'; g.fill(); g.stroke(); }
    for (let i = -3; i <= 3; i++) poly(g, [[i * 11 - 4, -30], [i * 11, -46 + Math.abs(i) * 4], [i * 11 + 4, -30]], '#d8cbb0');
    // testa
    ell(g, 0, 40, 26, 20, '#5a2e24');
    poly(g, [[-18, 34], [-46, 18], [-40, 30], [-22, 44]], '#efe4c8'); poly(g, [[18, 34], [46, 18], [40, 30], [22, 44]], '#efe4c8');
    poly(g, [[-6, 50], [0, 66], [6, 50]], '#efe4c8');
    eyes(g, 0, 38, 11, 3.2, '#ff2b1a');
    g.fillStyle = '#ff6a1f'; g.globalAlpha = 0.8; g.fillRect(-10, 52, 20, 3); g.globalAlpha = 1;
  },
  divoratore(g, f) {
    const p = f ? 1 : 0;
    for (let i = 5; i >= 0; i--) {
      const y = -70 + i * 14; const r = 40 - i * 1.5 + (i % 2 ? p * 2 : -p * 2);
      ell(g, Math.sin(i * 1.3 + p) * 4, y, r, 18, i % 2 ? '#3a2448' : '#4a2e5c');
      for (let k = -2; k <= 2; k++) circ(g, k * 14, y - 8, 2.4, '#ff3df2');
    }
    ell(g, 0, 16, 52, 46, radial(g, 0, 16, 52, [[0, '#6a3a86'], [0.7, '#2e1840'], [1, '#12081a']]));
    // fauci a raggiera
    ell(g, 0, 26, 32, 28, '#0a0410');
    g.save(); g.shadowColor = '#ff2b6a'; g.shadowBlur = 18; ell(g, 0, 26, 14, 12, '#ff2b6a'); g.restore();
    ell(g, 0, 26, 7, 6, '#ffe0f0');
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * TAU; const x = Math.cos(a) * 30; const y = 26 + Math.sin(a) * 26;
      const ix = Math.cos(a) * 18; const iy = 26 + Math.sin(a) * 15;
      poly(g, [[x + Math.cos(a + 1.6) * 5, y + Math.sin(a + 1.6) * 5], [ix, iy], [x - Math.cos(a + 1.6) * 5, y - Math.sin(a + 1.6) * 5]], '#f2eadc');
    }
    for (const sx of [-1, 1]) { eyes(g, sx * 34, -6, 0, 3, '#39ffcf'); eyes(g, sx * 42, 8, 0, 2.4, '#39ffcf'); }
  },
};
export const BOSS_SIZE = { golem: 120, regina: 200, behemoth: 130, divoratore: 140 };
export function bossSprite(kind, frame) {
  const sz = BOSS_SIZE[kind];
  return sprite(`b:${kind}:${frame}`, sz, sz + 60, (g) => { g.translate(0, kind === 'regina' ? 20 : 0); BOSS_ART[kind](g, frame); });
}

// ------------------------------ eroe -------------------------------------------
// visto da dietro: guarda verso il campo (in alto). L'arma cambia col livello.
const GUN_COLORS = ['#3ad7ff', '#3ad7ff', '#ffe23a', '#ff8a2a', '#c86bff', '#ff3d6e'];
export function heroSprite(level, frame) {
  return sprite(`hero:${level}:${frame}`, 56, 64, (g) => {
    const s = frame ? 1 : -1;
    // mantello
    g.fillStyle = '#7a1420'; g.beginPath(); g.moveTo(-11, -2); g.quadraticCurveTo(-15 + s, 18, -10, 24); g.lineTo(10, 24); g.quadraticCurveTo(15 - s, 18, 11, -2); g.closePath(); g.fill();
    g.fillStyle = '#a01c2c'; g.beginPath(); g.moveTo(-8, 0); g.quadraticCurveTo(-10, 16, -6, 22); g.lineTo(6, 22); g.quadraticCurveTo(10, 16, 8, 0); g.closePath(); g.fill();
    // spalle e braccia
    ell(g, -12, -2, 6, 5, '#8a96a8'); ell(g, 12, -2, 6, 5, '#8a96a8');
    ell(g, -12, -3, 4, 3, '#c0cad8'); ell(g, 12, -3, 4, 3, '#c0cad8');
    // arma (verso l'alto)
    const col = GUN_COLORS[level - 1] || '#3ad7ff';
    const n = level >= 6 ? 3 : level >= 4 ? 2 : 1;
    const len = 18 + level * 2;
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 6;
      g.fillStyle = '#2a2f3a'; g.fillRect(x - 2.5, -8 - len, 5, len);
      g.fillStyle = '#4a5466'; g.fillRect(x - 1.5, -8 - len, 1.5, len);
      g.save(); g.shadowColor = col; g.shadowBlur = 8; g.fillStyle = col; g.fillRect(x - 2, -10 - len, 4, 3); g.restore();
    }
    g.fillStyle = '#353c4a'; g.fillRect(-8, -14, 16, 9);
    g.save(); g.shadowColor = col; g.shadowBlur = 6; g.fillStyle = col; g.fillRect(-6, -12, 12, 2); g.restore();
    ell(g, -7, -7, 3, 3, '#c0cad8'); ell(g, 7, -7, 3, 3, '#c0cad8');
    // elmo
    ell(g, 0, 2, 8, 8, radial(g, 0, 2, 9, [[0, '#d8e0ec'], [1, '#56607a']]));
    g.fillStyle = '#a01c2c'; g.fillRect(-1.5, -6, 3, 15);
  });
}

// ------------------------------ torri e armi -----------------------------------
export const TURRET_INFO = Object.freeze({
  minigun: { name: 'MINIGUN', color: '#ffd23a' },
  shotgun: { name: 'SHOTGUN', color: '#ff8a2a' },
  fiamme: { name: 'LANCIAFIAMME', color: '#ff4a1a' },
  missili: { name: 'MISSILI', color: '#ff3d6e' },
  laser: { name: 'LASER', color: '#ff2bd6' },
  tesla: { name: 'ELETTRICITA\'', color: '#5ad8ff' },
});
export function towerBase(built) {
  return sprite(`tower:${built ? 1 : 0}`, 70, 64, (g) => {
    // basamento sporgente dalle mura
    g.fillStyle = '#2b2a30'; g.beginPath(); g.ellipse(0, 6, 30, 24, 0, 0, TAU); g.fill();
    g.fillStyle = built ? '#6c6772' : '#4b4852'; g.beginPath(); g.ellipse(0, 2, 28, 22, 0, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1;
    for (let r = 10; r < 24; r += 6) { g.beginPath(); g.ellipse(0, 2, r + 4, r, 0, 0, TAU); g.stroke(); }
    for (let a = 0; a < TAU; a += TAU / 10) { g.beginPath(); g.moveTo(Math.cos(a) * 12, 2 + Math.sin(a) * 9); g.lineTo(Math.cos(a) * 28, 2 + Math.sin(a) * 22); g.stroke(); }
    // merli
    for (let a = 0; a < TAU; a += TAU / 8) {
      const x = Math.cos(a) * 25; const y = 2 + Math.sin(a) * 19;
      g.fillStyle = '#8a8590'; g.fillRect(x - 4, y - 5, 8, 8);
      g.fillStyle = '#5a5660'; g.fillRect(x - 4, y + 1, 8, 2);
    }
    if (!built) {
      g.setLineDash([3, 3]); g.strokeStyle = 'rgba(255,210,58,0.55)'; g.lineWidth = 1.5;
      g.beginPath(); g.ellipse(0, 2, 15, 11, 0, 0, TAU); g.stroke(); g.setLineDash([]);
      g.fillStyle = 'rgba(255,210,58,0.7)'; g.fillRect(-1.5, -4, 3, 12); g.fillRect(-6, 0.5, 12, 3);
    }
  });
}
// testa girevole dell'arma (punta verso l'alto, angolo 0 = su)
export function turretHead(kind, level) {
  return sprite(`head:${kind}:${level}`, 60, 70, (g) => {
    const col = TURRET_INFO[kind].color;
    const metal = (x, y, w, h, c = '#4a505c') => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    const lv = level - 1;
    ell(g, 0, 4, 14, 14, radial(g, 0, 4, 14, [[0, '#9aa4b4'], [1, '#2c313c']]));
    if (kind === 'minigun') {
      const n = 3 + lv;
      for (let i = 0; i < n; i++) metal(-6 + (i * 12) / (n - 1) - 1.5, -26 - lv * 3, 3, 26 + lv * 3, i % 2 ? '#5a6070' : '#3a404c');
      metal(-8, -8, 16, 6, '#2a2e36'); metal(-8, -30 - lv * 3, 16, 3, '#2a2e36');
      metal(10, -4, 6, 12, '#6b5a2a');
    } else if (kind === 'shotgun') {
      const n = 2 + (lv >= 1 ? 1 : 0) + (lv >= 2 ? 1 : 0);
      for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 6; metal(x - 2.5, -24, 5, 26, '#3c3a38'); metal(x - 2.5, -24, 5, 3, '#1a1a1a'); }
      metal(-10, -6, 20, 8, '#6a4424');
    } else if (kind === 'fiamme') {
      metal(-4, -24 - lv * 2, 8, 24 + lv * 2, '#5a5048'); metal(-6, -28 - lv * 2, 12, 5, '#2a2622');
      for (const sx of [-1, 1]) { ell(g, sx * 9, 8, 5, 9, '#a8321a'); ell(g, sx * 9, 5, 3, 4, '#d8582a'); }
      g.save(); g.shadowColor = col; g.shadowBlur = 8; circ(g, 0, -28 - lv * 2, 2.5, '#ffb020'); g.restore();
    } else if (kind === 'missili') {
      const n = 2 + lv;
      metal(-14, -16, 28, 22, '#3a4a3a');
      for (let i = 0; i < n * 2; i++) {
        const x = -10 + (i % n) * (20 / Math.max(1, n - 1)); const y = -12 + Math.floor(i / n) * 9;
        circ(g, x, y, 3.2, '#1a201a'); circ(g, x, y, 2, '#ff3d6e');
      }
    } else if (kind === 'laser') {
      metal(-3, -30 - lv * 3, 6, 30 + lv * 3, '#d8dce8');
      for (let i = 0; i < 3 + lv; i++) metal(-6, -26 + i * 6 - lv * 3, 12, 2, '#5a5f70');
      g.save(); g.shadowColor = col; g.shadowBlur = 12; circ(g, 0, -32 - lv * 3, 3.5, col); circ(g, 0, 4, 5, col); g.restore();
    } else if (kind === 'tesla') {
      metal(-2, -26, 4, 26, '#a07a3a');
      for (let i = 0; i < 3 + lv; i++) ell(g, 0, -6 - i * 5, 7 - i * 0.6, 2.2, '#c89a4a');
      g.save(); g.shadowColor = col; g.shadowBlur = 14; circ(g, 0, -30, 5 + lv, '#bff0ff'); g.restore();
      circ(g, 0, -30, 2.5 + lv * 0.5, '#fff');
    }
    // tacche di livello
    for (let i = 0; i < level; i++) { g.save(); g.shadowColor = col; g.shadowBlur = 5; circ(g, -6 + i * 6, 12, 2, col); g.restore(); }
  });
}
// icona piccola per l'armeria
export function turretIcon(kind) { return turretHead(kind, 1); }

// ------------------------------ campo di battaglia ------------------------------
let bgCache = null;
export function background() {
  if (bgCache) return bgCache;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const r = rng(424242);
  // cielo rosso all'orizzonte
  const sky = g.createLinearGradient(0, 0, 0, 120);
  sky.addColorStop(0, '#12040c'); sky.addColorStop(0.55, '#4a0c18'); sky.addColorStop(1, '#2a1410');
  g.fillStyle = sky; g.fillRect(0, 0, W, 120);
  // luna
  g.save(); g.shadowColor = '#ff6a3a'; g.shadowBlur = 30; circ(g, 340, 40, 18, '#ffb08a'); g.restore();
  circ(g, 346, 36, 15, '#4a0c18');
  // rovine e montagne lontane
  g.fillStyle = '#1a0a10'; g.beginPath(); g.moveTo(0, 96);
  for (let x = 0; x <= W; x += 15) g.lineTo(x, 70 + Math.sin(x * 0.03) * 10 + r() * 14);
  g.lineTo(W, 130); g.lineTo(0, 130); g.fill();
  g.fillStyle = '#0e060a';
  for (let i = 0; i < 9; i++) {
    const x = r() * W; const w = 6 + r() * 14; const h = 14 + r() * 30;
    g.fillRect(x, 100 - h, w, h + 30);
    if (r() < 0.5) poly(g, [[x - 2, 100 - h], [x + w / 2, 100 - h - 10], [x + w + 2, 100 - h]], '#0e060a');
  }
  // terreno bruciato
  const ground = g.createLinearGradient(0, 95, 0, 610);
  ground.addColorStop(0, '#24140f'); ground.addColorStop(0.4, '#2c1c14'); ground.addColorStop(1, '#3a2618');
  g.fillStyle = ground; g.fillRect(0, 100, W, 510);
  // chiazze e grana
  for (let i = 0; i < 900; i++) {
    const x = r() * W; const y = 100 + r() * 510; const k = r();
    g.fillStyle = k < 0.5 ? `rgba(0,0,0,${0.05 + r() * 0.12})` : `rgba(120,80,50,${0.04 + r() * 0.08})`;
    g.fillRect(x, y, 1 + r() * 3, 1 + r() * 2);
  }
  for (let i = 0; i < 26; i++) {
    const x = r() * W; const y = 120 + r() * 470; const rr = 10 + r() * 30;
    ell(g, x, y, rr, rr * 0.45, `rgba(0,0,0,${0.08 + r() * 0.1})`);
  }
  // crateri
  for (let i = 0; i < 7; i++) {
    const x = 30 + r() * (W - 60); const y = 160 + r() * 400; const rr = 12 + r() * 16;
    ell(g, x, y, rr, rr * 0.55, '#1a0f0a'); ell(g, x, y - rr * 0.1, rr * 0.75, rr * 0.38, '#120a07');
    g.strokeStyle = 'rgba(150,100,70,0.3)'; g.lineWidth = 2; g.beginPath(); g.ellipse(x, y, rr, rr * 0.55, 0, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
  }
  // crepe di lava
  for (let i = 0; i < 5; i++) {
    let x = r() * W; let y = 140 + r() * 400;
    g.save(); g.shadowColor = '#ff4a10'; g.shadowBlur = 6; g.strokeStyle = 'rgba(255,90,20,0.55)'; g.lineWidth = 1.3;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 34; y += r() * 14; g.lineTo(x, y); }
    g.stroke(); g.restore();
  }
  // rocce, ossa e alberi morti
  for (let i = 0; i < 16; i++) {
    const x = r() * W; const y = 130 + r() * 440; const s = 3 + r() * 7;
    ell(g, x + 2, y + s * 0.5, s * 1.1, s * 0.5, 'rgba(0,0,0,0.35)');
    ell(g, x, y, s, s * 0.7, '#5a4a40'); ell(g, x - s * 0.3, y - s * 0.25, s * 0.5, s * 0.3, '#7a6a5c');
  }
  for (let i = 0; i < 10; i++) {
    const x = r() * W; const y = 150 + r() * 420;
    g.strokeStyle = '#d8ccb0'; g.lineWidth = 2; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x - 5, y); g.lineTo(x + 5, y + 2); g.stroke();
    if (r() < 0.4) { circ(g, x + 9, y - 1, 3.2, '#d8ccb0'); circ(g, x + 8, y - 1.5, 0.9, '#2a1c14'); circ(g, x + 10.2, y - 1.5, 0.9, '#2a1c14'); }
  }
  for (let i = 0; i < 4; i++) {
    const x = 20 + r() * (W - 40); const y = 140 + r() * 380;
    g.strokeStyle = '#140c08'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + 2, y - 26); g.stroke(); g.lineWidth = 1.6;
    for (let k = 0; k < 4; k++) { const yy = y - 8 - k * 5; const d = k % 2 ? 1 : -1; g.beginPath(); g.moveTo(x + 1, yy); g.lineTo(x + d * (8 + r() * 6), yy - 6 - r() * 4); g.stroke(); }
  }
  // nebbia all'orizzonte
  const fog = g.createLinearGradient(0, 90, 0, 190);
  fog.addColorStop(0, 'rgba(90,30,40,0.55)'); fog.addColorStop(1, 'rgba(90,30,40,0)');
  g.fillStyle = fog; g.fillRect(0, 90, W, 100);
  // fossato davanti alle mura
  const moat = g.createLinearGradient(0, 572, 0, 600);
  moat.addColorStop(0, 'rgba(0,0,0,0)'); moat.addColorStop(1, 'rgba(0,0,0,0.55)');
  g.fillStyle = moat; g.fillRect(0, 572, W, 30);
  // dietro le mura: cortile della citta'
  const yard = g.createLinearGradient(0, 690, 0, H);
  yard.addColorStop(0, '#16121a'); yard.addColorStop(1, '#0a080c');
  g.fillStyle = yard; g.fillRect(0, 690, W, H - 690);
  for (let i = 0; i < 12; i++) {
    const x = i * 40 + r() * 10; const h = 20 + r() * 40;
    g.fillStyle = '#1e1a22'; g.fillRect(x, H - h, 30, h);
    poly(g, [[x - 3, H - h], [x + 15, H - h - 14], [x + 33, H - h]], '#2a2230');
    if (r() < 0.6) { g.save(); g.shadowColor = '#ffb040'; g.shadowBlur = 6; g.fillStyle = '#ffb040'; g.fillRect(x + 6 + r() * 14, H - h + 8, 4, 5); g.restore(); }
  }
  bgCache = c;
  return c;
}

// mura: 4 stati di danno (0 = intatte, 3 = quasi crollate)
const wallCache = new Map();
export function wallSprite(damage) {
  if (wallCache.has(damage)) return wallCache.get(damage);
  const c = document.createElement('canvas'); c.width = W; c.height = 110;
  const g = c.getContext('2d');
  const r = rng(77 + damage);
  const y0 = 0; // = WALL_Y - 6
  // faccia esterna con merli
  g.fillStyle = '#1c1a20'; g.fillRect(0, y0 + 4, W, 106);
  for (let x = 0; x < W; x += 22) {
    g.fillStyle = '#5c5864'; g.fillRect(x + 2, y0, 16, 16);
    g.fillStyle = '#76717e'; g.fillRect(x + 2, y0, 16, 4);
    g.fillStyle = '#3e3b44'; g.fillRect(x + 2, y0 + 12, 16, 4);
  }
  // camminamento (pietre)
  g.fillStyle = '#3e3a44'; g.fillRect(0, y0 + 16, W, 74);
  for (let row = 0; row < 6; row++) {
    const yy = y0 + 18 + row * 12;
    for (let x = -(row % 2) * 14; x < W; x += 28) {
      g.fillStyle = `rgb(${66 + r() * 16},${62 + r() * 14},${72 + r() * 16})`;
      g.fillRect(x + 1, yy, 26, 10);
    }
  }
  // parapetto interno
  g.fillStyle = '#2a2730'; g.fillRect(0, y0 + 88, W, 22);
  g.fillStyle = '#4a4652'; g.fillRect(0, y0 + 88, W, 4);
  for (let x = 6; x < W; x += 36) { g.save(); g.shadowColor = '#ffa030'; g.shadowBlur = 10; g.fillStyle = '#ffa030'; g.fillRect(x, y0 + 96, 3, 6); g.restore(); }
  // danni
  if (damage > 0) {
    g.strokeStyle = 'rgba(0,0,0,0.7)'; g.lineWidth = 1.5 + damage * 0.4;
    for (let i = 0; i < damage * 7; i++) {
      let x = r() * W; let y = y0 + r() * 20;
      g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 20; y += 4 + r() * 10; g.lineTo(x, y); }
      g.stroke();
    }
    // merli crollati
    for (let i = 0; i < damage * 4; i++) {
      const x = Math.floor(r() * 21) * 22;
      g.fillStyle = '#1c1a20'; g.fillRect(x + 1, y0, 18, 6 + r() * 8);
      ell(g, x + 10, y0 + 20 + r() * 10, 6, 3, '#55505c');
    }
    if (damage >= 2) for (let i = 0; i < damage * 3; i++) ell(g, r() * W, y0 + 20 + r() * 60, 6 + r() * 10, 4 + r() * 4, 'rgba(10,8,12,0.55)');
  }
  wallCache.set(damage, c);
  return c;
}

// ------------------------------ proiettili e varie ------------------------------
export function glowDot(color, r) {
  return sprite(`dot:${color}:${r}`, r * 6, r * 6, (g) => {
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, r * 3);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.25, color); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r * 3, 0, TAU); g.fill();
  });
}
export function boltSprite(color, len = 16) {
  return sprite(`bolt:${color}:${len}`, 14, len + 12, (g) => {
    g.shadowColor = color; g.shadowBlur = 8;
    g.fillStyle = color; g.fillRect(-2.5, -len / 2, 5, len);
    g.fillStyle = '#fff'; g.fillRect(-1, -len / 2 + 1, 2, len - 2);
  });
}
export function missileSprite() {
  return sprite('missile', 14, 26, (g) => {
    g.fillStyle = '#d8dce8'; g.fillRect(-2.5, -9, 5, 16);
    poly(g, [[-2.5, -9], [0, -13], [2.5, -9]], '#ff3d6e');
    poly(g, [[-2.5, 4], [-5, 8], [-2.5, 7]], '#8a8f9c'); poly(g, [[2.5, 4], [5, 8], [2.5, 7]], '#8a8f9c');
  });
}
export function coinSprite() {
  return sprite('coin', 16, 16, (g) => {
    g.shadowColor = GOLD; g.shadowBlur = 6;
    circ(g, 0, 0, 5, GOLD); g.shadowBlur = 0; circ(g, 0, 0, 3.2, '#c8901a'); g.fillStyle = '#ffe9a0'; g.fillRect(-0.8, -2.4, 1.6, 4.8);
  });
}
export function rockSprite() {
  return sprite('rock', 30, 30, (g) => {
    poly(g, [[-10, -6], [-4, -11], [8, -9], [11, 0], [6, 9], [-6, 10], [-11, 3]], '#6b6358');
    poly(g, [[-6, -6], [-2, -9], [5, -7], [3, -2], [-4, -1]], '#8a8276');
    g.save(); g.shadowColor = '#ff6a1f'; g.shadowBlur = 6; g.strokeStyle = '#ffb020'; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(-6, 2); g.lineTo(0, 0); g.lineTo(4, 5); g.stroke(); g.restore();
  });
}
export function splat(g, x, y, color, size, r = Math.random) {
  g.save(); g.globalAlpha = 0.55;
  for (let i = 0; i < 6 + size * 3; i++) {
    const a = r() * TAU; const d = r() * size * 1.4;
    ell(g, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.6, 1.5 + r() * size * 0.5, 1 + r() * size * 0.3, color, a);
  }
  g.restore();
}
export function scorch(g, x, y, rad) {
  const gr = g.createRadialGradient(x, y, 0, x, y, rad);
  gr.addColorStop(0, 'rgba(10,6,4,0.55)'); gr.addColorStop(1, 'rgba(10,6,4,0)');
  g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, rad, rad * 0.6, 0, 0, TAU); g.fill();
}

// ------------------------------ testo -----------------------------------------
export function text(ctx, str, x, y, color, size = 12, align = 'left', shadow = true) {
  ctx.font = `${size}px "Press Start 2P", monospace`;
  ctx.textAlign = align; ctx.textBaseline = 'top';
  if (shadow) { ctx.fillStyle = 'rgba(0,0,0,0.8)'; ctx.fillText(str, x + 2, y + 2); }
  ctx.fillStyle = color; ctx.fillText(str, x, y);
}
export function fitText(ctx, str, x, y, color, size, maxW, align = 'left') {
  let s = size;
  ctx.font = `${s}px "Press Start 2P", monospace`;
  while (s > 5 && ctx.measureText(str).width > maxW) { s -= 1; ctx.font = `${s}px "Press Start 2P", monospace`; }
  text(ctx, str, x, y, color, s, align);
}
export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
