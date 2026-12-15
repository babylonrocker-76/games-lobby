// ASSO DEI CIELI - grafica dei cinque boss, disegnata una volta sola in sprite in cache e poi
// animata a ogni fotogramma (cingoli, eliche, fiamme dei reattori, bandiere di fumo).
// Luce dall'alto a sinistra: ogni sprite ha un volume con ombre, linee dei pannelli, rivetti,
// mimetica e sporco (polvere, fuliggine, ruggine) generati con un seme fisso.
import { sprite, rng } from './cieli-art.js';

const TAU = Math.PI * 2;

// ------------------------------ strumenti ---------------------------------------
// disegna solo sopra quello che c'e' gia' (luci, mimetica e sporco non escono dai bordi)
function atop(g, fn) { g.save(); g.globalCompositeOperation = 'source-atop'; fn(); g.restore(); }
// luce in diagonale: chiaro in alto a sinistra, scuro in basso a destra
function light(g, x0, y0, x1, y1, hi = 0.22, lo = 0.32) {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  gr.addColorStop(0, `rgba(255,250,230,${hi})`); gr.addColorStop(0.45, 'rgba(255,255,255,0)');
  gr.addColorStop(0.6, 'rgba(0,0,0,0)'); gr.addColorStop(1, `rgba(5,8,15,${lo})`);
  g.fillStyle = gr; g.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
}
// volume di un cilindro visto dall'alto (fusoliere, canne, gondole)
function cylinder(g, x, y, w, h, base, { lit = 0.35, dark = 0.45, vertical = true } = {}) {
  const gr = vertical ? g.createLinearGradient(x, 0, x + w, 0) : g.createLinearGradient(0, y, 0, y + h);
  gr.addColorStop(0, `rgba(0,0,0,${dark})`); gr.addColorStop(0.3, `rgba(255,255,240,${lit})`);
  gr.addColorStop(0.55, 'rgba(255,255,255,0)'); gr.addColorStop(1, `rgba(0,0,0,${dark})`);
  g.fillStyle = base; g.fillRect(x, y, w, h);
  g.fillStyle = gr; g.fillRect(x, y, w, h);
}
// macchie di mimetica fatte di cerchi sovrapposti
function camo(g, r, x0, y0, w, h, colors, n, rmin, rmax) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = colors[i % colors.length];
    const cx = x0 + r() * w; const cy = y0 + r() * h; const rr = rmin + r() * (rmax - rmin);
    const k = 3 + Math.floor(r() * 4);
    g.beginPath();
    for (let j = 0; j < k; j++) { const a = r() * TAU; const d = r() * rr * 0.7; g.moveTo(cx + Math.cos(a) * d + rr * 0.6, cy + Math.sin(a) * d); g.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, rr * (0.5 + r() * 0.5), 0, TAU); }
    g.fill();
  }
}
// polvere, graffi e vernice scrostata
function grime(g, r, x0, y0, w, h, n, colors, smin = 0.5, smax = 2.2) {
  for (let i = 0; i < n; i++) {
    g.globalAlpha = 0.08 + r() * 0.22; g.fillStyle = colors[Math.floor(r() * colors.length)];
    const s = smin + r() * (smax - smin);
    g.fillRect(x0 + r() * w, y0 + r() * h, s, s * (0.6 + r()));
  }
  g.globalAlpha = 1;
}
// colature (fuliggine dei motori, ruggine delle navi)
function streak(g, x, y, len, wid, color, dir = 1) {
  const gr = g.createLinearGradient(0, y, 0, y + len * dir);
  gr.addColorStop(0, color); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.beginPath(); g.ellipse(x, y + (len / 2) * dir, wid, Math.abs(len / 2), 0, 0, TAU); g.fill();
}
function rivets(g, x0, y0, x1, y1, step = 4, col = 'rgba(0,0,0,0.35)', hi = 'rgba(255,255,255,0.25)') {
  const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / step));
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n; const y = y0 + ((y1 - y0) * i) / n;
    g.fillStyle = col; g.fillRect(x, y, 1.2, 1.2); g.fillStyle = hi; g.fillRect(x - 0.4, y - 0.4, 0.7, 0.7);
  }
}
function line(g, x0, y0, x1, y1, col, w = 1) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
function poly(g, pts) { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); }
// ombra morbida sotto un oggetto (contatto col terreno o col mare)
function contactShadow(g, x, y, rx, ry, a = 0.45) {
  const gr = g.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry));
  gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.save(); g.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry));
  g.fillStyle = gr; g.beginPath(); g.arc(x * Math.max(rx, ry) / rx, y * Math.max(rx, ry) / ry, Math.max(rx, ry), 0, TAU); g.fill();
  g.restore();
}

