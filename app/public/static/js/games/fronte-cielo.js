// FRONTE DI FUOCO - il terzo livello: BATTAGLIA AEREA (sparatutto a scorrimento verticale).
// Si gioca dentro il flipper: la pallina entra nella PISTA col DECOLLO acceso e il giocatore pilota
// il caccia della Brigata Falco. Palette = sinistra/destra, BOMBA (al centro della barra touch) o SPAZIO = bomba. Si spara da soli.
// Ondate di caccia, bombardieri, contraeree a terra e alla fine il COLOSSO, la fortezza volante
// della Legione di Ferro. Tre colpi incassati e si torna al tavolo (col paracadute).
import { glow, noGlow } from './engine.js';

const W = 450;
const H = 800;
const TAU = Math.PI * 2;
const OLIVE = '#9bbf3a';
const KHAKI = '#d8c38a';
const FIRE = '#ff6a1f';
const RED = '#ff3340';
const GOLD = '#ffd23a';
const SKY = '#7fd4ff';
const BOSS_AT = 32;
const TIME_LIMIT = 80;

function rng(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

// terreno visto dall'alto: campi, strada, fiume, crateri, boschi (disegnato una volta sola)
let groundCache = null;
function groundImage() {
  if (groundCache) return groundCache;
  const c = document.createElement('canvas');
  c.width = W; c.height = H * 2;
  const g = c.getContext('2d');
  const r = rng(77);
  g.fillStyle = '#2c3a1c'; g.fillRect(0, 0, W, H * 2);
  // campi a toppe
  const fields = ['#34451f', '#3d4a22', '#2a3618', '#46502a', '#3a3a1e'];
  for (let i = 0; i < 70; i++) {
    g.fillStyle = fields[Math.floor(r() * fields.length)];
    g.save(); g.translate(r() * W, r() * H * 2); g.rotate((r() - 0.5) * 0.4);
    g.fillRect(-40 - r() * 50, -30 - r() * 40, 80 + r() * 100, 60 + r() * 80);
    g.restore();
  }
  // solchi
  g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 1;
  for (let y = 0; y < H * 2; y += 6) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y + 10); g.stroke(); }
  // fiume che serpeggia (si richiude sul bordo: il terreno si ripete senza scalini)
  const riverX = (y) => 300 + Math.sin((y / (H * 2)) * TAU * 2) * 70 + Math.sin((y / (H * 2)) * TAU * 3) * 25;
  for (const [w, col] of [[34, '#23301a'], [26, '#1d3c52'], [14, '#2a5a78']]) {
    g.strokeStyle = col; g.lineWidth = w; g.beginPath();
    for (let y = -10; y <= H * 2 + 10; y += 10) { if (y === -10) g.moveTo(riverX(y), y); else g.lineTo(riverX(y), y); }
    g.stroke();
  }
  // strada sterrata con ponte
  const roadX = (y) => 110 + Math.sin((y / (H * 2)) * TAU) * 40;
  g.strokeStyle = '#6b5a3a'; g.lineWidth = 12; g.beginPath();
  for (let y = 0; y <= H * 2; y += 10) { if (!y) g.moveTo(roadX(y), y); else g.lineTo(roadX(y), y); }
  g.stroke();
  g.strokeStyle = 'rgba(40,30,15,0.6)'; g.lineWidth = 1; g.setLineDash([6, 6]); g.stroke(); g.setLineDash([]);
  g.strokeStyle = '#6b5a3a'; g.lineWidth = 10; g.beginPath(); g.moveTo(roadX(1100), 1100); g.lineTo(riverX(1100) + 40, 1100); g.stroke();
  g.fillStyle = '#8a7a5a'; g.fillRect(riverX(1100) - 22, 1093, 44, 14);
  // boschi
  for (let i = 0; i < 160; i++) {
    const x = r() * W; const y = r() * H * 2;
    if (Math.abs(x - riverX(y)) < 30 || Math.abs(x - roadX(y)) < 14) continue;
    const rr = 5 + r() * 7;
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.arc(x + 3, y + 3, rr, 0, TAU); g.fill();
    g.fillStyle = r() < 0.5 ? '#1f3a14' : '#28461a'; g.beginPath(); g.arc(x, y, rr, 0, TAU); g.fill();
  }
  // crateri delle bombe
  for (let i = 0; i < 40; i++) {
    const x = r() * W; const y = r() * H * 2; const rr = 4 + r() * 10;
    g.fillStyle = 'rgba(30,22,12,0.8)'; g.beginPath(); g.arc(x, y, rr, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(120,100,70,0.5)'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, rr + 1, 0, TAU); g.stroke();
  }
  // trincee a zig zag
  g.strokeStyle = '#1a140b'; g.lineWidth = 4;
  for (const ty of [380, 1300]) {
    g.beginPath(); g.moveTo(0, ty);
    for (let x = 0; x <= W; x += 30) g.lineTo(x, ty + (x / 30 % 2 ? 12 : 0));
    g.stroke();
  }
  // il bordo in alto e in basso combaciano: sfumo le cuciture dei campi ripetendo una fascia
  g.drawImage(c, 0, 0, W, 40, 0, H * 2 - 40, W, 40);
  groundCache = c;
  return c;
}

