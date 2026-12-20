// ULTIMO BASTIONE - grafica futuristica: cittadella al neon, mura corazzate con scudo d'energia,
// esoarmatura dell'eroe, torri sci-fi, alieni biomeccanici e boss. Tutto disegnato con il canvas
// (nessuna immagine esterna). Gli sprite sono disegnati una volta sola, a doppia risoluzione, in una
// cache: le parti luminose (occhi, nuclei, venature) hanno il bagliore gia' "cotto" nello sprite.

export const W = 450;
export const H = 800;
export const WALL_Y = 600; // fronte delle mura: qui i mostri si fermano e attaccano
export const WALK_Y = 652; // camminamento dell'eroe
export const SLOT_X = Object.freeze([45, 135, 225, 315, 405]);
export const SLOT_Y = 606;
const TAU = Math.PI * 2;
let SS = 2; // risoluzione degli sprite (sui telefoni 1.5: meno memoria grafica)

export const GOLD = '#ffd23a';
export const CYAN = '#3af0ff';
export const PINK = '#ff2bd6';
export const ACID = '#7dff3a';
export const FONT = '"Orbitron", "Press Start 2P", sans-serif';
export const PIXEL = '"Press Start 2P", monospace';

export function rng(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

// ------------------------------ sprite in cache -------------------------------
const cache = new Map();
// Se il telefono perde la memoria grafica (contesto della tela perso, succede sotto carico o con poca memoria)
// le tele in cache tornano vuote: si avvisa il gioco, che svuota la cache e ridisegna tutto.
let onLost = null;
export function onSpritesLost(fn) { onLost = fn; }
const watchLoss = (c) => c.addEventListener?.('contextrestored', () => onLost?.());
export function clearSprites() { cache.clear(); bgCache = null; circuitCache = null; wallCache.clear(); }
export function setSpriteScale(v) { if (v !== SS) { SS = v; clearSprites(); } }
export function dropSprite(key) { cache.delete(key); if (key === 'bg') bgCache = null; if (key === 'circuits') circuitCache = null; }
function tint(src, color) {
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
  const g = c.getContext('2d');
  g.drawImage(src, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
  return c;
}
// tetto alla cache: in una partita servono poche centinaia di sprite; se per un errore se ne creano di continuo
// si svuota tutto (gli sprite si rifanno quando servono) invece di riempire la memoria del telefono
const CACHE_MAX = 1500;
export function sprite(key, w, h, draw, scale) {
  if (scale === undefined) scale = SS;
  let s = cache.get(key);
  if (s) return s;
  if (cache.size >= CACHE_MAX) clearSprites();
  const c = document.createElement('canvas'); c.width = Math.ceil(w * scale); c.height = Math.ceil(h * scale);
  watchLoss(c);
  const g = c.getContext('2d'); g.scale(scale, scale); g.translate(w / 2, h / 2); draw(g);
  s = { c, w, h, white: null };
  cache.set(key, s);
  return s;
}
export function blit(ctx, s, x, y, { rot = 0, sc = 1, flash = false, alpha = 1, add = false } = {}) {
  if (flash && !s.white) s.white = tint(s.c, '#ffffff');
  ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot);
  if (sc !== 1) ctx.scale(sc, sc);
  if (alpha < 1) ctx.globalAlpha *= alpha;
  if (add) ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(flash ? s.white : s.c, -s.w / 2, -s.h / 2, s.w, s.h);
  ctx.restore();
}

// ------------------------------ primitive -------------------------------------
function ell(g, x, y, rx, ry, fill, rot = 0) { g.fillStyle = fill; g.beginPath(); g.ellipse(x, y, Math.abs(rx), Math.abs(ry), rot, 0, TAU); g.fill(); }
function circ(g, x, y, r, fill) { g.fillStyle = fill; g.beginPath(); g.arc(x, y, Math.abs(r), 0, TAU); g.fill(); }
function poly(g, pts, fill, stroke, lw = 1) {
  g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
}
function mirror(g, pts, fill, stroke, lw) { poly(g, pts, fill, stroke, lw); poly(g, pts.map(([x, y]) => [-x, y]), fill, stroke, lw); }
function lin(g, x0, y0, x1, y1, stops) { const gr = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, c]) => gr.addColorStop(o, c)); return gr; }
function rad(g, x, y, r, stops) { const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.05, x, y, r); stops.forEach(([o, c]) => gr.addColorStop(o, c)); return gr; }
// parte luminosa: bagliore + nucleo chiaro
function glowCirc(g, x, y, r, color, blur = 4) {
  g.save(); g.shadowColor = color; g.shadowBlur = r * blur; circ(g, x, y, r, color); g.restore();
  circ(g, x, y, r * 0.45, '#ffffff');
}
function glowLine(g, pts, color, lw = 1.5, blur = 8) {
  g.save(); g.shadowColor = color; g.shadowBlur = blur; g.strokeStyle = color; g.lineWidth = lw; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); g.restore();
}
function glowPoly(g, pts, color, blur = 8) { g.save(); g.shadowColor = color; g.shadowBlur = blur; poly(g, pts, color); g.restore(); }
// corazza: lamiera scura con riflesso
const chitin = (g, r, c0, c1, c2) => rad(g, 0, 0, r, [[0, c0], [0.55, c1], [1, c2]]);

