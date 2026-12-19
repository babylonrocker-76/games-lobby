// ULTIMO BASTIONE - i quattro boss, composti da pezzi animati: zampe che camminano, torrette che
// mirano all'eroe, ali che battono, anelli che ruotano, reattori che pulsano. Ogni pezzo e' uno sprite in
// cache (disegnato una volta sola); il movimento si fa al volo, quindi resta leggero anche sui telefoni.
import { sprite, blit, light, glowDot } from './bastione-art.js?v=5';

const TAU = Math.PI * 2;

// ------------------------------ primitive -------------------------------------
function poly(g, pts, fill, stroke, lw = 1) {
  g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
}
const mirrorPts = (pts) => pts.map(([x, y]) => [-x, y]);
function circ(g, x, y, r, fill) { g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
function ell(g, x, y, rx, ry, fill, rot = 0) { g.fillStyle = fill; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); g.fill(); }
function lin(g, x0, y0, x1, y1, stops) { const gr = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, c]) => gr.addColorStop(o, c)); return gr; }
function rad(g, x, y, r, stops) { const gr = g.createRadialGradient(x - r * 0.25, y - r * 0.3, r * 0.05, x, y, r); stops.forEach(([o, c]) => gr.addColorStop(o, c)); return gr; }
function glow(g, color, blur, fn) { g.save(); g.shadowColor = color; g.shadowBlur = blur; fn(); g.restore(); }
function gline(g, pts, color, lw = 1.5, blur = 8) {
  glow(g, color, blur, () => {
    g.strokeStyle = color; g.lineWidth = lw; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
  });
}
function rivets(g, pts, r = 1.1) { for (const [x, y] of pts) { circ(g, x, y, r, '#0a0d14'); circ(g, x - 0.3, y - 0.3, r * 0.5, '#9aa8c4'); } }
function panelLines(g, lines, color = 'rgba(0,0,0,0.55)') { g.strokeStyle = color; g.lineWidth = 1; g.beginPath(); for (const [a, b, c, d] of lines) { g.moveTo(a, b); g.lineTo(c, d); } g.stroke(); }
function stripes(g, x, y, w, h) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = '#f0c020'; g.fillRect(x, y, w, h); g.fillStyle = '#141414';
  for (let k = -h; k < w; k += 6) { g.beginPath(); g.moveTo(x + k, y + h); g.lineTo(x + k + 3, y + h); g.lineTo(x + k + 3 + h, y); g.lineTo(x + k + h, y); g.fill(); }
  g.restore();
}
const steel = (g, x0, y0, x1, y1) => lin(g, x0, y0, x1, y1, [[0, '#7c8aa8'], [0.45, '#3a4560'], [1, '#141a28']]);