// caccia della Brigata Falco (vista dall'alto, sagoma originale)
export function drawPlayerPlane(ctx, x, y, t, sc = 1, tilt = 0) {
  ctx.save(); ctx.translate(x, y); ctx.scale(sc * (1 - Math.abs(tilt) * 0.15), sc);
  // ombra a terra
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(16, 26, 22, 8, 0, 0, TAU); ctx.fill();
  // ali
  const wing = ctx.createLinearGradient(-30, 0, 30, 0);
  wing.addColorStop(0, '#55702a'); wing.addColorStop(0.5, '#a8c25a'); wing.addColorStop(1, '#55702a');
  ctx.fillStyle = wing;
  ctx.beginPath(); ctx.moveTo(-30, 2); ctx.lineTo(-4, -4); ctx.lineTo(4, -4); ctx.lineTo(30, 2); ctx.lineTo(28, 8); ctx.lineTo(-28, 8); ctx.closePath(); ctx.fill();
  // coda
  ctx.beginPath(); ctx.moveTo(-11, 20); ctx.lineTo(11, 20); ctx.lineTo(9, 25); ctx.lineTo(-9, 25); ctx.closePath(); ctx.fill();
  // fusoliera
  const body = ctx.createLinearGradient(-6, 0, 6, 0);
  body.addColorStop(0, '#3e5220'); body.addColorStop(0.5, '#c2d870'); body.addColorStop(1, '#3e5220');
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.moveTo(0, -20); ctx.quadraticCurveTo(7, -14, 5, 8); ctx.lineTo(2, 24); ctx.lineTo(-2, 24); ctx.lineTo(-5, 8); ctx.quadraticCurveTo(-7, -14, 0, -20); ctx.fill();
  // abitacolo
  ctx.fillStyle = '#9fe0ff'; ctx.beginPath(); ctx.ellipse(0, -4, 2.6, 5, 0, 0, TAU); ctx.fill();
  // emblema della brigata: chevron arancio sulle ali
  ctx.fillStyle = FIRE;
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * 18, 0); ctx.lineTo(s * 22, 4); ctx.lineTo(s * 18, 8); ctx.lineTo(s * 14, 4); ctx.closePath(); ctx.fill(); }
  // elica che gira
  ctx.strokeStyle = `rgba(230,230,230,${0.4 + 0.3 * Math.sin(t * 60)})`; ctx.lineWidth = 2;
  const a = t * 50;
  ctx.beginPath(); ctx.moveTo(Math.cos(a) * 9, -21 + Math.sin(a) * 2); ctx.lineTo(-Math.cos(a) * 9, -21 - Math.sin(a) * 2); ctx.stroke();
  ctx.restore();
}

// caccia nemico della Legione di Ferro: grigio ferro con muso rosso
function drawEnemyFighter(ctx, x, y, t, hit) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI);
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(-12, -20, 16, 6, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = hit ? '#ffffff' : '#5d6470';
  ctx.beginPath(); ctx.moveTo(-22, 0); ctx.lineTo(0, -6); ctx.lineTo(22, 0); ctx.lineTo(20, 6); ctx.lineTo(-20, 6); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-8, 16); ctx.lineTo(8, 16); ctx.lineTo(6, 20); ctx.lineTo(-6, 20); ctx.closePath(); ctx.fill();
  ctx.fillStyle = hit ? '#ffffff' : '#8a929e';
  ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(4, -8); ctx.lineTo(3, 18); ctx.lineTo(-3, 18); ctx.lineTo(-4, -8); ctx.closePath(); ctx.fill();
  ctx.fillStyle = RED; ctx.fillRect(-4, -16, 8, 4);
  ctx.fillStyle = '#222'; ctx.fillRect(-14, 1, 3, 3); ctx.fillRect(11, 1, 3, 3);
  ctx.strokeStyle = `rgba(220,220,220,${0.3 + 0.3 * Math.sin(t * 60)})`; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(-7, -17); ctx.lineTo(7, -17); ctx.stroke();
  ctx.restore();
}

function drawBomber(ctx, x, y, t, hit) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI);
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(-20, -34, 40, 12, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = hit ? '#fff' : '#4a505a';
  ctx.beginPath(); ctx.moveTo(-50, 2); ctx.lineTo(-10, -8); ctx.lineTo(10, -8); ctx.lineTo(50, 2); ctx.lineTo(48, 10); ctx.lineTo(-48, 10); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-18, 30); ctx.lineTo(18, 30); ctx.lineTo(15, 36); ctx.lineTo(-15, 36); ctx.closePath(); ctx.fill();
  ctx.fillStyle = hit ? '#fff' : '#6c7380';
  ctx.beginPath(); ctx.moveTo(0, -26); ctx.quadraticCurveTo(9, -18, 7, 10); ctx.lineTo(4, 34); ctx.lineTo(-4, 34); ctx.lineTo(-7, 10); ctx.quadraticCurveTo(-9, -18, 0, -26); ctx.fill();
  ctx.fillStyle = '#9fe0ff'; ctx.beginPath(); ctx.ellipse(0, -20, 4, 4, 0, 0, TAU); ctx.fill();
  // motori
  for (const ex of [-32, -18, 18, 32]) {
    ctx.fillStyle = '#3a3f48'; ctx.fillRect(ex - 3, -8, 6, 12);
    ctx.strokeStyle = `rgba(220,220,220,${0.35 + 0.3 * Math.sin(t * 55 + ex)})`; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(ex - 6, -9); ctx.lineTo(ex + 6, -9); ctx.stroke();
  }
  ctx.fillStyle = RED; ctx.beginPath(); ctx.arc(-36, 5, 3, 0, TAU); ctx.arc(36, 5, 3, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawFlak(ctx, x, y, aim, hit) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = '#4a3d25'; ctx.beginPath(); ctx.arc(0, 0, 16, 0, TAU); ctx.fill(); // sacchi di sabbia
  ctx.strokeStyle = '#6e5c38'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 15, 0, TAU); ctx.stroke();
  ctx.fillStyle = hit ? '#fff' : '#545a4a'; ctx.beginPath(); ctx.arc(0, 0, 9, 0, TAU); ctx.fill();
  ctx.rotate(aim);
  ctx.fillStyle = hit ? '#fff' : '#2c2f28'; ctx.fillRect(4, -4, 16, 3); ctx.fillRect(4, 1, 16, 3);
  ctx.restore();
}

