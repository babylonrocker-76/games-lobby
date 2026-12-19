// SYNTH RUNNER - gioco originale: corri sulla autostrada synthwave e supera gli ostacoli.
// Cinque zone (NEON CITY, DESERTO DIGITALE, TUNNEL DI DATI, MAINFRAME, IL VUOTO) ognuna con il suo paesaggio e
// ostacoli nuovi, poi si ricomincia piu' veloci. Salto (tieni premuto = piu' alto), DOPPIO SALTO in aria, SCIVOLATA
// sotto droni e barriere laser, picchiata in aria. Buchi nella strada, torri, spuntoni, droni che oscillano.
// I bit di dati riempiono la barra TURBO: 5 secondi invincibili a tutta velocita' che sfondano gli ostacoli.
// Ostacoli superati di fila = catena e moltiplicatore fino a x5, passaggi al pelo = bonus. Tre vite,
// a ogni zona nuova un checkpoint ridà una vita. Capsule: SCUDO, MAGNETE, PUNTI DOPPI, VITA.
import { W, H, createLoop, Input, buzz } from './engine.js';
import { createRetroAudio } from './retro-audio.js';

// pulsantiera touch sotto lo schermo (play.js): ogni tasto simula un tasto della tastiera
export const TOUCH_PAD = Object.freeze([
  { code: 'ArrowDown', icon: 'down', color: '#ff2bd6' },
  { code: 'ShiftLeft', label: 'TURBO', color: '#ffe100' },
  { code: 'Space', label: 'SALTA', color: '#00f0ff', wide: true },
]);

const TAU = Math.PI * 2;
const GROUND = H - 70;
const HOR = Math.round(H * 0.55);
const X = 170;
const ZONE_LEN = 1800; // metri (1 metro = 10 px)
const MAX_LIVES = 3;
const TURBO_TIME = 5;
const SONG = {
  bpm: 124, root: 40,
  prog: [[0, 'm'], [0, 'm'], [-4, 'M'], [-2, 'M']],
  arp: [0, 1, 2, 3, 2, 1, 0, 2, 0, 1, 2, 3, 3, 2, 1, 2],
  lead: [19, null, 17, null, 19, null, 22, null, 24, null, null, null, 22, null, 19, null,
    17, null, 15, null, 17, null, 19, null, 14, null, null, null, null, null, null, null],
};

const ZONES = [
  { name: 'NEON CITY', sky: ['#0b0221', '#3a0a5e', '#8a1a7a'], sun: ['#ffe100', '#ff2bd6'], grid: '#ff2bd6', grid2: '#00f0ff', accent: '#ff2bd6', far: 'city' },
  { name: 'DESERTO DIGITALE', sky: ['#14020a', '#6a1020', '#e0602a'], sun: ['#fff0a0', '#ff7b00'], grid: '#ff7b00', grid2: '#ffe100', accent: '#ff9d00', far: 'dunes' },
  { name: 'TUNNEL DI DATI', sky: ['#000610', '#02204a', '#0a4a7a'], sun: null, grid: '#00f0ff', grid2: '#4f8bff', accent: '#00f0ff', far: 'tunnel' },
  { name: 'MAINFRAME', sky: ['#000400', '#02240e', '#0a4a22'], sun: ['#e0ffe0', '#39ff14'], grid: '#39ff14', grid2: '#00ffa0', accent: '#39ff14', far: 'servers' },
  { name: 'IL VUOTO', sky: ['#000000', '#12002a', '#3a0a6a'], sun: null, grid: '#c042ff', grid2: '#ffffff', accent: '#c042ff', far: 'void' },
];
const ZONE_HINT = [
  "SALTA (tieni premuto = piu' alto). In aria salta ancora = DOPPIO SALTO",
  'BUCHI nella strada e TORRI: serve il doppio salto',
  "BARRIERE LASER: scivola sotto con GIU'",
  'DRONI che oscillano: scegli il momento giusto',
  "Tutto insieme. Poi si ricomincia, piu' veloci",
];
const CAPS = {
  shield: { label: 'SCUDO', letter: 'S', color: '#00f0ff', dur: 0 },
  magnet: { label: 'MAGNETE', letter: 'M', color: '#c042ff', dur: 10 },
  double: { label: 'PUNTI DOPPI', letter: '2', color: '#ffe100', dur: 10 },
  life: { label: 'VITA EXTRA', letter: '+', color: '#ff2bd6', dur: 0 },
};