// =============================== COLOSSO MECCANICO ===============================
const golemLeg = () => sprite('bg:leg', 40, 70, (g) => {
  // coscia, ginocchio con pistone, piede artigliato (punta verso il basso dello sprite)
  poly(g, [[-9, -32], [9, -32], [7, -4], [-7, -4]], steel(g, -9, 0, 9, 0), '#9aa8c4', 0.8);
  g.fillStyle = '#1a2030'; g.fillRect(-2, -30, 4, 24);
  g.fillStyle = '#b0bcd4'; g.fillRect(-1, -28, 2, 20);
  circ(g, 0, -2, 7, '#232a3c'); circ(g, 0, -2, 4, '#5a6680');
  glow(g, '#ffb020', 6, () => circ(g, 0, -2, 1.6, '#ffb020'));
  poly(g, [[-6, 2], [6, 2], [8, 22], [-8, 22]], steel(g, -8, 0, 8, 0), '#9aa8c4', 0.8);
  poly(g, [[-12, 22], [12, 22], [14, 30], [-14, 30]], '#1a2030', '#6a7898', 0.8);
  for (const x of [-11, 0, 11]) poly(g, [[x - 3, 30], [x + 3, 30], [x, 35]], '#c8d0e0');
});
const golemHull = () => sprite('bg:hull', 150, 140, (g) => {
  const hull = [[-46, -52], [46, -52], [62, -16], [56, 34], [34, 56], [-34, 56], [-56, 34], [-62, -16]];
  poly(g, hull.map(([x, y]) => [x * 1.04, y * 1.04 + 4]), 'rgba(0,0,0,0.5)');
  poly(g, hull, steel(g, 0, -52, 0, 56), '#a8b6d0', 1.4);
  // piastre superiori
  poly(g, [[-36, -44], [36, -44], [46, -16], [-46, -16]], lin(g, 0, -44, 0, -16, [[0, '#8896b4'], [1, '#3a4560']]), '#b8c4dc', 0.8);
  poly(g, [[-46, -12], [-22, -12], [-26, 30], [-48, 26]], '#2e3850', '#6a7898', 0.8);
  poly(g, mirrorPts([[-46, -12], [-22, -12], [-26, 30], [-48, 26]]), '#2e3850', '#6a7898', 0.8);
  // griglie di sfogo
  for (const sx of [-1, 1]) for (let k = 0; k < 6; k++) { g.fillStyle = '#0a0d14'; g.fillRect(sx * 36 - 6, -6 + k * 5, 12, 2.2); }
  panelLines(g, [[-36, -30, 36, -30], [0, -44, 0, -16], [-56, 0, -48, 0], [56, 0, 48, 0], [-30, 44, 30, 44]]);
  rivets(g, [[-40, -40], [40, -40], [-52, -14], [52, -14], [-50, 30], [50, 30], [-30, 50], [30, 50], [-20, -20], [20, -20]]);
  stripes(g, -30, 46, 60, 6);
  // alloggiamento del reattore
  circ(g, 0, 10, 22, '#0c1018'); circ(g, 0, 10, 19, '#1e2434');
  g.strokeStyle = '#4a5672'; g.lineWidth = 3;
  for (let k = 0; k < 8; k++) { const a = k * TAU / 8; g.beginPath(); g.moveTo(Math.cos(a) * 12, 10 + Math.sin(a) * 12); g.lineTo(Math.cos(a) * 19, 10 + Math.sin(a) * 19); g.stroke(); }
  // cabina (verso il basso = verso le mura)
  poly(g, [[-18, 40], [18, 40], [14, 62], [-14, 62]], steel(g, -18, 40, 18, 62), '#b8c4dc', 1);
  poly(g, [[-12, 50], [12, 50], [10, 56], [-10, 56]], '#05060a');
  // antenne
  g.strokeStyle = '#8a98b4'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-40, -48); g.lineTo(-46, -66); g.moveTo(38, -48); g.lineTo(42, -62); g.stroke();
  glow(g, '#ff3048', 6, () => { circ(g, -46, -66, 1.6, '#ff3048'); circ(g, 42, -62, 1.6, '#ff3048'); });
});
const golemCore = () => sprite('bg:core', 40, 40, (g) => {
  circ(g, 0, 0, 14, rad(g, 0, 0, 14, [[0, '#ffffff'], [0.35, '#ffe0a0'], [0.7, '#ff8a1f'], [1, '#a02a00']]));
});
const golemMortar = () => sprite('bg:mortar', 36, 52, (g) => {
  circ(g, 0, 6, 14, '#141a28'); circ(g, 0, 6, 12, steel(g, -12, 0, 12, 0));
  rivets(g, [[-8, 0], [8, 0], [-8, 12], [8, 12]], 0.9);
  for (const sx of [-1, 1]) { poly(g, [[sx * 7 - 3.5, 4], [sx * 7 + 3.5, 4], [sx * 7 + 3, -20], [sx * 7 - 3, -20]], steel(g, sx * 7 - 3, 0, sx * 7 + 3, 0), '#a8b6d0', 0.6); circ(g, sx * 7, -20, 2.4, '#05060a'); }
  glow(g, '#ffb020', 8, () => { g.fillStyle = '#ffb020'; g.fillRect(-2, 8, 4, 2); });
});
function drawGolem(ctx, f, t, hero, fx) {
  const walking = f.state === 'walk';
  const ph = walking ? t * 5 : 0;
  const x = f.x; const y = f.y + (f.bump ? Math.sin((f.bump / 0.3) * Math.PI) * 6 : 0);
  // ombra
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.beginPath(); ctx.ellipse(x, y + 30, 82, 30, 0, 0, TAU); ctx.fill();
  // zampe: coppie diagonali sfasate
  const legs = [[-58, -36, -0.5, 0], [58, -36, 0.5, Math.PI], [-60, 36, -2.6, Math.PI], [60, 36, 2.6, 0]];
  for (const [lx, ly, rot, off] of legs) {
    const st = Math.sin(ph + off);
    blit(ctx, golemLeg(), x + lx, y + ly + st * 5, { rot: rot + st * 0.12 });
  }
  blit(ctx, golemHull(), x, y);
  // reattore pulsante
  const pulse = 0.75 + Math.sin(t * 6) * 0.25;
  blit(ctx, golemCore(), x, y + 10, { sc: 0.85 + pulse * 0.2 });
  fx.light(x, y + 10, 90 * pulse, '#ff8a1f', 0.6);
  // mortai che mirano all'eroe
  for (const sx of [-1, 1]) {
    const mx = x + sx * 32; const my = y - 30;
    const a = Math.atan2(hero.x - mx, -(hero.y - my));
    blit(ctx, golemMortar(), mx, my, { rot: a + Math.PI });
  }
  // visore che scansiona
  const vx = Math.sin(t * 2.2) * 8;
  blit(ctx, glowDot('#ff3048', 3), x + vx, y + 53, { add: true });
  if (f.hp < f.max * 0.5) fx.damaged(x, y, 50);
}