// =============================== MAMMUT =========================================
// carro superpesante: muso in basso (verso il giocatore), vano motore in alto
const TANK_CAMO = ['#5d6a3c', '#6b4a2e'];
const TANK_BASE = '#b39a60';
export const MAMMUT = { tracksX: 56, tracksW: 22, tracksY: 94 };
export function mammutHull() {
  return sprite('boss:mammut:hull', 170, 214, (g) => {
    const r = rng(311);
    // parafanghi sopra i cingoli (i cingoli si vedono davanti e dietro, disegnati dal gioco)
    for (const sx of [-1, 1]) {
      g.fillStyle = '#8c7a4c'; g.fillRect(sx < 0 ? -68 : 44, -78, 24, 156);
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(sx < 0 ? -68 : 66, -78, 2, 156); // bordo delle bandelle
    }
    // scafo
    const hull = [[-46, -86], [46, -86], [48, 54], [40, 90], [-40, 90], [-48, 54]];
    g.fillStyle = TANK_BASE; poly(g, hull); g.fill();
    atop(g, () => {
      camo(g, r, -70, -90, 140, 184, TANK_CAMO, 26, 6, 16);
      // piastra frontale inclinata (piu' chiara, prende la luce)
      g.fillStyle = 'rgba(255,240,200,0.16)'; poly(g, [[-48, 54], [48, 54], [40, 90], [-40, 90]]); g.fill();
      light(g, -70, -90, 70, 94, 0.2, 0.35);
      grime(g, r, -70, -90, 140, 184, 600, ['#3a3020', '#d8c8a0', '#2a2418'], 0.6, 2);
      // polvere sui bordi bassi
      for (const sx of [-1, 1]) { const gr = g.createLinearGradient(sx * 68, 0, sx * 44, 0); gr.addColorStop(0, 'rgba(190,170,120,0.55)'); gr.addColorStop(1, 'rgba(190,170,120,0)'); g.fillStyle = gr; g.fillRect(sx < 0 ? -68 : 44, -86, 24, 176); }
    });
    g.strokeStyle = 'rgba(20,18,10,0.6)'; g.lineWidth = 1.4; poly(g, hull); g.stroke();
    line(g, -48, 54, 48, 54, 'rgba(0,0,0,0.45)', 1.2); // spigolo della piastra frontale
    line(g, -47, 53, 47, 53, 'rgba(255,240,200,0.3)', 0.8);
    // maglie di cingolo di scorta sulla piastra frontale
    for (let i = 0; i < 7; i++) { const x = -30 + i * 9; g.fillStyle = '#3a3428'; g.fillRect(x, 66, 7, 12); g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x, 66, 7, 1.5); g.fillStyle = '#5a4a32'; g.fillRect(x + 2, 70, 3, 1.5); }
    // fari e ganci di traino
    for (const sx of [-1, 1]) {
      g.fillStyle = '#2a2820'; g.beginPath(); g.arc(sx * 34, 84, 3.4, 0, TAU); g.fill();
      g.fillStyle = '#e8e0b0'; g.beginPath(); g.arc(sx * 34 - 0.6, 83.4, 1.6, 0, TAU); g.fill();
      g.fillStyle = '#2a2418'; g.fillRect(sx * 20 - 3, 88, 6, 5);
    }
    // portelli del pilota e del marconista
    for (const sx of [-1, 1]) {
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.arc(sx * 18 + 1, 40 + 1, 8, 0, TAU); g.fill();
      g.fillStyle = '#9a8656'; g.beginPath(); g.arc(sx * 18, 40, 7.5, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 1; g.stroke();
      g.fillStyle = '#2a2418'; g.fillRect(sx * 18 - 3, 44, 6, 2); // periscopio
      g.fillStyle = 'rgba(255,240,200,0.4)'; g.beginPath(); g.arc(sx * 18 - 2, 38, 2.5, 0, TAU); g.fill();
    }
    // anello della torretta (sotto la torretta: si vede il bordo)
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.arc(0, -6, 38, 0, TAU); g.fill();
    // vano motore: due griglie a feritoie e due ventole
    g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(-42, -84, 84, 38);
    for (const sx of [-1, 1]) {
      g.fillStyle = '#2c2a20'; g.fillRect(sx * 22 - 15, -80, 30, 26);
      for (let k = 0; k < 9; k++) { g.fillStyle = k % 2 ? '#4a4430' : '#1a1810'; g.fillRect(sx * 22 - 14, -79 + k * 2.8, 28, 1.6); }
      g.strokeStyle = 'rgba(255,240,200,0.25)'; g.lineWidth = 0.8; g.strokeRect(sx * 22 - 15, -80, 30, 26);
      g.fillStyle = '#3a3626'; g.beginPath(); g.arc(sx * 22, -44, 9, 0, TAU); g.fill();
      g.strokeStyle = '#1a1810'; g.lineWidth = 0.7;
      for (let a = 0; a < 8; a++) { g.beginPath(); g.moveTo(sx * 22, -44); g.lineTo(sx * 22 + Math.cos(a * 0.785) * 8, -44 + Math.sin(a * 0.785) * 8); g.stroke(); }
      g.beginPath(); g.arc(sx * 22, -44, 9, 0, TAU); g.stroke();
    }
    // tubi di scarico con fuliggine
    for (const sx of [-1, 1]) {
      streak(g, sx * 36, -86, 22, 7, 'rgba(15,12,8,0.55)', 1);
      g.fillStyle = '#4a3020'; g.beginPath(); g.ellipse(sx * 36, -88, 5, 4, 0, 0, TAU); g.fill();
      g.fillStyle = '#120c08'; g.beginPath(); g.ellipse(sx * 36, -88, 2.6, 2, 0, 0, TAU); g.fill();
    }
    // attrezzi sui parafanghi: pala, piccone, cavo di traino, cric
    g.fillStyle = '#6a5034'; g.fillRect(-62, -60, 3, 40); g.fillStyle = '#4a4a44'; g.fillRect(-64, -22, 7, 10);
    g.fillStyle = '#6a5034'; g.fillRect(-55, -20, 2.5, 34); g.fillStyle = '#4a4a44'; g.fillRect(-58, 12, 8, 4);
    g.strokeStyle = '#2a2620'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(58, -70); g.bezierCurveTo(62, -40, 50, -20, 56, 10); g.bezierCurveTo(60, 30, 50, 50, 56, 66); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.15)'; g.lineWidth = 0.8; g.stroke();
    g.fillStyle = '#3a3a34'; g.fillRect(48, 30, 10, 14); g.fillStyle = 'rgba(255,255,255,0.15)'; g.fillRect(48, 30, 10, 2);
    // numero tattico
    g.font = 'bold 11px monospace'; g.textAlign = 'center'; g.fillStyle = 'rgba(240,236,220,0.75)'; g.fillText('001', 0, 28);
    // bulloni lungo i bordi
    rivets(g, -44, -84, -44, 52, 6); rivets(g, 44, -84, 44, 52, 6); rivets(g, -46, 56, 46, 56, 6);
  });
}
// cingoli: maglie che scorrono (il gioco li disegna sotto lo scafo)
export function drawMammutTracks(g, tread) {
  const { tracksX: tx, tracksW: tw, tracksY: ty } = MAMMUT;
  for (const sx of [-1, 1]) {
    const x = sx * tx - tw / 2;
    g.fillStyle = '#1c1b17'; g.fillRect(x, -ty, tw, ty * 2);
    for (let k = 0; k < 40; k++) {
      const y = -ty + ((k * 5 + tread) % (ty * 2));
      g.fillStyle = '#3e3a30'; g.fillRect(x + 1, y, tw - 2, 3);
      g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x + 1, y, tw - 2, 0.8);
      g.fillStyle = '#5a5444'; g.fillRect(x + tw / 2 - 1.5, y + 0.6, 3, 1.6); // dente di guida
    }
    // ruote motrici
    for (const yy of [-ty + 4, ty - 4]) { g.fillStyle = '#2a2822'; g.beginPath(); g.ellipse(sx * tx, yy, tw / 2 - 1, 5, 0, 0, TAU); g.fill(); }
  }
}
// torretta del MAMMUT: cannone verso +y, canna disegnata a parte per il rinculo
export function mammutTurret() {
  return sprite('boss:mammut:tur', 96, 100, (g) => {
    const r = rng(17);
    const body = [[-30, -34], [30, -34], [36, -20], [36, 20], [26, 36], [-26, 36], [-36, 20], [-36, -20]];
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.save(); g.translate(4, 5); poly(g, body); g.fill(); g.restore();
    g.fillStyle = TANK_BASE; poly(g, body); g.fill();
    atop(g, () => {
      camo(g, r, -40, -40, 80, 80, TANK_CAMO, 14, 5, 12);
      // fianchi inclinati: piu' scuri a destra, piu' chiari a sinistra
      const gr = g.createLinearGradient(-36, 0, 36, 0);
      gr.addColorStop(0, 'rgba(255,240,200,0.25)'); gr.addColorStop(0.2, 'rgba(255,240,200,0)'); gr.addColorStop(0.8, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.4)');
      g.fillStyle = gr; g.fillRect(-40, -40, 80, 80);
      grime(g, r, -36, -34, 72, 70, 220, ['#2a2418', '#e0d0a8'], 0.5, 1.6);
    });
    g.strokeStyle = 'rgba(20,18,10,0.65)'; g.lineWidth = 1.2; poly(g, body); g.stroke();
    // tetto (piastra piu' piccola) e mantelletto del cannone
    g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 1; poly(g, [[-24, -28], [24, -28], [28, -16], [28, 16], [20, 28], [-20, 28], [-28, 16], [-28, -16]]); g.stroke();
    g.fillStyle = '#8a7a4e'; g.beginPath(); g.ellipse(0, 36, 14, 7, 0, 0, Math.PI); g.fill();
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(-14, 34, 28, 2);
    // cupola del capocarro con episcopi, portello del servente, ventilatore
    g.fillStyle = 'rgba(0,0,0,0.4)'; g.beginPath(); g.arc(-14, -14, 11, 0, TAU); g.fill();
    g.fillStyle = '#9c8a5a'; g.beginPath(); g.arc(-15, -15, 10, 0, TAU); g.fill();
    for (let a = 0; a < 7; a++) { const an = (a / 7) * TAU; g.fillStyle = '#1a1810'; g.fillRect(-15 + Math.cos(an) * 8 - 1.2, -15 + Math.sin(an) * 8 - 1.2, 2.4, 2.4); }
    g.fillStyle = '#7a6a44'; g.beginPath(); g.arc(-15, -15, 5.5, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,240,210,0.4)'; g.beginPath(); g.arc(-17, -17, 2.6, 0, TAU); g.fill();
    g.fillStyle = '#8c7c50'; g.fillRect(8, -22, 14, 12); g.strokeStyle = 'rgba(0,0,0,0.4)'; g.strokeRect(8, -22, 14, 12);
    g.fillStyle = '#2a2418'; g.beginPath(); g.arc(14, 6, 3.5, 0, TAU); g.fill();
    // cassa porta-attrezzi sul retro
    g.fillStyle = '#7a6a44'; g.fillRect(-22, -40, 44, 7); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(-22, -34, 44, 1.5);
    rivets(g, -30, -32, 30, -32, 5); rivets(g, -34, -18, -34, 18, 5); rivets(g, 34, -18, 34, 18, 5);
  });
}
export function mammutBarrel() {
  return sprite('boss:mammut:barrel', 24, 80, (g) => {
    // canna lunga con freno di bocca (da y -36 a +36; la base va sul mantelletto)
    cylinder(g, -4, -36, 8, 62, '#6e6648', { lit: 0.3, dark: 0.5 });
    cylinder(g, -2.5, 30, 5, 4, '#3a3628');
    cylinder(g, -6.5, 26, 13, 10, '#4a4434', { lit: 0.25, dark: 0.6 });
    g.fillStyle = '#121008'; g.fillRect(-6.5, 30, 13, 1.6);
    g.fillStyle = 'rgba(30,26,18,0.6)'; g.fillRect(-4, 18, 8, 8); // fuliggine della bocca
    // coassiale
    cylinder(g, 9, -36, 3, 16, '#2a2820');
  });
}
// torrette mitragliatrici agli angoli anteriori (cupola con due canne)
export function mgCupola(base = '#9a8858') {
  return sprite(`boss:mg:${base}`, 40, 44, (g) => {
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.arc(2, 3, 11, 0, TAU); g.fill();
    cylinder(g, -3.6, 6, 2.6, 14, '#222'); cylinder(g, 1, 6, 2.6, 14, '#222');
    const gr = g.createRadialGradient(-3, -3, 1, 0, 0, 11);
    gr.addColorStop(0, '#f0e4c0'); gr.addColorStop(0.35, base); gr.addColorStop(1, '#3a3220');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 10, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 1; g.stroke();
    g.fillStyle = '#1a1810'; g.fillRect(-4, 6, 8, 3);
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.arc(0, 0, 5, 0, TAU); g.stroke();
  });
}

