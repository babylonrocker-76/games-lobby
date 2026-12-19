// Disegno "da flipper vero" per rampe, circuiti e guide dei tavoli (ARMATA STELLARE, FRONTE DI FUOCO).
// - smoothPath: trasforma i punti di controllo di un percorso in una curva morbida (Catmull-Rom centripeta),
//   ricampionata ogni pochi pixel: la usano sia il disegno sia la pallina che corre sulla rampa.
// - drawRamp: rampa sopraelevata in plastica trasparente con due binari cromati, ombra sul piano e
//   staffe di sostegno; dove il percorso si incrocia (giro della morte) il tratto successivo passa sopra.
// - drawGuides: muri e guide del tavolo come profilati metallici continui, con curve raccordate.
const TAU = Math.PI * 2;

// curva centripeta (alpha 0.5): niente occhielli ne' sbavature nei tratti stretti
export function smoothPath(pts, step = 5) {
  const p = pts.filter((q, i) => !i || Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]) > 0.5);
  if (p.length < 3) return p.map((q) => [q[0], q[1]]);
  const ext = [
    [2 * p[0][0] - p[1][0], 2 * p[0][1] - p[1][1]],
    ...p,
    [2 * p[p.length - 1][0] - p[p.length - 2][0], 2 * p[p.length - 1][1] - p[p.length - 2][1]],
  ];
  const out = [[p[0][0], p[0][1]]];
  for (let i = 1; i < ext.length - 2; i++) {
    const [p0, p1, p2, p3] = [ext[i - 1], ext[i], ext[i + 1], ext[i + 2]];
    const kt = (a, b) => Math.max(1e-4, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])));
    const t0 = 0; const t1 = t0 + kt(p0, p1); const t2 = t1 + kt(p1, p2); const t3 = t2 + kt(p2, p3);
    const n = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let k = 1; k <= n; k++) {
      const t = t1 + ((t2 - t1) * k) / n;
      const lerp = (a, b, ta, tb) => [
        ((tb - t) / (tb - ta)) * a[0] + ((t - ta) / (tb - ta)) * b[0],
        ((tb - t) / (tb - ta)) * a[1] + ((t - ta) / (tb - ta)) * b[1],
      ];
      const a1 = lerp(p0, p1, t0, t1); const a2 = lerp(p1, p2, t1, t2); const a3 = lerp(p2, p3, t2, t3);
      const b1 = lerp(a1, a2, t0, t2); const b2 = lerp(a2, a3, t1, t3);
      out.push(lerp(b1, b2, t1, t2));
    }
  }
  return out;
}