// ------------------------------ grafica pre-renderizzata ------------------------------
const cache = new Map();
function offscreen(key, w, h, draw) {
  let c = cache.get(key);
  if (c) return c;
  c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'));
  cache.set(key, c);
  return c;
}
function rng(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

function skyLayer(zi) {
  const z = ZONES[zi];
  return offscreen(`sky:${zi}`, W, HOR, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, HOR);
    grad.addColorStop(0, z.sky[0]); grad.addColorStop(0.6, z.sky[1]); grad.addColorStop(1, z.sky[2]);
    g.fillStyle = grad; g.fillRect(0, 0, W, HOR);
    const r = rng(11 + zi * 97);
    for (let i = 0; i < (z.far === 'void' ? 220 : 90); i++) { g.fillStyle = `rgba(255,255,255,${0.15 + r() * 0.6})`; g.fillRect(r() * W, r() * HOR * 0.8, r() < 0.1 ? 2 : 1, r() < 0.1 ? 2 : 1); }
    if (z.sun) {
      const cx = W * 0.7; const cy = HOR - 8; const rr = z.far === 'dunes' ? 110 : 80;
      g.save(); g.shadowColor = z.sun[1]; g.shadowBlur = 40;
      const sg = g.createLinearGradient(0, cy - rr, 0, cy);
      sg.addColorStop(0, z.sun[0]); sg.addColorStop(1, z.sun[1]);
      g.fillStyle = sg; g.beginPath(); g.arc(cx, cy, rr, Math.PI, 0); g.fill(); g.restore();
      g.fillStyle = z.sky[1];
      for (let i = 0; i < 6; i++) g.fillRect(cx - rr, cy - 6 - i * 13, rr * 2, 2 + i * 0.8);
    }
    if (z.far === 'void') { // pianeta con anello
      const px = W * 0.72; const py = 90;
      const pg = g.createRadialGradient(px - 20, py - 20, 4, px, py, 52);
      pg.addColorStop(0, '#ffffff'); pg.addColorStop(0.3, '#c042ff'); pg.addColorStop(1, '#14002a');
      g.fillStyle = pg; g.beginPath(); g.arc(px, py, 50, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 3; g.beginPath(); g.ellipse(px, py, 90, 16, -0.25, 0, TAU); g.stroke();
    }
  });
}
// paesaggio lontano, largo il doppio dello schermo, che scorre lento
function farLayer(zi) {
  const z = ZONES[zi];
  return offscreen(`far:${zi}`, W * 2, HOR, (g) => {
    const r = rng(5 + zi * 31);
    if (z.far === 'city') {
      for (const [layer, col, hMax] of [[0, '#2a0848', 150], [1, '#14022a', 110]]) {
        let x = 0;
        while (x < W * 2) {
          const bw = 30 + r() * 60; const bh = 40 + r() * hMax;
          g.fillStyle = col; g.fillRect(x, HOR - bh, bw, bh);
          g.fillStyle = layer ? 'rgba(255,43,214,0.55)' : 'rgba(0,240,255,0.35)';
          for (let wy = HOR - bh + 8; wy < HOR - 6; wy += 10) for (let wx = x + 5; wx < x + bw - 5; wx += 9) if (r() < 0.3) g.fillRect(wx, wy, 4, 4);
          if (r() < 0.2) { g.fillStyle = z.accent; g.fillRect(x + bw / 2 - 1, HOR - bh - 18, 2, 18); }
          x += bw + 2 + r() * 10;
        }
      }
    } else if (z.far === 'dunes') {
      g.strokeStyle = 'rgba(255,157,0,0.8)'; g.lineWidth = 1.5;
      for (let i = 0; i < 7; i++) { // piramidi a fil di ferro
        const px = 80 + i * 240 + r() * 80; const ph = 50 + r() * 70; const pw = ph * 1.4;
        g.fillStyle = '#3a0812'; g.beginPath(); g.moveTo(px - pw, HOR); g.lineTo(px, HOR - ph); g.lineTo(px + pw, HOR); g.fill();
        g.beginPath(); g.moveTo(px - pw, HOR); g.lineTo(px, HOR - ph); g.lineTo(px + pw, HOR); g.moveTo(px, HOR - ph); g.lineTo(px + pw * 0.25, HOR); g.stroke();
      }
      g.fillStyle = '#250510';
      g.beginPath(); g.moveTo(0, HOR);
      for (let x = 0; x <= W * 2; x += 20) g.lineTo(x, HOR - 14 - Math.sin(x / 90) * 10 - Math.sin(x / 37) * 4);
      g.lineTo(W * 2, HOR); g.fill();
    } else if (z.far === 'servers') {
      let x = 0;
      while (x < W * 2) {
        const bw = 50 + r() * 40; const bh = 70 + r() * 110;
        g.fillStyle = '#021a0a'; g.fillRect(x, HOR - bh, bw, bh);
        g.strokeStyle = 'rgba(57,255,20,0.35)'; g.strokeRect(x + 0.5, HOR - bh + 0.5, bw - 1, bh - 1);
        for (let wy = HOR - bh + 8; wy < HOR - 6; wy += 8) {
          g.fillStyle = 'rgba(57,255,20,0.25)'; g.fillRect(x + 6, wy, bw - 12, 2);
          if (r() < 0.4) { g.fillStyle = r() < 0.5 ? '#39ff14' : '#ffe100'; g.fillRect(x + bw - 12, wy - 1, 3, 3); }
        }
        x += bw + 14 + r() * 30;
      }
    } else if (z.far === 'tunnel') {
      for (let x = 0; x < W * 2; x += 80) {
        g.strokeStyle = 'rgba(0,240,255,0.25)'; g.lineWidth = 2;
        g.beginPath(); g.moveTo(x, HOR); g.lineTo(x + 30, 40); g.lineTo(x + 50, 40); g.lineTo(x + 80, HOR); g.stroke();
      }
    } else { // vuoto: frammenti di griglia che fluttuano
      g.strokeStyle = 'rgba(192,66,255,0.4)'; g.lineWidth = 1;
      for (let i = 0; i < 14; i++) {
        const x = r() * W * 2; const y = 40 + r() * (HOR - 90); const s = 20 + r() * 40;
        g.strokeRect(x, y, s, s * 0.6); g.beginPath(); g.moveTo(x, y); g.lineTo(x + s * 0.3, y - s * 0.2); g.lineTo(x + s * 1.3, y - s * 0.2); g.lineTo(x + s, y); g.stroke();
      }
    }
  });
}

function drawWorld(ctx, zi, t, dist, alpha = 1) {
  const z = ZONES[zi];
  ctx.globalAlpha = alpha;
  ctx.drawImage(skyLayer(zi), 0, 0);
  const far = farLayer(zi);
  const off = (dist * 0.12) % (W * 2);
  ctx.drawImage(far, -off, 0); ctx.drawImage(far, W * 2 - off, 0);
  // pavimento a griglia prospettica
  ctx.fillStyle = '#0b0221'; ctx.fillRect(0, HOR, W, H - HOR);
  ctx.strokeStyle = z.grid; ctx.globalAlpha = alpha * 0.55; ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = -12; i <= 12; i++) { ctx.moveTo(W / 2 + i * 10, HOR); ctx.lineTo(W / 2 + i * W * 0.14, H); }
  ctx.stroke();
  const o = (dist * 0.25) % 40;
  for (let y = 0; y < 14; y++) {
    const p = ((y * 40 + o) / (14 * 40)) ** 2;
    const yy = HOR + p * (H - HOR);
    ctx.globalAlpha = alpha * (0.15 + p * 0.65); ctx.strokeStyle = z.grid2;
    ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(W, yy); ctx.stroke();
  }
  ctx.globalAlpha = alpha;
  if (z.far === 'tunnel') { // soffitto del tunnel con binari luminosi
    ctx.fillStyle = '#01060f'; ctx.fillRect(0, 0, W, 34);
    ctx.fillStyle = z.grid; ctx.fillRect(0, 34, W, 2);
    for (let i = 0; i < 12; i++) { const x = ((i * 90 - dist * 0.9) % (W + 90) + W + 90) % (W + 90) - 45; ctx.fillStyle = 'rgba(0,240,255,0.5)'; ctx.fillRect(x, 36, 40, 4); }
  }
  if (z.far === 'servers') { // pioggia di cifre
    ctx.font = '12px monospace'; ctx.textAlign = 'left';
    for (let i = 0; i < 22; i++) {
      const x = (i * 37) % W; const y = ((t * (40 + (i % 5) * 18) + i * 53) % (HOR + 40)) - 20;
      ctx.fillStyle = 'rgba(57,255,20,0.45)'; ctx.fillText(((i * 7 + Math.floor(t * 8)) % 2) ? '1' : '0', x, y);
      ctx.fillStyle = 'rgba(57,255,20,0.2)'; ctx.fillText((i % 3) ? '0' : '1', x, y - 14);
    }
  }
  ctx.globalAlpha = 1;
}