// =============================== MADRE ALVEARE ===============================
const queenWing = (big) => sprite(`bq:wing:${big}`, 130, 60, (g) => {
  // ala a membrana: radice a sinistra (0), punta a destra
  g.translate(-60, 0);
  const L = big ? 118 : 96; const Hh = big ? 26 : 20;
  g.beginPath(); g.moveTo(0, -4); g.bezierCurveTo(L * 0.3, -Hh * 1.3, L * 0.8, -Hh, L, -2); g.bezierCurveTo(L * 0.85, Hh * 0.6, L * 0.35, Hh, 0, 5); g.closePath();
  g.fillStyle = lin(g, 0, 0, L, 0, [[0, 'rgba(90,40,160,0.85)'], [1, 'rgba(40,10,80,0.35)']]); g.fill();
  g.strokeStyle = 'rgba(200,140,255,0.5)'; g.lineWidth = 1; g.stroke();
  for (const [a, b, c, d] of [[2, -2, L * 0.95, -3], [6, 1, L * 0.7, Hh * 0.55], [20, -6, L * 0.55, -Hh * 0.95], [L * 0.45, -Hh * 0.8, L * 0.6, Hh * 0.5]]) gline(g, [[a, b], [c, d]], '#c45dff', 0.9, 6);
  for (let k = 0; k < 4; k++) glow(g, '#ff3df2', 6, () => circ(g, L * (0.3 + k * 0.15), -Hh * 0.25 + (k % 2) * 6, 1.4, '#ff8af8'));
});
const queenSeg = (i) => sprite(`bq:seg:${i}`, 70, 34, (g) => {
  const w = 30 - i * 3.5; const h = 14 - i * 0.8;
  ell(g, 0, 0, w, h, rad(g, 0, 0, w, [[0, '#7a52b0'], [0.6, '#2c1650'], [1, '#0c0418']]));
  gline(g, [[-w * 0.8, h * 0.35], [0, h * 0.8], [w * 0.8, h * 0.35]], '#ff6af4', 1.6, 8);
  for (const sx of [-1, 1]) poly(g, [[sx * w * 0.5, -h * 0.6], [sx * (w * 0.5 + 4), -h - 4], [sx * (w * 0.5 + 5), -h * 0.5]], '#d8c8f0');
});
const queenThorax = () => sprite('bq:thorax', 80, 70, (g) => {
  ell(g, 0, 0, 26, 22, rad(g, 0, 0, 26, [[0, '#8a62c8'], [0.6, '#341a60'], [1, '#0e0420']]));
  poly(g, [[-18, -14], [18, -14], [10, 8], [-10, 8]], 'rgba(255,255,255,0.06)', 'rgba(200,160,255,0.4)', 0.8);
  for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) {
    g.strokeStyle = '#140828'; g.lineWidth = 3.5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(sx * 18, -6 + k * 8); g.lineTo(sx * 32, -2 + k * 10); g.lineTo(sx * 36, 10 + k * 8); g.stroke();
    g.strokeStyle = '#6a4aa0'; g.lineWidth = 1; g.stroke();
  }
  glow(g, '#ff3df2', 10, () => { g.fillStyle = '#ff6af4'; g.fillRect(-1.5, -16, 3, 22); });
});
const queenHead = () => sprite('bq:head', 70, 64, (g) => {
  ell(g, 0, 0, 17, 15, rad(g, 0, 0, 17, [[0, '#7a52b0'], [0.6, '#2c1650'], [1, '#0c0418']]));
  // corona d'aculei
  glow(g, '#ff3df2', 12, () => poly(g, [[-16, -6], [-14, -20], [-8, -10], [0, -24], [8, -10], [14, -20], [16, -6]], '#ff74f4'));
  for (const [x, y, r] of [[-7, 2, 3], [7, 2, 3], [-12, 6, 2], [12, 6, 2], [-3, 8, 1.6], [3, 8, 1.6]]) glow(g, '#ff3df2', 8, () => { circ(g, x, y, r, '#ff3df2'); circ(g, x, y, r * 0.4, '#fff'); });
});
const queenMandible = () => sprite('bq:mand', 20, 30, (g) => {
  poly(g, [[-3, -10], [4, -8], [6, 6], [0, 14], [-2, 4]], lin(g, 0, -10, 0, 14, [[0, '#e8e0ff'], [1, '#8a7aa8']]), '#4a3a68', 0.8);
});
const eggSac = () => sprite('bq:egg', 24, 24, (g) => {
  glow(g, '#7dff3a', 12, () => ell(g, 0, 0, 7, 9, rad(g, 0, 0, 9, [[0, '#f0ffc0'], [0.5, '#7dff3a'], [1, 'rgba(30,90,10,0.9)']])));
});
function drawQueen(ctx, f, t, hero, fx) {
  const x = f.x; const y = f.y;
  const flap = Math.sin(t * 16);
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(x + 18, y + 90, 90, 20, 0, 0, TAU); ctx.fill();
  // ali (dietro): battono scalando in larghezza
  for (const [big, dy, base] of [[1, -6, -0.25], [0, 14, 0.25]]) {
    for (const sx of [-1, 1]) {
      ctx.save(); ctx.translate(x + sx * 14, y + dy); ctx.scale(sx * (0.75 + flap * 0.25), 1); ctx.rotate(base + flap * 0.12);
      blit(ctx, queenWing(big), 60, 0, { alpha: 0.95 });
      ctx.restore();
    }
  }
  // addome che ondeggia (in alto, dietro al corpo)
  for (let i = 4; i >= 0; i--) {
    const sy = y - 24 - i * 16; const sx = x + Math.sin(t * 2 + i * 0.7) * (i * 2.2);
    blit(ctx, queenSeg(i), sx, sy);
  }
  // sacche d'uova pulsanti
  for (const [ex, ey, ph] of [[-16, -40, 0], [16, -40, 1.5], [0, -70, 3]]) {
    const p = 0.85 + Math.sin(t * 4 + ph) * 0.2;
    blit(ctx, eggSac(), x + ex + Math.sin(t * 2 + 1) * 3, y + ey, { sc: p });
    fx.light(x + ex, y + ey, 40 * p, '#7dff3a', 0.3);
  }
  blit(ctx, queenThorax(), x, y + 6);
  // mandibole che si aprono e chiudono
  const m = 0.25 + Math.abs(Math.sin(t * 3)) * 0.35;
  for (const sx of [-1, 1]) { ctx.save(); ctx.translate(x + sx * 7, y + 40); ctx.scale(sx, 1); ctx.rotate(-m); blit(ctx, queenMandible(), 2, 8); ctx.restore(); }
  blit(ctx, queenHead(), x, y + 30);
  fx.light(x, y + 26, 70, '#ff3df2', 0.4);
  if (f.hp < f.max * 0.5) fx.damaged(x, y, 40);
}