// punto a una frazione della lunghezza (ricerca binaria: i percorsi morbidi hanno centinaia di punti)
export function pathTool(path) {
  const len = [0];
  for (let i = 1; i < path.length; i++) len.push(len[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  const total = len[len.length - 1] || 1;
  return (f) => {
    const d = Math.max(0, Math.min(1, f)) * total;
    let lo = 1; let hi = len.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (len[mid] < d) lo = mid + 1; else hi = mid; }
    const i = lo;
    const t = (d - len[i - 1]) / (len[i] - len[i - 1] || 1);
    return [path[i - 1][0] + (path[i][0] - path[i - 1][0]) * t, path[i - 1][1] + (path[i][1] - path[i - 1][1]) * t];
  };
}

function normals(path) {
  return path.map((_, i) => {
    const [nx, ny] = path[Math.min(i + 1, path.length - 1)]; const [qx, qy] = path[Math.max(i - 1, 0)];
    const dx = nx - qx; const dy = ny - qy; const l = Math.hypot(dx, dy) || 1;
    return [-dy / l, dx / l];
  });
}
export function tracePath(g, path, off = 0, nrm = null) {
  const n = off ? nrm || normals(path) : null;
  g.beginPath();
  path.forEach(([x, y], i) => {
    const px = off ? x + n[i][0] * off : x; const py = off ? y + n[i][1] * off : y;
    if (i) g.lineTo(px, py); else g.moveTo(px, py);
  });
}

function segCross(a, b, c, d) {
  const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}
// spezza il percorso dove si incrocia, cosi' il tratto che arriva dopo si disegna sopra (cavalcavia)
function splitAtCrossings(path, gap) {
  const pieces = [];
  let rest = path;
  for (let guard = 0; guard < 6; guard++) {
    let hit = null;
    for (let j = 1; j < rest.length && !hit; j++) {
      for (let i = 1; i < j - gap; i++) {
        if (segCross(rest[i - 1], rest[i], rest[j - 1], rest[j])) { hit = [i, j]; break; }
      }
    }
    if (!hit) break;
    const m = Math.floor((hit[0] + hit[1]) / 2);
    pieces.push(rest.slice(0, m + 1));
    rest = rest.slice(m);
  }
  pieces.push(rest);
  return pieces;
}

function rgbOf(color) {
  const h = color.replace('#', '');
  return [0, 2, 4].map((k) => parseInt(h.slice(k, k + 2), 16)).join(',');
}

// ogni tratto si disegna su un foglio a parte: i binari sono il bordo di un tratto spesso svuotato al
// centro (curve sempre pulite, anche nei giri stretti), poi la plastica trasparente riempie la canalina
let sheet = null;
function sheetFor(g) {
  const { width, height } = g.canvas;
  if (!sheet) sheet = document.createElement('canvas');
  if (sheet.width !== width || sheet.height !== height) { sheet.width = width; sheet.height = height; }
  const o = sheet.getContext('2d');
  o.setTransform(1, 0, 0, 1, 0, 0); o.clearRect(0, 0, width, height);
  o.setTransform(g.getTransform());
  return o;
}

function rampPiece(g, path, nrm, w, color, rgb, opts, first) {
  if (path.length < 2) return;
  const cap = first ? 'round' : 'butt';
  // ombra sul piano di gioco: la rampa e' sollevata
  g.save(); g.lineCap = cap; g.lineJoin = 'round';
  g.shadowColor = 'rgba(0,0,0,0.75)'; g.shadowBlur = 10; g.shadowOffsetX = 6; g.shadowOffsetY = 9;
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = w * 2 + 4;
  tracePath(g, path.slice(first ? 0 : Math.min(3, path.length - 2))); g.stroke();
  g.restore();
  const o = sheetFor(g);
  o.lineCap = cap; o.lineJoin = 'round';
  const band = (width, style, glowCol = null) => {
    if (glowCol) { o.shadowColor = glowCol; o.shadowBlur = 9; }
    o.strokeStyle = style; o.lineWidth = width; tracePath(o, path); o.stroke();
    o.shadowBlur = 0;
  };
  // binari cromati: profilo scuro, anima colorata, filo di luce
  band(w * 2 + 6, 'rgba(6,8,14,0.92)');
  band(w * 2 + 3.4, `rgba(${rgb},0.95)`, color);
  band(w * 2 + 0.9, 'rgba(255,255,255,0.88)');
  band(w * 2 - 0.5, `rgba(${rgb},0.95)`);
  // svuota la canalina
  o.globalCompositeOperation = 'destination-out';
  band(w * 2 - 3, '#000');
  o.globalCompositeOperation = 'source-over';
  // plastica trasparente, piu' scura al centro, con un riflesso lucido
  band(w * 2 - 3, `rgba(${rgb},0.18)`);
  band(w * 2 - 9, 'rgba(8,10,20,0.2)');
  band(w * 0.8, `rgba(${rgb},0.1)`);
  band(2.2, 'rgba(255,255,255,0.07)');
  // nervature trasversali che seguono la curva
  o.lineCap = 'round'; o.strokeStyle = `rgba(${rgb},0.32)`; o.lineWidth = 1.1;
  let acc = 0;
  for (let i = 1; i < path.length; i++) {
    acc += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
    if (acc < opts.rib) continue;
    acc = 0;
    const [x, y] = path[i]; const [nx, ny] = nrm[i];
    o.beginPath(); o.moveTo(x - nx * (w - 3), y - ny * (w - 3)); o.lineTo(x + nx * (w - 3), y + ny * (w - 3)); o.stroke();
  }
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(sheet, 0, 0); g.restore();
}

// rampa sopraelevata completa. opts: w (mezza larghezza), rib (passo nervature), posts (passo staffe)
export function drawRamp(g, path, color, opts = {}) {
  const w = opts.w ?? 15;
  const rgb = opts.rgb || rgbOf(color);
  const o = { rib: opts.rib ?? 14, posts: opts.posts ?? 150 };
  g.save();
  const pieces = splitAtCrossings(path, Math.ceil((w * 3) / 5));
  pieces.forEach((pc, k) => rampPiece(g, pc, normals(pc), w, color, rgb, o, k === 0));
  // staffe di sostegno: piccoli perni cromati sui binari
  const nrm = normals(path);
  let acc = o.posts * 0.5;
  for (let i = 1; i < path.length - 1; i++) {
    acc += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
    if (acc < o.posts) continue;
    // i perni vanno solo sui tratti quasi dritti, non dentro i giri stretti
    const a = path[Math.max(0, i - 4)]; const b = path[i]; const c = path[Math.min(path.length - 1, i + 4)];
    let turn = Math.abs(Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]));
    if (turn > Math.PI) turn = TAU - turn;
    if (turn > 0.25) continue;
    acc = 0;
    for (const s of [-1, 1]) {
      const x = path[i][0] + nrm[i][0] * (w + 1.5) * s; const y = path[i][1] + nrm[i][1] * (w + 1.5) * s;
      const gr = g.createRadialGradient(x - 1, y - 1, 0.3, x, y, 3.6);
      gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.45, '#9aa6b8'); gr.addColorStop(1, '#2a303c');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, 3.4, 0, TAU); g.fill();
    }
  }
  // imbocco: bordino d'ingresso in metallo
  if (opts.mouth !== false && path.length > 2) {
    const [x, y] = path[0]; const [nx, ny] = nrm[0];
    g.lineCap = 'round'; g.strokeStyle = 'rgba(6,8,14,0.9)'; g.lineWidth = 6;
    g.beginPath(); g.moveTo(x - nx * w, y - ny * w); g.lineTo(x + nx * w, y + ny * w); g.stroke();
    g.strokeStyle = '#c8d2e0'; g.lineWidth = 2.5; g.stroke();
    g.strokeStyle = `rgba(${rgb},0.9)`; g.lineWidth = 1; g.stroke();
  }
  g.restore();
}

