// Locandine dei flipper (schede della lobby e cabinati della sala).
// Pezzi comuni ad ARMATA STELLARE e FRONTE DI FUOCO: il tavolo visto dal giocatore in prospettiva,
// la testata con il vetro dipinto e il display a matrice di punti, il logo e le targhette.
// Tutto si disegna in "unita' locandina": l'altezza vale sempre 225, la larghezza dipende dal formato.
import { glow, noGlow } from './engine.js';

const TAU = Math.PI * 2;
export const POSTER_H = 225;
const FONT = '"Press Start 2P", monospace';

// generatore pseudo-casuale con seme: le locandine sono uguali a ogni caricamento
export function seeded(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

// strati fissi (cielo, nebulose, montagne...) dipinti una volta per ogni dimensione del canvas
const layers = new Map();
// (con il testo: finche' il carattere non e' caricato lo strato si ridipinge a ogni fotogramma)
export function cachedLayer(key, w, h, paint, withText = false) {
  const id = `${key}:${w}x${h}`;
  let c = layers.get(id);
  if (!c) {
    c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    const k = h / POSTER_H;
    g.scale(k, k);
    paint(g, w / k, POSTER_H);
    if (withText && !document.fonts?.check?.(`8px ${FONT}`)) return c;
    layers.set(id, c);
    if (layers.size > 12) layers.delete(layers.keys().next().value);
  }
  return c;
}

export function fitFont(ctx, text, maxW, size, min = 4) {
  let s = size;
  ctx.font = `${s}px ${FONT}`;
  while (s > min && ctx.measureText(text).width > maxW) { s -= 0.5; ctx.font = `${s}px ${FONT}`; }
  return s;
}

// logo a blocchi: estrusione scura, contorno, sfumatura metallica e bagliore al neon
export function drawLogo(ctx, lines, x, y, size, pal) {
  ctx.save();
  ctx.font = `${size}px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  lines.forEach((ln, i) => {
    const ly = y + i * size * 1.28;
    const dx = x + (pal.indent || 0) * i * size;
    for (let d = 4; d >= 1; d--) { ctx.fillStyle = pal.depth; ctx.fillText(ln, dx + d * size * 0.06, ly + d * size * 0.06); }
    ctx.strokeStyle = pal.edge; ctx.lineWidth = size * 0.22; ctx.strokeText(ln, dx, ly);
    glow(ctx, pal.glow, size * 0.9);
    const gr = ctx.createLinearGradient(0, ly - size, 0, ly);
    gr.addColorStop(0, pal.top); gr.addColorStop(0.48, pal.mid); gr.addColorStop(0.52, pal.mid2 || pal.mid); gr.addColorStop(1, pal.bot);
    ctx.fillStyle = gr; ctx.fillText(ln, dx, ly);
    noGlow(ctx);
    // riflesso sottile sulla parte alta delle lettere
    ctx.save(); ctx.beginPath(); ctx.rect(dx - 2, ly - size, 2000, size * 0.22); ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillText(ln, dx, ly);
    ctx.restore();
  });
  ctx.restore();
}

// targhetta scura con bordo al neon (sottotitoli)
export function drawPlate(ctx, text, x, y, maxW, size, color, bg = 'rgba(4,2,10,0.78)') {
  ctx.save();
  const s = fitFont(ctx, text, maxW - size * 2, size);
  const tw = ctx.measureText(text).width;
  const pw = tw + s * 2; const ph = s * 2.3;
  ctx.fillStyle = bg;
  roundRect(ctx, x, y, pw, ph, s * 0.6); ctx.fill();
  glow(ctx, color, 6); ctx.strokeStyle = color; ctx.lineWidth = 0.8; ctx.stroke(); noGlow(ctx);
  ctx.fillStyle = color; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x + s, y + ph / 2 + s * 0.08);
  ctx.restore();
  return ph;
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}

// ------------------------------ display a matrice di punti ------------------------
const dmdCache = new Map();
function dmdText(text, color, pitch) {
  const id = `${text}|${color}|${pitch}`;
  if (dmdCache.has(id)) return dmdCache.get(id);
  const t = document.createElement('canvas');
  const tg = t.getContext('2d');
  tg.font = `8px ${FONT}`;
  const cols = Math.max(1, Math.ceil(tg.measureText(text).width));
  t.width = cols; t.height = 8;
  tg.font = `8px ${FONT}`; tg.textBaseline = 'top'; tg.fillStyle = '#fff';
  tg.fillText(text, 0, 0);
  const px = tg.getImageData(0, 0, cols, 8).data;
  const c = document.createElement('canvas');
  c.width = cols * pitch; c.height = 8 * pitch;
  const g = c.getContext('2d');
  g.fillStyle = color;
  const r = Math.max(0.5, pitch * 0.4);
  for (let yy = 0; yy < 8; yy++) {
    for (let xx = 0; xx < cols; xx++) {
      if (px[(yy * cols + xx) * 4 + 3] < 110) continue;
      g.beginPath(); g.arc((xx + 0.5) * pitch, (yy + 0.5) * pitch, r, 0, TAU); g.fill();
    }
  }
  // finche' il carattere non e' caricato non si conserva (verrebbe col carattere di riserva)
  if (document.fonts?.check?.(`8px ${FONT}`)) {
    dmdCache.set(id, c);
    if (dmdCache.size > 40) dmdCache.delete(dmdCache.keys().next().value);
  }
  return c;
}
const gridCache = new Map();
function dmdGrid(color, pitch, cols, rows) {
  const id = `${color}|${pitch}|${cols}|${rows}`;
  if (gridCache.has(id)) return gridCache.get(id);
  const c = document.createElement('canvas');
  c.width = cols * pitch; c.height = rows * pitch;
  const g = c.getContext('2d');
  g.fillStyle = color; g.globalAlpha = 0.13;
  const r = Math.max(0.5, pitch * 0.38);
  for (let yy = 0; yy < rows; yy++) for (let xx = 0; xx < cols; xx++) { g.beginPath(); g.arc((xx + 0.5) * pitch, (yy + 0.5) * pitch, r, 0, TAU); g.fill(); }
  gridCache.set(id, c);
  if (gridCache.size > 8) gridCache.delete(gridCache.keys().next().value);
  return c;
}

// messaggi a rotazione sul display: { text } fisso o che scorre se e' lungo, { score } che sale
let measureCtx = null;
function dmdCols(text) {
  if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d');
  measureCtx.font = `8px ${FONT}`;
  return Math.ceil(measureCtx.measureText(text).width);
}
function drawDmd(ctx, x, y, w, h, k, t, msgs, color) {
  ctx.save();
  ctx.fillStyle = '#080402'; ctx.fillRect(x, y, w, h);
  const slot = 2.6;
  const i = Math.floor(t / slot) % msgs.length; const ph = (t % slot) / slot;
  const m = msgs[i];
  let text = m.text;
  if (m.score) {
    const v = Math.floor(m.score * (0.55 + 0.45 * Math.min(1, ph * 1.6)) / 10) * 10;
    text = v.toLocaleString('it-IT');
  }
  // i punti si stringono per far stare il testo; se proprio non ci sta, scorre
  const cols0 = dmdCols(text) + 4;
  const dot = Math.max(h / 20, Math.min(h / 12, w / cols0));
  const pitch = Math.max(1, Math.round(dot * k));
  const rows = Math.floor((h * k) / pitch);
  const cols = Math.floor((w * k) / pitch);
  const gw = (cols * pitch) / k; const gh = (rows * pitch) / k;
  const gx = x + (w - gw) / 2; const gy = y + (h - gh) / 2;
  ctx.beginPath(); ctx.rect(gx, gy, gw, gh); ctx.clip();
  ctx.drawImage(dmdGrid(color, pitch, cols, rows), gx, gy, gw, gh);
  const img = dmdText(text, color, pitch);
  const tw = img.width / k; const th = img.height / k;
  const ty = gy + (Math.floor((rows - 8) / 2) * pitch) / k;
  let tx = gx + (Math.floor((cols - img.width / pitch) / 2) * pitch) / k;
  if (tw > gw) tx = gx + gw - (tw + gw) * Math.min(1, ph * 1.15); // scorre da destra a sinistra
  ctx.save(); glow(ctx, color, 3 * k);
  if (!(m.blink && Math.floor(t * 4) % 2)) ctx.drawImage(img, tx, ty, tw, th);
  noGlow(ctx); ctx.restore();
  ctx.restore();
}

// ------------------------------ tavolo in prospettiva --------------------------------
let tableBuf = null;
function tableBuffer(w, h) {
  if (!tableBuf) tableBuf = document.createElement('canvas');
  if (tableBuf.width !== w || tableBuf.height !== h) { tableBuf.width = w; tableBuf.height = h; }
  return tableBuf;
}

// righe del tavolo (sw x sh) proiettate su un trapezio: in alto e' piu' lontano e piu' stretto
function projectTable(ctx, k, o) {
  const bs = Math.max(1, Math.min(2, (k * o.wBot) / o.sw));
  const buf = tableBuffer(Math.round(o.sw * bs), Math.round(o.sh * bs));
  const g = buf.getContext('2d');
  g.setTransform(bs, 0, 0, bs, 0, 0);
  g.clearRect(0, 0, o.sw, o.sh);
  o.scene(g, o.t);
  g.setTransform(1, 0, 0, 1, 0, 0);
  const span = o.bot - o.top;
  const src = (v) => (v * o.wBot) / ((1 - v) * o.wTop + v * o.wBot);
  const d = 2.5 / k;
  const end = Math.min(o.bot, POSTER_H + d);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  for (let y = o.top; y < end; y += d) {
    const v0 = (y - o.top) / span; const v1 = Math.min(1, (y + d - o.top) / span);
    const s0 = src(v0) * buf.height; const s1 = src(v1) * buf.height;
    const wy = o.wTop + (o.wBot - o.wTop) * v0;
    ctx.drawImage(buf, 0, s0, buf.width, Math.max(0.5, s1 - s0), o.cx - wy / 2, y, wy, d + 0.8 / k);
  }
  ctx.restore();
}

// cabinato del flipper visto dal giocatore: testata in alto, tavolo inclinato che esce in basso
// o: { cx, top, bot, wTop, wBot, bbH, sw, sh, t, scene, backglass, dmd, dmdColor, neon, neon2 }
export function drawCabinet(ctx, k, o) {
  const rT = o.wTop * 0.05; const rB = o.wBot * 0.075;
  const xl = (v) => o.cx - (o.wTop + (o.wBot - o.wTop) * v) / 2;
  const xr = (v) => o.cx + (o.wTop + (o.wBot - o.wTop) * v) / 2;
  const vAt = (y) => (y - o.top) / (o.bot - o.top);
  const bw = o.wTop + rT * 2 + 6; const bx = o.cx - bw / 2; const by = o.top - o.bbH - 2;

  // alone colorato dietro al cabinato: lo stacca dal fondo
  ctx.save();
  const halo = ctx.createRadialGradient(o.cx, o.top + 20, 10, o.cx, o.top + 20, o.wBot * 0.95);
  halo.addColorStop(0, o.halo); halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo; ctx.fillRect(o.cx - o.wBot, by - 30, o.wBot * 2, POSTER_H - by + 60);
  ctx.restore();

  // fianchi del mobile (piu' larghi in basso, vicino al giocatore)
  for (const side of [-1, 1]) {
    const inTop = side < 0 ? xl(0) : xr(0); const inBot = side < 0 ? xl(1) : xr(1);
    ctx.beginPath();
    ctx.moveTo(inTop, o.top - 1); ctx.lineTo(inTop + side * rT, o.top - 1);
    ctx.lineTo(inBot + side * rB, o.bot); ctx.lineTo(inBot, o.bot); ctx.closePath();
    const mg = ctx.createLinearGradient(inTop, 0, inTop + side * rB, 0);
    mg.addColorStop(0, '#0a0a12'); mg.addColorStop(0.45, '#3a3d4c'); mg.addColorStop(0.6, '#cfd3e0'); mg.addColorStop(0.75, '#4a4e60'); mg.addColorStop(1, '#101018');
    ctx.fillStyle = mg; ctx.fill();
    // striscia al neon sul bordo esterno
    ctx.save(); glow(ctx, o.neon, 10); ctx.strokeStyle = o.neon; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(inTop + side * rT, o.top); ctx.lineTo(inBot + side * rB, o.bot); ctx.stroke();
    noGlow(ctx); ctx.restore();
  }

  // il tavolo
  ctx.save();
  ctx.beginPath(); ctx.moveTo(xl(0), o.top); ctx.lineTo(xr(0), o.top); ctx.lineTo(xr(1), o.bot); ctx.lineTo(xl(1), o.bot); ctx.closePath();
  ctx.clip();
  projectTable(ctx, k, o);
  // la parte lontana e' piu' in ombra, sotto la testata
  const fog = ctx.createLinearGradient(0, o.top, 0, o.top + (o.bot - o.top) * 0.45);
  fog.addColorStop(0, 'rgba(0,0,0,0.55)'); fog.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = fog; ctx.fillRect(o.cx - o.wBot, o.top, o.wBot * 2, o.bot - o.top);
  // riflessi sul vetro
  ctx.globalCompositeOperation = 'lighter';
  const sweep = (o.t * 0.12) % 1.6 - 0.3;
  for (const [off, a, wd] of [[0, 0.07, 0.16], [0.22, 0.04, 0.06]]) {
    const p = sweep + off;
    ctx.fillStyle = `rgba(255,255,255,${a})`;
    ctx.beginPath();
    ctx.moveTo(xl(0) + (xr(0) - xl(0)) * p, o.top); ctx.lineTo(xl(0) + (xr(0) - xl(0)) * (p + wd), o.top);
    ctx.lineTo(xl(1) + (xr(1) - xl(1)) * (p + wd - 0.35), o.bot); ctx.lineTo(xl(1) + (xr(1) - xl(1)) * (p - 0.35), o.bot);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // profilo cromato interno
  ctx.save(); ctx.strokeStyle = 'rgba(230,235,255,0.55)'; ctx.lineWidth = 0.7;
  ctx.beginPath(); ctx.moveTo(xl(1), o.bot); ctx.lineTo(xl(0), o.top); ctx.lineTo(xr(0), o.top); ctx.lineTo(xr(1), o.bot); ctx.stroke();
  ctx.restore();

  // testata: vetro dipinto e display
  ctx.save();
  const bodyG = ctx.createLinearGradient(bx, 0, bx + bw, 0);
  bodyG.addColorStop(0, '#07070c'); bodyG.addColorStop(0.5, '#1a1b26'); bodyG.addColorStop(1, '#07070c');
  ctx.fillStyle = bodyG; roundRect(ctx, bx, by, bw, o.bbH + 3, 2.5); ctx.fill();
  glow(ctx, o.neon, 12); ctx.strokeStyle = o.neon; ctx.lineWidth = 1.4; ctx.stroke(); noGlow(ctx);
  // cielo della testata (illuminazione in alto)
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(bx + 3, by + 1, bw - 6, 0.8);
  const pad = 3.5;
  const dmdH = Math.max(9, o.bbH * 0.2);
  const gx = bx + pad; const gy = by + pad; const gw = bw - pad * 2; const gh = o.bbH - dmdH - pad * 2.6;
  ctx.save();
  ctx.beginPath(); ctx.rect(gx, gy, gw, gh); ctx.clip();
  ctx.translate(gx, gy);
  o.backglass(ctx, gw, gh, o.t);
  ctx.restore();
  ctx.strokeStyle = o.neon2; ctx.lineWidth = 0.6; ctx.strokeRect(gx, gy, gw, gh);
  // fascia del display con due altoparlanti
  const dy = gy + gh + pad * 0.6;
  const spk = dmdH * 0.9;
  for (const sx of [gx + spk * 0.6, gx + gw - spk * 0.6]) {
    ctx.fillStyle = '#05050a'; ctx.beginPath(); ctx.arc(sx, dy + dmdH / 2, spk / 2, 0, TAU); ctx.fill();
    ctx.strokeStyle = o.neon2; ctx.lineWidth = 0.5; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    for (let a = 0; a < 6; a++) { ctx.beginPath(); ctx.arc(sx + Math.cos(a) * spk * 0.22, dy + dmdH / 2 + Math.sin(a) * spk * 0.22, 0.5, 0, TAU); ctx.fill(); }
  }
  const dmdX = gx + spk * 1.3; const dmdW = gw - spk * 2.6;
  drawDmd(ctx, dmdX, dy, dmdW, dmdH, k, o.t, o.dmd, o.dmdColor);
  ctx.strokeStyle = '#2a2a34'; ctx.lineWidth = 0.6; ctx.strokeRect(dmdX, dy, dmdW, dmdH);
  ctx.restore();
}

// la locandina si ridisegna al massimo 30 volte al secondo: basta per l'animazione e pesa meta'
const lastDraw = new WeakMap();
export function throttled(ctx, t) {
  const last = lastDraw.get(ctx);
  if (last !== undefined && t >= last && t - last < 1 / 31) return true;
  lastDraw.set(ctx, t);
  return false;
}

// linee di scansione leggere, come sullo schermo di un cabinato
export function scanlines(ctx, w, h, k) {
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = 'rgba(0,0,0,0.1)';
  const step = Math.max(3, Math.round(k * 2));
  for (let y = 0; y < h; y += step) ctx.fillRect(0, y, w, Math.max(1, Math.round(step / 3)));
  ctx.restore();
}

// vignettatura ai bordi
export function vignette(ctx, W, H) {
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.4, W / 2, H / 2, W * 0.75);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.5)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}

// posizione del cabinato a seconda del formato (16:9, 16:10 lobby, 4:3 sala)
export function cabinetLayout(W) {
  const cs = Math.max(0.7, Math.min(1.15, W / 400));
  const cx = W - 108 * cs;
  return {
    cs, cx,
    top: 88, bot: 236, bbH: 74,
    wTop: 148 * cs, wBot: 252 * cs,
    left: cx - 128 * cs, // spazio libero a sinistra per titolo e scena
  };
}