// ------------------------------ mostri (alieni biomeccanici) --------------------
// ogni mostro ha 2 fotogrammi (f = 0 / 1); guardano verso il basso (verso le mura)
const MONSTER_ART = {
  // RAZZIATORE: piccolo ragno-drone veloce
  ratto(g, f) {
    const s = f ? 1 : -1;
    g.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const y = -5 + i * 5; const k = (i % 2 ? s : -s) * 3;
      for (const sx of [-1, 1]) {
        g.strokeStyle = '#1a2030'; g.lineWidth = 2.2;
        g.beginPath(); g.moveTo(sx * 4, y); g.lineTo(sx * 11, y - 3 + k * sx); g.lineTo(sx * 14, y + 4 + k * sx); g.stroke();
        g.strokeStyle = '#4a5878'; g.lineWidth = 0.8; g.stroke();
      }
    }
    ell(g, 0, -4, 6, 7, chitin(g, 8, '#5a6a8a', '#232c44', '#0b0f1a'));
    ell(g, 0, 5, 5, 5, chitin(g, 6, '#6a7898', '#2a3450', '#0d111d'));
    glowLine(g, [[0, -10], [0, 0]], '#ff3048', 1, 5);
    glowCirc(g, 0, 7, 2.1, '#ff3048', 4);
    glowCirc(g, -3, 4, 0.9, '#ff3048', 3); glowCirc(g, 3, 4, 0.9, '#ff3048', 3);
    poly(g, [[-2, 9], [0, 13], [2, 9]], '#c8d0e0');
  },
  // SOLDATO XENO: bipede con cresta e artiglio al plasma
  predone(g, f) {
    const s = f ? 1 : -1;
    ell(g, -5, 10 + s * 2, 3, 4.5, '#141a28'); ell(g, 5, 10 - s * 2, 3, 4.5, '#141a28');
    ell(g, 0, 0, 10, 9, chitin(g, 11, '#4a6a5a', '#1c2a26', '#090f0e'));
    // spalline a lama
    mirror(g, [[6, -4], [15, -8], [12, 2], [7, 3]], '#2a3a36', '#5a8a74', 0.8);
    // artiglio al plasma
    g.save(); g.translate(11, 4 + s); g.rotate(0.3 + s * 0.12);
    poly(g, [[-2, 0], [2, 0], [1, -12], [-1, -12]], '#1c2622');
    glowPoly(g, [[-1, -12], [1, -12], [0, -19]], '#7dff3a', 8);
    g.restore();
    ell(g, -10, 2, 3, 3, '#2a3a36');
    // testa a cresta
    poly(g, [[0, -6], [6, 1], [5, 8], [0, 11], [-5, 8], [-6, 1]], '#2e443c');
    poly(g, [[0, -6], [3, -1], [0, 2], [-3, -1]], '#4a7464');
    glowLine(g, [[-4, 5], [-1.5, 6.5]], '#7dff3a', 1.4, 6); glowLine(g, [[4, 5], [1.5, 6.5]], '#7dff3a', 1.4, 6);
  },
  // ASSALTATORE: alieno corazzato con nucleo nel petto
  bruto(g, f) {
    const s = f ? 1 : -1;
    ell(g, -8, 16 + s * 2, 5, 6, '#121620'); ell(g, 8, 16 - s * 2, 5, 6, '#121620');
    ell(g, 0, 0, 17, 15, chitin(g, 18, '#5a5068', '#28203a', '#0c0a14'));
    for (const sx of [-1, 1]) {
      ell(g, sx * 14, -2, 8, 7, chitin(g, 8, '#6a6078', '#2e2640', '#0f0c18'));
      for (let i = 0; i < 3; i++) poly(g, [[sx * (8 + i * 4), -6], [sx * (10 + i * 4), -14], [sx * (12 + i * 4), -6]], '#8a7aa0');
    }
    // cannone a braccio
    g.save(); g.translate(-17, 6 - s * 2); g.rotate(-0.25);
    poly(g, [[-3, 6], [3, 6], [3, -14], [-3, -14]], '#2a2436', '#6a5a80', 0.8);
    glowCirc(g, 0, -14, 2.2, '#ff8a2a', 3);
    g.restore();
    ell(g, 17, 6 + s * 2, 5, 5, '#3a3048');
    // nucleo
    glowCirc(g, 0, -2, 4, '#ff6a1f', 3.5);
    g.strokeStyle = 'rgba(255,140,60,0.6)'; g.lineWidth = 0.8;
    for (const a of [0.6, 2.5, 4.2]) { g.beginPath(); g.moveTo(Math.cos(a) * 5, -2 + Math.sin(a) * 5); g.lineTo(Math.cos(a) * 13, -2 + Math.sin(a) * 10); g.stroke(); }
    // testa
    ell(g, 0, 9, 8, 7, chitin(g, 8, '#7a6e90', '#3a3050', '#120e1c'));
    poly(g, [[-6, 12], [-5, 17], [-3, 12]], '#d8d0e8'); poly(g, [[6, 12], [5, 17], [3, 12]], '#d8d0e8');
    glowCirc(g, -3, 8, 1.4, '#ff6a1f', 4); glowCirc(g, 3, 8, 1.4, '#ff6a1f', 4);
  },
  // CORAZZATO: granchio con piastre esagonali e scudo
  scarabeo(g, f) {
    const s = f ? 1 : -1;
    g.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const y = -6 + i * 7; const k = (i % 2 ? s : -s) * 3;
      for (const sx of [-1, 1]) { g.strokeStyle = '#0e1220'; g.lineWidth = 3; g.beginPath(); g.moveTo(sx * 10, y); g.lineTo(sx * 18, y + k * sx); g.lineTo(sx * 20, y + k * sx + 5); g.stroke(); g.strokeStyle = '#3a4a70'; g.lineWidth = 1; g.stroke(); }
    }
    ell(g, 0, -2, 15, 15, chitin(g, 16, '#5a7ab0', '#1e2c50', '#080c1a'));
    // piastre esagonali
    const hex = (x, y, r) => { const p = []; for (let k = 0; k < 6; k++) p.push([x + Math.cos(k * TAU / 6) * r, y + Math.sin(k * TAU / 6) * r]); return p; };
    for (const [x, y] of [[0, -8], [-7, -3], [7, -3], [0, 2], [-6, 5], [6, 5], [0, -14]]) poly(g, hex(x, y, 4.6), 'rgba(40,60,110,0.9)', 'rgba(120,180,255,0.55)', 0.8);
    g.save(); g.globalAlpha = 0.5; g.strokeStyle = '#5ad8ff'; g.shadowColor = '#5ad8ff'; g.shadowBlur = 8; g.lineWidth = 1.2;
    g.beginPath(); g.ellipse(0, -2, 17, 17, 0, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); g.restore();
    ell(g, 0, 12, 8, 6, '#141c34');
    poly(g, [[-5, 15], [-10, 22], [-2, 17]], '#a8b8d8'); poly(g, [[5, 15], [10, 22], [2, 17]], '#a8b8d8');
    glowCirc(g, -3, 12, 1.3, '#5ad8ff', 4); glowCirc(g, 3, 12, 1.3, '#5ad8ff', 4);
  },
  // PREDATORE ALATO: insetto volante con ali a membrana luminosa
  arpia(g, f) {
    const a = f ? 0.45 : -0.2;
    for (const sx of [-1, 1]) {
      g.save(); g.scale(sx, 1); g.rotate(a);
      g.globalAlpha = 0.85;
      poly(g, [[3, -2], [24, -12], [27, -3], [22, 4], [6, 4]], 'rgba(40,16,70,0.85)');
      g.globalAlpha = 1;
      glowLine(g, [[4, -1], [24, -12]], '#c45dff', 1, 6); glowLine(g, [[5, 1], [27, -3]], '#c45dff', 0.8, 5); glowLine(g, [[5, 3], [22, 4]], '#c45dff', 0.8, 5);
      g.restore();
    }
    ell(g, 0, -3, 5, 9, chitin(g, 9, '#7a5aa0', '#2c1a48', '#0c0618'));
    ell(g, 0, 6, 4, 4, '#3a2458');
    glowCirc(g, 0, -6, 2, '#ff3df2', 3);
    glowCirc(g, -1.8, 6, 1, '#ff3df2', 4); glowCirc(g, 1.8, 6, 1, '#ff3df2', 4);
    poly(g, [[-2, 9], [0, 14], [2, 9]], '#e0d8f0');
  },
  // ARTIGLIERE: bio-cannone con sacca di plasma
  sputacido(g, f) {
    const p = f ? 1.05 : 0.96;
    ell(g, -9, 12, 4, 4, '#101a10'); ell(g, 9, 12, 4, 4, '#101a10'); ell(g, -11, 2, 3.5, 3.5, '#101a10'); ell(g, 11, 2, 3.5, 3.5, '#101a10');
    ell(g, 0, 2, 13, 12, chitin(g, 14, '#4a5a40', '#1c2618', '#080c06'));
    g.save(); g.scale(p, p);
    g.save(); g.shadowColor = ACID; g.shadowBlur = 14;
    ell(g, 0, -6, 9, 9, rad(g, 0, -6, 9, [[0, '#f0ffc0'], [0.4, '#9dff3a'], [1, 'rgba(40,120,10,0.9)']]));
    g.restore();
    g.strokeStyle = 'rgba(10,30,0,0.6)'; g.lineWidth = 1;
    for (const a of [0.4, 1.6, 2.8, 4, 5.2]) { g.beginPath(); g.moveTo(0, -6); g.lineTo(Math.cos(a) * 9, -6 + Math.sin(a) * 9); g.stroke(); }
    g.restore();
    // bocca-cannone
    poly(g, [[-4, 8], [4, 8], [3, 15], [-3, 15]], '#1c2618', '#5a7a40', 0.8);
    glowCirc(g, 0, 15, 2, ACID, 4);
    glowCirc(g, -6, 6, 1, '#ffe23a', 4); glowCirc(g, 6, 6, 1, '#ffe23a', 4);
  },
  // REPLICANTE: sfera di naniti che si divide
  melma(g, f) {
    const p = f ? 1.06 : 0.95;
    g.save(); g.scale(2 - p, p);
    ell(g, 0, 0, 16, 15, rad(g, 0, 0, 16, [[0, '#c8c8d8'], [0.4, '#5a5068'], [1, '#14101c']]));
    g.restore();
    g.save(); g.shadowColor = PINK; g.shadowBlur = 6; g.strokeStyle = PINK; g.lineWidth = 1;
    g.beginPath();
    for (const [x0, y0, x1, y1, x2, y2] of [[-12, -2, -6, -2, -3, -8], [10, 3, 5, 3, 2, 9], [-4, 10, -4, 5, 2, 2], [3, -12, 3, -6, 8, -4]]) { g.moveTo(x0, y0); g.lineTo(x1, y1); g.lineTo(x2, y2); }
    g.stroke(); g.restore();
    ell(g, -5, -6, 4, 2.4, 'rgba(255,255,255,0.4)', -0.4);
    glowCirc(g, 0, 3, 3.2, PINK, 3);
  },
  mini(g, f) {
    const p = f ? 1.1 : 0.92;
    g.save(); g.scale(2 - p, p);
    ell(g, 0, 0, 8, 7.5, rad(g, 0, 0, 8, [[0, '#c8c8d8'], [0.4, '#5a5068'], [1, '#14101c']]));
    g.restore();
    glowCirc(g, 0, 1, 2, PINK, 3);
  },
  // TITANO: camminatore corazzato enorme
  troll(g, f) {
    const s = f ? 1 : -1;
    for (const [x, y, d] of [[-20, -12, 1], [20, -12, -1], [-22, 20, -1], [22, 20, 1]]) {
      g.save(); g.translate(x, y + d * s * 3);
      poly(g, [[-5, -6], [5, -6], [7, 8], [-7, 8]], '#141824', '#3a4660', 1);
      g.restore();
    }
    ell(g, 0, 2, 28, 24, chitin(g, 30, '#6a7690', '#2a3248', '#0a0d16'));
    // placche dorsali
    g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 2;
    for (let i = -2; i <= 2; i++) { g.beginPath(); g.ellipse(0, -6 + i * 7, 22 - Math.abs(i) * 4, 6, 0, Math.PI, TAU); g.fillStyle = i % 2 ? '#3a4460' : '#465270'; g.fill(); g.stroke(); }
    // braccia-maglio
    for (const sx of [-1, 1]) {
      g.save(); g.translate(sx * 28, 10 - sx * s * 3);
      poly(g, [[-8, -12], [8, -12], [10, 14], [-10, 14]], '#2a3044', '#6a7898', 1);
      poly(g, [[-10, 14], [10, 14], [8, 24], [-8, 24]], '#3a4258');
      glowLine(g, [[-6, 18], [6, 18]], '#ff3048', 1.6, 8);
      g.restore();
    }
    // nucleo del reattore
    g.save(); g.shadowColor = '#ff3048'; g.shadowBlur = 16; ell(g, 0, 12, 9, 7, '#ff3048'); g.restore();
    ell(g, 0, 12, 5, 4, '#ffd0d0');
    // testa sensore
    poly(g, [[-10, 18], [10, 18], [7, 28], [-7, 28]], '#2a3044', '#6a7898', 1);
    glowLine(g, [[-6, 23], [6, 23]], '#ff3048', 2, 10);
  },
  // KAMIKAZE: insetto corridore con una sacca di plasma instabile sul dorso, esplode contro le mura
  kamikaze(g, f) {
    const s = f ? 1 : -1;
    g.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const y = -4 + i * 5; const k = (i % 2 ? s : -s) * 3;
      for (const sx of [-1, 1]) {
        g.strokeStyle = '#201410'; g.lineWidth = 2.2;
        g.beginPath(); g.moveTo(sx * 5, y); g.lineTo(sx * 12, y - 2 + k * sx); g.lineTo(sx * 15, y + 5 + k * sx); g.stroke();
        g.strokeStyle = '#6a4a30'; g.lineWidth = 0.8; g.stroke();
      }
    }
    ell(g, 0, 7, 6, 5, chitin(g, 7, '#7a5a3a', '#33220f', '#100804'));
    // sacca esplosiva che pulsa
    const p = f ? 1.08 : 0.94;
    g.save(); g.shadowColor = '#ffb020'; g.shadowBlur = 16;
    ell(g, 0, -3, 9 * p, 10 * p, rad(g, 0, -3, 10, [[0, '#ffffff'], [0.3, '#fff0a0'], [0.65, '#ffb020'], [1, 'rgba(160,50,0,0.95)']]));
    g.restore();
    g.strokeStyle = 'rgba(60,20,0,0.7)'; g.lineWidth = 1.1;
    for (const a of [0.3, 1.5, 2.7, 3.9, 5.1]) { g.beginPath(); g.moveTo(Math.cos(a) * 3, -3 + Math.sin(a) * 3); g.lineTo(Math.cos(a) * 9 * p, -3 + Math.sin(a) * 10 * p); g.stroke(); }
    glowCirc(g, -2.5, 10, 1.2, '#ff3048', 4); glowCirc(g, 2.5, 10, 1.2, '#ff3048', 4);
    poly(g, [[-2, 11], [0, 15], [2, 11]], '#e0c8a8');
  },
  // CECCHINO: bipede snello con un lungo fucile a raggi
  cecchino(g, f) {
    const s = f ? 1 : -1;
    ell(g, -5, 12 + s * 2, 3, 4.5, '#16101a'); ell(g, 5, 12 - s * 2, 3, 4.5, '#16101a');
    // mantello a lame
    poly(g, [[-12, -8], [12, -8], [9, 8], [0, 12], [-9, 8]], lin(g, 0, -8, 0, 12, [[0, '#4a3048'], [1, '#140a16']]), '#8a4a7a', 0.8);
    ell(g, 0, 0, 8, 8, chitin(g, 9, '#6a4a6a', '#2a1828', '#0a060c'));
    // fucile lungo verso il basso (verso le mura)
    g.save(); g.translate(7, 2);
    poly(g, [[-2.5, -6], [2.5, -6], [2, 24], [-2, 24]], '#1a1420', '#8a6a9a', 0.8);
    poly(g, [[-4, -2], [4, -2], [3.5, 6], [-3.5, 6]], '#2a2030');
    glowLine(g, [[0, 6], [0, 22]], '#ff3048', 0.8, 5);
    glowCirc(g, 0, 24, 1.8, '#ff3048', 6);
    g.restore();
    ell(g, -8, 4, 3, 3, '#2a1a2a');
    // testa con mirino
    ell(g, 0, 5, 5, 5, '#2a1a30');
    glowCirc(g, -1.5, 7, 1.8, '#ff3048', 6);
    g.strokeStyle = 'rgba(255,60,80,0.7)'; g.lineWidth = 0.7; g.beginPath(); g.arc(-1.5, 7, 3.2, 0, TAU); g.stroke();
  },
  // MORTAIO: bestia corazzata con un tubo d'artiglieria sul dorso, tira bombe sulle mura e sulle torri
  mortaio(g, f) {
    const s = f ? 1 : -1;
    for (const [x, y, d] of [[-14, -8, 1], [14, -8, -1], [-16, 12, -1], [16, 12, 1]]) {
      g.save(); g.translate(x, y + d * s * 2.5);
      poly(g, [[-4, -5], [4, -5], [6, 7], [-6, 7]], '#1a1410', '#5a4a38', 1);
      g.restore();
    }
    ell(g, 0, 2, 19, 17, chitin(g, 20, '#7a6a4a', '#33291a', '#0e0a06'));
    g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 1.5;
    for (let i = -1; i <= 1; i++) { g.beginPath(); g.ellipse(0, 4 + i * 7, 15 - Math.abs(i) * 3, 5, 0, Math.PI, TAU); g.fillStyle = i ? '#4a3e2a' : '#5a4c34'; g.fill(); g.stroke(); }
    // tubo del mortaio (visto dall'alto: un anello con la bocca incandescente)
    const recoil = f ? 1 : 0;
    ell(g, 0, -6 + recoil, 9, 9, '#2a2420');
    g.strokeStyle = '#8a7a5a'; g.lineWidth = 2; g.beginPath(); g.arc(0, -6 + recoil, 9, 0, TAU); g.stroke();
    g.save(); g.shadowColor = '#ff8a1f'; g.shadowBlur = 12;
    ell(g, 0, -6 + recoil, 5.5, 5.5, rad(g, 0, -6 + recoil, 6, [[0, '#ffffff'], [0.4, '#ffd080'], [1, '#ff5a1a']]));
    g.restore();
    ell(g, 0, 15, 7, 5, '#2a2218');
    glowCirc(g, -3, 15, 1.3, '#ffb020', 4); glowCirc(g, 3, 15, 1.3, '#ffb020', 4);
  },
  // DRONE BOMBA: sfera volante con eliche e testata, si schianta sulle mura e sulle torri
  drone(g, f) {
    const a = f ? 0.5 : -0.5;
    for (const [x, y] of [[-12, -10], [12, -10], [-12, 10], [12, 10]]) {
      g.strokeStyle = '#2a3040'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(0, 0); g.lineTo(x, y); g.stroke();
      g.save(); g.translate(x, y); g.rotate(a + (x > 0 ? 1 : 0));
      g.globalAlpha = 0.55; ell(g, 0, 0, 8, 2, '#c8d8f0'); ell(g, 0, 0, 2, 8, '#c8d8f0'); g.globalAlpha = 1;
      g.restore();
      circ(g, x, y, 2, '#5a6478');
    }
    circ(g, 0, 0, 8, rad(g, 0, 0, 8, [[0, '#8a94a8'], [0.5, '#3a4254'], [1, '#10141c']]));
    g.save(); g.shadowColor = '#ff3048'; g.shadowBlur = 10;
    circ(g, 0, 3, 3.6, f ? '#ff6a6a' : '#ff3048'); g.restore();
    g.strokeStyle = '#ffb020'; g.lineWidth = 1; g.beginPath(); g.arc(0, 0, 8, 0.4, 2.7); g.stroke();
  },
};
export const MONSTER_SIZE = { ratto: 50, predone: 54, bruto: 70, scarabeo: 60, arpia: 66, sputacido: 56, melma: 50, mini: 30, troll: 100, kamikaze: 46, cecchino: 64, mortaio: 64, drone: 50 };
export function monsterSprite(kind, frame) {
  const sz = MONSTER_SIZE[kind];
  return sprite(`m:${kind}:${frame}`, sz, sz, (g) => MONSTER_ART[kind](g, frame));
}