// guida (corsia, orbita) disegnata sul piano: tratteggio morbido
export function drawLaneGuide(g, path, color, alpha = 0.35) {
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  g.setLineDash([2, 8]); g.strokeStyle = color; g.globalAlpha = alpha; g.lineWidth = 2.4;
  tracePath(g, path); g.stroke();
  g.restore();
}

// catene di segmenti contigui -> profilati continui con angoli morbidi dove la curva e' dolce
function chains(segs) {
  const out = [];
  const near = (ax, ay, bx, by) => Math.abs(ax - bx) < 0.6 && Math.abs(ay - by) < 0.6;
  for (const s of segs) {
    if (s.kind === 'gate') continue;
    const last = out[out.length - 1];
    if (last && last.kind === s.kind) {
      const [ex, ey] = last.pts[last.pts.length - 1];
      if (near(ex, ey, s.x1, s.y1)) { last.pts.push([s.x2, s.y2]); continue; }
    }
    out.push({ kind: s.kind, pts: [[s.x1, s.y1], [s.x2, s.y2]] });
  }
  return out;
}
function traceChain(g, pts, dx = 0, dy = 0) {
  g.beginPath();
  g.moveTo(pts[0][0] + dx, pts[0][1] + dy);
  for (let i = 1; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i - 1]; const [bx, by] = pts[i]; const [cx, cy] = pts[i + 1];
    const a1 = Math.atan2(by - ay, bx - ax); const a2 = Math.atan2(cy - by, cx - bx);
    let turn = Math.abs(a2 - a1); if (turn > Math.PI) turn = TAU - turn;
    if (turn < 0.6) {
      // curva: raccordo morbido passando per i punti medi
      g.quadraticCurveTo(bx + dx, by + dy, (bx + cx) / 2 + dx, (by + cy) / 2 + dy);
    } else {
      // spigolo vero (slingshot, imbocchi): raccordo piccolo e stretto
      const r = Math.min(6, Math.hypot(bx - ax, by - ay) / 2, Math.hypot(cx - bx, cy - by) / 2);
      g.arcTo(bx + dx, by + dy, cx + dx, cy + dy, r);
    }
  }
  const [lx, ly] = pts[pts.length - 1];
  g.lineTo(lx + dx, ly + dy);
}

// muri del tavolo: profilato metallico con ombra, anima al neon e filo di luce
export function drawGuides(g, segs, color, slingColor, core = '#ffffff', slingCore = '#ffffff') {
  const list = chains(segs);
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  // ombra portata sul piano
  g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 8;
  for (const c of list) { traceChain(g, c.pts, 2.5, 3.5); g.stroke(); }
  // base scura del profilato
  g.strokeStyle = '#0a0d16'; g.lineWidth = 7.5;
  for (const c of list) { traceChain(g, c.pts); g.stroke(); }
  // anima colorata con alone
  for (const c of list) {
    const col = c.kind === 'sling' ? slingColor : color;
    g.shadowColor = col; g.shadowBlur = 12; g.strokeStyle = col; g.lineWidth = c.kind === 'sling' ? 5 : 4.2;
    traceChain(g, c.pts); g.stroke();
  }
  g.shadowBlur = 0;
  // riflesso metallico: filo chiaro leggermente spostato verso la luce (in alto a sinistra)
  for (const c of list) {
    g.strokeStyle = c.kind === 'sling' ? slingCore : core; g.globalAlpha = 0.9; g.lineWidth = 1.3;
    traceChain(g, c.pts, -0.6, -0.8); g.stroke();
  }
  g.globalAlpha = 1;
  // rivetti alle estremita' dei profilati
  for (const c of list) {
    for (const [x, y] of [c.pts[0], c.pts[c.pts.length - 1]]) {
      const gr = g.createRadialGradient(x - 0.8, y - 0.8, 0.2, x, y, 3.4);
      gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.5, '#a9b3c4'); gr.addColorStop(1, '#30364a');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, 3.2, 0, TAU); g.fill();
    }
  }
  g.restore();
}