function drawRunner(ctx, x, y, t, st) {
  const { onGround = true, sliding = false, spin = 0, turbo = false, color = '#00f0ff' } = st;
  ctx.save(); ctx.translate(x, y);
  ctx.shadowColor = color; ctx.shadowBlur = 18;
  if (sliding) {
    ctx.fillStyle = color; ctx.fillRect(-20, -16, 34, 14); // corpo disteso
    ctx.fillStyle = '#0b0221'; ctx.fillRect(4, -13, 9, 5);
    ctx.fillStyle = '#ff2bd6'; ctx.fillRect(-26, -6, 14, 5);
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,225,0,0.8)';
    for (let i = 0; i < 4; i++) ctx.fillRect(-30 - i * 8 - Math.random() * 6, -2 - Math.random() * 3, 3, 2); // scintille
  } else {
    if (spin) { ctx.translate(0, -20); ctx.rotate(spin); ctx.translate(0, 20); }
    // sciarpa che sventola
    ctx.strokeStyle = '#ff2bd6'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-10, -30);
    ctx.quadraticCurveTo(-26, -34 + Math.sin(t * 20) * 5, -40, -28 + Math.sin(t * 16) * 6); ctx.stroke();
    ctx.fillStyle = color;
    ctx.fillRect(-13, -36, 26, 24); // corpo
    ctx.fillStyle = '#0b0221'; ctx.fillRect(2, -31, 10, 6); // visore
    ctx.fillStyle = '#ffffff'; ctx.fillRect(9, -30, 2, 2);
    ctx.fillStyle = '#ff2bd6'; ctx.shadowColor = '#ff2bd6';
    const leg = onGround ? Math.sin(t * 24) * 7 : 4;
    ctx.fillRect(-9, -12, 6, 10 + leg); ctx.fillRect(3, -12, 6, 10 - leg);
    ctx.fillRect(-16, -28 + (onGround ? Math.sin(t * 24) * 3 : -4), 5, 10); // braccio
  }
  ctx.shadowBlur = 0;
  if (turbo) {
    ctx.fillStyle = 'rgba(255,225,0,0.8)';
    for (let i = 0; i < 6; i++) ctx.fillRect(-24 - Math.random() * 40, -30 + i * 5, 14 + Math.random() * 20, 2);
  } else {
    ctx.fillStyle = 'rgba(0,240,255,0.22)'; ctx.fillRect(-46, -30, 26, 3); ctx.fillRect(-58, -18, 34, 3);
  }
  ctx.restore();
}