// ------------------------------ boss ------------------------------------------
const BOSS_ART = {
  // COLOSSO MECCANICO: camminatore con reattore e mortai
  golem(g, f) {
    const s = f ? 1 : -1;
    for (const [x, y, d] of [[-34, -30, 1], [34, -30, -1], [-38, 32, -1], [38, 32, 1]]) {
      g.save(); g.translate(x, y + d * s * 4);
      poly(g, [[-9, -12], [9, -12], [12, 14], [-12, 14]], '#121622', '#4a5672', 1.2);
      glowLine(g, [[-6, 8], [6, 8]], '#ffb020', 1.4, 6);
      g.restore();
    }
    poly(g, [[-40, -36], [40, -36], [50, 10], [36, 44], [-36, 44], [-50, 10]], lin(g, 0, -36, 0, 44, [[0, '#5a6680'], [0.5, '#2a3248'], [1, '#121620']]), '#7a88a8', 1.5);
    poly(g, [[-28, -28], [28, -28], [34, 4], [-34, 4]], '#232a3c', '#4a5672', 1);
    // mortai sulle spalle
    for (const sx of [-1, 1]) {
      g.save(); g.translate(sx * 30, -16);
      ell(g, 0, 0, 12, 12, '#1a2030'); circ(g, 0, 0, 7, '#0a0c12'); glowCirc(g, 0, 0, 3.5, '#ffb020', 3);
      g.restore();
    }
    // reattore centrale
    g.save(); g.shadowColor = '#ff8a1f'; g.shadowBlur = 24; circ(g, 0, 12, 14, '#ff6a1f'); g.restore();
    circ(g, 0, 12, 9, '#ffd080'); circ(g, 0, 12, 4, '#ffffff');
    g.strokeStyle = '#2a3248'; g.lineWidth = 2.5;
    for (let k = 0; k < 6; k++) { const a = k * TAU / 6; g.beginPath(); g.moveTo(Math.cos(a) * 9, 12 + Math.sin(a) * 9); g.lineTo(Math.cos(a) * 15, 12 + Math.sin(a) * 15); g.stroke(); }
    // testa
    poly(g, [[-14, 30], [14, 30], [10, 46], [-10, 46]], '#2a3248', '#7a88a8', 1);
    glowLine(g, [[-8, 38], [8, 38]], '#ff3048', 2.5, 12);
    for (const sx of [-1, 1]) glowLine(g, [[sx * 44, -4], [sx * 44, 22]], '#ffb020', 1.4, 6);
  },
  // MADRE ALVEARE: regina alata con addome luminoso
  regina(g, f) {
    const a = f ? 0.22 : -0.14;
    for (const sx of [-1, 1]) {
      for (let k = 0; k < 2; k++) {
        g.save(); g.scale(sx, 1); g.rotate(a + k * 0.38 - 0.2);
        g.globalAlpha = 0.6; ell(g, 44, -10 + k * 18, 42, 13, 'rgba(60,20,110,0.8)'); g.globalAlpha = 1;
        glowLine(g, [[6, -10 + k * 18], [84, -10 + k * 18]], '#c45dff', 1.2, 8);
        glowLine(g, [[30, -6 + k * 18], [62, -18 + k * 18]], '#c45dff', 0.8, 6);
        glowLine(g, [[30, -12 + k * 18], [62, -2 + k * 18]], '#c45dff', 0.8, 6);
        g.restore();
      }
    }
    // addome segmentato luminoso
    ell(g, 0, -34, 21, 31, chitin(g, 32, '#5a3a80', '#241238', '#0a0414'));
    for (const y of [-52, -40, -28, -16]) {
      g.save(); g.shadowColor = '#ff3df2'; g.shadowBlur = 10; g.strokeStyle = '#ff6af4'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(-17 + Math.abs(y + 34) * 0.3, y); g.quadraticCurveTo(0, y + 6, 17 - Math.abs(y + 34) * 0.3, y); g.stroke(); g.restore();
    }
    g.save(); g.shadowColor = '#ff3df2'; g.shadowBlur = 20; ell(g, 0, -60, 6, 5, '#ff3df2'); g.restore();
    // torace e testa
    ell(g, 0, 6, 18, 16, chitin(g, 18, '#6a4a98', '#2a1648', '#0c0618'));
    ell(g, 0, 28, 14, 12, chitin(g, 14, '#5a3a88', '#22103a', '#0a0414'));
    poly(g, [[-8, 36], [-15, 52], [-3, 40]], '#e8e0ff'); poly(g, [[8, 36], [15, 52], [3, 40]], '#e8e0ff');
    glowPoly(g, [[-13, 18], [-11, 6], [-6, 14], [0, 0], [6, 14], [11, 6], [13, 18]], '#ff74f4', 12);
    for (const [x, y] of [[-6, 27], [6, 27], [-11, 31], [11, 31]]) glowCirc(g, x, y, 2.4, '#ff3df2', 3);
  },
  // BEHEMOTH: bestia corazzata con corna d'energia
  behemoth(g, f) {
    const s = f ? 1 : -1;
    for (const [x, y, d] of [[-40, -20, 1], [40, -20, -1], [-44, 22, -1], [44, 22, 1]]) ell(g, x, y + d * s * 5, 13, 16, '#0e0c14');
    ell(g, 0, 0, 48, 50, chitin(g, 52, '#6a4a5a', '#2a1824', '#0c0608'));
    g.strokeStyle = '#08040a'; g.lineWidth = 3;
    for (let i = -2; i <= 2; i++) {
      g.beginPath(); g.ellipse(0, -10 + i * 14, 42 - Math.abs(i) * 6, 10, 0, Math.PI, TAU);
      g.fillStyle = i % 2 ? '#3a2a38' : '#4a3646'; g.fill(); g.stroke();
      glowLine(g, [[-20 + Math.abs(i) * 3, -12 + i * 14], [20 - Math.abs(i) * 3, -12 + i * 14]], '#ff3048', 1, 6);
    }
    for (let i = -3; i <= 3; i++) poly(g, [[i * 11 - 4, -30], [i * 11, -46 + Math.abs(i) * 4], [i * 11 + 4, -30]], '#c8b8c8');
    ell(g, 0, 40, 26, 20, chitin(g, 26, '#5a3848', '#261420', '#0a0408'));
    glowPoly(g, [[-18, 34], [-48, 16], [-40, 30], [-22, 44]], '#ff5a3a', 14);
    glowPoly(g, [[18, 34], [48, 16], [40, 30], [22, 44]], '#ff5a3a', 14);
    poly(g, [[-6, 50], [0, 66], [6, 50]], '#e8d8e0');
    glowCirc(g, -11, 38, 3, '#ff2b1a', 4); glowCirc(g, 11, 38, 3, '#ff2b1a', 4);
  },
  // IL NUCLEO: singolarita' fluttuante con anelli e tentacoli
  divoratore(g, f) {
    const p = f ? 1 : 0;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU + p * 0.15;
      g.save(); g.rotate(a);
      g.strokeStyle = '#1a0c28'; g.lineWidth = 7; g.lineCap = 'round';
      g.beginPath(); g.moveTo(0, 30); g.bezierCurveTo(10, 48, -12, 60, 6 * Math.sin(k + p), 74); g.stroke();
      glowLine(g, [[0, 34], [4, 48], [-4, 60]], '#39ffcf', 1, 6);
      g.restore();
    }
    ell(g, 0, 0, 44, 44, rad(g, 0, 0, 44, [[0, '#4a2a6a'], [0.7, '#1a0c28'], [1, '#08040c']]));
    for (const [rx, ry, rot] of [[54, 16, 0.3 + p * 0.2], [50, 14, -0.6 - p * 0.2]]) {
      g.save(); g.shadowColor = '#39ffcf'; g.shadowBlur = 12; g.strokeStyle = 'rgba(57,255,207,0.85)'; g.lineWidth = 2.2;
      g.beginPath(); g.ellipse(0, 0, rx, ry, rot, 0, TAU); g.stroke(); g.restore();
    }
    // occhio-singolarita'
    g.save(); g.shadowColor = '#ff2b6a'; g.shadowBlur = 30; circ(g, 0, 0, 22, '#ff2b6a'); g.restore();
    circ(g, 0, 0, 18, rad(g, 0, 0, 18, [[0, '#ffe0f0'], [0.4, '#ff2b6a'], [1, '#400818']]));
    circ(g, 0, 0, 8, '#05010a');
    g.save(); g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 1; g.beginPath(); g.arc(0, 0, 10, 0, TAU); g.stroke(); g.restore();
    for (let k = 0; k < 6; k++) { const a = k * TAU / 6 + 0.5; glowCirc(g, Math.cos(a) * 34, Math.sin(a) * 34, 2.4, '#39ffcf', 4); }
  },
};
export const BOSS_SIZE = { golem: 130, regina: 200, behemoth: 130, divoratore: 170 };
export function bossSprite(kind, frame) {
  const sz = BOSS_SIZE[kind];
  return sprite(`b:${kind}:${frame}`, sz, sz + 60, (g) => { g.translate(0, kind === 'regina' ? 20 : 0); BOSS_ART[kind](g, frame); });
}