// il COLOSSO: fortezza volante corazzata (sagoma originale) con quattro torrette
function drawColossus(ctx, b, t) {
  ctx.save(); ctx.translate(b.x, b.y);
  const hit = b.flash > 0;
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(-30, -60, 150, 40, 0, 0, TAU); ctx.fill();
  // ali enormi
  const wing = ctx.createLinearGradient(0, -30, 0, 30);
  wing.addColorStop(0, hit ? '#fff' : '#3c424c'); wing.addColorStop(1, hit ? '#ffd0c0' : '#22262e');
  ctx.fillStyle = wing;
  ctx.beginPath(); ctx.moveTo(-170, -6); ctx.lineTo(-40, -26); ctx.lineTo(40, -26); ctx.lineTo(170, -6); ctx.lineTo(160, 12); ctx.lineTo(-160, 12); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#5c6470'; ctx.lineWidth = 2; ctx.stroke();
  // fusoliera corazzata
  const hull = ctx.createLinearGradient(-30, 0, 30, 0);
  hull.addColorStop(0, '#2a2e36'); hull.addColorStop(0.5, hit ? '#fff' : '#6a7280'); hull.addColorStop(1, '#2a2e36');
  ctx.fillStyle = hull;
  ctx.beginPath(); ctx.moveTo(0, 70); ctx.quadraticCurveTo(34, 50, 30, -20); ctx.lineTo(18, -62); ctx.lineTo(-18, -62); ctx.lineTo(-30, -20); ctx.quadraticCurveTo(-34, 50, 0, 70); ctx.fill();
  // coda
  ctx.fillStyle = '#3c424c'; ctx.beginPath(); ctx.moveTo(-60, -56); ctx.lineTo(60, -56); ctx.lineTo(50, -44); ctx.lineTo(-50, -44); ctx.closePath(); ctx.fill();
  // piastre di corazza e rivetti
  ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1;
  for (let k = -40; k <= 50; k += 15) { ctx.beginPath(); ctx.moveTo(-26, k); ctx.lineTo(26, k); ctx.stroke(); }
  // sei motori con eliche
  for (const ex of [-140, -100, -60, 60, 100, 140]) {
    ctx.fillStyle = '#1e2228'; ctx.fillRect(ex - 6, -2, 12, 26);
    ctx.strokeStyle = `rgba(230,230,230,${0.35 + 0.3 * Math.sin(t * 50 + ex)})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(ex - 12, 26); ctx.lineTo(ex + 12, 26); ctx.stroke();
    if (b.hp < b.max * 0.5 && Math.abs(ex) === 100) { ctx.fillStyle = `rgba(255,${120 + Math.random() * 80},0,0.8)`; ctx.beginPath(); ctx.arc(ex, 6, 5 + Math.random() * 3, 0, TAU); ctx.fill(); }
  }
  // occhio rosso della Legione
  ctx.save(); glow(ctx, RED, 16); ctx.fillStyle = RED;
  ctx.beginPath(); ctx.arc(0, 44, 6 + Math.sin(t * 8) * 1.5, 0, TAU); ctx.fill(); noGlow(ctx); ctx.restore();
  // torrette
  for (const tu of b.turrets) {
    if (tu.hp <= 0) { ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(tu.dx, tu.dy, 9, 0, TAU); ctx.fill(); continue; }
    ctx.fillStyle = tu.flash > 0 ? '#fff' : '#80202a'; ctx.beginPath(); ctx.arc(tu.dx, tu.dy, 10, 0, TAU); ctx.fill();
    ctx.save(); ctx.translate(tu.dx, tu.dy); ctx.rotate(tu.aim);
    ctx.fillStyle = '#1a1a1a'; ctx.fillRect(4, -2, 16, 4); ctx.restore();
  }
  ctx.restore();
}

function drawCloud(ctx, cl) {
  ctx.save(); ctx.globalAlpha = cl.a;
  ctx.fillStyle = '#e8eef2';
  for (const [dx, dy, r] of cl.puffs) { ctx.beginPath(); ctx.arc(cl.x + dx, cl.y + dy, r, 0, TAU); ctx.fill(); }
  ctx.restore();
}

function label(ctx, text, x, y, color, size = 12, align = 'left') {
  ctx.font = `${size}px "Press Start 2P", monospace`;
  ctx.textAlign = align; ctx.textBaseline = 'top';
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}

// scena animata (anteprime): il caccia che mitraglia uno stormo sopra la valle
export function drawSkyScene(ctx, t) {
  const g = groundImage();
  const off = (t * 60) % (H * 2);
  ctx.drawImage(g, 0, off - H * 2); ctx.drawImage(g, 0, off);
  const px = 225 + Math.sin(t * 1.2) * 120;
  for (let k = 0; k < 6; k++) {
    const y = 680 - ((t * 700 + k * 110) % 600);
    ctx.fillStyle = GOLD; ctx.fillRect(px - 9, y, 2, 10); ctx.fillRect(px + 7, y, 2, 10);
  }
  for (let k = 0; k < 4; k++) drawEnemyFighter(ctx, 120 + k * 70, 160 + Math.sin(t * 2 + k) * 30, t, false);
  drawPlayerPlane(ctx, px, 690, t, 1.2, Math.cos(t * 1.2) * 0.5);
}

// ------------------------------ la battaglia ---------------------------------
// hooks: score(pts, x, y) aggiunge punti, boom(x, y, size) esplosione condivisa col tavolo (scossa e vibrazione)
export function createSkyBattle({ level = 1, snd, hooks }) {
  const lv = Math.max(1, level);
  const r = Math.random;
  const s = {
    t: 0, x: W / 2, y: H + 60, vx: 0, armor: 3, bombs: 2, inv: 0, fire: 0, power: 0,
    shots: [], foes: [], bullets: [], pickups: [], fx: [], smoke: [], rings: [], texts: [],
    clouds: [], boss: null, bossWarn: 0, kills: 0, pts: 0, end: null, endT: 0, shake: 0, flash: 0,
    spawn: { fighter: 1.5, bomber: 7, flak: 3, diver: 9, cloud: 0 }, scroll: 0, banner: { text: 'DECOLLO!', sub: 'ABBATTI LO STORMO NEMICO', life: 2.2, color: GOLD },
  };
  for (let i = 0; i < 4; i++) s.clouds.push(newCloud(r() * H));

  function newCloud(y) {
    const puffs = Array.from({ length: 5 + Math.floor(r() * 4) }, () => [(r() - 0.5) * 80, (r() - 0.5) * 30, 14 + r() * 22]);
    return { x: r() * W, y, v: 140 + r() * 80, a: 0.12 + r() * 0.18, puffs };
  }

  function score(n, x, y, color = GOLD) {
    const p = Math.round(n * lv);
    s.pts += p;
    hooks.score(p);
    s.texts.push({ text: String(p), x, y, life: 0.8, color });
  }

  // esplosione: palla di fuoco, onda d'urto, schegge, fumo che sale
  function explode(x, y, size = 1) {
    s.rings.push({ x, y, r: 4, max: 30 + size * 40, life: 0.35 });
    s.fx.push({ kind: 'ball', x, y, r: 6 * size, max: 26 * size, life: 0.5 + size * 0.15, t0: 0.5 + size * 0.15 });
    for (let i = 0; i < 10 + size * 10; i++) {
      const a = r() * TAU; const v = 60 + r() * 260 * Math.sqrt(size);
      s.fx.push({ kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.3 + r() * 0.5, color: r() < 0.5 ? GOLD : FIRE });
    }
    for (let i = 0; i < 3 + size * 3; i++) s.smoke.push({ x: x + (r() - 0.5) * 20 * size, y: y + (r() - 0.5) * 20 * size, r: 8 + r() * 10 * size, life: 1 + r() * 0.8, max: 1.8 });
    if (s.fx.length > 500) s.fx.splice(0, s.fx.length - 500);
    if (s.smoke.length > 120) s.smoke.splice(0, s.smoke.length - 120);
    s.shake = Math.max(s.shake, Math.min(0.5, 0.08 * size));
    hooks.boom?.(size);
  }

  // ------------------------------ nemici -------------------------------------
  function addFoe(f) { s.foes.push({ flash: 0, fire: 1 + r() * 1.5, ...f }); }
  function formation() {
    const n = 4 + Math.min(3, Math.floor(lv / 2) + (s.t > 18 ? 1 : 0));
    const cx = 80 + r() * (W - 160); const side = r() < 0.5 ? -1 : 1;
    for (let i = 0; i < n; i++) {
      addFoe({ kind: 'fighter', x: cx + (i - (n - 1) / 2) * 34, y: -30 - Math.abs(i - (n - 1) / 2) * 26, hp: 1, r: 18, vy: 130 + lv * 8, ph: i * 0.5, side, x0: cx + (i - (n - 1) / 2) * 34, pts: 400 });
    }
  }
  function diver() {
    const side = r() < 0.5 ? -1 : 1;
    addFoe({ kind: 'diver', x: side < 0 ? -30 : W + 30, y: 120 + r() * 120, hp: 1, r: 18, side, age: 0, pts: 600 });
  }
  function bomber() { addFoe({ kind: 'bomber', x: 70 + r() * (W - 140), y: -60, hp: 7 + lv * 2, r: 40, vy: 45, pts: 2500, drop: 1.2 }); }
  function flak() { addFoe({ kind: 'flak', x: 40 + r() * (W - 80), y: -30, hp: 3 + lv, r: 16, ground: true, aim: Math.PI / 2, pts: 1200 }); }
  function spawnBoss() {
    const max = 80 + lv * 30;
    s.boss = {
      x: W / 2, y: -120, ty: 150, hp: max, max, flash: 0, ph: 0, fire: 2, volley: 0,
      turrets: [{ dx: -110, dy: 6 }, { dx: -50, dy: -10 }, { dx: 50, dy: -10 }, { dx: 110, dy: 6 }].map((tu) => ({ ...tu, hp: 10 + lv * 3, flash: 0, aim: Math.PI / 2, fire: 1 + r() })),
    };
  }

  function enemyFire(x, y, speed = 260, spread = 0) {
    const a = Math.atan2(s.y - y, s.x - x) + spread;
    s.bullets.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r: 4 });
    snd.enemyShot(x);
  }

  function hitFoe(f, dmg) {
    f.hp -= dmg; f.flash = 0.06;
    if (f.hp > 0) { snd.enemyHit(f.x); return; }
    f.dead = true; s.kills += 1;
    const big = f.kind === 'bomber';
    explode(f.x, f.y, big ? 1.8 : f.kind === 'flak' ? 1.1 : 0.8);
    snd.enemyDown(f.x, big);
    score(f.pts, f.x, f.y - 20);
    if (big && r() < 0.85) s.pickups.push({ x: f.x, y: f.y, kind: ['P', 'B', 'S'][Math.floor(r() * 3)], t: 0 });
    else if (!big && r() < 0.04) s.pickups.push({ x: f.x, y: f.y, kind: 'P', t: 0 });
  }

  function hurtPlayer() {
    if (s.inv > 0 || s.end) return;
    s.armor -= 1; s.inv = 1.6; s.flash = 0.3; s.shake = 0.5;
    explode(s.x, s.y - 4, 0.7); snd.playerHit();
    hooks.buzz?.(120);
    if (s.armor <= 0) {
      s.end = 'down'; s.endT = 3;
      s.banner = { text: 'ABBATTUTO!', sub: 'PARACADUTE: SI TORNA AL FRONTE', life: 2.8, color: RED };
    }
  }

  function dropBomb() {
    if (s.bombs <= 0 || s.end) return;
    s.bombs -= 1;
    snd.bomb();
    s.flash = 0.45; s.shake = 0.8;
    s.bombBlast = 0.65;
  }
  function bombDetonate() {
    for (let i = 0; i < 9; i++) explode(40 + r() * (W - 80), 60 + r() * 520, 1.2);
    s.bullets = [];
    for (const f of s.foes) if (!f.dead && f.y > -20) hitFoe(f, 10);
    if (s.boss) { s.boss.hp -= 18; s.boss.flash = 0.2; for (const tu of s.boss.turrets) tu.hp -= 6; }
  }

  // ------------------------------ aggiornamento -------------------------------
  function update(dt, ctl) {
    s.t += dt;
    s.scroll = (s.scroll + dt * (s.end === 'win' ? 200 : 90)) % (H * 2);
    s.shake = Math.max(0, s.shake - dt);
    s.flash = Math.max(0, s.flash - dt);
    s.inv = Math.max(0, s.inv - dt);
    s.power = Math.max(0, s.power - dt);
    if (s.banner) { s.banner.life -= dt; if (s.banner.life <= 0) s.banner = null; }
    if (s.bombBlast > 0) { s.bombBlast -= dt; if (s.bombBlast <= 0) bombDetonate(); }

    // nuvole (sopra a tutto, piu' veloci del terreno)
    s.spawn.cloud -= dt;
    if (s.spawn.cloud <= 0) { s.spawn.cloud = 1.5 + r() * 2; s.clouds.push(newCloud(-80)); }
    for (const cl of s.clouds) cl.y += cl.v * dt;
    s.clouds = s.clouds.filter((cl) => cl.y < H + 100);

    // giocatore: entra dal basso, poi segue i comandi
    if (s.end === 'win') { s.y -= 320 * dt * Math.min(1, s.endT); }
    else if (s.end === 'down') { s.y += 40 * dt; }
    else {
      s.y += (690 - s.y) * Math.min(1, dt * 3);
      const dir = (ctl.right ? 1 : 0) - (ctl.left ? 1 : 0);
      s.vx += (dir * 360 - s.vx) * Math.min(1, dt * 10);
      if (ctl.targetX != null) s.vx = Math.max(-420, Math.min(420, (ctl.targetX - s.x) * 8));
      s.x = Math.max(28, Math.min(W - 28, s.x + s.vx * dt));
      if (ctl.bomb) dropBomb();
      // mitragliatrici: fuoco continuo
      s.fire -= dt;
      if (s.fire <= 0 && s.y < 760) {
        s.fire = 0.1;
        const spread = s.power > 0 ? [-0.18, -0.06, 0.06, 0.18] : [0, 0];
        spread.forEach((a, i) => s.shots.push({ x: s.x + (i % 2 ? 9 : -9), y: s.y - 18, vx: Math.sin(a) * 900, vy: -Math.cos(a) * 900 }));
        snd.gun(s.x);
      }
    }

    // calendario delle ondate
    if (!s.boss && !s.end) {
      const sp = s.spawn;
      for (const k of Object.keys(sp)) if (k !== 'cloud') sp[k] -= dt;
      if (s.t < BOSS_AT) {
        if (sp.fighter <= 0) { sp.fighter = Math.max(1.6, 3 - lv * 0.2); formation(); }
        if (sp.bomber <= 0) { sp.bomber = 8; bomber(); }
        if (sp.flak <= 0) { sp.flak = 3.6; flak(); }
        if (sp.diver <= 0 && s.t > 8) { sp.diver = 4.5; diver(); if (lv > 1) diver(); }
      } else if (!s.bossWarn) {
        s.bossWarn = 3;
        s.banner = { text: 'IL COLOSSO!', sub: 'FORTEZZA VOLANTE IN ARRIVO', life: 2.8, color: RED };
        snd.bossWarn();
      }
    }
    if (s.bossWarn > 0 && !s.boss) { s.bossWarn -= dt; if (s.bossWarn <= 0) { s.bossWarn = -1; spawnBoss(); } }

    // nemici
    for (const f of s.foes) {
      f.flash = Math.max(0, f.flash - dt);
      if (f.kind === 'fighter') {
        f.y += f.vy * dt; f.ph += dt;
        f.x = f.x0 + Math.sin(f.ph * 2) * 50 * f.side;
      } else if (f.kind === 'diver') {
        f.age += dt;
        f.x += -f.side * 260 * dt;
        f.y += (f.age > 0.6 ? 220 : 40) * dt;
      } else if (f.kind === 'bomber') {
        f.y += f.vy * dt;
        if (f.y > 40 && f.y < 520) { f.drop -= dt; if (f.drop <= 0) { f.drop = 1.4; s.bullets.push({ x: f.x, y: f.y + 30, vx: 0, vy: 150, r: 6, bomb: true }); } }
      } else if (f.kind === 'flak') {
        f.y += 90 * dt; // scorre col terreno
        f.aim = Math.atan2(s.y - f.y, s.x - f.x);
      }
      if (f.kind !== 'bomber' && !s.end && f.y > 30 && f.y < s.y - 120) {
        f.fire -= dt;
        if (f.fire <= 0) { f.fire = (f.kind === 'flak' ? 1.6 : 2.6) / (1 + lv * 0.15) + r(); enemyFire(f.x, f.y, f.kind === 'flak' ? 230 : 280); }
      }
      // speronamento
      if (!f.ground && !s.end && Math.hypot(f.x - s.x, f.y - s.y) < f.r + 14) { hurtPlayer(); hitFoe(f, 99); }
    }
    s.foes = s.foes.filter((f) => !f.dead && f.y < H + 60 && f.x > -80 && f.x < W + 80);

    // il COLOSSO
    const b = s.boss;
    if (b) {
      b.flash = Math.max(0, b.flash - dt);
      b.ph += dt;
      if (b.dead) {
        b.y += 30 * dt; b.dying -= dt;
        if (Math.random() < dt * 14) explode(b.x + (r() - 0.5) * 300, b.y + (r() - 0.5) * 100, 0.8 + r());
        if (b.dying <= 0) { explode(b.x, b.y, 3); s.boss = null; }
      } else {
        b.y += (b.ty - b.y) * Math.min(1, dt * 0.8);
        b.x = W / 2 + Math.sin(b.ph * 0.6) * 60;
        const rage = b.hp < b.max * 0.4;
        for (const tu of b.turrets) {
          tu.flash = Math.max(0, tu.flash - dt);
          if (tu.hp <= 0) continue;
          const tx = b.x + tu.dx; const ty = b.y + tu.dy;
          tu.aim = Math.atan2(s.y - ty, s.x - tx);
          tu.fire -= dt;
          if (tu.fire <= 0 && b.y > 60 && !s.end) { tu.fire = (rage ? 1.3 : 1.9) - lv * 0.08 + r() * 0.6; enemyFire(tx, ty, 250); }
        }
        // ventaglio dal muso
        b.fire -= dt;
        if (b.fire <= 0 && b.y > 100 && !s.end) {
          b.fire = rage ? 2.2 : 3.2;
          const n = rage ? 9 : 7;
          for (let i = 0; i < n; i++) {
            const a = Math.PI / 2 + (i - (n - 1) / 2) * 0.16;
            s.bullets.push({ x: b.x, y: b.y + 60, vx: Math.cos(a) * 200, vy: Math.sin(a) * 200, r: 5 });
          }
          snd.enemyShot(b.x);
        }
        if (b.hp <= 0) {
          b.dead = true; b.dying = 2.2;
          s.bullets = [];
          snd.bossDown();
          score(30000, b.x, b.y, RED);
          s.kills += 1;
          s.end = 'win'; s.endT = 4.2;
          s.banner = { text: 'COLOSSO ABBATTUTO!', sub: 'MISSIONE COMPIUTA', life: 3.5, color: GOLD };
        }
      }
    }

    // colpi del giocatore
    for (const p of s.shots) { p.x += p.vx * dt; p.y += p.vy * dt; }
    for (const p of s.shots) {
      for (const f of s.foes) {
        if (f.dead || p.dead) continue;
        if (Math.abs(p.x - f.x) < f.r && Math.abs(p.y - f.y) < f.r * (f.kind === 'bomber' ? 0.6 : 1)) { p.dead = true; hitFoe(f, 1); }
      }
      if (b && !b.dead && !p.dead) {
        for (const tu of b.turrets) {
          if (tu.hp > 0 && Math.hypot(p.x - (b.x + tu.dx), p.y - (b.y + tu.dy)) < 13) {
            p.dead = true; tu.hp -= 1; tu.flash = 0.06;
            if (tu.hp <= 0) { explode(b.x + tu.dx, b.y + tu.dy, 1.2); snd.enemyDown(b.x + tu.dx, true); score(4000, b.x + tu.dx, b.y + tu.dy); b.hp -= 8; }
            else snd.enemyHit(p.x);
            break;
          }
        }
        if (!p.dead && Math.abs(p.x - b.x) < 30 && p.y < b.y + 70 && p.y > b.y - 60) {
          p.dead = true; b.hp -= 1; b.flash = 0.05; snd.enemyHit(p.x);
          if (r() < 0.3) s.fx.push({ kind: 'spark', x: p.x, y: p.y, vx: (r() - 0.5) * 200, vy: -r() * 200, life: 0.25, color: GOLD });
        } else if (!p.dead && Math.abs(p.x - b.x) < 165 && Math.abs(p.y - b.y) < 14) {
          p.dead = true; b.hp -= 0.5; b.flash = 0.05; snd.enemyHit(p.x);
        }
      }
    }
    s.shots = s.shots.filter((p) => !p.dead && p.y > -20 && p.x > -20 && p.x < W + 20);

    // proiettili e bombe nemiche
    for (const q of s.bullets) {
      q.x += q.vx * dt; q.y += q.vy * dt;
      if (!s.end && Math.hypot(q.x - s.x, q.y - s.y) < q.r + 10) { q.dead = true; hurtPlayer(); }
    }
    s.bullets = s.bullets.filter((q) => !q.dead && q.y < H + 20 && q.y > -40 && q.x > -20 && q.x < W + 20);

    // potenziamenti: P = mitragliatrici quadruple, B = bomba, S = riparazione
    for (const pk of s.pickups) {
      pk.t += dt; pk.y += 80 * dt; pk.x += Math.sin(pk.t * 3) * 40 * dt;
      if (!s.end && Math.hypot(pk.x - s.x, pk.y - s.y) < 26) {
        pk.dead = true; snd.powerup();
        if (pk.kind === 'P') { s.power = 10; s.texts.push({ text: 'MITRAGLIA x4', x: s.x, y: s.y - 40, life: 1.2, color: GOLD }); }
        if (pk.kind === 'B') { s.bombs = Math.min(4, s.bombs + 1); s.texts.push({ text: 'BOMBA +1', x: s.x, y: s.y - 40, life: 1.2, color: FIRE }); }
        if (pk.kind === 'S') { s.armor = Math.min(4, s.armor + 1); s.texts.push({ text: 'RIPARATO', x: s.x, y: s.y - 40, life: 1.2, color: OLIVE }); }
      }
    }
    s.pickups = s.pickups.filter((pk) => !pk.dead && pk.y < H + 20);

    // effetti
    for (const f of s.fx) {
      f.life -= dt;
      if (f.kind === 'spark') { f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 0.96; f.vy *= 0.96; }
      else f.r += (f.max - f.r) * Math.min(1, dt * 10);
    }
    s.fx = s.fx.filter((f) => f.life > 0);
    for (const m of s.smoke) { m.life -= dt; m.y += 90 * dt - 20 * dt; m.r += 14 * dt; }
    s.smoke = s.smoke.filter((m) => m.life > 0);
    for (const g of s.rings) { g.life -= dt; g.r += (g.max - g.r) * Math.min(1, dt * 12); }
    s.rings = s.rings.filter((g) => g.life > 0);
    for (const tx of s.texts) { tx.life -= dt; tx.y -= 40 * dt; }
    s.texts = s.texts.filter((tx) => tx.life > 0);

    // fine della battaglia
    if (!s.end && s.t > TIME_LIMIT) {
      s.end = 'time'; s.endT = 2.5;
      s.banner = { text: 'RITIRATA!', sub: 'CARBURANTE FINITO', life: 2.4, color: KHAKI };
    }
    if (s.end) {
      s.endT -= dt;
      if (s.endT <= 0 && !s.done) { s.done = true; snd.landing(s.end === 'win'); }
    }
  }

  // ------------------------------ disegno -----------------------------------
  function render(ctx) {
    ctx.save();
    if (s.shake > 0) ctx.translate((Math.random() - 0.5) * 16 * s.shake, (Math.random() - 0.5) * 16 * s.shake);
    const g = groundImage();
    const off = s.scroll;
    ctx.drawImage(g, 0, off - H * 2); ctx.drawImage(g, 0, off);
    ctx.fillStyle = 'rgba(10,14,30,0.18)'; ctx.fillRect(0, 0, W, H);
    // a terra: contraeree
    for (const f of s.foes) if (f.kind === 'flak') drawFlak(ctx, f.x, f.y, f.aim, f.flash > 0);
    // fumo (sotto gli aerei)
    for (const m of s.smoke) {
      ctx.globalAlpha = Math.min(0.55, m.life / m.max * 0.7);
      ctx.fillStyle = '#3a3634'; ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (s.boss) drawColossus(ctx, s.boss, s.t);
    for (const f of s.foes) {
      if (f.kind === 'fighter' || f.kind === 'diver') drawEnemyFighter(ctx, f.x, f.y, s.t, f.flash > 0);
      else if (f.kind === 'bomber') drawBomber(ctx, f.x, f.y, s.t, f.flash > 0);
    }
    // potenziamenti
    for (const pk of s.pickups) {
      ctx.save(); glow(ctx, GOLD, 12);
      ctx.fillStyle = '#2a2410'; ctx.strokeStyle = GOLD; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(pk.x, pk.y, 12, 0, TAU); ctx.fill(); ctx.stroke(); noGlow(ctx);
      label(ctx, pk.kind, pk.x + 1, pk.y - 5, GOLD, 10, 'center');
      ctx.restore();
    }
    // traccianti
    ctx.save(); glow(ctx, GOLD, 8); ctx.fillStyle = '#fff5b0';
    for (const p of s.shots) ctx.fillRect(p.x - 1.5, p.y - 8, 3, 12);
    noGlow(ctx); ctx.restore();
    for (const q of s.bullets) {
      ctx.save(); glow(ctx, q.bomb ? FIRE : RED, 10);
      ctx.fillStyle = q.bomb ? '#2a2a2a' : '#ffb0a0';
      ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, TAU); ctx.fill();
      if (q.bomb) { ctx.fillStyle = FIRE; ctx.fillRect(q.x - 1, q.y - 9, 2, 4); }
      noGlow(ctx); ctx.restore();
    }
    // il caccia del giocatore (lampeggia quando e' invulnerabile)
    if (s.end === 'down') {
      // paracadute
      ctx.save(); ctx.translate(s.x, Math.min(s.y, 720));
      ctx.fillStyle = '#e8e2c8'; ctx.beginPath(); ctx.arc(0, -30, 22, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = '#e8e2c8'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-22, -30); ctx.lineTo(0, 0); ctx.lineTo(22, -30); ctx.stroke();
      ctx.fillStyle = OLIVE; ctx.fillRect(-3, -2, 6, 8);
      ctx.restore();
    } else if (!(s.inv > 0 && Math.floor(s.t * 14) % 2)) drawPlayerPlane(ctx, s.x, s.y, s.t, 1.15, s.vx / 360);
    // esplosioni: onda d'urto, palla di fuoco, schegge
    for (const g2 of s.rings) {
      ctx.globalAlpha = g2.life / 0.35 * 0.6; ctx.strokeStyle = '#fff2d0'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(g2.x, g2.y, g2.r, 0, TAU); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (const f of s.fx) {
      if (f.kind === 'ball') {
        const k = f.life / f.t0;
        const grd = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
        grd.addColorStop(0, `rgba(255,255,220,${k})`); grd.addColorStop(0.35, `rgba(255,190,60,${k})`);
        grd.addColorStop(0.7, `rgba(255,80,20,${k * 0.8})`); grd.addColorStop(1, 'rgba(80,20,0,0)');
        ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, TAU); ctx.fill();
      } else {
        ctx.globalAlpha = Math.min(1, f.life * 3); ctx.fillStyle = f.color; ctx.fillRect(f.x - 1.5, f.y - 1.5, 3, 3);
      }
    }
    ctx.globalAlpha = 1;
    for (const cl of s.clouds) drawCloud(ctx, cl);
    for (const tx of s.texts) { ctx.globalAlpha = Math.min(1, tx.life * 2); label(ctx, tx.text, tx.x, tx.y, tx.color, 8, 'center'); }
    ctx.globalAlpha = 1;
    ctx.restore();

    // lampo della bomba / colpo subito
    if (s.flash > 0) { ctx.fillStyle = `rgba(255,${s.armor <= 1 ? 60 : 220},120,${s.flash * 0.6})`; ctx.fillRect(0, 0, W, H); }

    // strumenti di bordo
    ctx.fillStyle = 'rgba(8,10,6,0.65)'; ctx.fillRect(0, 0, W, 58);
    ctx.strokeStyle = OLIVE; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, 58); ctx.lineTo(W, 58); ctx.stroke();
    label(ctx, 'BATTAGLIA AEREA', 14, 12, OLIVE, 8);
    label(ctx, `+${s.pts}`, 14, 28, GOLD, 10);
    label(ctx, 'CORAZZA', W - 14, 10, KHAKI, 6, 'right');
    for (let i = 0; i < Math.max(3, s.armor); i++) { ctx.fillStyle = i < s.armor ? OLIVE : '#2a2a20'; ctx.fillRect(W - 24 - i * 16, 20, 12, 8); }
    label(ctx, 'BOMBE', W - 14, 34, KHAKI, 6, 'right');
    for (let i = 0; i < s.bombs; i++) { ctx.fillStyle = FIRE; ctx.beginPath(); ctx.ellipse(W - 20 - i * 14, 47, 4, 6, 0, 0, TAU); ctx.fill(); }
    if (s.power > 0) label(ctx, `MITRAGLIA x4 ${Math.ceil(s.power)}`, W / 2, 44, GOLD, 6, 'center');
    const fuel = Math.max(0, 1 - s.t / TIME_LIMIT);
    ctx.fillStyle = '#222'; ctx.fillRect(170, 14, 110, 5);
    ctx.fillStyle = fuel < 0.25 ? RED : SKY; ctx.fillRect(170, 14, 110 * fuel, 5);
    label(ctx, 'CARBURANTE', 225, 24, '#7a8a9a', 5, 'center');
    if (s.boss && !s.boss.dead) {
      ctx.fillStyle = '#300'; ctx.fillRect(60, 66, W - 120, 6);
      ctx.fillStyle = RED; ctx.fillRect(60, 66, (W - 120) * Math.max(0, s.boss.hp / s.boss.max), 6);
      label(ctx, 'COLOSSO', W / 2, 76, RED, 6, 'center');
    }
    if (s.banner) {
      const a = Math.min(1, s.banner.life * 2);
      ctx.globalAlpha = a * 0.8; ctx.fillStyle = '#0a0a06'; ctx.fillRect(30, 330, W - 60, 64);
      ctx.strokeStyle = s.banner.color; ctx.lineWidth = 2; ctx.strokeRect(30, 330, W - 60, 64);
      ctx.globalAlpha = a;
      ctx.save(); glow(ctx, s.banner.color, 14);
      label(ctx, s.banner.text, W / 2, 344, s.banner.color, s.banner.text.length > 14 ? 11 : 15, 'center');
      noGlow(ctx); ctx.restore();
      label(ctx, s.banner.sub, W / 2, 372, '#fff', 7, 'center');
      ctx.globalAlpha = 1;
    }
    if (s.t < 4 && !s.end) label(ctx, 'PALETTE = VIRA   BOMBA (O SPAZIO) = SGANCIA', W / 2, 772, KHAKI, 7, 'center');
  }

  return {
    update, render,
    get done() { return Boolean(s.done); },
    get result() { return { win: s.end === 'win', kills: s.kills, pts: s.pts, end: s.end }; },
    state: s,
  };
}
