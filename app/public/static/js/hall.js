// ===========================================================================
// NEON NIGHT ARCADE - interno della sala giochi in prospettiva, su canvas.
// File di cabinati ai lati, moquette arcade cosmica, tubi al neon sul soffitto,
// riflessi sul pavimento, coni di luce e pulviscolo. All'apertura la sala
// "si accende": prima i neon, poi i cabinati dal fondo verso l'osservatore.
// Nessuna immagine esterna: tutto e' generato via codice.
// ===========================================================================

const PALETTE = ['#ff2bd6', '#00f0ff', '#ffe100', '#b388ff', '#39ff14', '#ff7b00', '#ff3355', '#4d7cff'];
const HALL = { half: 4.2, floor: -1.55, ceil: 2.1, back: 17 };
const CAB = { face: 2.55, depth: 0.95, width: 0.82, step: 1.02, first: 2.05, count: 15 };

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hexToRgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const rgba = (hex, a) => { const [r, g, b] = hexToRgb(hex); return `rgba(${r},${g},${b},${a})`; };

// --- tessera della moquette arcade (pattern "cosmico" anni 80, ripetibile) ---
function carpetTile(size = 256) {
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const g = c.getContext('2d');
  const r = rng(77);
  g.fillStyle = '#0b0524'; g.fillRect(0, 0, size, size);
  const cols = ['#ff2bd6', '#00e5ff', '#ffd60a', '#9d4dff', '#2bff88'];
  const wrap = (fn) => { for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) { g.save(); g.translate(dx, dy); fn(); g.restore(); } };
  // stelline
  for (let i = 0; i < 70; i++) {
    const x = r() * size; const y = r() * size; const s = r() < 0.15 ? 2 : 1;
    g.fillStyle = `rgba(255,255,255,${0.25 + r() * 0.4})`;
    wrap(() => g.fillRect(x, y, s, s));
  }
  // squiggle
  for (let i = 0; i < 16; i++) {
    const x = r() * size; const y = r() * size; const col = cols[i % cols.length]; const len = 18 + r() * 26; const a = r() * Math.PI;
    wrap(() => {
      g.save(); g.translate(x, y); g.rotate(a);
      g.strokeStyle = col; g.lineWidth = 2.4; g.lineCap = 'round';
      g.beginPath(); g.moveTo(-len / 2, 0);
      for (let k = 0; k <= 4; k++) g.quadraticCurveTo(-len / 2 + (k + 0.5) * len / 5, k % 2 ? 6 : -6, -len / 2 + (k + 1) * len / 5, 0);
      g.stroke(); g.restore();
    });
  }
  // triangoli e cerchi
  for (let i = 0; i < 22; i++) {
    const x = r() * size; const y = r() * size; const col = cols[(i + 2) % cols.length]; const s = 5 + r() * 7; const a = r() * Math.PI * 2;
    const kind = i % 3;
    wrap(() => {
      g.save(); g.translate(x, y); g.rotate(a); g.lineWidth = 2; g.strokeStyle = col; g.fillStyle = col;
      if (kind === 0) { g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.87, s * 0.5); g.lineTo(-s * 0.87, s * 0.5); g.closePath(); g.stroke(); }
      else if (kind === 1) { g.beginPath(); g.arc(0, 0, s * 0.55, 0, Math.PI * 2); g.fill(); g.fillStyle = '#0b0524'; g.beginPath(); g.arc(s * 0.15, -s * 0.12, s * 0.22, 0, Math.PI * 2); g.fill(); }
      else { g.beginPath(); g.ellipse(0, 0, s, s * 0.32, 0, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.arc(0, 0, s * 0.38, 0, Math.PI * 2); g.fill(); }
      g.restore();
    });
  }
  return c;
}

// --- texture mattoni per le pareti ---
function brickTile() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 64;
  const g = c.getContext('2d'); const r = rng(9);
  g.fillStyle = '#120626'; g.fillRect(0, 0, 128, 64);
  for (let row = 0; row < 4; row++) {
    const off = row % 2 ? 16 : 0;
    for (let col = -1; col < 4; col++) {
      const shade = 26 + Math.floor(r() * 14);
      g.fillStyle = `rgb(${shade + 8},${shade - 12},${shade + 30})`;
      g.fillRect(col * 32 + off + 1, row * 16 + 1, 30, 14);
    }
  }
  return c;
}