// ------------------------------ eroe in esoarmatura ----------------------------
// visto da dietro: guarda verso il campo (in alto). Cannoni e luci cambiano col livello.
export const GUN_COLORS = ['#3af0ff', '#3af0ff', '#7dff3a', '#ffb020', '#c45dff', '#ff2b6a', '#a8c8ff', '#2bffb0', '#ffd23a', '#ff6ad8'];
export function heroSprite(level, frame) {
  return sprite(`hero:${level}:${frame}`, 64, 72, (g) => {
    const s = frame ? 1 : -1;
    const col = GUN_COLORS[level - 1] || CYAN;
    // gambe
    for (const sx of [-1, 1]) poly(g, [[sx * 4, 10], [sx * 10, 10], [sx * 11, 26 + sx * s * 2], [sx * 4, 26 + sx * s * 2]], '#1a2234', '#4a5a7a', 0.8);
    // zaino-reattore con ugelli
    poly(g, [[-12, -2], [12, -2], [14, 18], [-14, 18]], lin(g, 0, -2, 0, 18, [[0, '#4a5878'], [1, '#161c2c']]), '#7a8aaa', 1);
    for (const sx of [-1, 1]) {
      ell(g, sx * 7, 19, 4, 3, '#0a0e18');
      g.save(); g.shadowColor = col; g.shadowBlur = 12; ell(g, sx * 7, 20, 2.6, 2, col); g.restore();
    }
    g.save(); g.shadowColor = col; g.shadowBlur = 10; g.fillStyle = col; g.fillRect(-6, 4, 12, 3); g.fillRect(-1, 2, 2, 12); g.restore();
    // spallacci
    for (const sx of [-1, 1]) {
      poly(g, [[sx * 8, -10], [sx * 20, -8], [sx * 22, 2], [sx * 10, 4]], lin(g, sx * 8, -10, sx * 22, 2, [[0, '#8a9ab8'], [1, '#2a344c']]), '#b0c0e0', 0.8);
      glowLine(g, [[sx * 12, -6], [sx * 19, -5]], col, 1, 5);
    }
    // cannoni sulle braccia (verso l'alto)
    const n = level >= 6 ? 3 : level >= 2 ? 2 : 1;
    const len = 16 + Math.min(level, 6) * 2.5;
    // armi pesanti (dal livello 7): aura dietro l'eroe e cannoni sulle spalle
    if (level >= 9) {
      g.save(); g.globalAlpha = level >= 10 ? 0.55 : 0.35; g.shadowColor = col; g.shadowBlur = 16; g.strokeStyle = col; g.lineWidth = 1.6;
      g.beginPath(); g.arc(0, 2, 26, Math.PI * 0.85, Math.PI * 2.15); g.stroke();
      if (level >= 10) { g.beginPath(); g.arc(0, 2, 30, Math.PI * 1.05, Math.PI * 1.95); g.stroke(); }
      g.restore();
    }
    if (level >= 7) {
      for (const sx of [-1, 1]) {
        const x = sx * 17; const l2 = 12 + (level - 7) * 3;
        poly(g, [[x - 4, -4], [x + 4, -4], [x + 3.2, -6 - l2], [x - 3.2, -6 - l2]], lin(g, x - 4, 0, x + 4, 0, [[0, '#2a3248'], [0.5, '#8a9aba'], [1, '#1a2030']]), '#a0b0d0', 0.6);
        g.save(); g.shadowColor = col; g.shadowBlur = 10; g.fillStyle = col; g.fillRect(x - 3, -8 - l2, 6, 3);
        if (level >= 8) { g.beginPath(); g.arc(x, -2, 2.6, 0, TAU); g.fill(); }
        g.restore();
      }
    }
    const xs = n === 1 ? [0] : n === 2 ? [-4, 4] : [-7, 0, 7];
    for (const x of xs) {
      poly(g, [[x - 3.5, -6], [x + 3.5, -6], [x + 3, -6 - len], [x - 3, -6 - len]], lin(g, x - 3, 0, x + 3, 0, [[0, '#2a3248'], [0.5, '#6a7a9a'], [1, '#1a2030']]), '#8a9aba', 0.6);
      for (let k = 1; k < 4; k++) { g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(x - 3.5, -6 - (len * k) / 4, 7, 1.2); }
      g.save(); g.shadowColor = col; g.shadowBlur = 10; g.fillStyle = col; g.fillRect(x - 2.5, -8 - len, 5, 3); g.fillRect(x - 0.6, -6 - len, 1.2, len - 2); g.restore();
    }
    // braccia che reggono l'arma
    for (const sx of [-1, 1]) poly(g, [[sx * 14, -4], [sx * 18, 0], [sx * 7, -8], [sx * 4, -12]], '#3a4660', '#7a8aaa', 0.6);
    // casco
    ell(g, 0, -4, 8, 9, lin(g, 0, -13, 0, 5, [[0, '#a8b8d8'], [1, '#2a3450']]));
    g.save(); g.shadowColor = col; g.shadowBlur = 8; g.strokeStyle = col; g.lineWidth = 1.6; g.beginPath(); g.arc(0, -4, 6, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); g.restore();
    g.fillStyle = '#1a2234'; g.fillRect(-1.2, -12, 2.4, 14);
  });
}