function drawObstacle(ctx, o, t, accent) {
  ctx.save();
  if (o.type === 'block' || o.type === 'tall' || o.type === 'tower') {
    const col = o.type === 'tower' ? '#ffe100' : accent;
    ctx.shadowColor = col; ctx.shadowBlur = 14; ctx.strokeStyle = col; ctx.lineWidth = 3;
    ctx.fillStyle = 'rgba(255,43,214,0.16)';
    const seg = o.type === 'block' ? o.h : 36;
    for (let y = o.y + o.h; y > o.y + 1; y -= seg) {
      const hh = Math.min(seg, y - o.y);
      ctx.fillRect(o.x, y - hh, o.w, hh); ctx.strokeRect(o.x, y - hh, o.w, hh);
      ctx.beginPath(); ctx.moveTo(o.x, y - hh); ctx.lineTo(o.x + o.w, y); ctx.moveTo(o.x + o.w, y - hh); ctx.lineTo(o.x, y); ctx.stroke();
    }
    if (o.type === 'tower') { ctx.fillStyle = '#ff3355'; ctx.fillRect(o.x + o.w / 2 - 3, o.y - 8, 6, 6 * (Math.sin(t * 8) > 0 ? 1 : 0.3)); }
  } else if (o.type === 'spikes') {
    ctx.shadowColor = '#ff3355'; ctx.shadowBlur = 12; ctx.fillStyle = '#ff3355';
    const n = Math.max(2, Math.round(o.w / 18)); const sw = o.w / n;
    ctx.beginPath();
    for (let i = 0; i < n; i++) { ctx.moveTo(o.x + i * sw, o.y + o.h); ctx.lineTo(o.x + i * sw + sw / 2, o.y); ctx.lineTo(o.x + (i + 1) * sw, o.y + o.h); }
    ctx.fill();
  } else if (o.type === 'drone' || o.type === 'bobber') {
    const cx = o.x + o.w / 2; const cy = o.y + o.h / 2;
    ctx.shadowColor = '#ff3355'; ctx.shadowBlur = 14;
    ctx.fillStyle = '#2a0a3a'; ctx.strokeStyle = o.type === 'bobber' ? '#ff7b00' : '#ffe100'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(cx, cy, o.w / 2, o.h / 2, 0, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ff3355'; ctx.beginPath(); ctx.arc(cx - 6, cy, 4 + Math.sin(t * 12), 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2;
    const pr = Math.abs(Math.sin(t * 40)) * 14;
    ctx.beginPath(); ctx.moveTo(cx - 14 - pr, o.y - 3); ctx.lineTo(cx - 14 + pr, o.y - 3); ctx.moveTo(cx + 14 - pr, o.y - 3); ctx.lineTo(cx + 14 + pr, o.y - 3); ctx.stroke();
    ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(255,51,85,0.12)';
    ctx.beginPath(); ctx.moveTo(cx - 6, o.y + o.h); ctx.lineTo(cx - 22, GROUND); ctx.lineTo(cx + 10, GROUND); ctx.fill(); // raggio scanner
  } else if (o.type === 'beam') {
    // emettitori appesi dall'alto e fascio laser all'altezza della testa
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(o.x + 4, 0); ctx.lineTo(o.x + 4, o.y); ctx.moveTo(o.x + o.w - 4, 0); ctx.lineTo(o.x + o.w - 4, o.y); ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.fillRect(o.x - 2, o.y - 6, 12, 10); ctx.fillRect(o.x + o.w - 10, o.y - 6, 12, 10);
    ctx.shadowColor = '#ff3355'; ctx.shadowBlur = 18;
    ctx.fillStyle = `rgba(255,51,85,${0.75 + Math.sin(t * 30) * 0.2})`;
    ctx.fillRect(o.x + 6, o.y + 2, o.w - 12, o.h - 4);
    ctx.fillStyle = '#ffd0d8'; ctx.fillRect(o.x + 6, o.y + o.h / 2 - 1, o.w - 12, 2);
  }
  ctx.restore();
}

function drawGap(ctx, g, accent, t) {
  ctx.fillStyle = '#000000'; ctx.fillRect(g.x, GROUND, g.w, H - GROUND);
  const grad = ctx.createLinearGradient(0, GROUND, 0, H);
  grad.addColorStop(0, 'rgba(255,51,85,0.25)'); grad.addColorStop(1, 'rgba(255,51,85,0)');
  ctx.fillStyle = grad; ctx.fillRect(g.x, GROUND, g.w, H - GROUND);
  ctx.fillStyle = '#ff3355'; ctx.fillRect(g.x - 3, GROUND - 2, 3, 30); ctx.fillRect(g.x + g.w, GROUND - 2, 3, 30);
  if (g.bridged) {
    ctx.fillStyle = `rgba(255,225,0,${0.5 + Math.sin(t * 10) * 0.2})`; ctx.fillRect(g.x, GROUND, g.w, 3);
  }
}

function coinSprite(kind) {
  return offscreen(`coin:${kind}`, 40, 40, (g) => {
    g.translate(20, 20);
    const col = kind === 'chip' ? '#ffe100' : '#00f0ff';
    g.shadowColor = col; g.shadowBlur = 10; g.fillStyle = col;
    const r = kind === 'chip' ? 11 : 7;
    g.beginPath(); g.moveTo(0, -r); g.lineTo(r * 0.75, 0); g.lineTo(0, r); g.lineTo(-r * 0.75, 0); g.closePath(); g.fill();
    g.shadowBlur = 0; g.fillStyle = '#ffffff'; g.fillRect(-1.5, -r * 0.5, 3, r * 0.6);
  });
}
function capSprite(key) {
  const c = CAPS[key];
  return offscreen(`cap:${key}`, 60, 60, (g) => {
    g.translate(30, 30);
    g.shadowColor = c.color; g.shadowBlur = 14; g.strokeStyle = c.color; g.lineWidth = 3; g.fillStyle = 'rgba(10,2,30,0.85)';
    g.beginPath(); g.arc(0, 0, 16, 0, TAU); g.fill(); g.stroke();
    g.shadowBlur = 6; g.fillStyle = c.color; g.font = 'bold 17px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(c.letter, 0, 1);
  });
}

export function drawPreview(ctx, w, h, t) {
  ctx.save(); ctx.scale(w / W, h / H);
  const dist = t * 320;
  drawWorld(ctx, 0, t, dist);
  ctx.fillStyle = ZONES[0].accent; ctx.fillRect(0, GROUND, W, 3);
  const ox = W - ((t * 320) % (W + 400));
  drawObstacle(ctx, { type: 'block', x: ox, y: GROUND - 46, w: 40, h: 46 }, t, ZONES[0].accent);
  drawObstacle(ctx, { type: 'drone', x: ox + 330, y: GROUND - 50, w: 46, h: 22 }, t, ZONES[0].accent);
  for (let i = 0; i < 7; i++) {
    const cx = ox - 60 + i * 26; const cy = GROUND - 30 - Math.sin((i / 6) * Math.PI) * 90;
    ctx.drawImage(coinSprite(i === 3 ? 'chip' : 'bit'), cx - 20, cy - 20);
  }
  const phase = (t * 1.3) % 1;
  const jumpY = phase < 0.45 ? Math.sin((phase / 0.45) * Math.PI) * 100 : 0;
  drawRunner(ctx, 170, GROUND - jumpY, t, { onGround: jumpY === 0 });
  ctx.fillStyle = '#ffe100'; ctx.font = 'bold 13px monospace'; ctx.textAlign = 'left';
  ctx.fillText('TURBO', 16, 24);
  ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fillRect(70, 15, 120, 9);
  ctx.fillStyle = '#ffe100'; ctx.fillRect(70, 15, 120 * ((t * 0.2) % 1), 9);
  ctx.restore();
}

export function createGame(canvas, hooks) {
  const ctx = canvas.getContext('2d');
  const input = new Input(canvas);
  const audio = createRetroAudio(SONG);
  const s = {
    t: 0, y: GROUND, vy: 0, onGround: true, coyote: 0, dbl: false, spin: 0, slideT: 0, sliding: false, falling: 0,
    base: 330, speed: 330, dist: 0, pts: 0, score: 0, lives: MAX_LIVES,
    obs: [], gaps: [], coins: [], caps: [], fx: [], texts: [], trail: [],
    nextAt: 500, patterns: 0, chain: 0, mult: 1, coinRun: 0, coinRunT: 0,
    zone: 0, prevZone: -1, zoneFade: 0, turbo: 0, turboT: 0, inv: 0, shield: false, pw: { magnet: 0, double: 0 },
    shake: 0, flash: 0, flashColor: '#fff', banner: null, over: false, readyShown: false,
  };
  const zoneIdx = () => s.zone % ZONES.length;
  const lap = () => Math.floor(s.zone / ZONES.length);

  function text(x, y, str, color = '#fff', size = 15, life = 0.9) { s.texts.push({ x, y, str, color, size, life, max: life }); }
  function burst(x, y, color, n = 14, sp = 180) {
    for (let i = 0; i < n; i++) { const a = Math.random() * TAU; const v = 40 + Math.random() * sp; s.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.35 + Math.random() * 0.4, color, size: 2 + Math.random() * 2 }); }
    if (s.fx.length > 400) s.fx.splice(0, s.fx.length - 400);
  }
  function banner(title, sub = '', color = '#ffe100', time = 2.6) { s.banner = { title, sub, color, t: time, max: time }; }
  function addPts(p) { s.pts += p; }
  function setMult() {
    const m = Math.min(5, 1 + Math.floor(s.chain / 8));
    if (m > s.mult) { text(X + 40, GROUND - 120, `CATENA x${m}!`, '#39ff14', 20, 1.2); audio.play('multi', m); }
    s.mult = m;
  }

  // ------------------------------------- generatore di percorsi -------------------------------------
  // ogni schema e' una funzione (b, sp) che piazza ostacoli/monete a partire da x = 0 e ritorna la sua lunghezza
  const blk = (x, w, h, type = 'block') => ({ type, x, w, h, y: GROUND - h });
  const PATTERNS = [
    { z: 0, f: (b) => { const h = 34 + Math.random() * 18; b.obs(blk(0, 36 + Math.random() * 14, h)); b.arc(0, 44, 90); return 50; } },
    { z: 0, f: (b, sp) => { const d = sp * 0.95; b.obs(blk(0, 36, 40)); b.obs(blk(d, 40, 46)); b.arc(0, 36, 90); b.arc(d, 40, 95); return d + 40; } },
    { z: 0, f: (b) => { b.obs(blk(0, 44, 72 + Math.random() * 16, 'tall')); b.arc(0, 44, 150); return 44; } },
    { z: 0, min: 12, f: (b) => { b.obs({ type: 'drone', x: 0, y: GROUND - 50, w: 46, h: 22 }); b.line(-20, 4, GROUND - 12); return 46; } },
    { z: 0, f: (b) => { b.line(0, 8, GROUND - 20); b.coin(8 * 34 + 10, GROUND - 60, 'chip'); return 8 * 34 + 20; } },
    { z: 1, f: (b, sp) => { const w = Math.min(190, 80 + sp * 0.12); b.gap(0, w); b.arc(-10, w + 20, 100); return w; } },
    { z: 1, f: (b, sp) => { const w = 70 + Math.random() * 60; b.obs({ type: 'spikes', x: 0, y: GROUND - 20, w, h: 20 }); b.arc(0, w, 95); return w + sp * 0.1; } },
    { z: 1, f: (b) => { b.obs(blk(0, 46, 132 + Math.random() * 16, 'tower')); b.arc(-10, 66, 240, 'chip'); return 46; } },
    { z: 1, f: (b, sp) => { const w = 90 + Math.random() * 40; b.gap(0, w); const d = w + sp * 0.85; b.obs(blk(d, 38, 40)); b.arc(0, w, 100); b.arc(d, 38, 90); return d + 38; } },
    { z: 2, f: (b, sp) => { const w = 150 + Math.random() * 110 + sp * 0.05; b.obs({ type: 'beam', x: 0, y: GROUND - 40, w, h: 12 }); b.line(0, Math.floor(w / 34), GROUND - 12); return w; } },
    { z: 2, f: (b, sp) => { b.obs(blk(0, 38, 42)); const d = sp * 0.9; b.obs({ type: 'beam', x: d, y: GROUND - 40, w: 160, h: 12 }); b.arc(0, 38, 90); b.line(d, 4, GROUND - 12); return d + 160; } },
    { z: 2, f: (b, sp) => { b.obs({ type: 'drone', x: 0, y: GROUND - 50, w: 46, h: 22 }); const d = sp * 0.7; b.obs({ type: 'drone', x: d, y: GROUND - 50, w: 46, h: 22 }); b.line(0, Math.floor((d + 46) / 34), GROUND - 12); return d + 46; } },
    { z: 3, f: (b) => { b.obs({ type: 'bobber', x: 0, y: GROUND - 70, w: 46, h: 22, by: GROUND - 82, ph: Math.random() * TAU }); return 46; } },
    { z: 3, f: (b, sp) => { const w = 100 + Math.random() * 40; b.gap(0, w); const d = w + sp * 0.8; b.obs({ type: 'drone', x: d, y: GROUND - 50, w: 46, h: 22 }); b.arc(0, w, 100); return d + 46; } },
    { z: 3, f: (b, sp) => { b.obs(blk(0, 46, 136, 'tower')); const d = 46 + sp * 0.75; const w = 100; b.gap(d, w); b.arc(-10, 66, 240, 'chip'); return d + w; } },
    { z: 4, f: (b, sp) => { const w = 80 + Math.random() * 40; b.obs({ type: 'spikes', x: 0, y: GROUND - 20, w, h: 20 }); const d = w + sp * 0.8; b.obs({ type: 'beam', x: d, y: GROUND - 40, w: 180, h: 12 }); return d + 180; } },
    { z: 4, f: (b, sp) => { b.obs({ type: 'bobber', x: 0, y: GROUND - 70, w: 46, h: 22, by: GROUND - 82, ph: Math.random() * TAU }); const d = sp * 0.8; b.obs({ type: 'bobber', x: d, y: GROUND - 70, w: 46, h: 22, by: GROUND - 82, ph: Math.random() * TAU }); return d + 46; } },
  ];

  function spawnPattern() {
    const zi = Math.min(4, s.zone); // dal secondo giro tutti gli schemi
    const pool = PATTERNS.filter((p) => p.z <= zi && (!p.min || s.t >= p.min));
    // gli schemi della zona appena sbloccata escono piu' spesso
    const weighted = pool.flatMap((p) => (p.z === zi && zi > 0 ? [p, p] : [p]));
    const pat = weighted[Math.floor(Math.random() * weighted.length)];
    const x0 = W + 60; const sp = s.base;
    const b = {
      obs: (o) => { o.x += x0; s.obs.push(o); },
      gap: (x, w) => s.gaps.push({ x: x0 + x, w }),
      coin: (x, y, kind = 'bit') => s.coins.push({ x: x0 + x, y, kind }),
      line: (x, n, y) => { for (let i = 0; i < n; i++) s.coins.push({ x: x0 + x + i * 34, y, kind: 'bit' }); },
      arc: (x, w, hgt, mid = 'bit') => {
        const n = 7; const from = x - sp * 0.28; const to = x + w + sp * 0.28;
        for (let i = 0; i < n; i++) { const k = i / (n - 1); s.coins.push({ x: x0 + from + (to - from) * k, y: GROUND - 26 - Math.sin(k * Math.PI) * hgt, kind: i === 3 ? mid : 'bit' }); }
      },
    };
    const len = pat.f(b, sp);
    s.patterns += 1;
    // capsule di tanto in tanto nello spazio dopo lo schema
    let gapAfter = sp * (0.9 + Math.random() * 0.5) + Math.max(0, 260 - s.t * 6);
    if (s.patterns % 6 === 0) {
      const pool = ['shield', 'magnet', 'double', 'magnet', 'double'];
      if (s.lives < MAX_LIVES) pool.push('life', 'life');
      s.caps.push({ x: x0 + len + gapAfter * 0.5, y: GROUND - 60, power: pool[Math.floor(Math.random() * pool.length)], ph: Math.random() * TAU });
      gapAfter += 60;
    }
    s.nextAt = len + gapAfter;
  }

  // ------------------------------------- colpi -------------------------------------
  function smash(o, pts = 50) {
    o.dead = true; o.hit = true;
    burst(o.x + o.w / 2, o.y + o.h / 2, '#ffe100', 22, 260);
    if (pts) { addPts(pts * s.mult); text(o.x + o.w / 2, o.y - 10, `+${pts * s.mult}`, '#ffe100', 16); }
    audio.play('smash'); s.shake = Math.max(s.shake, 0.12);
  }
  function hurt(o) {
    if (s.turboT > 0) { if (o) smash(o); return; }
    if (s.inv > 0 || s.over) return;
    if (s.shield) {
      s.shield = false; s.inv = 0.8;
      if (o) smash(o, 0);
      text(X, s.y - 60, 'SCUDO!', '#00f0ff', 18); audio.play('shield');
      return;
    }
    if (o) { o.hit = true; o.dead = true; burst(o.x + o.w / 2, o.y + o.h / 2, '#ff3355', 18, 220); }
    s.lives -= 1; s.inv = 1.6; s.shake = 0.35; s.flash = 0.3; s.flashColor = '#ff3355';
    if (s.chain >= 8) text(X, s.y - 70, 'CATENA PERSA', '#ff3355', 15);
    s.chain = 0; s.mult = 1;
    audio.play('hit'); buzz(60);
    hooks.onLives?.(s.lives);
    if (s.lives <= 0) {
      s.over = true; audio.play('over'); audio.stop();
      burst(X, s.y - 18, '#00f0ff', 60, 320);
      s.score = Math.floor(s.pts); hooks.onScore?.(s.score);
      hooks.onGameOver?.(s.score);
    }
  }
  function groundAt(x) {
    if (s.turboT > 0) return true;
    return !s.gaps.some((g) => !g.bridged && x > g.x + 6 && x < g.x + g.w - 6);
  }

  function enterZone(z) {
    s.prevZone = zoneIdx(); s.zone = z; s.zoneFade = 1.2;
    const zz = ZONES[zoneIdx()];
    const bonus = 250 * z;
    addPts(bonus);
    let sub = lap() === 0 ? ZONE_HINT[zoneIdx()] : `Giro ${lap() + 1}: si corre piu' veloci`;
    if (s.lives < MAX_LIVES) { s.lives += 1; hooks.onLives?.(s.lives); sub = `CHECKPOINT: +1 VITA   \u00b7   ${sub}`; }
    banner(`ZONA ${z + 1} \u00b7 ${zz.name}`, `BONUS +${bonus}   ${sub}`, zz.accent, 3.2);
    audio.play('fanfare');
    audio.setTempo(1 + Math.min(0.16, z * 0.025));
  }

  // ------------------------------------- aggiornamento -------------------------------------
  function update(dt) {
    s.t += dt;
    for (const p of s.fx) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; p.life -= dt; }
    s.fx = s.fx.filter((p) => p.life > 0);
    for (const tx of s.texts) { tx.y -= 36 * dt; tx.life -= dt; }
    s.texts = s.texts.filter((tx) => tx.life > 0);
    s.shake = Math.max(0, s.shake - dt); s.flash = Math.max(0, s.flash - dt); s.zoneFade = Math.max(0, s.zoneFade - dt);
    if (s.banner) { s.banner.t -= dt; if (s.banner.t <= 0) s.banner = null; }
    if (input.wasPressed('KeyM')) { const on = audio.toggleMusic(); text(W / 2, 90, on ? 'MUSICA ON' : 'MUSICA OFF', '#00f0ff', 15); }
    if (s.over) { input.endFrame(); return; }

    // ---- velocita' e distanza
    s.base = Math.min(860, 330 + s.t * 5.2 + lap() * 60);
    s.speed = s.base * (s.turboT > 0 ? 1.45 : 1);
    const move = s.speed * dt;
    s.dist += move;
    addPts((move / 20) * s.mult);
    const z = Math.floor(s.dist / 10 / ZONE_LEN);
    if (z > s.zone) enterZone(z);
    audio.setEnergy(s.turboT > 0 ? 3 : s.zone >= 1 || s.t > 20 ? 2 : 1);

    // ---- turbo
    if (s.turboT > 0) {
      s.turboT -= dt;
      s.trail.push({ y: s.y, life: 0.25, sliding: s.sliding });
      if (s.turboT <= 0) { s.turboT = 0; s.inv = Math.max(s.inv, 0.7); text(X, s.y - 60, 'TURBO FINITO', '#888', 13); }
    } else if (s.turbo >= 1 && input.wasPressed('ShiftLeft', 'ShiftRight', 'KeyX', 'KeyE')) {
      s.turbo = 0; s.turboT = TURBO_TIME; s.readyShown = false;
      s.flash = 0.4; s.flashColor = '#ffe100';
      banner('TURBO!', 'Invincibile: sfonda tutto', '#ffe100', 1.2);
      audio.play('turbo'); buzz(40);
    }
    if (s.turbo >= 1 && !s.readyShown && s.turboT <= 0) { s.readyShown = true; text(X + 60, GROUND - 140, 'TURBO PRONTO!', '#ffe100', 18, 1.4); audio.play('power'); }
    for (const tr of s.trail) tr.life -= dt;
    s.trail = s.trail.filter((tr) => tr.life > 0);
    for (const k of ['magnet', 'double']) if (s.pw[k] > 0) s.pw[k] = Math.max(0, s.pw[k] - dt);
    s.inv = Math.max(0, s.inv - dt);

    // ---- salto, doppio salto, scivolata
    const jump = input.wasPressed('Space', 'ArrowUp', 'KeyW', 'Pointer');
    const down = input.isDown('ArrowDown', 'KeyS');
    if (input.wasPressed('ArrowDown', 'KeyS')) {
      s.slideT = 0.38;
      if (!s.onGround) s.vy = Math.max(s.vy, 950); // picchiata
      else audio.play('slide');
    }
    s.slideT = Math.max(0, s.slideT - dt);
    s.coyote = s.onGround ? 0.09 : Math.max(0, s.coyote - dt);
    if (jump && s.falling <= 0.1) {
      if (s.onGround || s.coyote > 0) {
        s.falling = 0; s.vy = -760; s.onGround = false; s.coyote = 0; s.dbl = false; s.slideT = 0; audio.play('jump');
      } else if (!s.dbl) {
        s.vy = -680; s.dbl = true; s.spin = 0.001; audio.play('djump');
        burst(X, s.y, '#00f0ff', 10, 120);
      }
    }
    const holding = input.isDown('Space', 'ArrowUp', 'KeyW') || input.pointer.down;
    s.vy += (holding && s.vy < 0 ? 1700 : 2900) * dt;
    s.y += s.vy * dt;
    if (s.spin) { s.spin += dt * 16; if (s.spin >= TAU) s.spin = 0; }
    const wasAir = !s.onGround;
    if (s.y >= GROUND) {
      if (s.falling > 0 || !groundAt(X)) {
        s.onGround = false; s.falling += dt;
        if (s.falling > 0.35 || s.y > GROUND + 70) { // caduto nel buco
          const g = s.gaps.find((gg) => X > gg.x - 10 && X < gg.x + gg.w + 10);
          if (g) g.bridged = true;
          s.falling = 0; s.y = GROUND - 130; s.vy = 0; s.dbl = true;
          text(X, GROUND - 160, 'CADUTO!', '#ff3355', 18);
          hurt(null);
          if (s.inv < 1) s.inv = 1.6;
        }
      } else {
        s.y = GROUND; s.vy = 0; s.onGround = true; s.dbl = false; s.spin = 0;
        if (wasAir) burst(X, GROUND, ZONES[zoneIdx()].accent, 6, 80);
      }
    } else {
      s.onGround = false;
    }
    s.sliding = s.onGround && (down || s.slideT > 0);
    if (s.onGround && Math.random() < dt * 20) s.fx.push({ x: X - 10, y: GROUND - 2, vx: -s.speed * 0.4, vy: -40 * Math.random(), life: 0.3, color: ZONES[zoneIdx()].accent, size: 2 });

    // ---- mondo che scorre
    s.nextAt -= move;
    if (s.nextAt <= 0) spawnPattern();
    for (const o of s.obs) {
      o.x -= move;
      if (o.type === 'bobber') o.y = o.by + Math.sin(s.t * 2.4 + o.ph) * 36;
    }
    for (const g of s.gaps) g.x -= move;
    for (const c of s.coins) c.x -= move;
    for (const c of s.caps) c.x -= move;

    // ---- collisioni (hitbox un po' piu' piccola del disegno: piu' giusta per il giocatore)
    const top = s.y - (s.sliding ? 17 : 34); const bot = s.y - 2; const pl = X - 11; const pr = X + 11;
    for (const o of s.obs) {
      if (o.dead) continue;
      const ox1 = o.x + 4; const ox2 = o.x + o.w - 4; const oy1 = o.y + 3; const oy2 = o.y + o.h - 2;
      if (pr > ox1 && pl < ox2) {
        const clear = Math.max(oy1 - bot, top - oy2);
        if (clear < 0) { hurt(o); continue; }
        o.minGap = Math.min(o.minGap ?? Infinity, clear);
      }
      if (!o.passed && o.x + o.w < pl) {
        o.passed = true;
        if (!o.hit) {
          s.chain += 1; setMult();
          if ((o.minGap ?? Infinity) < 14) {
            addPts(25 * s.mult); s.turbo = Math.min(1, s.turbo + 0.06);
            text(X + 20, s.y - 56, `PELO! +${25 * s.mult}`, '#ff2bd6', 15); audio.play('near');
          }
        }
      }
    }
    for (const g of s.gaps) {
      if (!g.passed && g.x + g.w < X - 12) { g.passed = true; if (!g.bridged) { s.chain += 1; setMult(); } }
    }
    // monete di dati
    s.coinRunT = Math.max(0, s.coinRunT - dt);
    if (s.coinRunT <= 0) s.coinRun = 0;
    const cy = s.y - (s.sliding ? 9 : 18);
    for (const c of s.coins) {
      if (c.taken) continue;
      if ((s.pw.magnet > 0 || s.turboT > 0) && c.x < X + 260 && c.x > X - 40) {
        c.x += (X - c.x) * Math.min(1, dt * 8); c.y += (cy - c.y) * Math.min(1, dt * 8);
      }
      if (Math.abs(c.x - X) < 20 && Math.abs(c.y - cy) < 26) {
        c.taken = true;
        const pts = (c.kind === 'chip' ? 50 : 10) * s.mult * (s.pw.double > 0 ? 2 : 1);
        addPts(pts);
        s.turbo = Math.min(1, s.turbo + (c.kind === 'chip' ? 0.12 : 0.03));
        s.coinRun += 1; s.coinRunT = 0.7;
        audio.play('coin', s.coinRun);
        if (c.kind === 'chip') { text(c.x, c.y - 12, `+${pts}`, '#ffe100', 16); burst(c.x, c.y, '#ffe100', 12); } else burst(c.x, c.y, '#00f0ff', 4, 60);
      }
    }
    for (const c of s.caps) {
      if (c.taken) continue;
      const yy = c.y + Math.sin(s.t * 3 + c.ph) * 10;
      if (Math.abs(c.x - X) < 26 && yy > top - 18 && yy < bot + 18) {
        c.taken = true;
        const p = CAPS[c.power];
        if (c.power === 'shield') s.shield = true;
        else if (c.power === 'life') { s.lives = Math.min(MAX_LIVES, s.lives + 1); hooks.onLives?.(s.lives); }
        else s.pw[c.power] = p.dur;
        addPts(25);
        text(c.x, yy - 20, p.label, p.color, 17, 1.2); burst(c.x, yy, p.color, 18);
        audio.play(c.power === 'life' ? 'life' : 'power');
      }
    }
    s.obs = s.obs.filter((o) => !o.dead && o.x + o.w > -40);
    s.gaps = s.gaps.filter((g) => g.x + g.w > -40);
    s.coins = s.coins.filter((c) => !c.taken && c.x > -30);
    s.caps = s.caps.filter((c) => !c.taken && c.x > -30);

    const sc = Math.floor(s.pts);
    if (sc !== s.score) { s.score = sc; hooks.onScore?.(s.score); }
    input.endFrame();
  }

  // ------------------------------------- disegno -------------------------------------
  function render() {
    const zi = zoneIdx(); const z = ZONES[zi];
    ctx.save();
    if (s.shake > 0) ctx.translate((Math.random() - 0.5) * 30 * s.shake, (Math.random() - 0.5) * 20 * s.shake);
    drawWorld(ctx, zi, s.t, s.dist);
    if (s.zoneFade > 0 && s.prevZone >= 0) drawWorld(ctx, s.prevZone, s.t, s.dist, s.zoneFade / 1.2);
    ctx.fillStyle = z.accent; ctx.fillRect(0, GROUND, W, 3);
    for (const g of s.gaps) drawGap(ctx, g, z.accent, s.t);
    // linee di velocita'
    if (s.speed > 520) {
      ctx.fillStyle = s.turboT > 0 ? 'rgba(255,225,0,0.35)' : 'rgba(255,255,255,0.15)';
      for (let i = 0; i < 10; i++) { const y = 40 + ((i * 97) % (GROUND - 60)); const x = W - ((s.t * s.speed * 1.5 + i * 173) % (W + 120)); ctx.fillRect(x, y, 60 + (s.speed - 520) * 0.2, 1.5); }
    }
    for (const c of s.coins) {
      const img = coinSprite(c.kind); const sx = Math.abs(Math.cos(s.t * 5 + c.x * 0.02));
      ctx.save(); ctx.translate(c.x, c.y); ctx.scale(0.35 + sx * 0.65, 1); ctx.drawImage(img, -20, -20); ctx.restore();
    }
    for (const c of s.caps) ctx.drawImage(capSprite(c.power), c.x - 30, c.y - 30 + Math.sin(s.t * 3 + c.ph) * 10);
    for (const o of s.obs) drawObstacle(ctx, o, s.t, z.accent);
    for (const tr of s.trail) { ctx.globalAlpha = tr.life * 1.6; drawRunner(ctx, X - (0.25 - tr.life) * 300, tr.y, s.t, { sliding: tr.sliding, color: '#ffe100' }); }
    ctx.globalAlpha = 1;
    if (!s.over && !(s.inv > 0 && Math.floor(s.t * 14) % 2 === 0)) {
      drawRunner(ctx, X, s.y, s.t, { onGround: s.onGround, sliding: s.sliding, spin: s.spin, turbo: s.turboT > 0, color: s.turboT > 0 ? '#ffe100' : '#00f0ff' });
    }
    if (s.shield && !s.over) {
      ctx.strokeStyle = `rgba(0,240,255,${0.6 + Math.sin(s.t * 8) * 0.25})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(X, s.y - (s.sliding ? 10 : 18), 30, 0, TAU); ctx.stroke();
    }
    for (const p of s.fx) { ctx.globalAlpha = Math.min(1, p.life * 2.5); ctx.fillStyle = p.color; ctx.fillRect(p.x, p.y, p.size, p.size); }
    ctx.globalAlpha = 1;
    for (const tx of s.texts) {
      ctx.globalAlpha = Math.min(1, (tx.life / tx.max) * 2);
      ctx.fillStyle = tx.color; ctx.font = `bold ${tx.size}px monospace`; ctx.textAlign = 'center'; ctx.fillText(tx.str, tx.x, tx.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    drawHud(z);
    if (s.flash > 0) { ctx.globalAlpha = Math.min(0.5, s.flash); ctx.fillStyle = s.flashColor; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
  }

  function drawHud(z) {
    const yTop = z.far === 'tunnel' ? 56 : 20;
    ctx.textAlign = 'left'; ctx.font = 'bold 13px monospace'; ctx.fillStyle = z.accent;
    ctx.fillText(`ZONA ${s.zone + 1} \u00b7 ${z.name}`, 14, yTop);
    const m = Math.floor(s.dist / 10);
    const inZone = (m % ZONE_LEN) / ZONE_LEN;
    ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(14, yTop + 7, 170, 6);
    ctx.fillStyle = z.accent; ctx.fillRect(14, yTop + 7, 170 * inZone, 6);
    ctx.fillStyle = '#ffffff'; ctx.font = '11px monospace'; ctx.fillText(`${m} m`, 190, yTop + 13);
    // turbo
    const tx = W / 2 - 80; const full = s.turbo >= 1;
    ctx.fillStyle = s.turboT > 0 ? '#ffe100' : full && Math.floor(s.t * 4) % 2 ? '#ffffff' : '#ffe100';
    ctx.font = 'bold 12px monospace'; ctx.fillText(s.turboT > 0 ? 'TURBO!' : full ? 'TURBO PRONTO' : 'TURBO', tx, yTop);
    ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(tx, yTop + 6, 160, 8);
    ctx.fillStyle = '#ffe100'; ctx.fillRect(tx, yTop + 6, 160 * (s.turboT > 0 ? s.turboT / TURBO_TIME : s.turbo), 8);
    // moltiplicatore
    ctx.textAlign = 'right';
    if (s.mult > 1 || s.chain >= 3) {
      ctx.font = 'bold 24px monospace'; ctx.fillStyle = s.mult >= 5 ? '#ffe100' : '#39ff14';
      ctx.fillText(`x${s.mult}`, W - 14, yTop + 8);
      ctx.font = '11px monospace'; ctx.fillStyle = '#ffffff'; ctx.fillText(`CATENA ${s.chain}`, W - 56, yTop);
      ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(W - 126, yTop + 4, 70, 4);
      ctx.fillStyle = '#39ff14'; ctx.fillRect(W - 126, yTop + 4, s.mult >= 5 ? 70 : 70 * ((s.chain % 8) / 8), 4);
    }
    // potenziamenti
    let px = W - 160; const py = yTop + 30;
    for (const k of ['magnet', 'double']) {
      if (s.pw[k] <= 0) continue;
      ctx.drawImage(capSprite(k), px - 18, py - 18, 36, 36);
      ctx.fillStyle = CAPS[k].color; ctx.fillRect(px + 14, py, 28 * (s.pw[k] / CAPS[k].dur), 3);
      px += 54;
    }
    if (s.shield) ctx.drawImage(capSprite('shield'), px - 18, py - 18, 36, 36);
    ctx.textAlign = 'left'; ctx.font = 'bold 12px monospace'; ctx.fillStyle = 'rgba(57,255,20,0.8)';
    ctx.fillText(`${Math.round(s.speed / 4)} KM/H`, 14, H - 14);
    if (s.banner) {
      const b = s.banner; const k = Math.min(1, (b.max - b.t) * 4, b.t * 2.5);
      ctx.globalAlpha = k;
      ctx.fillStyle = 'rgba(5,0,15,0.55)'; ctx.fillRect(0, 118, W, 86);
      ctx.textAlign = 'center'; ctx.font = 'bold 32px monospace'; ctx.fillStyle = b.color;
      ctx.shadowColor = b.color; ctx.shadowBlur = 16; ctx.fillText(b.title, W / 2, 158); ctx.shadowBlur = 0;
      if (b.sub) { ctx.font = '13px monospace'; ctx.fillStyle = '#ffffff'; ctx.fillText(b.sub, W / 2, 186); }
      ctx.globalAlpha = 1;
    }
  }

  const loop = createLoop(update, render);
  hooks.onLives?.(s.lives);
  hooks.onScore?.(0);
  banner(`ZONA 1 \u00b7 ${ZONES[0].name}`, ZONE_HINT[0], ZONES[0].accent, 3.4);
  render();
  return {
    start: () => { loop.start(); if (!s.over) audio.start(); },
    stop: () => { loop.stop(); audio.stop(); },
    destroy: () => { loop.stop(); input.destroy(); audio.destroy(); },
  };
}