// =============================== NAVI: strumenti =================================
// scafo con prua in alto: punta, fianchi dritti, poppa tonda
function shipPath(g, len, beam, bow = 0.32, stern = 0.42) {
  g.beginPath(); g.moveTo(0, -len / 2);
  g.bezierCurveTo(beam * 0.22, -len * 0.45, beam / 2, -len * bow * 0.9, beam / 2, -len * 0.12);
  g.lineTo(beam / 2, len * stern - 8);
  g.bezierCurveTo(beam / 2, len / 2 - 4, beam * 0.3, len / 2, 0, len / 2);
  g.bezierCurveTo(-beam * 0.3, len / 2, -beam / 2, len / 2 - 4, -beam / 2, len * stern - 8);
  g.lineTo(-beam / 2, -len * 0.12);
  g.bezierCurveTo(-beam / 2, -len * bow * 0.9, -beam * 0.22, -len * 0.45, 0, -len / 2);
  g.closePath();
}
// schiuma di prua e lungo le fiancate (disegnata dal gioco sotto la nave, si muove)
export function drawBowWave(g, len, beam, t, speed = 1) {
  g.save();
  const pulse = 0.5 + 0.5 * Math.sin(t * 3);
  g.fillStyle = `rgba(255,255,255,${0.55 + 0.15 * pulse})`;
  g.beginPath(); g.moveTo(0, -len / 2 - 6 - pulse * 2);
  g.quadraticCurveTo(beam * 0.5, -len * 0.4, beam * 0.62 + pulse * 3, -len * 0.18);
  g.quadraticCurveTo(beam * 0.46, -len * 0.32, 0, -len / 2 + 6);
  g.quadraticCurveTo(-beam * 0.46, -len * 0.32, -beam * 0.62 - pulse * 3, -len * 0.18);
  g.quadraticCurveTo(-beam * 0.5, -len * 0.4, 0, -len / 2 - 6 - pulse * 2);
  g.fill();
  // fiancate: schiuma che si stacca all'indietro
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 9; k++) {
      const y = -len * 0.25 + ((k * len * 0.09 + t * 40 * speed) % (len * 0.8));
      const a = 0.35 * (1 - (y + len * 0.25) / (len * 0.8));
      g.fillStyle = `rgba(255,255,255,${Math.max(0, a)})`;
      g.beginPath(); g.ellipse(sx * (beam / 2 + 2 + (y + len * 0.25) * 0.03), y, 3, 9, 0, 0, TAU); g.fill();
    }
  }
  // scia di poppa: due onde divergenti e acqua agitata dalle eliche
  g.fillStyle = 'rgba(220,240,255,0.5)';
  g.beginPath(); g.ellipse(0, len / 2 + 14, beam * 0.28, 22, 0, 0, TAU); g.fill();
  g.restore();
}
function deckPlanks(g, r, x0, y0, w, h, along, base) {
  g.fillStyle = base; g.fillRect(x0, y0, w, h);
  // assi di legno con toni diversi
  const pw = 3.2;
  if (along) {
    for (let x = x0; x < x0 + w; x += pw) {
      let y = y0 - r() * 40;
      while (y < y0 + h) { const l = 26 + r() * 30; g.fillStyle = `rgba(${r() < 0.5 ? '255,235,190' : '40,25,10'},${0.04 + r() * 0.1})`; g.fillRect(x, y, pw, l); y += l; }
      g.fillStyle = 'rgba(30,20,10,0.35)'; g.fillRect(x, y0, 0.5, h);
    }
  } else {
    for (let y = y0; y < y0 + h; y += pw) {
      let x = x0 - r() * 30;
      while (x < x0 + w) { const l = 18 + r() * 24; g.fillStyle = `rgba(${r() < 0.5 ? '255,235,190' : '40,25,10'},${0.04 + r() * 0.1})`; g.fillRect(x, y, l, pw); x += l; }
      g.fillStyle = 'rgba(30,20,10,0.35)'; g.fillRect(x0, y, w, 0.5);
    }
  }
}