// ------------------------------ torri e armi -----------------------------------
export const TURRET_INFO = Object.freeze({
  minigun: { name: 'MINIGUN', color: '#ffd23a' },
  shotgun: { name: 'SHOTGUN', color: '#ff8a2a' },
  fiamme: { name: 'LANCIAFIAMME', color: '#ff5a1a' },
  missili: { name: 'MISSILI', color: '#ff2b6a' },
  laser: { name: 'LASER', color: '#ff2bd6' },
  tesla: { name: 'ELETTRICITA\'', color: '#5ad8ff' },
  criogeno: { name: 'CRIOGENO', color: '#c8f8ff' },
  rotaia: { name: 'CANNONE A ROTAIA', color: '#b6ff3a' },
  orbitale: { name: 'RAGGIO ORBITALE', color: '#b48cff' },
});
export function towerBase(built) {
  return sprite(`tower:${built ? 1 : 0}`, 74, 66, (g) => {
    // piattaforma esagonale corazzata
    const hex = (r, ry) => { const p = []; for (let k = 0; k < 6; k++) { const a = k * TAU / 6 + TAU / 12; p.push([Math.cos(a) * r, 3 + Math.sin(a) * ry]); } return p; };
    poly(g, hex(32, 26).map(([x, y]) => [x, y + 4]), '#05070c');
    poly(g, hex(31, 25), lin(g, 0, -22, 0, 28, [[0, '#4a5674'], [1, '#121826']]), '#6a7a9a', 1.2);
    poly(g, hex(23, 18), '#161c2c', '#3a4662', 1);
    for (let k = 0; k < 6; k++) {
      const a = k * TAU / 6 + TAU / 12;
      g.fillStyle = '#0a0e16'; g.fillRect(Math.cos(a) * 27 - 2, 3 + Math.sin(a) * 21 - 2, 4, 4);
    }
    // anello di luce
    g.save(); g.shadowColor = built ? CYAN : GOLD; g.shadowBlur = 10; g.strokeStyle = built ? 'rgba(58,240,255,0.85)' : 'rgba(255,210,58,0.7)';
    g.lineWidth = 1.6; if (!built) g.setLineDash([4, 3]);
    g.beginPath(); g.ellipse(0, 3, 17, 13, 0, 0, TAU); g.stroke(); g.restore();
    if (!built) {
      g.save(); g.shadowColor = GOLD; g.shadowBlur = 8; g.fillStyle = GOLD; g.fillRect(-1.5, -3, 3, 12); g.fillRect(-6, 1.5, 12, 3); g.restore();
    }
  });
}
// testa girevole dell'arma (punta verso l'alto, angolo 0 = su)
export function turretHead(kind, level) {
  return sprite(`head:${kind}:${level}`, 64, 76, (g) => {
    const col = TURRET_INFO[kind].color;
    const lv = level - 1;
    const metal = (x, y, w, h, c = '#3a4660') => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    const plate = lin(g, -14, 0, 14, 0, [[0, '#1c2232'], [0.5, '#6a7a9a'], [1, '#1c2232']]);
    // torretta
    poly(g, [[-12, -6], [12, -6], [15, 10], [8, 16], [-8, 16], [-15, 10]], lin(g, 0, -6, 0, 16, [[0, '#7a8aaa'], [1, '#1e2436']]), '#a0b0d0', 0.8);
    if (kind === 'minigun') {
      const n = 4 + lv * 2;
      for (let i = 0; i < n; i++) metal(-7 + (i * 14) / (n - 1) - 1.1, -28 - lv * 3, 2.2, 24 + lv * 3, i % 2 ? '#8a9aba' : '#3a4660');
      metal(-9, -10, 18, 5, '#161c2c'); metal(-9, -30 - lv * 3, 18, 3, '#161c2c');
      g.save(); g.shadowColor = col; g.shadowBlur = 6; metal(-9, -21 - lv * 2, 18, 1.5, col); g.restore();
    } else if (kind === 'shotgun') {
      const n = 2 + lv;
      for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 6.5; metal(x - 3, -26, 6, 22, plate); g.save(); g.shadowColor = col; g.shadowBlur = 8; circ(g, x, -26, 2, col); g.restore(); }
      metal(-12, -8, 24, 6, '#161c2c');
    } else if (kind === 'fiamme') {
      metal(-4, -26 - lv * 2, 8, 22 + lv * 2, plate); metal(-6, -30 - lv * 2, 12, 5, '#161c2c');
      for (const sx of [-1, 1]) { ell(g, sx * 10, 8, 5, 9, '#3a1a10'); g.save(); g.shadowColor = col; g.shadowBlur = 10; ell(g, sx * 10, 6, 2.5, 6, col); g.restore(); }
      g.save(); g.shadowColor = col; g.shadowBlur = 12; circ(g, 0, -30 - lv * 2, 3, '#ffd080'); g.restore();
    } else if (kind === 'missili') {
      const n = 2 + lv;
      poly(g, [[-15, -20], [15, -20], [15, 4], [-15, 4]], plate, '#8a9aba', 0.8);
      for (let i = 0; i < n * 2; i++) {
        const x = -10 + (i % n) * (20 / Math.max(1, n - 1)); const y = -14 + Math.floor(i / n) * 10;
        circ(g, x, y, 3.4, '#0a0c12'); g.save(); g.shadowColor = col; g.shadowBlur = 6; circ(g, x, y, 1.6, col); g.restore();
      }
    } else if (kind === 'laser') {
      metal(-3, -32 - lv * 3, 6, 28 + lv * 3, '#c8d0e0');
      for (let i = 0; i < 3 + lv; i++) { g.save(); g.shadowColor = col; g.shadowBlur = 6; metal(-6, -26 + i * 6 - lv * 3, 12, 1.6, col); g.restore(); }
      g.save(); g.shadowColor = col; g.shadowBlur = 16; circ(g, 0, -34 - lv * 3, 4, col); circ(g, 0, 4, 5, col); g.restore();
      circ(g, 0, -34 - lv * 3, 1.8, '#fff'); circ(g, 0, 4, 2.2, '#fff');
    } else if (kind === 'tesla') {
      metal(-2, -26, 4, 24, '#6a7a9a');
      for (let i = 0; i < 3 + lv; i++) ell(g, 0, -6 - i * 5, 7 - i * 0.6, 2.2, i % 2 ? '#c8a050' : '#8a6a30');
      g.save(); g.shadowColor = col; g.shadowBlur = 18; circ(g, 0, -30, 5 + lv, '#bff0ff'); g.restore();
      circ(g, 0, -30, 2.5 + lv * 0.5, '#fff');
      // bobine laterali che scaricano archi
      for (const sx of [-1, 1]) { metal(sx * 9 - 1.5, -16, 3, 14, '#8a6a30'); g.save(); g.shadowColor = col; g.shadowBlur = 10; circ(g, sx * 9, -18, 2.5 + lv * 0.4, '#bff0ff'); g.restore(); }
    } else if (kind === 'criogeno') {
      // serbatoi di gas freddo e ugello a corolla
      for (const sx of [-1, 1]) { ell(g, sx * 9, 2, 5, 10, lin(g, sx * 9 - 5, 0, sx * 9 + 5, 0, [[0, '#4a6a88'], [0.5, '#d8f4ff'], [1, '#3a5068']])); g.save(); g.shadowColor = col; g.shadowBlur = 8; metal(sx * 9 - 3, -2, 6, 2, col); g.restore(); }
      metal(-3.5, -26 - lv * 2, 7, 24 + lv * 2, plate);
      poly(g, [[-8, -26 - lv * 2], [8, -26 - lv * 2], [5, -32 - lv * 2], [-5, -32 - lv * 2]], '#6a8aa8', '#c8f8ff', 0.8);
      g.save(); g.shadowColor = col; g.shadowBlur = 14; circ(g, 0, -31 - lv * 2, 3 + lv * 0.5, '#e8fcff'); g.restore();
    } else if (kind === 'rotaia') {
      // due rotaie parallele lunghe con bobine luminose
      const L2 = 30 + lv * 3;
      for (const sx of [-1, 1]) metal(sx * 4 - 1.5, -L2, 3, L2 - 4, '#a8b8d0');
      for (let i = 0; i < 4 + lv; i++) { g.save(); g.shadowColor = col; g.shadowBlur = 6; metal(-6, -10 - i * ((L2 - 14) / (4 + lv)), 12, 1.8, col); g.restore(); }
      metal(-8, -10, 16, 8, '#161c2c');
      g.save(); g.shadowColor = col; g.shadowBlur = 12; circ(g, 0, -L2 + 2, 2.4, '#f0ffd0'); g.restore();
    } else if (kind === 'orbitale') {
      // antenna parabolica che guida il raggio dal satellite
      ell(g, 0, -8, 13 + lv, 9 + lv * 0.6, lin(g, -14, 0, 14, 0, [[0, '#3a4660'], [0.5, '#c0cce0'], [1, '#3a4660']]));
      ell(g, 0, -8, 9 + lv, 6 + lv * 0.4, '#1c2232');
      metal(-1, -26 - lv * 2, 2, 18 + lv * 2, '#a0b0d0');
      g.save(); g.shadowColor = col; g.shadowBlur = 16; circ(g, 0, -28 - lv * 2, 3.5 + lv * 0.6, col); g.restore();
      circ(g, 0, -28 - lv * 2, 1.6, '#fff');
    }
    // spie di livello
    for (let i = 0; i < level; i++) { g.save(); g.shadowColor = col; g.shadowBlur = 6; circ(g, -6 + i * 6, 11, 1.8, col); g.restore(); }
  });
}