export function startHall(canvas, { onReady } = {}) {
  const ctx = canvas.getContext('2d');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tile = carpetTile();
  const bricks = brickTile();
  const dust = [];
  let w = 0; let h = 0; let f = 1; let cx = 0; let cy = 0; let dpr = 1;
  let floorLayer = null;
  let cabinets = [];
  let t0 = null;
  let readyFired = false;

  const P = (x, y, z) => [cx + (f * x) / z, cy - (f * y) / z];

  function poly(pts) { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.closePath(); }

  // quad su un piano verticale parallelo all'asse z (faccia del cabinato verso il corridoio)
  const sideQuad = (x, y0, y1, z0, z1) => [P(x, y0, z0), P(x, y1, z0), P(x, y1, z1), P(x, y0, z1)];
  const bilerp = (q, u, v) => {
    const top = [q[1][0] + (q[2][0] - q[1][0]) * u, q[1][1] + (q[2][1] - q[1][1]) * u];
    const bot = [q[0][0] + (q[3][0] - q[0][0]) * u, q[0][1] + (q[3][1] - q[0][1]) * u];
    return [bot[0] + (top[0] - bot[0]) * v, bot[1] + (top[1] - bot[1]) * v];
  };

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const box = canvas.parentElement.getBoundingClientRect();
    w = Math.round(box.width); h = Math.round(box.height);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const portrait = h > w;
    f = portrait ? w * 0.85 : Math.min(w, h * 1.7) * 0.5;
    cx = w / 2; cy = h * (portrait ? 0.56 : 0.47);
    const r = rng(1984);
    cabinets = [];
    for (const side of [-1, 1]) {
      for (let i = 0; i < CAB.count; i++) {
        cabinets.push({ side, z: CAB.first + i * CAB.step, color: PALETTE[Math.floor(r() * PALETTE.length)], phase: r() * 10, game: Math.floor(r() * 4), seed: r() });
      }
    }
    cabinets.sort((a, b) => b.z - a.z); // dal fondo verso l'osservatore
    dust.length = 0;
    for (let i = 0; i < 70; i++) dust.push({ x: (r() - 0.5) * 4, y: HALL.floor + r() * 3.4, z: 2 + r() * 13, v: 0.02 + r() * 0.05, p: r() * 6 });
    buildFloor();
  }

  // pavimento in prospettiva disegnato una volta per riga (scanline) con un pattern trasformato
  function buildFloor() {
    floorLayer = document.createElement('canvas');
    floorLayer.width = canvas.width; floorLayer.height = canvas.height;
    const g = floorLayer.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const pat = g.createPattern(tile, 'repeat');
    const worldTile = 1.25; // metri per tessera
    const yStart = Math.ceil(cy + (f * -HALL.floor) / HALL.back);
    for (let y = yStart; y < h + 1; y++) {
      const z = (f * -HALL.floor) / (y - cy + 0.0001);
      const s = (f / z) * (worldTile / tile.width);           // px schermo per px tessera
      const v = ((z / worldTile) * tile.height) % tile.height;  // riga della tessera
      pat.setTransform(new DOMMatrix([s, 0, 0, s, cx, y - v * s]));
      g.fillStyle = pat; g.fillRect(0, y, w, 1.2);
    }
    // ombreggiatura: piu' scuro in lontananza e ai bordi
    const fog = g.createLinearGradient(0, yStart, 0, h);
    fog.addColorStop(0, 'rgba(6,1,20,0.97)'); fog.addColorStop(0.3, 'rgba(6,1,20,0.7)'); fog.addColorStop(1, 'rgba(6,1,20,0.4)');
    g.fillStyle = fog; g.fillRect(0, yStart, w, h - yStart);
  }

  function drawRoom(t, power) {
    // soffitto
    ctx.fillStyle = '#05010f'; ctx.fillRect(0, 0, w, h);
    const ceil = [P(-HALL.half, HALL.ceil, 0.6), P(HALL.half, HALL.ceil, 0.6), P(HALL.half, HALL.ceil, HALL.back), P(-HALL.half, HALL.ceil, HALL.back)];
    const cg = ctx.createLinearGradient(0, 0, 0, ceil[2][1]);
    cg.addColorStop(0, '#0a0320'); cg.addColorStop(1, '#170838');
    ctx.fillStyle = cg; poly(ceil); ctx.fill();
    // travi del soffitto
    ctx.strokeStyle = 'rgba(120,80,200,0.12)'; ctx.lineWidth = 1;
    for (let z = 2; z < HALL.back; z += 1.6) { const a = P(-HALL.half, HALL.ceil, z); const b = P(HALL.half, HALL.ceil, z); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }

    // pareti laterali (mattoni scuri)
    const bp = ctx.createPattern(bricks, 'repeat');
    for (const s of [-1, 1]) {
      const wall = [P(s * HALL.half, HALL.floor, 0.6), P(s * HALL.half, HALL.ceil, 0.6), P(s * HALL.half, HALL.ceil, HALL.back), P(s * HALL.half, HALL.floor, HALL.back)];
      ctx.fillStyle = '#0d0420'; poly(wall); ctx.fill();
      ctx.save(); poly(wall); ctx.clip(); ctx.globalAlpha = 0.35; ctx.fillStyle = bp; ctx.fillRect(0, 0, w, h); ctx.restore();
      // fascia al neon lungo la parete
      const a = P(s * (HALL.half - 0.01), 1.45, 1.2); const b = P(s * (HALL.half - 0.01), 1.45, HALL.back);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = rgba(s < 0 ? '#ff2bd6' : '#00f0ff', 0.55 * power); ctx.lineWidth = 2; ctx.shadowColor = s < 0 ? '#ff2bd6' : '#00f0ff'; ctx.shadowBlur = 14;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.restore();
    }

    // parete di fondo
    const back = [P(-HALL.half, HALL.floor, HALL.back), P(-HALL.half, HALL.ceil, HALL.back), P(HALL.half, HALL.ceil, HALL.back), P(HALL.half, HALL.floor, HALL.back)];
    ctx.fillStyle = '#14062e'; poly(back); ctx.fill();
    ctx.save(); poly(back); ctx.clip(); ctx.globalAlpha = 0.5; ctx.fillStyle = bp; ctx.fillRect(0, 0, w, h); ctx.restore();
    // bagliore sulla parete di fondo (dietro l'insegna)
    const [bx, by] = P(0, 0.9, HALL.back);
    const glow = ctx.createRadialGradient(bx, by, 0, bx, by, f * 0.55);
    glow.addColorStop(0, `rgba(255,43,214,${0.5 * power})`); glow.addColorStop(0.5, `rgba(120,40,255,${0.18 * power})`); glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h); ctx.restore();
    // insegna EXIT
    const [ex, ey] = P(HALL.half - 0.9, 1.6, HALL.back);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = rgba('#39ff14', 0.85 * power); ctx.shadowColor = '#39ff14'; ctx.shadowBlur = 10;
    ctx.font = `700 ${Math.max(6, f * 0.012)}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText('EXIT', ex, ey); ctx.restore();

    // pavimento
    ctx.drawImage(floorLayer, 0, 0, w, h);
  }

  function drawTubes(t, flick) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
    const tubes = [[-1.35, '#ff2bd6'], [1.35, '#00f0ff'], [0, '#b388ff']];
    tubes.forEach(([x, col], i) => {
      const p = flick[i];
      if (p <= 0) return;
      for (let z = 1.4; z < HALL.back - 0.5; z += 2.2) {
        const a = P(x, HALL.ceil - 0.02, z); const b = P(x, HALL.ceil - 0.02, z + 1.6);
        ctx.strokeStyle = rgba(col, 0.9 * p); ctx.lineWidth = Math.min(7, Math.max(1.5, (f / z) * 0.035)); ctx.shadowColor = col; ctx.shadowBlur = 18;
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
        // riflesso sul pavimento lucido
        if (z > 4.5) {
          const ra = P(x, HALL.floor + 0.001, z); const rb = P(x, HALL.floor + 0.001, z + 1.6);
          ctx.shadowBlur = 0; ctx.strokeStyle = rgba(col, 0.12 * p); ctx.lineWidth = Math.min(4, Math.max(1, (f / z) * 0.05));
          ctx.beginPath(); ctx.moveTo(ra[0], ra[1]); ctx.lineTo(rb[0], rb[1]); ctx.stroke();
        }
      }
    });
    ctx.restore();
  }

  function drawCabinet(c, t, lit) {
    const s = c.side; const fx = s * CAB.face; const z0 = c.z; const z1 = c.z + CAB.width;
    const X = (d) => s * (CAB.face + d); // d>0 verso il muro, d<0 verso il corridoio
    // fianco (piano z = z0) con profilo da cabinato classico
    const prof = [[0.05, HALL.floor], [0.05, -0.72], [-0.14, -0.66], [-0.14, -0.58], [0.12, -0.5], [0.02, 0.06], [0.02, 0.32], [CAB.depth, 0.32], [CAB.depth, HALL.floor]];
    const side = prof.map(([d, y]) => P(X(d), y, z0));
    ctx.fillStyle = '#1b0a3c'; poly(side); ctx.fill();
    // decorazione del fianco: banda colorata in diagonale
    ctx.save(); poly(side); ctx.clip();
    const sa = P(X(CAB.depth), -0.9, z0); const sb = P(X(0), 0.2, z0);
    const sg = ctx.createLinearGradient(sa[0], sa[1], sb[0], sb[1]);
    sg.addColorStop(0, rgba(c.color, 0.0)); sg.addColorStop(0.45, rgba(c.color, 0.38 * (0.4 + 0.6 * lit))); sg.addColorStop(0.55, rgba(c.color, 0.0));
    ctx.fillStyle = sg; poly(side); ctx.fill(); ctx.restore();
    ctx.strokeStyle = rgba(c.color, 0.35 + 0.5 * lit); ctx.lineWidth = Math.max(0.6, (f / z0) * 0.012); poly(side); ctx.stroke();

    // corpo frontale
    ctx.fillStyle = '#12052a'; poly(sideQuad(X(0.05), HALL.floor, 0.32, z0, z1)); ctx.fill();
    // porta gettoni con fessure rosse
    const door = sideQuad(X(0.049), -1.25, -0.9, z0 + 0.22, z1 - 0.22);
    ctx.fillStyle = '#241046'; poly(door); ctx.fill();
    for (const u of [0.3, 0.7]) {
      const a = bilerp(door, u - 0.06, 0.45); const b = bilerp(door, u + 0.06, 0.75);
      ctx.fillStyle = rgba('#ff3355', 0.25 + 0.75 * lit); ctx.fillRect(a[0], b[1], Math.max(1, b[0] - a[0]), Math.max(1, a[1] - b[1]));
    }
    // schermo (inclinato)
    const scr = [P(X(0.12), -0.5, z0 + 0.06), P(X(0.03), 0.02, z0 + 0.06), P(X(0.03), 0.02, z1 - 0.06), P(X(0.12), -0.5, z1 - 0.06)];
    ctx.fillStyle = '#05010d'; poly(scr); ctx.fill();
    if (lit > 0) drawScreen(c, scr, t, lit);
    // pannello comandi
    const panel = [P(X(-0.14), -0.62, z0), P(X(0.12), -0.5, z0), P(X(0.12), -0.5, z1), P(X(-0.14), -0.62, z1)];
    ctx.fillStyle = '#2a0f55'; poly(panel); ctx.fill();
    const pf = sideQuad(X(-0.14), -0.72, -0.62, z0, z1);
    ctx.fillStyle = rgba(c.color, 0.25 + 0.5 * lit); poly(pf); ctx.fill();
    // joystick e pulsanti
    const jb = bilerp(panel, 0.3, 0.5); const r0 = Math.max(0.8, (f / z0) * 0.025);
    ctx.fillStyle = '#ff3355'; ctx.beginPath(); ctx.arc(jb[0], jb[1] - r0, r0, 0, Math.PI * 2); ctx.fill();
    for (const u of [0.58, 0.72]) { const p = bilerp(panel, u, 0.45); ctx.fillStyle = u < 0.6 ? '#ffe100' : c.color; ctx.beginPath(); ctx.arc(p[0], p[1], r0 * 0.7, 0, Math.PI * 2); ctx.fill(); }
    // marquee luminoso
    const mq = sideQuad(X(0.02), 0.08, 0.3, z0, z1);
    const mg = ctx.createLinearGradient(mq[0][0], mq[1][1], mq[0][0], mq[0][1]);
    mg.addColorStop(0, rgba(c.color, 0.25 + 0.75 * lit)); mg.addColorStop(1, rgba('#ffffff', 0.15 + 0.6 * lit));
    ctx.fillStyle = lit > 0 ? mg : '#20103d'; poly(mq); ctx.fill();
    if (lit > 0) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const big = sideQuad(X(-0.02), 0.02, 0.38, z0 - 0.05, z1 + 0.05);
      ctx.fillStyle = rgba(c.color, 0.18 * lit); poly(big); ctx.fill(); ctx.restore();
    }
  }

  // contenuto animato dello schermo: mini "giochi" astratti diversi per ogni cabinato
  function drawScreen(c, q, t, lit) {
    const k = t + c.phase;
    ctx.save(); poly(q); ctx.clip();
    const base = PALETTE[(c.game * 3 + 1) % PALETTE.length];
    const g = ctx.createLinearGradient(q[1][0], q[1][1], q[0][0], q[0][1]);
    g.addColorStop(0, rgba(base, 0.55 * lit)); g.addColorStop(1, rgba('#0b0221', 0.9));
    ctx.fillStyle = g; poly(q); ctx.fill();
    const size = Math.max(1, Math.abs(q[2][0] - q[1][0]) * 0.09);
    ctx.fillStyle = rgba('#ffffff', 0.9 * lit);
    if (c.game === 0) { // invasori che scendono
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
        const p = bilerp(q, 0.15 + i * 0.2 + Math.sin(k) * 0.05, 0.85 - j * 0.18 - ((k * 0.05) % 0.3));
        ctx.fillRect(p[0], p[1], size, size * 0.8);
      }
    } else if (c.game === 1) { // pallina che rimbalza
      const u = 0.5 + 0.42 * Math.sin(k * 2.1); const v = 0.5 + 0.4 * Math.sin(k * 3.3);
      const p = bilerp(q, u, v); ctx.fillRect(p[0], p[1], size, size);
      const pa = bilerp(q, 0.05, 0.5 + 0.35 * Math.sin(k * 2)); ctx.fillRect(pa[0], pa[1] - size * 2, size * 0.7, size * 4);
    } else if (c.game === 2) { // barre di caricamento
      for (let i = 0; i < 5; i++) {
        const a = bilerp(q, 0.1, 0.15 + i * 0.16); const b = bilerp(q, 0.1 + 0.8 * (0.5 + 0.5 * Math.sin(k * 1.7 + i)), 0.15 + i * 0.16);
        ctx.fillStyle = rgba(PALETTE[i], 0.85 * lit); ctx.fillRect(a[0], a[1], Math.max(1, b[0] - a[0]), Math.max(1, size * 0.8));
      }
    } else { // starfield
      for (let i = 0; i < 7; i++) {
        const u = (i * 0.137 + c.seed) % 1; const v = (1 - ((k * 0.25 + i * 0.31) % 1));
        const p = bilerp(q, u, v); ctx.fillRect(p[0], p[1], size * 0.6, size * 0.6);
      }
    }
    // scanline e riflesso del vetro
    ctx.globalCompositeOperation = 'lighter';
    const rf = ctx.createLinearGradient(q[1][0], q[1][1], q[3][0], q[3][1]);
    rf.addColorStop(0, 'rgba(255,255,255,0.12)'); rf.addColorStop(0.4, 'rgba(255,255,255,0)');
    ctx.fillStyle = rf; poly(q); ctx.fill();
    ctx.restore();
  }

  // luce degli schermi che si riversa sul pavimento
  function drawSpill(c, lit, t) {
    if (lit <= 0) return;
    const s = c.side; const zc = c.z + CAB.width / 2;
    const pulse = 0.8 + 0.2 * Math.sin(t * 2 + c.phase);
    const a = P(s * (CAB.face - 0.1), HALL.floor, zc);
    const b = P(s * (CAB.face - 1.05), HALL.floor, zc);
    const rad = Math.abs(b[0] - a[0]);
    const g = ctx.createRadialGradient(a[0], a[1], 0, a[0], a[1], rad);
    g.addColorStop(0, rgba(c.color, 0.2 * lit * pulse)); g.addColorStop(1, rgba(c.color, 0));
    ctx.fillStyle = g;
    ctx.save(); ctx.translate(a[0], a[1]); ctx.scale(1, 0.22); ctx.beginPath(); ctx.arc(0, 0, rad, 0, Math.PI * 2); ctx.restore(); ctx.fill();
  }

  function drawCones(power) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const z of [3.2, 6.5, 10]) {
      const top = P(0, HALL.ceil, z); const bl = P(-1.3, HALL.floor, z); const br = P(1.3, HALL.floor, z);
      const g = ctx.createLinearGradient(0, top[1], 0, bl[1]);
      g.addColorStop(0, `rgba(200,150,255,${0.13 * power})`); g.addColorStop(1, 'rgba(200,150,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(top[0] - 4, top[1]); ctx.lineTo(top[0] + 4, top[1]); ctx.lineTo(br[0], br[1]); ctx.lineTo(bl[0], bl[1]); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  function drawDust(t, power) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const d of dust) {
      const y = HALL.floor + ((d.y - HALL.floor + t * d.v) % 3.5);
      const p = P(d.x + Math.sin(t * 0.3 + d.p) * 0.1, y, d.z);
      const a = (0.25 + 0.35 * Math.sin(t + d.p)) * power;
      ctx.fillStyle = `rgba(255,220,255,${a})`; ctx.fillRect(p[0], p[1], 1.4, 1.4);
    }
    ctx.restore();
  }

  // curve di accensione (sfarfallio realistico dei neon)
  const flickerOn = (t, start) => {
    const x = t - start;
    if (x < 0) return 0;
    if (x > 0.55) return 1;
    return [0.9, 0, 0, 0.6, 0, 1, 0.3, 1][Math.floor(x / 0.07)] ?? 1;
  };

  function frame(ts) {
    if (t0 === null) t0 = ts;
    const t = reduced ? 10 : (ts - t0) / 1000;
    const power = Math.min(1, Math.max(0, (t - 0.1) / 1.2));
    const tubes = [flickerOn(t, 0.15), flickerOn(t, 0.35), flickerOn(t, 0.55)];
    // tubo centrale che ogni tanto sfarfalla
    if (t > 2 && Math.sin(t * 0.7) > 0.985) tubes[2] = Math.random() < 0.5 ? 0.2 : 1;

    drawRoom(t, power);
    drawTubes(t, tubes);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const nCab = cabinets.length;
    // accensione dei cabinati dal fondo verso l'osservatore
    const lits = cabinets.map((c, i) => flickerOn(t, 0.7 + (i / nCab) * 1.1));
    cabinets.forEach((c, i) => drawSpill(c, lits[i], t));
    ctx.restore();
    drawCones(power);
    cabinets.forEach((c, i) => drawCabinet(c, t, lits[i]));
    drawDust(t, power);

    // vignettatura e foschia in alto
    const vg = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.3, cx, cy, Math.max(w, h) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(3,0,10,0.78)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);

    if (!readyFired && t > 1.9) { readyFired = true; onReady?.(); }
    if (!reduced) requestAnimationFrame(frame);
  }

  window.addEventListener('resize', resize);
  resize();
  if (reduced) onReady?.();
  requestAnimationFrame(frame);
}