// =============================== PORTAEREI LEVIATANO ============================
export function carrierHull(len, beam) {
  return sprite(`boss:carrier:${len}:${beam}`, beam + 40, len + 20, (g) => {
    const r = rng(907);
    // scafo (si vede solo a prua, a poppa e sotto le passerelle)
    g.fillStyle = '#3f464e'; shipPath(g, len, beam * 0.86, 0.3, 0.44); g.fill();
    atop(g, () => { light(g, -beam, -len / 2, beam, len / 2, 0.15, 0.3); grime(g, r, -beam / 2, -len / 2, beam, len, 300, ['#6a4a30', '#20242a'], 0.6, 2); });
    // castello di prua in acciaio con catene delle ancore e verricelli
    g.fillStyle = '#58606a'; poly(g, [[0, -len / 2 + 6], [beam * 0.3, -len * 0.4], [-beam * 0.3, -len * 0.4]]); g.fill();
    for (const sx of [-1, 1]) {
      g.strokeStyle = '#1e2226'; g.lineWidth = 2; g.setLineDash([2, 1.2]);
      g.beginPath(); g.moveTo(sx * 4, -len * 0.405); g.lineTo(sx * 10, -len * 0.44); g.stroke(); g.setLineDash([]);
      g.fillStyle = '#2a2e33'; g.beginPath(); g.arc(sx * 4, -len * 0.4, 3, 0, TAU); g.fill();
      streak(g, sx * 11, -len * 0.44, 18, 2, 'rgba(120,60,30,0.5)', 1); // ruggine delle cubie
    }
    // ponte di volo (piu' largo dello scafo), con le passerelle laterali
    const dw = beam; const top = -len * 0.39; const bot = len * 0.47;
    g.fillStyle = '#2e3338'; g.fillRect(-dw / 2 - 3, top + 6, dw + 6, bot - top - 12); // passerelle
    g.save(); poly(g, [[-dw / 2 + 4, top], [dw / 2 - 4, top], [dw / 2, top + 10], [dw / 2, bot - 6], [dw / 2 - 8, bot], [-dw / 2 + 8, bot], [-dw / 2, bot - 6], [-dw / 2, top + 10]]); g.clip();
    deckPlanks(g, r, -dw / 2, top, dw, bot - top, false, '#6a5e4a');
    // segni di gomme e olio nella zona di appontaggio
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(20,16,12,${0.06 + r() * 0.08})`; g.fillRect(-14 + r() * 28, len * 0.1 + r() * len * 0.3, 1.5 + r() * 2, 20 + r() * 40); }
    light(g, -dw, top, dw, bot, 0.12, 0.25);
    g.restore();
    g.strokeStyle = '#d8d0b8'; g.lineWidth = 1.2; g.strokeRect(-dw / 2 + 3, top + 3, dw - 6, bot - top - 6);
    // linea di mezzeria e marcature
    g.strokeStyle = 'rgba(245,240,220,0.85)'; g.lineWidth = 1.6; g.setLineDash([12, 9]);
    g.beginPath(); g.moveTo(0, top + 10); g.lineTo(0, bot - 10); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#f0e8d0'; g.fillRect(-dw / 2 + 8, bot - 12, dw - 16, 2.5);
    g.fillStyle = '#e8c030'; g.fillRect(-dw / 2 + 8, top + 8, dw - 16, 2);
    // binari delle catapulte a prua
    for (const sx of [-12, 12]) { g.fillStyle = '#3a342a'; g.fillRect(sx - 1, top + 12, 2, 70); g.fillStyle = 'rgba(255,255,255,0.2)'; g.fillRect(sx - 1.6, top + 12, 0.6, 70); }
    // cavi d'arresto a poppa
    for (let k = 0; k < 5; k++) { const y = len * 0.2 + k * 7; line(g, -dw / 2 + 6, y, dw / 2 - 6, y, 'rgba(30,30,30,0.7)', 0.8); g.fillStyle = '#c8c8c8'; g.fillRect(-dw / 2 + 5, y - 1, 2, 2); g.fillRect(dw / 2 - 7, y - 1, 2, 2); }
    // ascensori (tre) con il bordo d'acciaio
    for (const [x, y, w, h] of [[-dw * 0.24, -len * 0.21, dw * 0.48, dw * 0.44], [-dw * 0.24, len * 0.08, dw * 0.48, dw * 0.44]]) {
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x, y, w, h);
      g.strokeStyle = '#2a2620'; g.lineWidth = 1.4; g.strokeRect(x, y, w, h);
      g.strokeStyle = 'rgba(255,240,210,0.25)'; g.lineWidth = 0.6; g.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    }
    // numero sul ponte
    g.save(); g.translate(0, -len * 0.02); g.font = 'bold 22px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(245,240,225,0.85)'; g.fillText('13', 0, 0); g.restore();
    // aerei parcheggiati a poppa con le ali ripiegate e uno pronto al decollo a prua
    const park = (x, y, rot, folded) => {
      g.save(); g.translate(x, y); g.rotate(rot);
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(-6 + 2, -12 + 2, 12, 24);
      const span = folded ? 7 : 15;
      g.fillStyle = '#5a6a5c'; g.fillRect(-span, -2, span * 2, 5);
      if (folded) { g.fillStyle = '#4a584c'; g.fillRect(-7, -1, 3, 12); g.fillRect(4, -1, 3, 12); }
      g.fillStyle = '#6e7e70'; g.beginPath(); g.ellipse(0, 0, 3, 11, 0, 0, TAU); g.fill();
      g.fillStyle = '#3a443c'; g.fillRect(-5, 9, 10, 3);
      g.fillStyle = '#a8d8ef'; g.beginPath(); g.ellipse(0, -2, 1.6, 2.8, 0, 0, TAU); g.fill();
      g.fillStyle = '#f2c230'; g.beginPath(); g.arc(0, -11, 2, 0, TAU); g.fill();
      g.restore();
    };
    for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) park(-30 + j * 17, len * 0.3 + k * 22, 0, true);
    park(-12, top + 34, 0, false); park(12, top + 60, 0, false);
    // vasche dei cannoncini lungo il bordo (fisse)
    for (const [sx, y] of [[-1, -len * 0.3], [1, -len * 0.26], [-1, len * 0.15], [1, len * 0.4], [-1, len * 0.42]]) {
      g.fillStyle = '#4c535b'; g.beginPath(); g.arc(sx * (dw / 2 + 3), y, 5, 0, TAU); g.fill();
      g.fillStyle = '#1c2024'; g.fillRect(sx * (dw / 2 + 3) - 1, y - 6, 2, 6);
    }
  });
}
// vasca su sbalzo per i cannoni antiaerei (fissa, sotto la torretta)
export function sponson() {
  return sprite('boss:sponson', 40, 40, (g) => {
    g.fillStyle = 'rgba(0,0,0,0.4)'; g.beginPath(); g.arc(2, 3, 14, 0, TAU); g.fill();
    g.fillStyle = '#4c535b'; g.beginPath(); g.arc(0, 0, 14, 0, TAU); g.fill();
    g.fillStyle = '#353b42'; g.beginPath(); g.arc(0, 0, 11, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 1; g.beginPath(); g.arc(0, 0, 13, Math.PI, Math.PI * 1.6); g.stroke();
  });
}
// isola della portaerei: plancia, fumaiolo inclinato, albero radar
export function carrierIsland(len) {
  return sprite(`boss:island:${len}`, 50, len + 30, (g) => {
    const r = rng(41);
    g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(-5, -len / 2 + 5, 17, len - 2);
    // basamento lungo e stretto
    const base = [[-9, -len / 2], [7, -len / 2 + 4], [10, len / 2 - 6], [-9, len / 2]];
    g.fillStyle = '#626a73'; poly(g, base); g.fill();
    atop(g, () => { light(g, -10, -len / 2, 10, len / 2, 0.3, 0.35); grime(g, r, -10, -len / 2, 20, len, 80, ['#2a2e33', '#8a5a3a'], 0.5, 1.4); });
    g.strokeStyle = '#2a2e33'; g.lineWidth = 1; poly(g, base); g.stroke();
    // plancia a gradoni con finestre
    g.fillStyle = '#7a838c'; g.fillRect(-8, -len * 0.38, 15, len * 0.26);
    g.fillStyle = '#8e979f'; g.fillRect(-6, -len * 0.34, 11, len * 0.14);
    g.fillStyle = '#10161c'; for (let k = 0; k < 5; k++) g.fillRect(-7, -len * 0.37 + k * 3.4, 1.4, 2);
    // direttore del tiro
    g.fillStyle = '#4a5058'; g.beginPath(); g.arc(-1, -len * 0.42, 5, 0, TAU); g.fill();
    g.fillStyle = '#2a2e33'; g.fillRect(-8, -len * 0.42 - 1, 14, 2);
    // fumaiolo grande, inclinato verso l'esterno, col cappello nero
    g.save(); g.translate(1, len * 0.06); g.rotate(0.12);
    g.fillStyle = '#6c747c'; g.beginPath(); g.ellipse(0, 0, 9, 15, 0, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.2)'; g.beginPath(); g.ellipse(-3, -2, 4, 11, 0, 0, TAU); g.fill();
    g.fillStyle = '#16181a'; g.beginPath(); g.ellipse(1, 2, 6.5, 11, 0, 0, TAU); g.fill();
    g.strokeStyle = '#3a3e44'; g.lineWidth = 0.7; for (let k = -8; k <= 10; k += 3) line(g, -5, k, 7, k, '#3a3e44', 0.7);
    g.restore();
    // albero col radar a graticcio
    line(g, -1, len * 0.24, -1, len * 0.4, '#2a2e33', 1.4);
    g.fillStyle = '#9aa2aa'; g.fillRect(-12, len * 0.27, 22, 4);
    g.strokeStyle = '#3a3e44'; g.lineWidth = 0.5; for (let x = -11; x < 10; x += 2) line(g, x, len * 0.27, x, len * 0.27 + 4, '#3a3e44', 0.5);
    // gru e scialuppa
    g.fillStyle = '#c8c8c0'; g.beginPath(); g.ellipse(-4, len * 0.42, 2.5, 6, 0, 0, TAU); g.fill();
  });
}
// torre binata da 127 (portaerei e corazzata): muso verso +y
export function dpTurret(size = 1) {
  return sprite(`boss:dp:${size}`, 48 * size, 54 * size, (g) => {
    g.scale(size, size);
    for (const sx of [-3, 3]) cylinder(g, sx - 1.3, 4, 2.6, 18, '#30353b', { lit: 0.25, dark: 0.5 });
    g.fillStyle = 'rgba(0,0,0,0.4)'; poly(g, [[-8, -7], [8, -7], [10, 2], [7, 9], [-7, 9], [-10, 2]]); g.save(); g.translate(1.5, 2); g.fill(); g.restore();
    g.fillStyle = '#7a838c'; poly(g, [[-8, -8], [8, -8], [10, 1], [7, 8], [-7, 8], [-10, 1]]); g.fill();
    atop(g, () => light(g, -10, -8, 10, 8, 0.35, 0.4));
    g.strokeStyle = 'rgba(20,24,30,0.7)'; g.lineWidth = 0.8; poly(g, [[-8, -8], [8, -8], [10, 1], [7, 8], [-7, 8], [-10, 1]]); g.stroke();
    g.fillStyle = '#4a5058'; g.fillRect(-3, -5, 6, 4);
    g.fillStyle = '#20262c'; g.fillRect(-9, -2, 2, 3); g.fillRect(7, -2, 2, 3);
  });
}

// =============================== CORAZZATA TITANO ===============================
export function battleshipHull(len, beam) {
  return sprite(`boss:bship:${len}:${beam}`, beam + 30, len + 20, (g) => {
    const r = rng(1906);
    // scafo
    g.fillStyle = '#4c545d'; shipPath(g, len, beam, 0.34, 0.42); g.fill();
    // ponte di coperta in tek con le tavole per il lungo
    g.save(); shipPath(g, len - 10, beam - 8, 0.34, 0.42); g.clip();
    deckPlanks(g, r, -beam / 2, -len / 2, beam, len, true, '#a68c66');
    light(g, -beam, -len / 2, beam, len / 2, 0.18, 0.3);
    grime(g, r, -beam / 2, -len / 2, beam, len, 500, ['#4a3a28', '#d8c8a8'], 0.5, 1.8);
    g.restore();
    atop(g, () => grime(g, r, -beam / 2, -len / 2, beam, len, 120, ['#6a3a20'], 0.6, 2.5));
    g.strokeStyle = '#2a3036'; g.lineWidth = 1.6; shipPath(g, len, beam, 0.34, 0.42); g.stroke();
    g.strokeStyle = 'rgba(220,225,230,0.35)'; g.lineWidth = 0.8; shipPath(g, len - 6, beam - 5, 0.34, 0.42); g.stroke();
    // prua: catene, verricelli, frangiflutti a V davanti alla torre A
    for (const sx of [-1, 1]) {
      g.strokeStyle = '#22262a'; g.lineWidth = 2.2; g.setLineDash([2, 1.2]);
      g.beginPath(); g.moveTo(sx * 6, -len * 0.4); g.lineTo(sx * 12, -len * 0.455); g.stroke(); g.setLineDash([]);
      g.fillStyle = '#5a626b'; g.beginPath(); g.arc(sx * 6, -len * 0.395, 3.6, 0, TAU); g.fill();
      g.fillStyle = 'rgba(0,0,0,0.4)'; g.beginPath(); g.arc(sx * 6, -len * 0.395, 1.6, 0, TAU); g.fill();
      streak(g, sx * (beam * 0.2), -len * 0.44, 22, 2.2, 'rgba(130,60,25,0.55)', 1);
    }
    g.strokeStyle = '#6a737c'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(-beam * 0.34, -len * 0.33); g.lineTo(0, -len * 0.385); g.lineTo(beam * 0.34, -len * 0.33); g.stroke();
    line(g, 0, -len / 2 + 4, 0, -len / 2 + 14, '#d8d8d0', 1); // asta di bandiera
    // basamenti in acciaio delle torri principali e secondarie
    for (const y of [-150, -98, 140]) { g.fillStyle = '#5c646d'; g.beginPath(); g.arc(0, y, 27, 0, TAU); g.fill(); g.strokeStyle = '#30363c'; g.lineWidth = 1; g.stroke(); }
    for (const [x, y] of [[-40, -40], [40, -40], [-40, 70], [40, 70]]) { g.fillStyle = '#5c646d'; g.beginPath(); g.arc(x, y, 14, 0, TAU); g.fill(); }
    // sovrastruttura a gradoni
    const deck = (x, y, w, h, col, rr = 3) => {
      g.fillStyle = 'rgba(0,0,0,0.4)'; g.beginPath(); g.roundRect(x + 3, y + 4, w, h, rr); g.fill();
      g.fillStyle = col; g.beginPath(); g.roundRect(x, y, w, h, rr); g.fill();
      g.strokeStyle = 'rgba(20,24,30,0.6)'; g.lineWidth = 0.8; g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(x + 1, y + 1, w - 2, 1.5); g.fillRect(x + 1, y + 1, 1.5, h - 2);
    };
    deck(-30, -72, 60, 168, '#6a737c', 6);
    deck(-22, -66, 44, 58, '#78818a', 5); // torre di comando
    deck(-14, -62, 28, 30, '#868f98', 6); // plancia
    g.fillStyle = '#10161c'; for (let k = 0; k < 8; k++) g.fillRect(-12 + k * 3.2, -60, 2, 1.6); // finestre
    // telemetri e direttori del tiro
    g.fillStyle = '#4a5058'; g.fillRect(-20, -48, 40, 3.4); g.beginPath(); g.arc(0, -46, 7, 0, TAU); g.fill();
    g.fillStyle = '#9aa2aa'; g.beginPath(); g.arc(-1, -47, 3, 0, TAU); g.fill();
    deck(-12, -24, 24, 14, '#7e878f', 4); g.fillStyle = '#3a4048'; g.fillRect(-15, -18, 30, 2.6); // direttore secondario
    // due fumaioli col cappello e la griglia
    for (const [y, s] of [[12, 1], [46, 0.9]]) {
      g.fillStyle = 'rgba(0,0,0,0.45)'; g.beginPath(); g.ellipse(3, y + 4, 12 * s, 16 * s, 0, 0, TAU); g.fill();
      g.fillStyle = '#7a838c'; g.beginPath(); g.ellipse(0, y, 12 * s, 16 * s, 0, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.22)'; g.beginPath(); g.ellipse(-4 * s, y - 2, 5 * s, 11 * s, 0, 0, TAU); g.fill();
      g.fillStyle = '#121416'; g.beginPath(); g.ellipse(0, y, 8.5 * s, 12 * s, 0, 0, TAU); g.fill();
      g.strokeStyle = '#3a3e44'; g.lineWidth = 0.7; for (let k = -10; k <= 10; k += 3) line(g, -7 * s, y + k * s, 7 * s, y + k * s, '#3a3e44', 0.7);
    }
    // albero maestro, scialuppe e mitragliere sul ponte lance
    line(g, 0, 66, 0, 84, '#2a2e33', 1.6); g.fillStyle = '#9aa2aa'; g.fillRect(-14, 72, 28, 2.4);
    for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) {
      g.fillStyle = '#d8d8cc'; g.beginPath(); g.ellipse(sx * 23, 4 + k * 22, 3.2, 8.5, 0, 0, TAU); g.fill();
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.ellipse(sx * 23 + 0.6, 4 + k * 22 + 0.5, 2, 6.5, 0, 0, TAU); g.fill();
    }
    for (const [x, y] of [[-34, -6], [34, -6], [-34, 30], [34, 30], [-26, 100], [26, 100], [-20, -96], [20, -96]]) {
      g.fillStyle = '#58606a'; g.beginPath(); g.arc(x, y, 4.5, 0, TAU); g.fill();
      g.fillStyle = '#1c2024'; g.fillRect(x - 2, y - 7, 1.2, 6); g.fillRect(x + 0.8, y - 7, 1.2, 6);
    }
    // poppa: catapulta con l'idrovolante e la gru
    g.save(); g.translate(0, len * 0.43); g.rotate(-0.5);
    g.fillStyle = '#3a4048'; g.fillRect(-2.5, -24, 5, 48);
    g.fillStyle = '#8a9282'; g.fillRect(-13, -4, 26, 4); g.beginPath(); g.ellipse(0, -2, 2.6, 9, 0, 0, TAU); g.fill();
    g.fillStyle = '#5a6050'; g.fillRect(-5, 5, 3, 7); g.fillRect(2, 5, 3, 7);
    g.restore();
    line(g, -12, len * 0.47, -4, len * 0.4, '#2a2e33', 1.6);
    // bandiera di poppa (striscia rossa) e linea di galleggiamento a poppa
    g.fillStyle = '#b03030'; g.fillRect(-1, len / 2 - 6, 2, 5);
  });
}
// torre trinata da 406: muso verso +y, canne lunghe con cuffie
export function bigTurret() {
  return sprite('boss:bigtur', 76, 110, (g) => {
    // canne
    for (const sx of [-9, 0, 9]) {
      cylinder(g, sx - 2.2, 12, 4.4, 38, '#3a4048', { lit: 0.35, dark: 0.55 });
      g.fillStyle = '#2a2e34'; g.fillRect(sx - 2.6, 48, 5.2, 2.6);
      g.fillStyle = '#d8d0b8'; g.fillRect(sx - 3, 10, 6, 6); // cuffie anti-vampa in tela
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(sx - 3, 14, 6, 2);
    }
    const body = [[-20, -24], [20, -24], [26, -14], [26, 10], [18, 18], [-18, 18], [-26, 10], [-26, -14]];
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.save(); g.translate(3, 4); poly(g, body); g.fill(); g.restore();
    g.fillStyle = '#727b84'; poly(g, body); g.fill();
    atop(g, () => {
      const gr = g.createLinearGradient(-26, -24, 26, 18);
      gr.addColorStop(0, 'rgba(255,255,250,0.35)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,10,0.4)');
      g.fillStyle = gr; g.fillRect(-30, -30, 60, 52);
      grime(g, rng(77), -26, -24, 52, 42, 120, ['#2a2e33', '#a06040'], 0.5, 1.6);
    });
    g.strokeStyle = 'rgba(20,24,30,0.8)'; g.lineWidth = 1; poly(g, body); g.stroke();
    // piastra frontale inclinata e cielo della torre
    g.fillStyle = 'rgba(255,255,255,0.16)'; poly(g, [[-18, 18], [18, 18], [22, 12], [-22, 12]]); g.fill();
    line(g, -22, 12, 22, 12, 'rgba(0,0,0,0.4)', 0.8);
    // telemetro sporgente sul retro
    g.fillStyle = '#4a5058'; g.fillRect(-34, -16, 68, 5);
    g.fillStyle = '#2a2e34'; g.fillRect(-36, -17, 4, 7); g.fillRect(32, -17, 4, 7);
    g.fillStyle = 'rgba(255,255,255,0.2)'; g.fillRect(-34, -16, 68, 1.2);
    // portelli, periscopi, mitragliera sul tetto
    g.fillStyle = '#5c646d'; g.beginPath(); g.arc(-10, -4, 4.5, 0, TAU); g.fill(); g.beginPath(); g.arc(10, -4, 4.5, 0, TAU); g.fill();
    g.fillStyle = '#1c2024'; g.fillRect(-12, 4, 3, 2); g.fillRect(9, 4, 3, 2);
    g.fillStyle = '#3a4048'; g.beginPath(); g.arc(0, -16, 4, 0, TAU); g.fill(); g.fillStyle = '#1c2024'; g.fillRect(-0.6, -14, 1.2, 8);
    rivets(g, -18, -22, 18, -22, 4);
  });
}

// =============================== COLOSSO ========================================
// fortezza volante a sei motori: muso in basso (+y), apertura alare 350
export const COLOSSO_ENGINES = [-150, -106, -62, 62, 106, 150];
const wingLE = (x) => 26 - Math.abs(x) * 0.07; // bordo d'attacco (davanti, verso +y)
const wingTE = (x) => -26 + Math.abs(x) * 0.14; // bordo d'uscita
export const colossoEngineY = (x) => wingLE(x) + 6;
export function colossoBody() {
  return sprite('boss:colosso', 380, 200, (g) => {
    const r = rng(1943);
    const span = 178;
    // stabilizzatori di coda e derive gemelle
    const tail = [[-66, -78], [66, -78], [64, -70], [12, -64], [-12, -64], [-64, -70]];
    g.fillStyle = '#4a5034'; poly(g, tail); g.fill();
    atop(g, () => light(g, -70, -80, 70, -60, 0.25, 0.3));
    g.strokeStyle = 'rgba(20,22,14,0.7)'; g.lineWidth = 1; poly(g, tail); g.stroke();
    line(g, -60, -74, 60, -74, 'rgba(0,0,0,0.3)', 0.6); // timoni di profondita'
    for (const sx of [-1, 1]) { cylinder(g, sx * 64 - 2.5, -88, 5, 26, '#3e4430'); g.fillStyle = '#f2c230'; g.fillRect(sx * 64 - 2.5, -88, 5, 4); }
    // ala: pianta rastremata
    const wing = [[-span, wingTE(span)], [0, wingTE(0) - 4], [span, wingTE(span)], [span + 2, wingLE(span) - 2], [0, wingLE(0) + 2], [-span - 2, wingLE(span) - 2]];
    g.fillStyle = '#556040'; poly(g, wing); g.fill();
    atop(g, () => {
      camo(g, r, -span, -30, span * 2, 60, ['#6a6a48', '#3f4a2e'], 30, 6, 16);
      const gr = g.createLinearGradient(0, wingTE(0), 0, wingLE(0));
      gr.addColorStop(0, 'rgba(0,0,0,0.3)'); gr.addColorStop(0.6, 'rgba(255,255,230,0.1)'); gr.addColorStop(0.9, 'rgba(255,255,230,0.22)'); gr.addColorStop(1, 'rgba(0,0,0,0.15)');
      g.fillStyle = gr; g.fillRect(-span - 4, -30, span * 2 + 8, 60);
      light(g, -span, -30, span, 30, 0.12, 0.25);
      grime(g, r, -span, -30, span * 2, 60, 700, ['#2a2a1c', '#c8c4a0', '#1a1a12'], 0.5, 1.8);
    });
    g.strokeStyle = 'rgba(20,22,14,0.75)'; g.lineWidth = 1.2; poly(g, wing); g.stroke();
    // alettoni, flap, linee dei pannelli e longheroni
    for (const sx of [-1, 1]) {
      for (const x of [20, 46, 84, 128, 166]) line(g, sx * x, wingTE(x) + 0.5, sx * x, wingLE(x) - 1, 'rgba(0,0,0,0.18)', 0.6);
      g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 0.8;
      g.beginPath(); g.moveTo(sx * 24, wingTE(24) + 7); g.lineTo(sx * 120, wingTE(120) + 6); g.stroke(); // flap
      g.beginPath(); g.moveTo(sx * 124, wingTE(124) + 6); g.lineTo(sx * 172, wingTE(172) + 5); g.stroke(); // alettone
      g.beginPath(); g.moveTo(sx * 18, 2); g.lineTo(sx * 174, wingTE(174) + 12); g.stroke(); // longherone
      g.fillStyle = '#f2c230'; poly(g, [[sx * span, wingTE(span)], [sx * (span - 14), wingTE(span - 14)], [sx * (span - 14), wingLE(span - 14)], [sx * (span + 2), wingLE(span) - 2]]); g.fill(); // estremita' gialle
      // tappi dei serbatoi e passerella
      for (const x of [40, 90, 136]) { g.fillStyle = 'rgba(0,0,0,0.4)'; g.beginPath(); g.arc(sx * x, -6, 1.4, 0, TAU); g.fill(); }
    }
    // gondole dei motori con fuliggine degli scarichi sull'ala
    for (const ex of COLOSSO_ENGINES) {
      const ey = colossoEngineY(ex);
      streak(g, ex + (ex < 0 ? -4 : 4), ey - 4, -30, 4.5, 'rgba(15,14,10,0.6)', 1);
      g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(ex + 2, ey - 4, 8, 20, 0, 0, TAU); g.fill();
      g.save(); g.beginPath(); g.ellipse(ex, ey - 6, 7, 20, 0, 0, TAU); g.clip();
      cylinder(g, ex - 7, ey - 26, 14, 40, '#4e5638', { lit: 0.4, dark: 0.5 });
      g.restore();
      g.fillStyle = '#2a2c22'; g.beginPath(); g.ellipse(ex, ey + 12, 7, 4, 0, 0, TAU); g.fill(); // anello della capottatura
      g.fillStyle = '#16160f'; g.fillRect(ex - 6, ey + 2, 2, 5); g.fillRect(ex + 4, ey + 2, 2, 5); // scarichi
      g.fillStyle = '#f2c230'; g.beginPath(); g.arc(ex, ey + 15, 3.2, 0, TAU); g.fill(); // ogiva
    }
    // fusoliera
    g.save();
    g.beginPath(); g.moveTo(0, 80); g.bezierCurveTo(19, 76, 19, 46, 18, 10); g.lineTo(14, -70); g.quadraticCurveTo(8, -92, 0, -92); g.quadraticCurveTo(-8, -92, -14, -70); g.lineTo(-18, 10); g.bezierCurveTo(-19, 46, -19, 76, 0, 80); g.closePath();
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.save(); g.translate(3, 3); g.fill(); g.restore();
    g.clip();
    cylinder(g, -19, -92, 38, 174, '#5a6444', { lit: 0.38, dark: 0.55 });
    atop(g, () => { camo(g, r, -19, -92, 38, 174, ['#6a6a48', '#3f4a2e'], 10, 5, 10); grime(g, r, -19, -92, 38, 174, 260, ['#2a2a1c', '#d0ccb0'], 0.5, 1.4); });
    for (let y = -80; y < 70; y += 12) line(g, -19, y, 19, y, 'rgba(0,0,0,0.22)', 0.6);
    rivets(g, -12, -84, -12, 60, 5); rivets(g, 12, -84, 12, 60, 5);
    g.fillStyle = '#f2c230'; g.fillRect(-19, -40, 38, 6); // fascia gialla di riconoscimento
    g.fillStyle = '#2a2c22'; g.beginPath(); g.ellipse(0, 50, 9, 8, 0, Math.PI, TAU); g.fill(); // pannello antiriflesso davanti ai vetri
    g.restore();
    // muso vetrato con montanti e posto di pilotaggio
    const ng = g.createRadialGradient(-4, 66, 1, 0, 70, 14);
    ng.addColorStop(0, '#f0fbff'); ng.addColorStop(0.35, '#9ed0e6'); ng.addColorStop(1, '#2e4a5a');
    g.fillStyle = ng; g.beginPath(); g.ellipse(0, 70, 11, 10, 0, 0, Math.PI * 1.02); g.lineTo(-11, 66); g.fill();
    g.strokeStyle = 'rgba(30,34,24,0.85)'; g.lineWidth = 0.8;
    for (const a of [0.3, 0.9, 1.5, 2.1, 2.7]) line(g, 0, 68, Math.cos(a) * 11, 70 + Math.sin(a) * 10, 'rgba(30,34,24,0.85)', 0.8);
    g.beginPath(); g.ellipse(0, 70, 6, 5, 0, 0, Math.PI); g.stroke();
    const cg = g.createLinearGradient(-8, 0, 8, 0); cg.addColorStop(0, '#2e4a5a'); cg.addColorStop(0.35, '#cfeefa'); cg.addColorStop(1, '#2e4a5a');
    g.fillStyle = cg; g.beginPath(); g.moveTo(-12, 42); g.quadraticCurveTo(0, 50, 12, 42); g.lineTo(10, 32); g.quadraticCurveTo(0, 36, -10, 32); g.closePath(); g.fill();
    for (const x of [-6, 0, 6]) line(g, x, 34, x * 1.1, 46, 'rgba(30,34,24,0.8)', 0.8);
    // antenne
    line(g, 0, 24, 0, -40, 'rgba(20,20,20,0.5)', 0.5);
    line(g, 0, -40, -60, -72, 'rgba(20,20,20,0.35)', 0.4); line(g, 0, -40, 60, -72, 'rgba(20,20,20,0.35)', 0.4);
  });
}
// elica che gira: disco sfocato + due riflessi delle pale
export function drawPropeller(g, x, y, t, rad = 13, stopped = false, seed = 0) {
  if (stopped) {
    g.fillStyle = '#1a1a14';
    for (let k = 0; k < 3; k++) { const a = seed + (k * TAU) / 3; g.save(); g.translate(x, y); g.rotate(a); g.fillRect(-1.4, 0, 2.8, rad); g.restore(); }
    return;
  }
  g.save(); g.translate(x, y); g.scale(1, 0.3);
  g.fillStyle = 'rgba(30,30,26,0.22)'; g.beginPath(); g.arc(0, 0, rad, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(245,240,220,0.35)'; g.lineWidth = 2;
  const a = t * 40 + seed;
  for (const k of [0, Math.PI]) { g.beginPath(); g.moveTo(Math.cos(a + k) * 3, Math.sin(a + k) * 3); g.lineTo(Math.cos(a + k) * rad, Math.sin(a + k) * rad); g.stroke(); }
  g.strokeStyle = 'rgba(242,194,48,0.55)'; g.lineWidth = 1.2; g.beginPath(); g.arc(0, 0, rad - 0.6, 0, TAU); g.stroke(); // punte gialle
  g.restore();
}
// torretta difensiva a cupola trasparente con due mitragliatrici pesanti
export function bubbleTurret() {
  return sprite('boss:bubble', 36, 40, (g) => {
    cylinder(g, -4, 4, 2.2, 15, '#1a1a1a'); cylinder(g, 1.8, 4, 2.2, 15, '#1a1a1a');
    g.fillStyle = '#3e4430'; g.beginPath(); g.arc(0, 0, 9, 0, TAU); g.fill();
    const gr = g.createRadialGradient(-3, -3, 0.5, 0, 0, 8);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.3, '#b8e4f4'); gr.addColorStop(1, '#2a4a5a');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 7, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(20,24,16,0.8)'; g.lineWidth = 0.7; line(g, -7, 0, 7, 0, 'rgba(20,24,16,0.7)', 0.7); line(g, 0, -7, 0, 7, 'rgba(20,24,16,0.7)', 0.7);
    g.beginPath(); g.arc(0, 0, 9, 0, TAU); g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 1; g.stroke();
  });
}

// =============================== ALA NERA =======================================
// tuttala a reazione: muso in basso (+y), quattro reattori annegati nell'ala
export const ALANERA_JETS = [[-128, 6], [-62, 26], [62, 26], [128, 6]];
const alaLE = (x) => 62 - Math.pow(Math.abs(x) / 205, 0.62) * 72; // bordo d'attacco curvo
const alaTE = (x) => {
  const a = Math.abs(x);
  // bordo d'uscita a dente di sega
  const saw = [[0, -46], [40, -28], [80, -40], [120, -24], [160, -32], [206, -14]];
  for (let i = 1; i < saw.length; i++) if (a <= saw[i][0]) { const [x0, y0] = saw[i - 1]; const [x1, y1] = saw[i]; return y0 + ((a - x0) / (x1 - x0)) * (y1 - y0); }
  return -14;
};
export const alaneraExhaustY = (x) => alaTE(x) + 3;
export function alaneraBody() {
  return sprite('boss:alanera', 440, 140, (g) => {
    const r = rng(1945);
    g.beginPath(); g.moveTo(0, alaLE(0));
    for (let x = 0; x <= 206; x += 4) g.lineTo(x, alaLE(x));
    g.lineTo(207, -10);
    for (const [x, y] of [[206, -14], [160, -32], [120, -24], [80, -40], [40, -28], [0, -46], [-40, -28], [-80, -40], [-120, -24], [-160, -32], [-206, -14]]) g.lineTo(x, y);
    g.lineTo(-207, -10);
    for (let x = -206; x <= 0; x += 4) g.lineTo(x, alaLE(x));
    g.closePath();
    g.fillStyle = '#1e222a'; g.fill();
    g.save(); g.clip();
    // volume: dorso bombato al centro, bordi piu' sottili e scuri
    const gr = g.createRadialGradient(-30, 0, 10, 0, 4, 220);
    gr.addColorStop(0, '#6a7384'); gr.addColorStop(0.3, '#3a414e'); gr.addColorStop(0.75, '#1c2028'); gr.addColorStop(1, '#0c0e12');
    g.fillStyle = gr; g.fillRect(-210, -50, 420, 120);
    // riflesso lucido lungo l'ala (vernice lucida)
    const sh = g.createLinearGradient(0, -40, 0, 60);
    sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.45, 'rgba(170,190,220,0.12)'); sh.addColorStop(0.55, 'rgba(200,215,240,0.22)'); sh.addColorStop(0.65, 'rgba(170,190,220,0.06)'); sh.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sh; g.fillRect(-210, -50, 420, 120);
    // pannelli: linee di giunzione appena piu' chiare
    for (const sx of [-1, 1]) {
      for (const x of [24, 52, 92, 140, 180]) line(g, sx * x, alaTE(x), sx * x, alaLE(x), 'rgba(140,160,190,0.14)', 0.6);
      g.strokeStyle = 'rgba(140,160,190,0.14)'; g.lineWidth = 0.6;
      g.beginPath(); for (let x = 10; x <= 200; x += 6) g.lineTo(sx * x, (alaLE(x) + alaTE(x)) / 2); g.stroke();
      // superfici mobili (elevoni) sul bordo d'uscita
      g.beginPath(); for (let x = 30; x <= 200; x += 5) g.lineTo(sx * x, alaTE(x) + 7); g.strokeStyle = 'rgba(0,0,0,0.5)'; g.stroke();
    }
    const hump = g.createLinearGradient(-34, 0, 34, 0);
    hump.addColorStop(0, 'rgba(0,0,0,0.35)'); hump.addColorStop(0.35, 'rgba(210,220,240,0.22)'); hump.addColorStop(0.5, 'rgba(255,255,255,0.05)'); hump.addColorStop(1, 'rgba(0,0,0,0.4)');
    g.fillStyle = hump; g.beginPath(); g.ellipse(0, 6, 34, 54, 0, 0, TAU); g.fill();
    grime(g, r, -210, -50, 420, 120, 500, ['#7a8090', '#000000'], 0.5, 1.6);
    // macchie di calore dietro i reattori (metallo brunito blu e bronzo)
    for (const [jx] of ALANERA_JETS) {
      const ty = alaneraExhaustY(jx);
      const hg = g.createRadialGradient(jx, ty, 1, jx, ty, 26);
      hg.addColorStop(0, 'rgba(160,110,60,0.6)'); hg.addColorStop(0.4, 'rgba(70,80,140,0.45)'); hg.addColorStop(1, 'rgba(40,40,60,0)');
      g.fillStyle = hg; g.beginPath(); g.ellipse(jx, ty + 8, 14, 26, 0, 0, TAU); g.fill();
    }
    g.restore();
    // bordo d'attacco rosso e contorno
    g.strokeStyle = '#b0202c'; g.lineWidth = 2;
    g.beginPath(); for (let x = -204; x <= 204; x += 4) g.lineTo(x, alaLE(x) - 1); g.stroke();
    g.strokeStyle = 'rgba(0,0,0,0.8)'; g.lineWidth = 1;
    // prese d'aria dei reattori sul bordo d'attacco e ugelli sul bordo d'uscita
    for (const [jx] of ALANERA_JETS) {
      const ly = alaLE(jx);
      g.fillStyle = '#05060a'; g.beginPath(); g.ellipse(jx, ly - 4, 9, 4, 0, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(180,190,210,0.5)'; g.lineWidth = 1; g.beginPath(); g.ellipse(jx, ly - 4, 9, 4, 0, Math.PI, TAU); g.stroke();
      g.fillStyle = '#3a3f4a'; g.beginPath(); g.arc(jx, ly - 4, 2.2, 0, TAU); g.fill(); // ogiva del compressore
      const ty = alaneraExhaustY(jx);
      g.fillStyle = '#2a2420'; g.beginPath(); g.ellipse(jx, ty, 7, 4, 0, 0, TAU); g.fill();
      g.fillStyle = '#0a0808'; g.beginPath(); g.ellipse(jx, ty - 0.5, 4.6, 2.6, 0, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(200,140,80,0.5)'; g.lineWidth = 0.8; g.beginPath(); g.ellipse(jx, ty, 7, 4, 0, 0, TAU); g.stroke();
    }
    // tettuccio a goccia
    g.fillStyle = 'rgba(0,0,0,0.5)'; g.beginPath(); g.ellipse(2, 30, 10, 19, 0, 0, TAU); g.fill();
    const cg = g.createRadialGradient(-3, 30, 1, 0, 24, 15);
    cg.addColorStop(0, '#ffffff'); cg.addColorStop(0.2, '#a8d0e8'); cg.addColorStop(0.7, '#284860'); cg.addColorStop(1, '#0c1820');
    g.fillStyle = cg; g.beginPath(); g.ellipse(0, 28, 9, 17, 0, 0, TAU); g.fill();
    line(g, -8.5, 22, 8.5, 22, 'rgba(10,12,16,0.8)', 0.8); line(g, 0, 11, 0, 22, 'rgba(10,12,16,0.6)', 0.6);
    // insegne: bande rosse sulle estremita' e numero
    for (const sx of [-1, 1]) {
      g.fillStyle = '#b0202c';
      poly(g, [[sx * 170, alaTE(170) + 2], [sx * 182, alaTE(182) + 2], [sx * 182, alaLE(182) - 3], [sx * 170, alaLE(170) - 3]]); g.fill();
    }
    g.font = 'bold 9px monospace'; g.textAlign = 'center'; g.fillStyle = 'rgba(220,40,50,0.85)'; g.fillText('X-1', 0, -20);
  });
}
// fiamma del reattore: verso l'alto (dietro all'aereo che punta in basso)
export function drawJetFlame(g, x, y, t, power = 1) {
  const f = 0.8 + 0.2 * Math.sin(t * 60 + x) + Math.random() * 0.15;
  const len = 22 * f * power;
  const gr = g.createLinearGradient(0, y, 0, y - len);
  gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.2, 'rgba(255,210,120,0.9)'); gr.addColorStop(0.55, 'rgba(255,110,40,0.6)'); gr.addColorStop(1, 'rgba(120,60,255,0)');
  g.fillStyle = gr; g.beginPath(); g.moveTo(x - 4.5, y); g.quadraticCurveTo(x, y - len * 1.25, x + 4.5, y); g.closePath(); g.fill();
  // anelli d'urto
  g.fillStyle = 'rgba(255,255,230,0.6)';
  for (let k = 1; k <= 2; k++) { g.beginPath(); g.ellipse(x, y - len * 0.25 * k, 2.2 - k * 0.5, 1.4, 0, 0, TAU); g.fill(); }
}

// =============================== danni ===========================================
// cratere annerito con braci, al posto di un pezzo distrutto
export function wreck(r0) {
  return sprite(`boss:wreck:${Math.round(r0)}`, r0 * 3, r0 * 3, (g) => {
    const r = rng(Math.round(r0 * 13));
    const gr = g.createRadialGradient(0, 0, 1, 0, 0, r0 * 1.3);
    gr.addColorStop(0, '#080604'); gr.addColorStop(0.6, 'rgba(25,20,16,0.9)'); gr.addColorStop(1, 'rgba(25,20,16,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r0 * 1.3, 0, TAU); g.fill();
    // lamiere strappate
    g.strokeStyle = '#3a342c'; g.lineWidth = 1.4;
    for (let i = 0; i < 7; i++) { const a = r() * TAU; g.beginPath(); g.moveTo(Math.cos(a) * r0 * 0.3, Math.sin(a) * r0 * 0.3); g.lineTo(Math.cos(a + 0.2) * r0 * (0.8 + r() * 0.4), Math.sin(a + 0.2) * r0 * (0.8 + r() * 0.4)); g.stroke(); }
  });
}