// ------------------------------ campo di battaglia ------------------------------
// pianeta alieno di notte: cielo con pianeta gigante e aurora, skyline in rovina con luci al neon,
// terreno metallico a piastre con circuiti, rottami e crateri. Le parti che pulsano sono in uno strato a parte.
let bgCache = null; let circuitCache = null;
export const CIRCUITS = [];
function hexGrid(g, r, x0, y0, x1, y1, color) {
  const h = r * Math.sqrt(3);
  g.strokeStyle = color; g.lineWidth = 0.6;
  for (let row = 0; y0 + row * h * 0.5 < y1; row++) {
    for (let col = 0; x0 + col * r * 3 < x1 + r * 3; col++) {
      const cx = x0 + col * r * 3 + (row % 2 ? r * 1.5 : 0); const cy = y0 + row * h * 0.5;
      g.beginPath();
      for (let k = 0; k < 6; k++) { const a = k * TAU / 6; const x = cx + Math.cos(a) * r; const y = cy + Math.sin(a) * r * 0.55; k ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.closePath(); g.stroke();
    }
  }
}
export function background() {
  if (bgCache) return bgCache;
  bgCache = sprite('bg', W, H, (g) => {
    g.translate(-W / 2, -H / 2);
    const r = rng(9137);
    // cielo
    g.fillStyle = lin(g, 0, 0, 0, 140, [[0, '#02010a'], [0.5, '#120a2e'], [1, '#2a0e3a']]); g.fillRect(0, 0, W, 140);
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(255,255,255,${0.2 + r() * 0.6})`; g.fillRect(r() * W, r() * 100, r() < 0.1 ? 1.6 : 0.9, r() < 0.1 ? 1.6 : 0.9); }
    // pianeta gigante con anelli
    g.save(); g.shadowColor = '#7a4aff'; g.shadowBlur = 30;
    circ(g, 330, 70, 46, rad(g, 330, 70, 46, [[0, '#c8a0ff'], [0.5, '#5a2aa0'], [1, '#1a0a3a']]));
    g.restore();
    circ(g, 346, 58, 44, 'rgba(10,4,24,0.55)');
    g.save(); g.strokeStyle = 'rgba(200,160,255,0.55)'; g.lineWidth = 2; g.beginPath(); g.ellipse(330, 72, 78, 12, -0.25, 0, TAU); g.stroke();
    g.strokeStyle = 'rgba(200,160,255,0.25)'; g.lineWidth = 5; g.beginPath(); g.ellipse(330, 72, 92, 15, -0.25, 0, TAU); g.stroke(); g.restore();
    circ(g, 70, 36, 9, rad(g, 70, 36, 9, [[0, '#a0f0ff'], [1, '#1a4a6a']]));
    // aurora
    for (let k = 0; k < 3; k++) {
      g.save(); g.globalAlpha = 0.18; g.strokeStyle = k === 1 ? PINK : CYAN; g.lineWidth = 16 - k * 4; g.shadowColor = g.strokeStyle; g.shadowBlur = 20;
      g.beginPath(); for (let x = -10; x <= W + 10; x += 10) g.lineTo(x, 50 + k * 14 + Math.sin(x * 0.02 + k) * 14); g.stroke(); g.restore();
    }
    // skyline in rovina con luci
    for (let layer = 0; layer < 2; layer++) {
      const base = 112 + layer * 8; const col = layer ? '#0a0614' : '#160c26';
      for (let x = -10; x < W; ) {
        const w = 10 + r() * 26; const h = (layer ? 16 : 28) + r() * (layer ? 30 : 46);
        g.fillStyle = col; g.fillRect(x, base - h, w, h + 40);
        if (r() < 0.4) poly(g, [[x, base - h], [x + w * 0.5, base - h - 6 - r() * 18], [x + w, base - h]], col);
        for (let k = 0; k < 4; k++) if (r() < 0.6) { g.fillStyle = r() < 0.5 ? 'rgba(58,240,255,0.7)' : 'rgba(255,43,214,0.6)'; g.fillRect(x + 2 + r() * (w - 4), base - h + 4 + r() * h * 0.8, 1.5, 1.5); }
        if (r() < 0.15) { g.save(); g.shadowColor = '#ff3048'; g.shadowBlur = 6; circ(g, x + w / 2, base - h - 2, 1.3, '#ff3048'); g.restore(); }
        x += w + r() * 6;
      }
    }
    // foschia all'orizzonte
    g.fillStyle = lin(g, 0, 70, 0, 190, [[0, 'rgba(80,30,140,0)'], [0.4, 'rgba(70,26,120,0.5)'], [1, 'rgba(20,10,40,0)']]); g.fillRect(0, 70, W, 120);
    // terreno a piastre metalliche
    g.fillStyle = lin(g, 0, 120, 0, 610, [[0, '#0c0c1a'], [0.45, '#121628'], [1, '#1a2036']]); g.fillRect(0, 124, W, 486);
    g.save(); g.globalAlpha = 0.9;
    // prospettiva: righe orizzontali piu' fitte in alto
    for (let i = 0; i < 26; i++) {
      const t = i / 25; const y = 128 + t * t * 470;
      g.strokeStyle = `rgba(80,110,170,${0.05 + t * 0.12})`; g.lineWidth = 0.8; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke();
    }
    for (let i = -12; i <= 12; i++) {
      g.strokeStyle = 'rgba(80,110,170,0.1)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(W / 2 + i * 14, 126); g.lineTo(W / 2 + i * 70, 610); g.stroke();
    }
    g.restore();
    hexGrid(g, 9, 0, 300, W, 600, 'rgba(90,130,200,0.06)');
    // chiazze e usura
    for (let i = 0; i < 700; i++) {
      const x = r() * W; const y = 130 + r() * 480;
      g.fillStyle = r() < 0.6 ? `rgba(0,0,0,${0.06 + r() * 0.12})` : `rgba(120,140,200,${0.03 + r() * 0.05})`;
      g.fillRect(x, y, 1 + r() * 3, 1 + r() * 1.5);
    }
    // crateri con bordi fusi
    for (let i = 0; i < 7; i++) {
      const x = 30 + r() * (W - 60); const y = 170 + r() * 390; const rr = 12 + r() * 18;
      ell(g, x, y, rr, rr * 0.5, '#06060e'); ell(g, x, y - rr * 0.08, rr * 0.72, rr * 0.34, '#030308');
      g.save(); g.shadowColor = '#ff5a1a'; g.shadowBlur = 6; g.strokeStyle = 'rgba(255,90,30,0.35)'; g.lineWidth = 1.2;
      g.beginPath(); g.ellipse(x, y, rr, rr * 0.5, 0, Math.PI * 1.05, Math.PI * 1.95); g.stroke(); g.restore();
    }
    // rottami: pannelli, piloni spezzati, carcasse di droni
    for (let i = 0; i < 12; i++) {
      const x = r() * W; const y = 150 + r() * 420; const w = 6 + r() * 14; const a = r() * 3;
      g.save(); g.translate(x, y); g.rotate(a);
      g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(-w / 2 + 2, -2, w, 6);
      g.fillStyle = '#2a3248'; g.fillRect(-w / 2, -3, w, 5); g.fillStyle = '#4a5674'; g.fillRect(-w / 2, -3, w, 1.4);
      g.restore();
    }
    for (let i = 0; i < 4; i++) {
      const x = 20 + r() * (W - 40); const y = 160 + r() * 360; const h = 18 + r() * 20;
      g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(x + 2, y, 8, 6);
      g.fillStyle = lin(g, x, 0, x + 6, 0, [[0, '#1a2034'], [1, '#3a4664']]); g.fillRect(x, y - h, 6, h);
      poly(g, [[x, y - h], [x + 6, y - h - 4], [x + 6, y - h]], '#3a4664');
      if (r() < 0.6) { g.save(); g.shadowColor = '#ff3048'; g.shadowBlur = 6; circ(g, x + 3, y - h + 4, 1.2, '#ff3048'); g.restore(); }
    }
    // fossato davanti alle mura e cortile dietro
    g.fillStyle = lin(g, 0, 566, 0, 600, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.7)']]); g.fillRect(0, 566, W, 36);
    g.fillStyle = lin(g, 0, 690, 0, H, [[0, '#080a14'], [1, '#03040a']]); g.fillRect(0, 690, W, H - 690);
    for (let i = 0; i < 14; i++) {
      const x = i * 34 + r() * 8; const h = 18 + r() * 40;
      g.fillStyle = '#0c1020'; g.fillRect(x, H - h, 28, h);
      for (let k = 0; k < 3; k++) if (r() < 0.7) { g.fillStyle = r() < 0.5 ? 'rgba(58,240,255,0.55)' : 'rgba(255,43,214,0.45)'; g.fillRect(x + 3 + r() * 20, H - h + 5 + r() * (h - 10), 3, 1.5); }
    }
  });
  return bgCache;
}
// circuiti luminosi nel terreno: si disegnano sopra lo sfondo in modo additivo, con intensita' che pulsa
export function circuits() {
  if (circuitCache) return circuitCache;
  const r = rng(555);
  circuitCache = sprite('circuits', W, WALL_Y, (g) => {
    g.translate(-W / 2, -WALL_Y / 2);
    for (let i = 0; i < 9; i++) {
      let x = 20 + r() * (W - 40); let y = 150 + r() * 400;
      const pts = [[x, y]];
      for (let k = 0; k < 5; k++) { if (r() < 0.5) x += (r() < 0.5 ? -1 : 1) * (14 + r() * 30); else y += (r() < 0.5 ? -1 : 1) * (10 + r() * 24); pts.push([x, y]); }
      const col = i % 3 === 0 ? PINK : CYAN;
      g.save(); g.globalAlpha = 0.55; glowLine(g, pts, col, 1, 6); g.restore();
      for (const [px, py] of [pts[0], pts[pts.length - 1]]) { g.save(); g.globalAlpha = 0.8; glowCirc(g, px, py, 1.6, col, 3); g.restore(); }
    }
  });
  return circuitCache;
}

// mura: barriera corazzata con luci al neon, 4 stati di danno (0 = intatte, 3 = quasi crollate)
const wallCache = new Map();
export function wallSprite(damage) {
  if (wallCache.has(damage)) return wallCache.get(damage);
  const r = rng(77 + damage);
  const spr = sprite(`wall:${damage}`, W, 110, (g) => {
    g.translate(-W / 2, -55);
    // fronte corazzato a placche angolate
    g.fillStyle = '#060810'; g.fillRect(0, 0, W, 110);
    for (let x = 0; x < W; x += 30) {
      poly(g, [[x, 2], [x + 30, 2], [x + 28, 16], [x + 2, 16]], lin(g, 0, 2, 0, 16, [[0, '#6a7898'], [1, '#262e44']]), '#8a9aba', 0.8);
      g.fillStyle = '#0a0e18'; g.fillRect(x + 13, 4, 4, 10);
    }
    // camminamento: grata metallica
    g.fillStyle = lin(g, 0, 16, 0, 90, [[0, '#1e2638'], [1, '#141a28']]); g.fillRect(0, 16, W, 74);
    g.strokeStyle = 'rgba(90,110,150,0.35)'; g.lineWidth = 0.8;
    for (let y = 20; y < 88; y += 6) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    for (let x = 0; x < W; x += 6) { g.beginPath(); g.moveTo(x, 18); g.lineTo(x, 88); g.stroke(); }
    for (let x = 0; x < W; x += 56) { g.fillStyle = '#2e3850'; g.fillRect(x, 16, 4, 74); }
    // binario luminoso del camminamento
    g.save(); g.shadowColor = CYAN; g.shadowBlur = 8; g.fillStyle = 'rgba(58,240,255,0.7)'; g.fillRect(0, 70, W, 1.4); g.restore();
    // parapetto interno con luci
    g.fillStyle = lin(g, 0, 88, 0, 110, [[0, '#3a4664'], [1, '#121826']]); g.fillRect(0, 88, W, 22);
    for (let x = 8; x < W; x += 28) { g.save(); g.shadowColor = x % 56 ? CYAN : PINK; g.shadowBlur = 8; g.fillStyle = x % 56 ? CYAN : PINK; g.fillRect(x, 97, 10, 2); g.restore(); }
    // danni: squarci, placche saltate, scintille fisse
    if (damage > 0) {
      for (let i = 0; i < damage * 6; i++) {
        let x = r() * W; let y = r() * 16;
        g.strokeStyle = 'rgba(0,0,0,0.8)'; g.lineWidth = 1.4 + damage * 0.4;
        g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 18; y += 4 + r() * 10; g.lineTo(x, y); } g.stroke();
      }
      for (let i = 0; i < damage * 4; i++) {
        const x = Math.floor(r() * 15) * 30;
        g.fillStyle = '#040508'; g.fillRect(x + 2, 0, 26, 6 + r() * 12);
        g.save(); g.shadowColor = '#ff6a1f'; g.shadowBlur = 8; g.strokeStyle = 'rgba(255,120,40,0.8)'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(x + 4, 8); g.lineTo(x + 14, 12); g.lineTo(x + 24, 7); g.stroke(); g.restore();
      }
      if (damage >= 2) for (let i = 0; i < damage * 3; i++) ell(g, r() * W, 24 + r() * 60, 6 + r() * 10, 3 + r() * 4, 'rgba(0,0,0,0.55)');
    }
  });
  wallCache.set(damage, spr);
  return spr;
}

// ------------------------------ luci ed effetti ---------------------------------
// alone morbido colorato (per luci additive, esplosioni, bagliori)
export function glowDot(color, r) {
  r = Math.max(1, Math.round(r * 2) / 2); // a mezzi pixel: pochi sprite riusati, mai uno nuovo per ogni valore
  return sprite(`dot:${color}:${r}`, r * 6, r * 6, (g) => {
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, r * 3);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.2, color); gr.addColorStop(0.5, color + '55'); gr.addColorStop(1, color + '00');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r * 3, 0, TAU); g.fill();
  }, 1);
}
export function light(color) {
  return sprite(`light:${color}`, 128, 128, (g) => {
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 64);
    gr.addColorStop(0, color + 'aa'); gr.addColorStop(0.35, color + '44'); gr.addColorStop(1, color + '00');
    g.fillStyle = gr; g.fillRect(-64, -64, 128, 128);
  }, 1);
}
export function boltSprite(color, len = 18) {
  return sprite(`bolt:${color}:${len}`, 16, len + 16, (g) => {
    g.shadowColor = color; g.shadowBlur = 10;
    g.fillStyle = color; g.beginPath(); g.ellipse(0, 0, 3, len / 2, 0, 0, TAU); g.fill();
    g.shadowBlur = 0; g.fillStyle = '#fff'; g.beginPath(); g.ellipse(0, -1, 1.3, len / 2 - 2, 0, 0, TAU); g.fill();
  });
}
export function missileSprite() {
  return sprite('missile', 14, 28, (g) => {
    poly(g, [[-2.6, -8], [2.6, -8], [2.6, 8], [-2.6, 8]], lin(g, -3, 0, 3, 0, [[0, '#6a7898'], [0.5, '#e0e8f8'], [1, '#6a7898']]));
    glowPoly(g, [[-2.6, -8], [0, -13], [2.6, -8]], '#ff2b6a', 6);
    poly(g, [[-2.6, 4], [-5.5, 9], [-2.6, 8]], '#8a9aba'); poly(g, [[2.6, 4], [5.5, 9], [2.6, 8]], '#8a9aba');
  });
}
// credito (moneta energetica)
export function coinSprite() {
  return sprite('coin', 16, 16, (g) => {
    g.save(); g.shadowColor = GOLD; g.shadowBlur = 8;
    poly(g, [[0, -6], [5.2, -3], [5.2, 3], [0, 6], [-5.2, 3], [-5.2, -3]], GOLD); g.restore();
    poly(g, [[0, -3.6], [3, -1.8], [3, 1.8], [0, 3.6], [-3, 1.8], [-3, -1.8]], '#a06a10');
    circ(g, 0, 0, 1.4, '#fff3c0');
  });
}
// colpo di mortaio al plasma del colosso
export function rockSprite() {
  return sprite('plasmaShell', 34, 34, (g) => {
    g.save(); g.shadowColor = '#ff8a1f'; g.shadowBlur = 16;
    circ(g, 0, 0, 8, rad(g, 0, 0, 8, [[0, '#ffffff'], [0.4, '#ffd080'], [1, '#ff5a1a']])); g.restore();
    g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 1; g.beginPath(); g.arc(0, 0, 11, 0.3, 2.2); g.stroke();
  });
}
// cono dei riflettori (additivo, ruotato verso il campo)
export function searchlight() {
  return sprite('searchlight', 160, 460, (g) => {
    g.translate(0, 230);
    const gr = g.createLinearGradient(0, 0, 0, -460);
    gr.addColorStop(0, 'rgba(160,230,255,0.22)'); gr.addColorStop(0.6, 'rgba(120,200,255,0.07)'); gr.addColorStop(1, 'rgba(120,200,255,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(-5, 0); g.lineTo(-78, -460); g.lineTo(78, -460); g.lineTo(5, 0); g.closePath(); g.fill();
  }, 1);
}
// banda esagonale dello scudo d'energia
export function shieldBand(color) {
  return sprite(`shield:${color}`, W, 36, (g) => {
    g.translate(-W / 2, -18);
    const gr = g.createLinearGradient(0, 0, 0, 36);
    gr.addColorStop(0, color + '00'); gr.addColorStop(0.7, color + '30'); gr.addColorStop(1, color + '70');
    g.fillStyle = gr; g.fillRect(0, 0, W, 36);
    g.strokeStyle = color + '66'; g.lineWidth = 0.8;
    const r = 7; const h = r * Math.sqrt(3);
    for (let row = 0; row < 4; row++) {
      for (let x = (row % 2) * r * 1.5; x < W + r; x += r * 3) {
        const cy = 8 + row * h * 0.5;
        g.globalAlpha = 0.25 + row * 0.2;
        g.beginPath(); for (let k = 0; k < 6; k++) { const a = k * TAU / 6; k ? g.lineTo(x + Math.cos(a) * r, cy + Math.sin(a) * r * 0.6) : g.moveTo(x + Math.cos(a) * r, cy + Math.sin(a) * r * 0.6); } g.closePath(); g.stroke();
      }
    }
    g.globalAlpha = 1; g.shadowColor = color; g.shadowBlur = 8; g.fillStyle = color; g.fillRect(0, 34, W, 1.5);
  }, 1);
}
export function splat(g, x, y, color, size, r = Math.random) {
  // icore luminoso a terra: si spegne lentamente perche' resta sulla tela delle macchie
  g.save(); g.globalAlpha = 0.5;
  for (let i = 0; i < 6 + size * 3; i++) {
    const a = r() * TAU; const d = r() * size * 1.4;
    ell(g, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.6, 1.5 + r() * size * 0.5, 1 + r() * size * 0.3, color, a);
  }
  g.restore();
}
export function scorch(g, x, y, radius) {
  const gr = g.createRadialGradient(x, y, 0, x, y, radius);
  gr.addColorStop(0, 'rgba(0,0,0,0.6)'); gr.addColorStop(0.5, 'rgba(20,10,30,0.3)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, radius, radius * 0.6, 0, 0, TAU); g.fill();
  g.save(); g.globalAlpha = 0.25; g.fillStyle = '#ff6a1f'; g.beginPath(); g.ellipse(x, y, radius * 0.25, radius * 0.15, 0, 0, TAU); g.fill(); g.restore();
}
// vignettatura e righe di scansione, sopra a tutto
export function overlay() {
  return sprite('overlay', W, H, (g) => {
    g.translate(-W / 2, -H / 2);
    const gr = g.createRadialGradient(W / 2, H * 0.45, H * 0.3, W / 2, H * 0.45, H * 0.75);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,10,0.55)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(0,0,0,0.12)';
    for (let y = 0; y < H; y += 3) g.fillRect(0, y, W, 1);
  });
}

// ------------------------------ testo e interfaccia -----------------------------
// qualita' grafica: sui telefoni lenti si spengono i bagliori (shadowBlur) delle scritte
export const Q = { glow: true };
export function text(ctx, str, x, y, color, size = 12, align = 'left', shadow = true, font = FONT, weight = 700) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align; ctx.textBaseline = 'top';
  if (shadow && Q.glow) { ctx.save(); ctx.shadowColor = color; ctx.shadowBlur = 8; ctx.fillStyle = color; ctx.fillText(str, x, y); ctx.restore(); }
  ctx.fillStyle = color; ctx.fillText(str, x, y);
}
export function fitText(ctx, str, x, y, color, size, maxW, align = 'left', font = FONT) {
  let s = size;
  ctx.font = `700 ${s}px ${font}`;
  while (s > 5 && ctx.measureText(str).width > maxW) { s -= 1; ctx.font = `700 ${s}px ${font}`; }
  text(ctx, str, x, y, color, s, align, true, font);
}
export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
// pannello olografico: angoli smussati, bordo al neon e staffe agli angoli
export function holoPanel(ctx, x, y, w, h, color = CYAN, fill = 'rgba(4,10,24,0.86)', cut = 10) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x + cut, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h - cut); ctx.lineTo(x + w - cut, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x, y + cut); ctx.closePath();
  ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = color; ctx.globalAlpha = 0.55; ctx.lineWidth = 1; ctx.stroke();
  ctx.globalAlpha = 1; ctx.shadowColor = color; ctx.shadowBlur = 8; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x, y + cut + 12); ctx.lineTo(x, y + cut); ctx.lineTo(x + cut, y); ctx.lineTo(x + cut + 18, y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + w, y + h - cut - 12); ctx.lineTo(x + w, y + h - cut); ctx.lineTo(x + w - cut, y + h); ctx.lineTo(x + w - cut - 18, y + h); ctx.stroke();
  ctx.restore();
}