// =============================== BEHEMOTH ===============================
const behBody = () => sprite('bb:body', 150, 150, (g) => {
  ell(g, 0, 6, 60, 62, 'rgba(0,0,0,0.5)');
  ell(g, 0, 0, 56, 58, rad(g, 0, 0, 58, [[0, '#6a5060'], [0.55, '#2a1824'], [1, '#0a0408']]));
  // placche dorsali corazzate a scaglie
  for (let i = -3; i <= 3; i++) {
    const yy = -8 + i * 13; const w = 46 - Math.abs(i) * 6;
    g.beginPath(); g.ellipse(0, yy, w, 11, 0, Math.PI, TAU); g.closePath();
    g.fillStyle = lin(g, 0, yy - 11, 0, yy, [[0, '#7a6276'], [1, '#2e1e2c']]); g.fill();
    g.strokeStyle = '#08040a'; g.lineWidth = 2.5; g.stroke();
    g.strokeStyle = 'rgba(220,190,210,0.35)'; g.lineWidth = 0.8; g.beginPath(); g.ellipse(0, yy, w - 2, 9, 0, Math.PI * 1.15, Math.PI * 1.85); g.stroke();
  }
  // spine
  for (let i = -4; i <= 4; i++) poly(g, [[-4, -50 + Math.abs(i) * 2 + i * 10], [0, -62 + Math.abs(i) * 2 + i * 10], [4, -50 + Math.abs(i) * 2 + i * 10]], '#d8c8d0', '#4a3a48', 0.6);
  // sfoghi laterali (si accendono a runtime)
  for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) { g.fillStyle = '#05020a'; g.fillRect(sx * 44 - 4, -20 + k * 12, 8, 4); }
});
const behHead = () => sprite('bb:head', 120, 90, (g) => {
  ell(g, 0, 0, 30, 24, rad(g, 0, 0, 30, [[0, '#7a5868'], [0.6, '#2e1a28'], [1, '#0a0408']]));
  poly(g, [[-20, -14], [20, -14], [14, 6], [-14, 6]], '#4a3242', '#8a6a80', 0.8);
  rivets(g, [[-14, -10], [14, -10], [-10, 2], [10, 2]], 0.9);
  // corna d'energia
  for (const sx of [-1, 1]) glow(g, '#ff5a3a', 16, () => poly(g, [[sx * 18, -6], [sx * 54, -30], [sx * 46, -16], [sx * 24, 8]], lin(g, sx * 18, 0, sx * 54, 0, [[0, '#ffd0b0'], [1, '#ff3a1a']])));
  poly(g, [[-8, 18], [0, 34], [8, 18]], '#e8d8e0', '#4a3a48', 0.8);
  for (const sx of [-1, 1]) glow(g, '#ff2b1a', 10, () => { ell(g, sx * 12, 2, 4.5, 2.6, '#ff2b1a', sx * 0.3); circ(g, sx * 12, 2, 1.2, '#fff'); });
  g.fillStyle = '#05020a'; g.fillRect(-12, 12, 24, 4);
  glow(g, '#ff6a1f', 8, () => { g.fillStyle = '#ff6a1f'; g.fillRect(-10, 13, 20, 1.6); });
});
const behLeg = () => sprite('bb:leg', 40, 50, (g) => {
  ell(g, 0, -6, 13, 16, rad(g, 0, -6, 16, [[0, '#5a4050'], [1, '#120810']]));
  for (const x of [-8, 0, 8]) poly(g, [[x - 3, 8], [x + 3, 8], [x, 16]], '#d8c8d0');
});
function drawBehemoth(ctx, f, t, hero, fx) {
  const walking = f.state === 'walk';
  const ph = t * (walking ? 6 : 1.5);
  const x = f.x; const y = f.y + (f.bump ? Math.sin((f.bump / 0.3) * Math.PI) * 8 : 0);
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.beginPath(); ctx.ellipse(x, y + 34, 78, 30, 0, 0, TAU); ctx.fill();
  for (const [lx, ly, off] of [[-48, -30, 0], [48, -30, Math.PI], [-52, 26, Math.PI], [52, 26, 0]]) {
    const st = walking ? Math.sin(ph + off) : 0;
    blit(ctx, behLeg(), x + lx, y + ly + st * 6, { rot: (lx < 0 ? -0.3 : 0.3) + st * 0.15 });
  }
  blit(ctx, behBody(), x, y);
  // sfoghi che respirano
  const br = 0.5 + Math.sin(t * 3) * 0.5;
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.4 + br * 0.6;
  for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) { ctx.fillStyle = '#ff3a1a'; ctx.fillRect(x + sx * 44 - 4, y - 20 + k * 12, 8, 3); }
  ctx.restore();
  fx.light(x, y, 80 * (0.6 + br * 0.4), '#ff3a1a', 0.5);
  // testa che ondeggia e guarda l'eroe
  const look = Math.max(-0.35, Math.min(0.35, (hero.x - x) * 0.004));
  blit(ctx, behHead(), x + Math.sin(ph * 0.5) * 3, y + 52, { rot: -look });
  fx.light(x, y + 46, 70, '#ff5a3a', 0.6);
  if (f.hp < f.max * 0.5) fx.damaged(x, y, 46);
}

// =============================== IL NUCLEO ===============================
const coreEye = () => sprite('bn:eye', 100, 100, (g) => {
  circ(g, 0, 0, 40, rad(g, 0, 0, 40, [[0, '#3a1a5a'], [0.75, '#140820'], [1, '#05020a']]));
  // corazza a petali
  for (let k = 0; k < 8; k++) {
    const a = k * TAU / 8;
    g.save(); g.rotate(a);
    poly(g, [[-9, -40], [9, -40], [6, -26], [-6, -26]], lin(g, 0, -40, 0, -26, [[0, '#7a6a9a'], [1, '#241a38']]), '#a898c8', 0.8);
    glow(g, '#39ffcf', 6, () => { g.fillStyle = '#39ffcf'; g.fillRect(-1, -38, 2, 6); });
    g.restore();
  }
  glow(g, '#ff2b6a', 30, () => circ(g, 0, 0, 22, '#ff2b6a'));
  circ(g, 0, 0, 20, rad(g, 0, 0, 20, [[0, '#ffe8f4'], [0.35, '#ff6aa0'], [0.75, '#c0104a'], [1, '#40041a']]));
  g.strokeStyle = 'rgba(255,220,235,0.55)'; g.lineWidth = 0.8;
  for (let k = 0; k < 12; k++) { const a = k * TAU / 12; g.beginPath(); g.moveTo(Math.cos(a) * 9, Math.sin(a) * 9); g.lineTo(Math.cos(a) * 18, Math.sin(a) * 18); g.stroke(); }
});
const pupil = () => sprite('bn:pupil', 30, 30, (g) => {
  ell(g, 0, 0, 5, 9, '#05010a'); glow(g, '#fff', 4, () => circ(g, -2, -4, 1.5, '#fff'));
});
const shard = () => sprite('bn:shard', 24, 30, (g) => {
  poly(g, [[0, -12], [7, 0], [0, 12], [-7, 0]], lin(g, -7, -12, 7, 12, [[0, '#a8fff0'], [0.5, '#2a8a80'], [1, '#0a2a28']]), '#39ffcf', 1);
  glow(g, '#39ffcf', 8, () => circ(g, 0, 0, 2, '#e0fff8'));
});
function drawNucleo(ctx, f, t, hero, fx) {
  const x = f.x; const y = f.y + Math.sin(t * 1.6) * 6;
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(x + 20, y + 110, 70, 16, 0, 0, TAU); ctx.fill();
  // tentacoli ondulanti
  ctx.save(); ctx.lineCap = 'round';
  for (let k = 0; k < 9; k++) {
    const a0 = (k / 9) * TAU + t * 0.15;
    const bx = x + Math.cos(a0) * 34; const by = y + Math.sin(a0) * 34;
    const pts = [];
    for (let s = 0; s <= 6; s++) {
      const d = 34 + s * 11; const a = a0 + Math.sin(t * 2.2 + s * 0.8 + k) * 0.25 * (s / 6);
      pts.push([x + Math.cos(a) * d, y + Math.sin(a) * d]);
    }
    for (const [w, col] of [[8, '#14081e'], [3, '#3a2050']]) {
      ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(bx, by);
      for (const [px, py] of pts) ctx.lineTo(px, py);
      ctx.stroke();
    }
    const [tx, ty] = pts[pts.length - 1];
    blit(ctx, glowDot('#39ffcf', 2), tx, ty, { add: true });
  }
  ctx.restore();
  // anelli orbitali (dietro e davanti)
  const rings = [[70, 18, t * 0.6, '#39ffcf'], [62, 14, -t * 0.9 + 1, '#c45dff'], [80, 22, t * 0.35 + 2, '#39ffcf']];
  const drawRing = (front) => {
    for (const [rx, ry, rot, col] of rings) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot * 0.3);
      ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.globalAlpha = 0.75;
      ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, front ? 0 : Math.PI, front ? Math.PI : TAU); ctx.stroke();
      ctx.globalAlpha = 0.25; ctx.lineWidth = 6; ctx.stroke();
      ctx.restore();
    }
  };
  drawRing(false);
  blit(ctx, coreEye(), x, y);
  // pupilla che segue l'eroe
  const a = Math.atan2(hero.y - y, hero.x - x);
  blit(ctx, pupil(), x + Math.cos(a) * 6, y + Math.sin(a) * 6);
  drawRing(true);
  // frammenti in orbita
  for (let k = 0; k < 6; k++) {
    const oa = t * 1.2 + (k * TAU) / 6;
    const ox = x + Math.cos(oa) * 76; const oy = y + Math.sin(oa) * 26;
    blit(ctx, shard(), ox, oy, { rot: oa * 2, sc: 0.8 + Math.sin(oa) * 0.2 });
  }
  const p = 0.8 + Math.sin(t * 5) * 0.2;
  fx.light(x, y, 110 * p, '#ff2b6a', 0.45);
  fx.light(x, y, 170, '#39ffcf', 0.15);
  if (f.hp < f.max * 0.5) fx.damaged(x, y, 40);
}

export function drawBoss(ctx, f, t, hero, fx) {
  if (f.kind === 'golem') drawGolem(ctx, f, t, hero, fx);
  else if (f.kind === 'regina') drawQueen(ctx, f, t, hero, fx);
  else if (f.kind === 'behemoth') drawBehemoth(ctx, f, t, hero, fx);
  else drawNucleo(ctx, f, t, hero, fx);
  if (f.flash > 0) blit(ctx, light('#ffffff'), f.x, f.y, { sc: 0.9, add: true, alpha: 0.12 });
}
// per la locandina e la schermata d'attesa
export function previewBoss(ctx, kind, x, y, t, hero) {
  const fake = { kind, x, y, hp: 1, max: 1, flash: 0, state: 'walk', bump: 0 };
  const fx = { light() {}, damaged() {} };
  drawBoss(ctx, fake, t, hero, fx);
}
