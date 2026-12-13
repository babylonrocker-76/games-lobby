// CIELI DI FUOCO - sparatutto aereo a scorrimento verticale ambientato nella seconda guerra mondiale.
// Nato dalla battaglia aerea del flipper FRONTE DI FUOCO e diventato un gioco a se'.
// Si sceglie la fazione e l'aereo (Stati Uniti, Regno Unito, Unione Sovietica, Italia), poi cinque
// operazioni: Normandia, Canale di Sicilia, El Alamein, Mar dei Coralli e la Fortezza del Nord.
// Caccia in formazione, assi, bombardieri, trasporti carichi di potenziamenti, carri, contraeree,
// cannoniere, cacciatorpediniere, sommergibili, portaerei e cinque boss. Finita la campagna si
// ricomincia da capo con un nemico piu' agguerrito.
// Pensato prima di tutto per il telefono: si trascina il dito ovunque per pilotare, si spara da soli.
import { createLoop, Input, bindPointers, buzz } from './engine.js';
import * as A from './cieli-art.js';
import { createSkyAudio } from './cieli-audio.js';

export const SIZE = Object.freeze({ w: 450, h: 800 });
// pulsantiera touch sotto lo schermo (play.js): ogni tasto simula un tasto della tastiera
export const TOUCH_PAD = Object.freeze([
  { code: 'ArrowLeft', icon: 'left', color: '#00f0ff' },
  { code: 'ArrowUp', icon: 'up', color: '#00f0ff' },
  { code: 'ArrowDown', icon: 'down', color: '#00f0ff' },
  { code: 'ArrowRight', icon: 'right', color: '#00f0ff' },
  { code: 'Space', label: 'BOMBA', color: '#ff6a1f', wide: true },
]);

const { W, H, TH, GOLD, FIRE, RED } = A;
const TAU = Math.PI * 2;
const SCROLL = 70; // px/s del terreno
const PLAYER_R = 5; // il colpo deve prendere la cabina: hitbox piccolo, da sparatutto classico
const MAX_POWER = 4;

// ------------------------------ le cinque operazioni ---------------------------
const LEVELS = [
  { name: 'NORMANDIA', year: '1944', sub: 'TESTA DI PONTE OLTRE LE SPIAGGE', terrain: 'fields', sea: false, song: 'march', tank: '#5d6a3c', time: 82,
    air: { vee: 3, snake: 2, swoop: 2, loopers: 1 }, ground: { tank: 3, flak: 2, truck: 1, bunker: 1 },
    sets: [[12, 'convoy'], [24, 'transport'], [37, 'bombers'], [50, 'heavy'], [63, 'transport'], [72, 'bombers']],
    boss: 'mammut', bossName: 'MAMMUT', bossSub: 'CARRO SUPERPESANTE' },
  { name: 'CANALE DI SICILIA', year: '1943', sub: 'CACCIA AL CONVOGLIO', terrain: 'sea', sea: true, song: 'sea', time: 86,
    air: { vee: 2, snake: 2, swoop: 2, seaplane: 2, loopers: 1, heavy: 1 }, ground: { gunboat: 3, destroyer: 1, sub: 2, cargo: 1 },
    sets: [[14, 'destroyer'], [26, 'transport'], [38, 'carrier'], [58, 'cargo'], [70, 'heavy'], [76, 'transport']],
    boss: 'portaerei', bossName: 'PORTAEREI LEVIATANO', bossSub: 'AMMIRAGLIA DELLA FLOTTA' },
  { name: 'EL ALAMEIN', year: '1942', sub: 'TEMPESTA SUL DESERTO', terrain: 'desert', sea: false, song: 'desert', tank: '#b0915a', time: 88,
    air: { vee: 2, swoop: 2, heavy: 1, bombers: 1, behind: 1, loopers: 1 }, ground: { tank: 4, flak: 2, rocket: 2, truck: 1 },
    sets: [[10, 'convoy'], [22, 'ace'], [34, 'transport'], [46, 'bombers'], [58, 'ace'], [68, 'convoy'], [78, 'transport']],
    boss: 'colosso', bossName: 'COLOSSO', bossSub: 'FORTEZZA VOLANTE A SEI MOTORI' },
  { name: 'MAR DEI CORALLI', year: '1942', sub: 'LA BATTAGLIA DELLE PORTAEREI', terrain: 'atoll', sea: true, song: 'pacific', time: 90,
    air: { vee: 2, snake: 2, swoop: 2, seaplane: 1, ace: 1, behind: 1, heavy: 1 }, ground: { gunboat: 2, destroyer: 2, sub: 2, cargo: 1 },
    sets: [[14, 'carrier'], [30, 'transport'], [44, 'carrier'], [58, 'ace'], [72, 'transport'], [80, 'destroyer']],
    boss: 'corazzata', bossName: 'CORAZZATA TITANO', bossSub: 'NOVE CANNONI DA 406' },
  { name: 'LA FORTEZZA DEL NORD', year: '1945', sub: "L'ULTIMO ASSALTO", terrain: 'city', sea: false, song: 'final', tank: '#5e6066', time: 92,
    air: { vee: 2, jets: 2, snake: 1, swoop: 1, behind: 1, heavy: 1, ace: 1 }, ground: { flak: 3, rocket: 2, tank: 2, bunker: 2 },
    sets: [[10, 'jets'], [22, 'ace'], [34, 'transport'], [46, 'bombers'], [58, 'ace'], [70, 'jets'], [80, 'transport']],
    boss: 'alanera', bossName: 'ALA NERA', bossSub: 'TUTTALA A REAZIONE' },
];

// nemici: punti vita, raggio, punti, livello (aria / terra / mare)
const FOE = {
  fighter: { hp: 2, r: 16, pts: 150, layer: 'air', alt: 26 },
  ace: { hp: 16, r: 18, pts: 2500, layer: 'air', alt: 30 },
  heavy: { hp: 12, r: 24, pts: 1200, layer: 'air', alt: 32 },
  bomber: { hp: 45, r: 44, pts: 3500, layer: 'air', alt: 44 },
  transport: { hp: 22, r: 40, pts: 1500, layer: 'air', alt: 40 },
  jet: { hp: 5, r: 18, pts: 500, layer: 'air', alt: 30 },
  seaplane: { hp: 6, r: 18, pts: 500, layer: 'air', alt: 24 },
  tank: { hp: 10, r: 17, pts: 800, layer: 'ground' },
  flak: { hp: 8, r: 17, pts: 600, layer: 'ground' },
  truck: { hp: 3, r: 13, pts: 300, layer: 'ground' },
  rocket: { hp: 12, r: 18, pts: 1000, layer: 'ground' },
  bunker: { hp: 20, r: 22, pts: 1500, layer: 'ground' },
  gunboat: { hp: 8, r: 16, pts: 700, layer: 'sea' },
  destroyer: { hp: 45, r: 16, pts: 3500, layer: 'sea', hits: [[0, -42, 14], [0, -14, 14], [0, 14, 14], [0, 42, 14]] },
  sub: { hp: 14, r: 12, pts: 1500, layer: 'sea', hits: [[0, -24, 10], [0, 0, 10], [0, 24, 10]] },
  cargo: { hp: 30, r: 16, pts: 2500, layer: 'sea', hits: [[0, -36, 16], [0, -10, 16], [0, 16, 16], [0, 40, 16]] },
  carrier: { hp: 150, r: 30, pts: 15000, layer: 'sea', hits: [[0, -70, 22], [0, -35, 22], [0, 0, 22], [0, 35, 22], [0, 70, 22]] },
};

function pickWeighted(table, r) {
  const entries = Object.entries(table);
  let tot = 0; for (const [, w] of entries) tot += w;
  let x = r() * tot;
  for (const [k, w] of entries) { x -= w; if (x <= 0) return k; }
  return entries[0][0];
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist2 = (ax, ay, bx, by) => (ax - bx) ** 2 + (ay - by) ** 2;

// sprite degli effetti
const fireSprite = () => A.sprite('fx:fire', 64, 64, (g) => {
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, 32);
  gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.2, '#fff3a0'); gr.addColorStop(0.45, '#ffb020'); gr.addColorStop(0.7, '#ff4a10cc'); gr.addColorStop(1, '#a0100000');
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 32, 0, TAU); g.fill();
});
const smokeSprite = () => A.sprite('fx:smoke', 64, 64, (g) => {
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, 32);
  gr.addColorStop(0, 'rgba(70,64,60,0.8)'); gr.addColorStop(0.6, 'rgba(60,56,52,0.45)'); gr.addColorStop(1, 'rgba(50,48,46,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 32, 0, TAU); g.fill();
});

// ------------------------------ schermata d'attesa / locandina -----------------
function drawScroll(ctx, kind, scroll) {
  const img = A.terrain(kind);
  const off = scroll % TH;
  ctx.drawImage(img, 0, off - TH); ctx.drawImage(img, 0, off);
}
function drawTitle(ctx, x, y, size) {
  ctx.save();
  ctx.font = `${size}px "Press Start 2P", monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillText('CIELI DI FUOCO', x + 3, y + 3);
  const gr = ctx.createLinearGradient(0, y, 0, y + size);
  gr.addColorStop(0, '#fff6b0'); gr.addColorStop(0.45, GOLD); gr.addColorStop(1, FIRE);
  ctx.fillStyle = gr; ctx.fillText('CIELI DI FUOCO', x, y);
  ctx.restore();
}
function attractScene(ctx, t) {
  drawScroll(ctx, ['fields', 'sea', 'desert', 'atoll', 'city'][Math.floor(t / 7) % 5], t * SCROLL);
  const order = ['usa', 'uk', 'urss', 'ita'];
  for (let i = 0; i < 4; i++) {
    const x = 225 + (i - 1.5) * 90 + Math.sin(t * 1.3 + i) * 14; const y = 600 + Math.abs(i - 1.5) * 40 + Math.cos(t + i) * 10;
    A.blit(ctx, A.playerSprite(order[i]), x, y, { alt: 30 });
    A.drawProps(ctx, order[i], x, y, t);
    for (let k = 0; k < 4; k++) {
      const by = y - 40 - ((t * 700 + k * 120 + i * 40) % 480);
      ctx.drawImage(A.tracerSprite('#ffe680').c, x - 6, by - 13);
    }
  }
  for (let k = 0; k < 5; k++) {
    const x = 70 + k * 78; const y = 170 + Math.sin(t * 2 + k) * 26;
    A.blit(ctx, A.ENEMY_SPRITES.fighter(), x, y, { alt: 26, flash: Math.sin(t * 9 + k * 2) > 0.92 });
  }
  const cl = A.cloudSprite(3);
  ctx.globalAlpha = 0.5; ctx.drawImage(cl.c, ((t * 30) % (W + 300)) - 220, ((t * 120) % 1000) - 150); ctx.globalAlpha = 1;
}
function drawPoster(ctx, w, h, t) {
  const sc = w / W;
  ctx.save(); ctx.scale(sc, sc);
  drawScroll(ctx, 'fields', t * SCROLL);
  ctx.restore();
  const vh = h / sc;
  ctx.save(); ctx.scale(sc, sc);
  const gr = ctx.createLinearGradient(0, 0, 0, vh);
  gr.addColorStop(0, 'rgba(10,8,20,0.75)'); gr.addColorStop(0.5, 'rgba(60,20,10,0.25)'); gr.addColorStop(1, 'rgba(10,8,20,0.7)');
  ctx.fillStyle = gr; ctx.fillRect(0, 0, W, vh);
  const order = ['usa', 'uk', 'urss', 'ita'];
  for (let i = 0; i < 4; i++) {
    const x = ((t * 80 + i * 120) % (W + 160)) - 80; const y = vh * 0.62 + Math.sin(t * 2 + i) * 10 + (i % 2) * 22;
    A.blit(ctx, A.playerSprite(order[i]), x, y, { rot: Math.PI / 2, alt: 20 });
  }
  for (let k = 0; k < 3; k++) {
    const x = W - (((t * 120) + k * 160) % (W + 160)) + 80; const y = vh * 0.32 + k * 18;
    A.blit(ctx, A.ENEMY_SPRITES.fighter(), x, y, { rot: Math.PI / 2, alt: 18 });
  }
  drawTitle(ctx, W / 2, vh * 0.1, 26);
  A.text(ctx, 'SECONDA GUERRA MONDIALE - 4 FAZIONI - 5 BOSS', W / 2, vh * 0.1 + 38, '#fff', 8, 'center');
  ctx.restore();
}
export function drawPreview(ctx, w, h, t) {
  if (w > h) { drawPoster(ctx, w, h, t); return; }
  ctx.fillStyle = '#0c0d08'; ctx.fillRect(0, 0, w, h);
  const sc = Math.min(w / W, h / H);
  ctx.save();
  ctx.translate((w - W * sc) / 2, (h - H * sc) / 2); ctx.scale(sc, sc);
  ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
  attractScene(ctx, t);
  drawTitle(ctx, W / 2, 60, 26);
  A.text(ctx, 'SCEGLI LA FAZIONE E DECOLLA', W / 2, 100, '#fff', 9, 'center');
  ctx.restore();
}

// =============================== IL GIOCO ======================================
export function createGame(canvas, hooks) {
  const ctx = canvas.getContext('2d');
  const input = new Input(canvas);
  const snd = createSkyAudio();
  const r = Math.random;

  const s = {
    phase: 'select', phaseT: 0, t: 0, sel: 0, plane: null,
    idx: 0, loop: 0, levelT: 0, score: 0, lives: 3, nextLife: 300000, over: false,
    p: { x: W / 2, y: H + 60, alive: true, inv: 0, power: 1, shield: 0, wing: false, fire: 0, fire2: 0, wingFire: 0, respawn: 0, tilt: 0, lastX: W / 2 },
    bombs: 3, bombFx: null,
    shots: [], foes: [], ebul: [], pickups: [], fx: [], smoke: [], texts: [], clouds: [], warnings: [],
    groups: new Map(), groupId: 0, medalChain: 0,
    scroll: 0, spawnAir: 2, spawnGround: 1.5, setIdx: 0, boss: null, banner: null,
    kills: 0, levelDeaths: 0, levelKills: 0, shake: 0, flash: 0, flashColor: '#fff', tally: null,
  };
  const lvl = () => LEVELS[s.idx];
  const levelNo = () => s.loop * LEVELS.length + s.idx + 1;
  const diff = () => 1 + s.idx * 0.07 + s.loop * 0.3; // velocita' dei proiettili
  const rate = () => 1 + s.idx * 0.1 + s.loop * 0.35; // cadenza di fuoco nemica
  const hpMul = () => 1 + s.idx * 0.12 + s.loop * 0.6;
  const mult = () => 1 + s.loop;

  for (let i = 0; i < 3; i++) s.clouds.push(newCloud(r() * H));
  function newCloud(y) { return { seed: Math.floor(r() * 6), x: r() * W, y, v: 150 + r() * 90, a: 0.25 + r() * 0.3, high: r() < 0.3 }; }

  // ------------------------------ punteggio ------------------------------------
  function addScore(n, x, y, color = GOLD, show = true) {
    const p = Math.round(n * mult());
    s.score += p;
    hooks.onScore?.(s.score);
    if (show && x !== undefined) s.texts.push({ text: String(p), x, y, life: 0.9, color });
    while (s.score >= s.nextLife) {
      s.nextLife += 700000;
      if (s.lives < 9) { s.lives += 1; hooks.onLives?.(s.lives); snd.oneUp(); banner('VITA EXTRA!', '', '#ff2fd0', 1.6); }
    }
  }
  function banner(text, sub = '', color = GOLD, life = 2.4, small = false) { s.banner = { text, sub, color, life, max: life, small }; }

  // ------------------------------ effetti --------------------------------------
  function explode(x, y, size = 1, sound = true) {
    s.fx.push({ k: 'ring', x, y, r: 4, max: 24 + size * 34, life: 0.35, t0: 0.35 });
    const n = 2 + Math.round(size * 2);
    for (let i = 0; i < n; i++) {
      s.fx.push({ k: 'ball', x: x + (r() - 0.5) * 16 * size, y: y + (r() - 0.5) * 16 * size, r: 10 * size + r() * 8 * size, life: 0.35 + r() * 0.25 + size * 0.08, t0: 0.6 + size * 0.08, delay: i * 0.04 });
    }
    for (let i = 0; i < 6 + size * 8; i++) {
      const a = r() * TAU; const v = 60 + r() * 240 * Math.sqrt(size);
      s.fx.push({ k: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.25 + r() * 0.45, color: r() < 0.5 ? GOLD : FIRE });
    }
    for (let i = 0; i < 2 + size * 2; i++) s.smoke.push({ x: x + (r() - 0.5) * 18 * size, y: y + (r() - 0.5) * 18 * size, r: 10 + r() * 10 * size, life: 1 + r() * 0.8, max: 1.8, vy: SCROLL * 0.6 });
    if (s.fx.length > 600) s.fx.splice(0, s.fx.length - 600);
    if (s.smoke.length > 140) s.smoke.splice(0, s.smoke.length - 140);
    s.shake = Math.max(s.shake, Math.min(0.45, 0.05 * size));
    if (sound) snd.boom(x, size);
  }
  function splash(x, y) {
    for (let i = 0; i < 14; i++) { const a = -Math.PI / 2 + (r() - 0.5) * 2; const v = 40 + r() * 120; s.fx.push({ k: 'drop', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.6 + r() * 0.4 }); }
    s.fx.push({ k: 'ring', x, y, r: 4, max: 40, life: 0.6, t0: 0.6, color: 'rgba(255,255,255,0.7)' });
    snd.splash(x);
  }

  // ------------------------------ nemici ---------------------------------------
  function newGroup(n) { s.groupId += 1; s.groups.set(s.groupId, { left: n, escaped: 0 }); return s.groupId; }
  function addFoe(kind, props) {
    const D = FOE[kind];
    const hp = D.hp * hpMul();
    const f = { kind, layer: D.layer, hp, max: hp, r: D.r, pts: D.pts, alt: D.alt || 0, hits: D.hits || null, t: 0, flash: 0, fire: 1 + r() * 1.5, rot: 0, vx: 0, vy: 0, burst: 0, burstT: 0, ...props };
    s.foes.push(f);
    return f;
  }
  const aimAt = (x, y) => Math.atan2(s.p.y - y, s.p.x - x);
  function shoot(x, y, ang, spd, kind = 'o', rad = 4) {
    if (s.ebul.length > 320) return;
    s.ebul.push({ x, y, vx: Math.cos(ang) * spd * diff(), vy: Math.sin(ang) * spd * diff(), kind, r: rad });
  }
  function fan(x, y, ang, n, spread, spd, kind, rad) {
    for (let i = 0; i < n; i++) shoot(x, y, ang + (n > 1 ? (i / (n - 1) - 0.5) * spread : 0), spd, kind, rad);
  }
  function ring(x, y, n, spd, off, kind, rad) { for (let i = 0; i < n; i++) shoot(x, y, off + (i / n) * TAU, spd, kind, rad); }
  // si spara solo da dentro lo schermo e non a bruciapelo
  const canFire = (x, y) => s.p.alive && s.phase !== 'clear' && y > 12 && y < H - 40 && x > 0 && x < W && dist2(x, y, s.p.x, s.p.y) > 95 * 95;

  // ondate in volo
  const AIR = {
    vee() {
      const n = 5; const cx = 80 + r() * (W - 160); const g = newGroup(n);
      for (let i = 0; i < n; i++) {
        const o = i - 2;
        addFoe('fighter', { move: 'line', x: cx + o * 34, y: -30 - Math.abs(o) * 28, vy: 150 + s.idx * 6, group: g, shots: 1, fire: 0.6 + r() * 1.4 });
      }
    },
    snake() {
      const n = 6; const x0 = 90 + r() * (W - 180); const g = newGroup(n);
      for (let i = 0; i < n; i++) addFoe('fighter', { move: 'sine', x0, x: x0, y: -30 - i * 42, vy: 130, amp: 90 + r() * 40, freq: 2, ph: -i * 0.45, group: g, red: true, shots: 1 });
    },
    swoop() {
      const side = r() < 0.5 ? -1 : 1; const n = 4; const g = newGroup(n);
      for (let i = 0; i < n; i++) {
        addFoe('fighter', { move: 'arc', x: side < 0 ? -30 - i * 30 : W + 30 + i * 30, y: 60 + i * 26, vx: -side * 220, vy: 120, turn: side * 1.2, delay: 0.5, turnT: 1.3, group: g, shots: 1 });
      }
    },
    loopers() {
      const n = 3; const g = newGroup(n);
      for (let i = 0; i < n; i++) addFoe('fighter', { move: 'loop', x: 90 + i * 135, y: -40 - i * 50, vy: 260, ty: 330 + r() * 120, group: g, shots: 2 });
    },
    behind() {
      const n = 4; const x0 = 70 + r() * (W - 140); const g = newGroup(n);
      for (let i = 0; i < n; i++) {
        const x = x0 + (i % 2 ? 26 : -26);
        s.warnings.push({ x, life: 1.1 });
        addFoe('fighter', { move: 'climb', x, x0: x, y: H + 60 + i * 60, vy: -300, delay: 1.1, group: g, shots: 1, fire: 1.6, behind: true });
      }
    },
    heavy() { for (const x of [130, 320]) addFoe('heavy', { move: 'hover', x, y: -50, ty: 140 + r() * 80, stay: 7, track: 0.6, fire: 1.2 }); },
    ace() { addFoe('ace', { move: 'hover', x: r() < 0.5 ? 100 : 350, y: -50, ty: 170, stay: 9, track: 1.6, fire: 1.2 }); banner('ASSO NEMICO!', 'ABBATTILO PER UN PREMIO', RED, 1.6, true); },
    bombers() { const n = s.idx >= 2 ? 2 : 1; for (let i = 0; i < n; i++) addFoe('bomber', { move: 'line', x: n === 1 ? 225 : 120 + i * 210, y: -70 - i * 80, vy: 42, fire: 1 }); },
    transport() { addFoe('transport', { move: 'line', x: 80 + r() * (W - 160), y: -60, vy: 55, vx: (r() - 0.5) * 20, fire: 99 }); },
    jets() {
      const n = 3; const g = newGroup(n);
      for (let i = 0; i < n; i++) addFoe('jet', { move: 'line', x: 80 + r() * (W - 160), y: -40 - i * 90, vy: 380 + s.loop * 40, home: true, group: g, shots: 1, fire: 0.25 });
    },
    seaplane() {
      const n = 3; const g = newGroup(n);
      for (let i = 0; i < n; i++) addFoe('seaplane', { move: 'sine', x0: 100 + i * 125, x: 100 + i * 125, y: -40 - i * 40, vy: 95, amp: 40, freq: 1.5, ph: i, group: g, shots: 3, fire: 1 });
    },
  };
  // mezzi a terra e navi (scorrono col terreno)
  const GROUND = {
    tank() { const n = 1 + Math.floor(r() * (s.idx >= 2 ? 3 : 2)); const x = 60 + r() * (W - 180); for (let i = 0; i < n; i++) addFoe('tank', { move: 'ground', x: x + i * 52, y: -30 - i * 30, vx: (r() - 0.5) * 14, vy: -8, aim: Math.PI / 2, fire: 1 + r() }); },
    flak() { const n = 1 + Math.floor(r() * 2); for (let i = 0; i < n; i++) addFoe('flak', { move: 'ground', x: 40 + r() * (W - 80), y: -30 - i * 70, aim: Math.PI / 2, fire: 0.8 + r() }); },
    truck() { GROUND.convoy(3); },
    convoy(nn) { const n = nn || 5; const x = 60 + r() * (W - 120); for (let i = 0; i < n; i++) addFoe('truck', { move: 'ground', x, y: -30 - i * 46, vy: -40, fire: 99, medal: true }); },
    rocket() { addFoe('rocket', { move: 'ground', x: 50 + r() * (W - 100), y: -40, fire: 1.5 }); },
    bunker() { addFoe('bunker', { move: 'ground', x: 60 + r() * (W - 120), y: -40, fire: 1.2 }); },
    gunboat() { const n = 2; const x = 60 + r() * (W - 160); for (let i = 0; i < n; i++) addFoe('gunboat', { move: 'ground', x: x + i * 60, x0: x + i * 60, y: -40 - i * 50, vy: -60, zig: true, wake: 0, fire: 1 + r() }); },
    destroyer() { addFoe('destroyer', { move: 'ground', x: 70 + r() * (W - 140), y: -80, vy: -25, wake: 0, fire: 1.4, guns: [{ dx: 0, dy: -36, aim: Math.PI / 2 }, { dx: 0, dy: 34, aim: Math.PI / 2 }] }); },
    sub() { addFoe('sub', { move: 'ground', x: 50 + r() * (W - 100), y: -50, vy: -10, dive: 0, surf: 0, fire: 1.5 }); },
    cargo() { const n = 1 + (r() < 0.5 ? 1 : 0); for (let i = 0; i < n; i++) addFoe('cargo', { move: 'ground', x: 110 + i * 220, y: -80 - i * 60, vy: -18, wake: 0, fire: 99 }); },
    carrier() {
      addFoe('carrier', { move: 'ground', x: 90 + r() * (W - 180), y: -110, vy: -30, wake: 0, fire: 1, launch: 2, launched: 0,
        guns: [{ dx: -14, dy: -60, aim: Math.PI / 2 }, { dx: 14, dy: 60, aim: Math.PI / 2 }] });
      banner('PORTAEREI NEMICA!', 'FERMALA PRIMA CHE LANCI LO STORMO', RED, 1.8, true);
    },
  };
  function runSet(kind) {
    if (AIR[kind]) AIR[kind]();
    else if (kind === 'convoy') GROUND.convoy();
    else if (GROUND[kind]) GROUND[kind]();
  }

  function foeDown(f, byBomb = false) {
    f.dead = true; s.kills += 1; s.levelKills += 1;
    const big = f.kind === 'bomber' || f.kind === 'transport' || f.kind === 'destroyer' || f.kind === 'cargo' || f.kind === 'carrier';
    if (f.layer === 'sea') {
      explode(f.x, f.y, big ? 2.2 : 1.2); splash(f.x, f.y + 10);
      if (f.hits) for (const [dx, dy] of f.hits) explode(f.x + dx, f.y + dy, 0.9, false);
    } else explode(f.x, f.y, big ? 2 : f.layer === 'ground' ? 1.1 : 0.9);
    if (f.layer !== 'air') s.fx.push({ k: 'scorch', x: f.x, y: f.y, life: 6, r: f.r * 1.2 });
    addScore(f.pts, f.x, f.y - 20);
    buzz(big ? 40 : 12);
    // bottino
    if (f.group) {
      const g = s.groups.get(f.group);
      if (g) {
        g.left -= 1;
        if (g.left <= 0 && g.escaped === 0 && (f.red || r() < 0.4)) {
          dropPickup(f.x, f.y, f.red ? powerOrBonus() : randomPickup());
          addScore(1000, f.x, f.y - 40, '#7fffd4');
        }
      }
    }
    if (f.kind === 'transport') { dropPickup(f.x - 14, f.y, powerOrBonus()); dropPickup(f.x + 14, f.y, randomPickup()); }
    else if (f.kind === 'bomber' && r() < 0.6) dropPickup(f.x, f.y, randomPickup());
    else if (f.kind === 'ace') dropPickup(f.x, f.y, r() < 0.5 ? 'G' : 'S');
    else if (f.kind === 'cargo') { dropPickup(f.x, f.y, powerOrBonus()); dropMedal(f.x - 16, f.y + 20); dropMedal(f.x + 16, f.y - 20); }
    else if (f.kind === 'carrier') { dropPickup(f.x, f.y, powerOrBonus()); dropPickup(f.x, f.y + 30, randomPickup()); for (let i = 0; i < 4; i++) dropMedal(f.x + (i - 1.5) * 18, f.y - 40 + i * 20); }
    else if (f.layer !== 'air' && (f.medal || r() < 0.3)) dropMedal(f.x, f.y);
    if (byBomb) return;
  }
  function hitFoe(f, dmg, x) {
    if (f.dead) return;
    if (f.kind === 'sub' && f.surf < 0.5) return; // sott'acqua non si colpisce
    f.hp -= dmg; f.flash = 0.05;
    if (f.hp <= 0) foeDown(f); else snd.hit(x ?? f.x);
  }

  // ------------------------------ potenziamenti ------------------------------
  function powerOrBonus() { return s.p.power < MAX_POWER ? 'P' : randomPickup(); }
  function randomPickup() {
    const opts = ['B', 'S', 'G', 'P'];
    if (s.p.wing) opts.splice(2, 1);
    return opts[Math.floor(r() * opts.length)];
  }
  function dropPickup(x, y, kind) { s.pickups.push({ kind, x: clamp(x, 24, W - 24), y, vy: -80, t: 0, x0: clamp(x, 40, W - 40) }); }
  function dropMedal(x, y) { s.pickups.push({ kind: 'M', x: clamp(x, 20, W - 20), y, vy: -60, t: r() * 3, x0: x }); }
  function collect(pk) {
    const P = s.p;
    if (pk.kind === 'M') {
      s.medalChain += 1;
      const v = Math.min(5000, 200 * s.medalChain);
      addScore(v, pk.x, pk.y - 14, '#ffe680'); snd.medal(s.medalChain);
      return;
    }
    snd.pickup(pk.kind);
    const name = A.PICKUPS[pk.kind].name;
    if (pk.kind === 'P') {
      if (P.power < MAX_POWER) { P.power += 1; s.texts.push({ text: P.power === MAX_POWER ? 'POTENZA MAX!' : `POTENZA ${P.power}`, x: P.x, y: P.y - 50, life: 1.1, color: '#ff6a6a', big: true }); } else addScore(5000, P.x, P.y - 50);
    } else if (pk.kind === 'B') { s.bombs = Math.min(6, s.bombs + 1); s.texts.push({ text: name, x: P.x, y: P.y - 50, life: 1, color: FIRE, big: true }); }
    else if (pk.kind === 'S') { if (P.shield >= 2) addScore(3000, P.x, P.y - 50); P.shield = Math.min(2, P.shield + 1); s.texts.push({ text: name, x: P.x, y: P.y - 50, life: 1, color: '#24d8ff', big: true }); }
    else if (pk.kind === 'G') { if (P.wing) addScore(3000, P.x, P.y - 50); P.wing = true; s.texts.push({ text: name, x: P.x, y: P.y - 50, life: 1, color: '#3ddc6a', big: true }); }
    else if (pk.kind === 'U') { if (s.lives < 9) { s.lives += 1; hooks.onLives?.(s.lives); } snd.oneUp(); s.texts.push({ text: 'VITA EXTRA', x: P.x, y: P.y - 50, life: 1.2, color: '#ff2fd0', big: true }); }
  }

  // ------------------------------ armi del giocatore -------------------------
  function addShot(x, y, ang, { dmg = 1, kind = 'mg', spd = 820, color = '#ffe680' } = {}) {
    s.shots.push({ x, y, vx: Math.sin(ang) * spd, vy: -Math.cos(ang) * spd, dmg, kind, color, t: 0 });
  }
  const deg = (d) => (d * Math.PI) / 180;
  function fireWeapons(dt) {
    const P = s.p; const pl = s.plane; const pw = P.power;
    P.fire -= dt; P.fire2 -= dt; P.wingFire -= dt;
    if (P.fire <= 0) {
      const x = P.x; const y = P.y - 24;
      if (pl.weapon === 'twin') {
        P.fire = 0.085;
        addShot(x - 8, y, 0); addShot(x + 8, y, 0);
        if (pw >= 2) { addShot(x - 14, y + 6, deg(-7)); addShot(x + 14, y + 6, deg(7)); }
        if (pw >= 4) { addShot(x - 3, y - 4, 0); addShot(x + 3, y - 4, 0); }
        snd.gun('twin', x);
      } else if (pl.weapon === 'focus') {
        P.fire = 0.065;
        addShot(x - 4, y, 0, { color: '#fff3a0' }); addShot(x + 4, y, 0, { color: '#fff3a0' });
        if (pw >= 2) addShot(x, y - 6, 0, { color: '#fff3a0' });
        if (pw >= 3) { addShot(x - 12, y + 6, deg(-2.5), { color: '#fff3a0' }); addShot(x + 12, y + 6, deg(2.5), { color: '#fff3a0' }); }
        snd.gun('focus', x);
      } else if (pl.weapon === 'cannon') {
        P.fire = 0.12;
        const o = { dmg: 2.6, kind: 'shell', spd: 760, color: '#ff9a3a' };
        if (pw === 1) addShot(x, y, 0, o);
        else if (pw <= 3) { addShot(x - 6, y, 0, o); addShot(x + 6, y, 0, o); }
        else { addShot(x - 10, y + 4, deg(-4), o); addShot(x, y - 2, 0, o); addShot(x + 10, y + 4, deg(4), o); }
        snd.gun('cannon', x);
      } else {
        P.fire = 0.1;
        const angs = [[-6, 0, 6], [-12, -6, 0, 6, 12], [-18, -10, -4, 4, 10, 18], [-24, -16, -8, 0, 8, 16, 24]][pw - 1];
        for (const a of angs) addShot(x + a * 0.5, y + Math.abs(a) * 0.3, deg(a), { dmg: 1.05, color: '#b0ffc0' });
        snd.gun('fan', x);
      }
    }
    // armi secondarie
    if (P.fire2 <= 0) {
      if (pl.weapon === 'twin' && pw >= 3) {
        P.fire2 = pw >= 4 ? 0.35 : 0.55;
        for (const sx of [-24, 24]) s.shots.push({ x: P.x + sx, y: P.y, vx: sx * 3, vy: -260, dmg: 3, kind: 'homing', t: 0 });
        snd.rocket(P.x);
      } else if (pl.weapon === 'focus' && pw >= 4) {
        P.fire2 = 0.22;
        for (const sx of [-16, 16]) addShot(P.x + sx, P.y - 10, 0, { dmg: 2.5, kind: 'shell', spd: 900, color: '#ffffff' });
      } else if (pl.weapon === 'cannon' && pw >= 3) {
        P.fire2 = pw >= 4 ? 0.3 : 0.42;
        for (const sx of [-22, 22]) s.shots.push({ x: P.x + sx, y: P.y - 6, vx: 0, vy: -380, dmg: 4, kind: 'rocket', ground: 2, t: 0 });
        snd.rocket(P.x);
      } else if (pl.weapon === 'fan' && pw >= 3) {
        P.fire2 = pw >= 4 ? 0.4 : 0.6;
        for (const sx of [-1, 1]) addShot(P.x, P.y, deg(sx * 70), { dmg: 1.2, spd: 640, color: '#b0ffc0' }); // colpi laterali contro chi arriva di fianco
      } else P.fire2 = 0.2;
    }
    if (P.wing && P.wingFire <= 0) {
      P.wingFire = 0.12;
      for (const w of wingPos()) addShot(w.x, w.y - 14, 0, { dmg: 0.8, color: s.plane.color });
    }
  }
  function wingPos() {
    const P = s.p;
    return [{ x: P.x - 40, y: P.y + 22 + Math.sin(s.t * 3) * 3 }, { x: P.x + 40, y: P.y + 22 + Math.cos(s.t * 3) * 3 }];
  }

  // ------------------------------ bomba -----------------------------------------
  function useBomb() {
    if (s.bombs <= 0 || s.bombFx || !s.p.alive || !['play', 'warn', 'boss'].includes(s.phase)) return;
    s.bombs -= 1;
    s.bombFx = { type: s.plane.bomb, t: 0, done: false, x: s.p.x, y: s.p.y };
    s.p.inv = Math.max(s.p.inv, 2.6);
    s.ebul = [];
    snd.bomb(s.plane.bomb === 'katyusha' ? 'rockets' : s.plane.bomb);
    buzz(60);
  }
  function bombDetonate() {
    s.flash = 0.5; s.flashColor = s.plane.bomb === 'shock' ? '#bfe8ff' : '#fff2c0'; s.shake = 0.8;
    s.ebul = [];
    for (const f of s.foes) if (!f.dead && f.y > -30 && f.y < H + 20) { f.sub = 0; if (f.kind === 'sub') f.surf = 1; hitFoe(f, 30 * hpMul(), f.x); }
    const b = s.boss;
    if (b && !b.entering && !b.dying) { b.hp -= 60 * hpMul() * 0.6; b.flash = 0.2; for (const pt of b.parts) if (!pt.dead) damagePart(b, pt, 14 * hpMul()); if (b.hp <= 0) bossDown(); }
  }

  // ------------------------------ giocatore colpito -----------------------------
  function hurtPlayer() {
    const P = s.p;
    if (!P.alive || P.inv > 0 || s.phase === 'clear') return;
    if (P.shield > 0) {
      P.shield -= 1; P.inv = 1.4; s.flash = 0.2; s.flashColor = '#7fe8ff';
      snd.shieldHit(); buzz(50);
      s.ebul = s.ebul.filter((b) => dist2(b.x, b.y, P.x, P.y) > 120 * 120);
      return;
    }
    P.alive = false; P.respawn = 1.8;
    explode(P.x, P.y, 1.8, false); snd.playerDown(P.x); buzz(200);
    s.flash = 0.3; s.flashColor = '#ff6040'; s.shake = 0.6;
    s.levelDeaths += 1; s.medalChain = 0;
    if (P.power >= 2) dropPickup(P.x, P.y - 30, 'P');
    P.power = Math.max(1, P.power - 1); P.wing = false;
    s.lives -= 1; hooks.onLives?.(Math.max(0, s.lives));
    if (s.lives <= 0) { s.phase = 'over'; s.phaseT = 0; snd.engineOff(); snd.music(null); snd.gameOver(); banner('GAME OVER', `PUNTEGGIO ${s.score}`, RED, 99); }
  }

  // =============================== BOSS ===========================================
  function bossBase(over) {
    const max = over.hp * hpMul();
    return { t: 0, flash: 0, hp: max, max, entering: true, dying: 0, x: W / 2, phase2: false, ...over, parts: over.parts.map((p) => ({ flash: 0, aim: Math.PI / 2, fire: 1 + r() * 1.5, dead: false, burst: 0, burstT: 0, ...p, hp: p.hp * hpMul(), max: p.hp * hpMul() })) };
  }
  const BOSSES = {
    mammut: {
      make: () => bossBase({ layer: 'ground', y: -140, ty: 200, hp: 700, hits: [[0, -50, 44], [0, 0, 48], [0, 50, 44]],
        parts: [{ dx: 0, dy: -6, r: 26, hp: 70, kind: 'main', fire: 2 }, { dx: -36, dy: 52, r: 12, hp: 30, kind: 'mg' }, { dx: 36, dy: 52, r: 12, hp: 30, kind: 'mg' }] }),
      update(b, dt) {
        b.x += (clamp(s.p.x, 120, 330) - b.x) * 0.45 * dt;
        b.y = b.ty + Math.sin(b.t * 0.6) * 22;
        b.tread = (b.tread || 0) + dt * 40;
        for (const pt of b.parts) {
          if (pt.dead) continue;
          const px = b.x + pt.dx; const py = b.y + pt.dy;
          pt.aim += Math.atan2(Math.sin(aimAt(px, py) - pt.aim), Math.cos(aimAt(px, py) - pt.aim)) * Math.min(1, dt * 2);
          pt.fire -= dt * rate();
          if (pt.kind === 'main' && pt.fire <= 0) { pt.fire = 2.4; fan(px + Math.cos(pt.aim) * 44, py + Math.sin(pt.aim) * 44, pt.aim, 3, 0.4, 170, 'p', 7); snd.enemyShot(px, true); pt.recoil = 0.25; }
          if (pt.kind === 'mg') stepBurst(pt, dt, 3, 0.1, 1.5, () => { shoot(px, py, aimAt(px, py), 240, 'o', 4); snd.enemyShot(px); });
        }
        if (b.phase2) {
          b.ringT = (b.ringT ?? 2) - dt * rate();
          if (b.ringT <= 0) { b.ringT = 2.8; ring(b.x, b.y, 16, 140, b.t, 'y', 5); snd.enemyShot(b.x, true); }
        }
      },
      draw(b) {
        ctx.save(); ctx.translate(b.x, b.y);
        const hit = b.flash > 0 && Math.floor(s.t * 30) % 2 === 0;
        // cingoli
        for (const sx of [-50, 50]) {
          ctx.fillStyle = '#1e1e1a'; ctx.fillRect(sx - 14, -86, 28, 172);
          ctx.fillStyle = 'rgba(255,255,255,0.12)';
          for (let k = 0; k < 22; k++) { const yy = -86 + ((k * 8 + (b.tread || 0)) % 172); ctx.fillRect(sx - 14, yy, 28, 2.5); }
        }
        // scafo
        const gr = ctx.createLinearGradient(-40, 0, 40, 0);
        gr.addColorStop(0, '#3e4630'); gr.addColorStop(0.5, hit ? '#fff' : '#6d7a50'); gr.addColorStop(1, '#3e4630');
        ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(-38, -82); ctx.lineTo(38, -82); ctx.lineTo(42, 70); ctx.lineTo(30, 86); ctx.lineTo(-30, 86); ctx.lineTo(-42, 70); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.fillStyle = '#2a2e22'; for (let k = 0; k < 4; k++) ctx.fillRect(-26 + k * 14, -76, 10, 18); // griglie motore (dietro)
        ctx.fillStyle = 'rgba(0,0,0,0.25)'; for (let y = -50; y < 80; y += 20) ctx.fillRect(-38, y, 76, 2);
        ctx.restore();
        drawParts(b);
      },
    },
    portaerei: {
      make: () => bossBase({ layer: 'sea', y: -260, ty: 270, hp: 900, len: 400, beam: 104,
        hits: [-160, -120, -80, -40, 0, 40, 80, 120, 160].map((dy) => [0, dy, 46]),
        parts: [
          { dx: -36, dy: -150, r: 13, hp: 30, kind: 'aa' }, { dx: 36, dy: -150, r: 13, hp: 30, kind: 'aa' },
          { dx: -36, dy: -40, r: 13, hp: 30, kind: 'aa' }, { dx: -36, dy: 90, r: 13, hp: 30, kind: 'aa' },
          { dx: 36, dy: 140, r: 13, hp: 30, kind: 'aa' }, { dx: 40, dy: 10, r: 22, hp: 150, kind: 'island' },
        ] }),
      update(b, dt) {
        b.x = W / 2 + Math.sin(b.t * 0.3) * 30;
        b.y = b.ty + Math.sin(b.t * 0.5) * 10;
        wake(b.x, b.y - b.len / 2 + 10, 3, dt);
        b.launch = (b.launch ?? 2.5) - dt * rate();
        if (b.launch <= 0 && s.foes.length < 14) {
          b.launch = b.phase2 ? 2.2 : 3.2;
          const side = r() < 0.5 ? -1 : 1;
          addFoe('fighter', { move: 'arc', x: b.x - 10, y: b.y + 150, vx: 0, vy: -240, turn: side * 3.4, delay: 0.5, turnT: 0.92, shots: 1, fire: 1.8, launched: true });
        }
        for (const pt of b.parts) {
          if (pt.dead) continue;
          const px = b.x + pt.dx; const py = b.y + pt.dy;
          pt.aim = aimAt(px, py);
          pt.fire -= dt * rate();
          if (pt.kind === 'aa' && pt.fire <= 0) { pt.fire = 1.5 + r() * 0.6; fan(px, py, pt.aim, 2, 0.16, 210, 'o', 4); snd.enemyShot(px); }
          if (pt.kind === 'island' && b.phase2) {
            pt.spiral = (pt.spiral ?? 0) - dt;
            if (pt.spiral <= 0) { pt.spiral = 0.13 / rate(); for (const k of [0, Math.PI]) shoot(px, py, b.t * 2.1 + k, 150, 'p', 5); }
          }
          if (pt.kind === 'island' && pt.fire <= 0) { pt.fire = 2.6; fan(px, py, aimAt(px, py), 5, 0.8, 180, 'c', 5); snd.enemyShot(px, true); }
        }
      },
      draw(b) {
        ctx.save(); ctx.translate(b.x, b.y);
        A.drawCarrierHull(ctx, b.len, b.beam, s.t);
        if (b.flash > 0) { ctx.globalAlpha = 0.35; ctx.fillStyle = '#fff'; ctx.fillRect(-b.beam / 2, -b.len / 2, b.beam, b.len); ctx.globalAlpha = 1; }
        // aerei parcheggiati sul ponte
        for (let k = 0; k < 3; k++) A.blit(ctx, A.ENEMY_SPRITES.fighter(), -14 + (k % 2) * 12, 110 + k * 22, { rot: Math.PI, sx: 0.6, sy: 0.6 });
        ctx.restore();
        drawParts(b);
      },
    },
    colosso: {
      make: () => bossBase({ layer: 'air', y: -160, ty: 170, hp: 1000,
        hits: [[0, -40, 24], [0, 0, 28], [0, 40, 24], [-60, 0, 20], [60, 0, 20], [-115, 4, 18], [115, 4, 18]],
        parts: [
          { dx: -70, dy: 4, r: 15, hp: 50, kind: 'engine' }, { dx: 70, dy: 4, r: 15, hp: 50, kind: 'engine' },
          { dx: -130, dy: 8, r: 14, hp: 50, kind: 'engine' }, { dx: 130, dy: 8, r: 14, hp: 50, kind: 'engine' },
          { dx: -38, dy: 28, r: 11, hp: 40, kind: 'turret' }, { dx: 38, dy: 28, r: 11, hp: 40, kind: 'turret' }, { dx: 0, dy: -46, r: 11, hp: 40, kind: 'turret' },
        ] }),
      update(b, dt) {
        b.x = W / 2 + Math.sin(b.t * 0.5) * 80;
        b.y = b.ty + Math.sin(b.t * 1.0) * 24;
        for (const pt of b.parts) {
          if (pt.dead) { if (pt.kind === 'engine' && r() < dt * 12) s.smoke.push({ x: b.x + pt.dx, y: b.y + pt.dy, r: 8 + r() * 6, life: 0.9, max: 0.9, vy: 140 }); continue; }
          const px = b.x + pt.dx; const py = b.y + pt.dy;
          pt.aim = aimAt(px, py);
          if (pt.kind === 'turret') stepBurst(pt, dt, 3, 0.09, 1.9, () => { shoot(px, py, aimAt(px, py), 230, 'o', 4); snd.enemyShot(px); });
        }
        b.bay = (b.bay ?? 2.5) - dt * rate();
        if (b.bay <= 0) { b.bay = 3.4; fan(b.x, b.y + 30, Math.PI / 2, 5, 0.7, 120, 'p', 7); snd.enemyShot(b.x, true); }
        if (b.phase2) {
          b.ringT = (b.ringT ?? 1.5) - dt * rate();
          if (b.ringT <= 0) { b.ringT = 2.3; ring(b.x, b.y + 10, 18, 135, b.t * 0.7, 'c', 5); }
        }
      },
      draw(b) {
        ctx.save(); ctx.translate(b.x, b.y);
        const hit = b.flash > 0 && Math.floor(s.t * 30) % 2 === 0;
        // ombra
        ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(40, 70, 160, 36, 0, 0, TAU); ctx.fill();
        const wing = ctx.createLinearGradient(0, -30, 0, 30);
        wing.addColorStop(0, hit ? '#fff' : '#5a6048'); wing.addColorStop(1, hit ? '#ffd0c0' : '#353a2a');
        ctx.fillStyle = wing;
        ctx.beginPath(); ctx.moveTo(-170, 8); ctx.lineTo(-40, -20); ctx.lineTo(40, -20); ctx.lineTo(170, 8); ctx.lineTo(160, 22); ctx.lineTo(-160, 22); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#2a2e22'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = '#f2c230'; ctx.fillRect(-170, 8, 14, 12); ctx.fillRect(156, 8, 14, 12);
        ctx.fillStyle = '#4a503c'; ctx.beginPath(); ctx.moveTo(-58, -62); ctx.lineTo(58, -62); ctx.lineTo(48, -50); ctx.lineTo(-48, -50); ctx.closePath(); ctx.fill();
        const hull = ctx.createLinearGradient(-30, 0, 30, 0);
        hull.addColorStop(0, '#2e3226'); hull.addColorStop(0.5, hit ? '#fff' : '#7a8260'); hull.addColorStop(1, '#2e3226');
        ctx.fillStyle = hull;
        ctx.beginPath(); ctx.moveTo(0, 74); ctx.quadraticCurveTo(32, 52, 28, -20); ctx.lineTo(16, -66); ctx.lineTo(-16, -66); ctx.lineTo(-28, -20); ctx.quadraticCurveTo(-32, 52, 0, 74); ctx.fill();
        ctx.fillStyle = '#a8d8ef'; ctx.beginPath(); ctx.ellipse(0, 58, 10, 9, 0, 0, TAU); ctx.fill(); // muso vetrato
        ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1; for (let k = -40; k <= 40; k += 14) { ctx.beginPath(); ctx.moveTo(-24, k); ctx.lineTo(24, k); ctx.stroke(); }
        ctx.restore();
        drawParts(b);
      },
    },
    corazzata: {
      make: () => bossBase({ layer: 'sea', y: -280, ty: 300, hp: 1300, len: 440, beam: 112,
        hits: [-180, -140, -100, -60, -20, 20, 60, 100, 140, 180].map((dy) => [0, dy, 48]),
        parts: [
          { dx: 0, dy: -150, r: 22, hp: 80, kind: 'main' }, { dx: 0, dy: -98, r: 22, hp: 80, kind: 'main' }, { dx: 0, dy: 140, r: 22, hp: 80, kind: 'main' },
          { dx: -40, dy: -40, r: 12, hp: 35, kind: 'sec' }, { dx: 40, dy: -40, r: 12, hp: 35, kind: 'sec' },
          { dx: -40, dy: 70, r: 12, hp: 35, kind: 'sec' }, { dx: 40, dy: 70, r: 12, hp: 35, kind: 'sec' },
        ] }),
      update(b, dt) {
        b.x = W / 2 + Math.sin(b.t * 0.25) * 28;
        b.y = b.ty + Math.sin(b.t * 0.4) * 12;
        wake(b.x, b.y - b.len / 2 + 10, 3, dt);
        let k = 0;
        for (const pt of b.parts) {
          if (pt.dead) continue;
          const px = b.x + pt.dx; const py = b.y + pt.dy;
          const want = aimAt(px, py);
          pt.aim += Math.atan2(Math.sin(want - pt.aim), Math.cos(want - pt.aim)) * Math.min(1, dt * (pt.kind === 'main' ? 1.2 : 3));
          pt.fire -= dt * rate();
          if (pt.kind === 'main' && pt.fire <= 0) { pt.fire = 2.8 + k * 0.3; fan(px + Math.cos(pt.aim) * 30, py + Math.sin(pt.aim) * 30, pt.aim, 3, 0.3, 160, 'c', 7); snd.enemyShot(px, true); pt.recoil = 0.25; }
          if (pt.kind === 'sec' && pt.fire <= 0) { pt.fire = 1.2 + r() * 0.5; shoot(px, py, pt.aim, 230, 'o', 4); snd.enemyShot(px); }
          k += 1;
        }
        if (b.phase2) {
          b.fanT = (b.fanT ?? 1) - dt * rate();
          if (b.fanT <= 0) { b.fanT = 2.2; b.alt = !b.alt; fan(b.x, b.y + 20, Math.PI / 2 + (b.alt ? 0.08 : -0.08), 11, 1.9, 150, 'p', 5); snd.enemyShot(b.x, true); }
        }
      },
      draw(b) {
        ctx.save(); ctx.translate(b.x, b.y);
        const { len, beam } = b;
        ctx.fillStyle = b.flash > 0 ? '#c8ccd2' : '#4e555e';
        ctx.beginPath(); ctx.moveTo(0, -len / 2); ctx.quadraticCurveTo(beam / 2, -len * 0.3, beam / 2, -len * 0.08); ctx.lineTo(beam / 2, len * 0.4);
        ctx.quadraticCurveTo(beam / 2, len / 2, 0, len / 2); ctx.quadraticCurveTo(-beam / 2, len / 2, -beam / 2, len * 0.4); ctx.lineTo(-beam / 2, -len * 0.08);
        ctx.quadraticCurveTo(-beam / 2, -len * 0.3, 0, -len / 2); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#2c3036'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = '#8a7556'; // ponte in legno
        ctx.beginPath(); ctx.moveTo(0, -len / 2 + 14); ctx.quadraticCurveTo(beam / 2 - 8, -len * 0.3, beam / 2 - 8, -len * 0.08); ctx.lineTo(beam / 2 - 8, len * 0.4); ctx.quadraticCurveTo(beam / 2 - 8, len / 2 - 8, 0, len / 2 - 8);
        ctx.quadraticCurveTo(-beam / 2 + 8, len / 2 - 8, -beam / 2 + 8, len * 0.4); ctx.lineTo(-beam / 2 + 8, -len * 0.08); ctx.quadraticCurveTo(-beam / 2 + 8, -len * 0.3, 0, -len / 2 + 14); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 1; for (let x = -beam / 2 + 14; x < beam / 2 - 10; x += 6) { ctx.beginPath(); ctx.moveTo(x, -len * 0.3); ctx.lineTo(x, len * 0.42); ctx.stroke(); }
        // sovrastruttura, fumaioli e plancia
        ctx.fillStyle = '#6c747e'; ctx.fillRect(-26, -60, 52, 120);
        ctx.fillStyle = '#7e8790'; ctx.fillRect(-18, -50, 36, 40);
        ctx.fillStyle = '#2a2e33'; ctx.beginPath(); ctx.ellipse(0, 20, 12, 16, 0, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(0, 50, 10, 12, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#ff3340'; ctx.beginPath(); ctx.arc(0, -30, 5 + Math.sin(s.t * 6), 0, TAU); ctx.fill();
        ctx.restore();
        drawParts(b);
      },
    },
    alanera: {
      make: () => bossBase({ layer: 'air', y: -170, ty: 180, hp: 1600,
        hits: [[0, 0, 36], [-70, 10, 26], [70, 10, 26], [-130, 14, 20], [130, 14, 20], [-180, 20, 14], [180, 20, 14]],
        parts: [{ dx: -62, dy: 26, r: 15, hp: 60, kind: 'jet' }, { dx: 62, dy: 26, r: 15, hp: 60, kind: 'jet' }, { dx: -128, dy: 16, r: 14, hp: 60, kind: 'jet' }, { dx: 128, dy: 16, r: 14, hp: 60, kind: 'jet' }] }),
      update(b, dt) {
        b.x = W / 2 + Math.sin(b.t * 0.4) * 70;
        b.y = b.ty + Math.sin(b.t * 0.9) * 22;
        const frac = b.hp / b.max;
        for (const pt of b.parts) {
          if (pt.dead) { if (r() < dt * 14) s.smoke.push({ x: b.x + pt.dx, y: b.y + pt.dy, r: 8 + r() * 6, life: 0.9, max: 0.9, vy: 150 }); continue; }
          const px = b.x + pt.dx; const py = b.y + pt.dy;
          pt.fire -= dt * rate();
          if (pt.fire <= 0) { pt.fire = 1.9 + r() * 0.5; shoot(px, py + 10, aimAt(px, py), 220, 'p', 5); snd.enemyShot(px); }
        }
        b.patT = (b.patT ?? 1.5) - dt * rate();
        if (frac > 0.6) {
          if (b.patT <= 0) { b.patT = 2.2; fan(b.x, b.y + 30, aimAt(b.x, b.y), 7, 1.1, 170, 'o', 5); snd.enemyShot(b.x, true); }
        } else if (frac > 0.25) {
          b.spT = (b.spT ?? 0) - dt;
          if (b.spT <= 0) { b.spT = 0.1 / rate(); for (const k of [0, Math.PI]) shoot(b.x, b.y + 10, b.t * 2.4 + k, 140, 'c', 5); }
          if (b.patT <= 0) { b.patT = 2.6; fan(b.x, b.y + 30, aimAt(b.x, b.y), 3, 0.25, 240, 'p', 6); }
        } else {
          if (b.patT <= 0) { b.patT = 1.4; b.alt = !b.alt; ring(b.x, b.y + 10, 24, 135, b.alt ? 0 : Math.PI / 24, 'p', 5); snd.enemyShot(b.x, true); }
          b.spT = (b.spT ?? 0) - dt;
          if (b.spT <= 0) { b.spT = 0.9; fan(b.x, b.y + 30, aimAt(b.x, b.y), 3, 0.2, 260, 'y', 5); }
        }
      },
      draw(b) {
        ctx.save(); ctx.translate(b.x, b.y);
        const hit = b.flash > 0 && Math.floor(s.t * 30) % 2 === 0;
        ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.moveTo(30, 120); ctx.lineTo(-170 + 30, 150); ctx.lineTo(230, 150); ctx.closePath(); ctx.fill();
        const gr = ctx.createLinearGradient(0, -40, 0, 50);
        gr.addColorStop(0, hit ? '#fff' : '#3a3e48'); gr.addColorStop(1, hit ? '#ffd0d0' : '#16181e');
        ctx.fillStyle = gr;
        // tuttala a freccia: punta in basso (verso il giocatore)
        ctx.beginPath(); ctx.moveTo(0, 56); ctx.lineTo(205, -6); ctx.lineTo(200, 14); ctx.lineTo(150, 30); ctx.lineTo(110, 18); ctx.lineTo(70, 34); ctx.lineTo(30, 20);
        ctx.lineTo(0, 36); ctx.lineTo(-30, 20); ctx.lineTo(-70, 34); ctx.lineTo(-110, 18); ctx.lineTo(-150, 30); ctx.lineTo(-200, 14); ctx.lineTo(-205, -6); ctx.closePath();
        ctx.moveTo(0, 56); ctx.lineTo(-205, -6); ctx.lineTo(0, -40); ctx.lineTo(205, -6); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = RED; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-205, -6); ctx.lineTo(0, -40); ctx.lineTo(205, -6); ctx.stroke();
        ctx.fillStyle = '#a8d8ef'; ctx.beginPath(); ctx.ellipse(0, 18, 9, 14, 0, 0, TAU); ctx.fill();
        // luci rosse pulsanti
        ctx.fillStyle = `rgba(255,51,64,${0.5 + 0.5 * Math.sin(s.t * 8)})`;
        for (const x of [-150, -90, 90, 150]) { ctx.beginPath(); ctx.arc(x, 4, 3, 0, TAU); ctx.fill(); }
        ctx.restore();
        drawParts(b);
      },
    },
  };
  // raffica di n colpi ogni `every` secondi
  function stepBurst(obj, dt, n, gap, every, fire) {
    if (obj.burst > 0) {
      obj.burstT -= dt;
      if (obj.burstT <= 0) { obj.burst -= 1; obj.burstT = gap; fire(); }
      return;
    }
    obj.fire -= dt * rate();
    if (obj.fire <= 0) { obj.fire = every + r() * 0.4; obj.burst = n; obj.burstT = 0; }
  }

  function damagePart(b, pt, dmg) {
    pt.hp -= dmg; pt.flash = 0.06; b.hp -= dmg * 0.4;
    if (pt.hp <= 0 && !pt.dead) {
      pt.dead = true;
      explode(b.x + pt.dx, b.y + pt.dy, 1.4);
      addScore(3000, b.x + pt.dx, b.y + pt.dy - 20, '#ff9a3a');
      b.hp -= b.max * 0.04;
    }
  }
  function drawParts(b) {
    for (const pt of b.parts) {
      const x = b.x + pt.dx; const y = b.y + pt.dy;
      if (pt.dead) { ctx.fillStyle = '#1a1612'; ctx.beginPath(); ctx.arc(x, y, pt.r * 0.9, 0, TAU); ctx.fill(); ctx.fillStyle = `rgba(255,${100 + r() * 80},20,0.7)`; ctx.beginPath(); ctx.arc(x + (r() - 0.5) * 4, y + (r() - 0.5) * 4, pt.r * 0.35, 0, TAU); ctx.fill(); continue; }
      const fl = pt.flash > 0;
      const rec = (pt.recoil || 0) * 20;
      if (pt.kind === 'main' && b.id === 'mammut') {
        const spr = A.tankTurret('#5f6c44');
        ctx.save(); ctx.translate(x, y); ctx.rotate(pt.aim - Math.PI / 2);
        ctx.fillStyle = '#22241c'; ctx.fillRect(-9, 18 - rec, 5, 40); ctx.fillRect(4, 18 - rec, 5, 40);
        ctx.fillStyle = fl ? '#fff' : '#5f6c44'; ctx.beginPath(); ctx.ellipse(0, 0, 26, 30, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.arc(-8, -10, 6, 0, TAU); ctx.fill();
        ctx.restore();
        void spr;
      } else if (pt.kind === 'main') {
        const spr = A.shipTurret(1.7, 3, '#7a828c');
        A.blit(ctx, spr, x, y, { rot: pt.aim - Math.PI / 2, flash: fl });
      } else if (pt.kind === 'sec' || pt.kind === 'aa') {
        A.blit(ctx, A.shipTurret(0.9, 2, '#8a929c'), x, y, { rot: pt.aim - Math.PI / 2, flash: fl });
      } else if (pt.kind === 'mg' || pt.kind === 'turret') {
        ctx.save(); ctx.translate(x, y); ctx.rotate(pt.aim - Math.PI / 2);
        ctx.fillStyle = '#1a1a1a'; ctx.fillRect(-1.5, 4, 3, 16);
        ctx.fillStyle = fl ? '#fff' : (pt.kind === 'turret' ? '#a8d8ef' : '#4e583a'); ctx.beginPath(); ctx.arc(0, 0, pt.r * 0.8, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#222'; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.restore();
      } else if (pt.kind === 'island') {
        A.drawIsland(ctx, x, y, 80, fl);
      } else if (pt.kind === 'engine' || pt.kind === 'jet') {
        ctx.fillStyle = fl ? '#fff' : '#20241c'; ctx.beginPath(); ctx.ellipse(x, y, pt.r * 0.6, pt.r * 1.2, 0, 0, TAU); ctx.fill();
        if (pt.kind === 'engine') {
          ctx.strokeStyle = `rgba(230,230,230,${0.35 + 0.3 * Math.sin(s.t * 50 + pt.dx)})`; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(x - 13, y + pt.r + 2); ctx.lineTo(x + 13, y + pt.r + 2); ctx.stroke();
        } else {
          ctx.fillStyle = `rgba(255,${150 + r() * 80},60,0.8)`; ctx.beginPath(); ctx.ellipse(x, y - pt.r - 4, 4, 6 + r() * 4, 0, 0, TAU); ctx.fill();
        }
      }
      pt.recoil = Math.max(0, (pt.recoil || 0) - 0.016);
    }
  }
  function spawnBoss() {
    const def = BOSSES[lvl().boss];
    s.boss = def.make();
    s.boss.id = lvl().boss; s.boss.def = def;
    snd.music('boss');
  }
  function bossDown() {
    const b = s.boss;
    if (!b || b.dying) return;
    b.dying = 3; b.hp = 0;
    s.ebul = [];
    snd.bossDown(); buzz(300);
    addScore(30000 * (s.idx + 1), b.x, b.y - 40, GOLD);
  }
  function updateBoss(dt) {
    const b = s.boss;
    b.t += dt; b.flash = Math.max(0, b.flash - dt);
    for (const pt of b.parts) pt.flash = Math.max(0, pt.flash - dt);
    if (b.dying) {
      b.dying -= dt;
      if (r() < dt * 14) {
        const h = b.hits[Math.floor(r() * b.hits.length)];
        explode(b.x + h[0] + (r() - 0.5) * h[2], b.y + h[1] + (r() - 0.5) * h[2], 1 + r(), false);
      }
      if (b.layer === 'air') b.y += dt * 30; else b.y += dt * 20;
      if (b.dying <= 0) {
        for (const h of b.hits) explode(b.x + h[0], b.y + h[1], 2.2, false);
        if (b.layer === 'sea') splash(b.x, b.y);
        s.flash = 0.6; s.flashColor = '#fff2c0'; s.shake = 1;
        dropPickup(b.x - 30, b.y, 'P'); dropPickup(b.x + 30, b.y, 'B');
        if (s.idx === 2 || s.idx === 4) dropPickup(b.x, b.y + 30, 'U');
        for (let i = 0; i < 8; i++) dropMedal(b.x + (r() - 0.5) * 160, b.y + (r() - 0.5) * 100);
        s.boss = null;
        startClear();
      }
      return;
    }
    if (b.entering) {
      b.y += (b.ty - b.y) * Math.min(1, dt * 1.1) + dt * 20;
      if (b.y >= b.ty - 4) { b.y = b.ty; b.entering = false; b.t = 0; }
      return;
    }
    if (!b.phase2 && b.hp < b.max * 0.5) { b.phase2 = true; banner('ATTENZIONE!', 'IL NEMICO E\' INFURIATO', RED, 1.4, true); }
    b.def.update(b, dt);
  }

  // ------------------------------ scia delle navi ----------------------------
  function wake(x, y, size, dt) {
    if (r() < dt * 30) s.fx.push({ k: 'wake', x: x + (r() - 0.5) * 8 * size, y, life: 1.6, t0: 1.6, s: size });
  }

  // ------------------------------ fasi -------------------------------------------
  function startLevel(first) {
    s.phase = 'intro'; s.phaseT = 0; s.levelT = 0; s.setIdx = 0;
    s.spawnAir = 2.5; s.spawnGround = 1.2; s.levelDeaths = 0; s.levelKills = 0;
    s.groups.clear();
    if (first) { s.p.x = W / 2; s.p.y = H + 60; }
    const L = lvl();
    banner(`OPERAZIONE ${levelNo()}`, `${L.name} ${L.year}`, GOLD, 3.2);
    s.bannerSub2 = L.sub;
    snd.music(L.song); snd.levelStart();
  }
  function startClear() {
    s.phase = 'clear'; s.phaseT = 0;
    const noDeath = s.levelDeaths === 0;
    const items = [
      ['ABBATTIMENTI', s.levelKills, s.levelKills * 100],
      ['BOMBE RIMASTE', s.bombs, s.bombs * 5000],
      ['NESSUN ABBATTUTO', noDeath ? 'SI' : 'NO', noDeath ? 50000 * (s.idx + 1) : 0],
    ];
    s.tally = { items, total: items.reduce((a, it) => a + it[2], 0), added: false };
    snd.music(null); snd.clear();
    s.ebul = [];
  }
  function nextLevel() {
    s.idx += 1;
    if (s.idx >= LEVELS.length) { s.idx = 0; s.loop += 1; banner('VITTORIA!', 'IL NEMICO CONTRATTACCA: SI RIPARTE', GOLD, 3); }
    s.foes = s.foes.filter((f) => f.layer === 'air');
    startLevel(false);
  }

  // ------------------------------ scelta della fazione ---------------------------
  const CARD = (i) => ({ x: 18 + (i % 2) * 215, y: 168 + Math.floor(i / 2) * 214, w: 199, h: 200 });
  const GO_BTN = { x: 105, y: 704, w: 240, h: 54 };
  function chooseConfirm() {
    if (s.phase !== 'select') return;
    s.plane = A.PLANES[s.sel];
    s.bombs = s.plane.bombs; s.p.shield = s.plane.armor;
    hooks.onLives?.(s.lives);
    snd.confirm(); snd.engine(s.plane.id); snd.takeoff();
    startLevel(true);
  }
  function selectMove(d) {
    const n = (s.sel + d + 4) % 4;
    if (n !== s.sel) { s.sel = n; snd.select(); }
  }

  // ------------------------------ comandi touch --------------------------------
  const pointers = bindPointers(canvas, W, H, {
    down(pt) {
      snd.unlock();
      if (s.phase === 'select') {
        for (let i = 0; i < 4; i++) {
          const c = CARD(i);
          if (pt.x > c.x && pt.x < c.x + c.w && pt.y > c.y && pt.y < c.y + c.h) { if (s.sel === i) chooseConfirm(); else { s.sel = i; snd.select(); } return; }
        }
        if (pt.x > GO_BTN.x && pt.x < GO_BTN.x + GO_BTN.w && pt.y > GO_BTN.y - 10 && pt.y < GO_BTN.y + GO_BTN.h + 10) chooseConfirm();
        return;
      }
      pt.lx = pt.x; pt.ly = pt.y;
      // secondo dito appoggiato mentre si pilota: bomba
      if (pointers && pointers.active.size >= 2) useBomb();
    },
    move(pt) {
      if (s.phase === 'select' || pt.lx === undefined) return;
      // si pilota col dito che e' arrivato per primo
      const first = pointers.active.values().next().value;
      if (first !== pt) { pt.lx = pt.x; pt.ly = pt.y; return; }
      if (s.p.alive && controllable()) {
        s.p.x = clamp(s.p.x + (pt.x - pt.lx) * 1.35, 22, W - 22);
        s.p.y = clamp(s.p.y + (pt.y - pt.ly) * 1.35, 110, H - 36);
        s.p.dragVx = (pt.x - pt.lx) * 60;
      }
      pt.lx = pt.x; pt.ly = pt.y;
    },
  });
  const controllable = () => ['play', 'warn', 'boss', 'clear'].includes(s.phase) || (s.phase === 'intro' && (s.phaseT > 1.2 || s.p.y < 700));

  // ------------------------------ aggiornamento ----------------------------------
  function update(dt) {
    s.t += dt; s.phaseT += dt;
    snd.tick();
    if (input.wasPressed('KeyM')) { const on = snd.toggleMusic(); s.texts.push({ text: on ? 'MUSICA ON' : 'MUSICA OFF', x: W / 2, y: H / 2, life: 1, color: '#fff', big: true }); }
    s.scroll += dt * SCROLL * (s.phase === 'select' ? 0.6 : 1);
    s.shake = Math.max(0, s.shake - dt); s.flash = Math.max(0, s.flash - dt);
    if (s.banner) { s.banner.life -= dt; if (s.banner.life <= 0) s.banner = null; }

    if (s.phase === 'select') {
      if (input.wasPressed('ArrowLeft', 'KeyA')) selectMove(-1);
      if (input.wasPressed('ArrowRight', 'KeyD')) selectMove(1);
      if (input.wasPressed('ArrowUp', 'KeyW', 'ArrowDown', 'KeyS')) selectMove(2);
      if (input.wasPressed('Space', 'Enter', 'KeyX')) chooseConfirm();
      updateClouds(dt);
      input.endFrame();
      return;
    }
    if (s.phase === 'over') {
      updateWorld(dt);
      if (s.phaseT > 3 && !s.over) { s.over = true; snd.stopAll(); hooks.onGameOver?.(s.score); }
      input.endFrame();
      return;
    }

    updatePlayer(dt);
    if (input.wasPressed('Space', 'KeyX', 'KeyB', 'ShiftLeft', 'ShiftRight')) useBomb();

    if (s.phase === 'intro') { if (s.phaseT > 3.2) { s.phase = 'play'; s.phaseT = 0; } }
    else if (s.phase === 'play') {
      s.levelT += dt;
      director(dt);
      if (s.levelT >= lvl().time) { s.phase = 'warn'; s.phaseT = 0; snd.music(null); snd.warning(); banner('ATTENZIONE!', `${lvl().bossName} IN ARRIVO`, RED, 3.4); }
    } else if (s.phase === 'warn') {
      if (s.phaseT > 3.6) { s.phase = 'boss'; s.phaseT = 0; spawnBoss(); s.banner = { text: lvl().bossName, sub: lvl().bossSub, color: RED, life: 2.4, max: 2.4 }; }
    } else if (s.phase === 'clear') {
      if (!s.tally.added && s.phaseT > 2.2) { s.tally.added = true; addScore(s.tally.total, undefined, undefined, GOLD, false); }
      if (s.phaseT > 6) nextLevel();
    }
    if (s.boss) updateBoss(dt);
    updateWorld(dt);
    input.endFrame();
  }

  function director(dt) {
    const L = lvl();
    while (s.setIdx < L.sets.length && s.levelT >= L.sets[s.setIdx][0]) { runSet(L.sets[s.setIdx][1]); s.setIdx += 1; }
    s.spawnAir -= dt;
    if (s.spawnAir <= 0) {
      s.spawnAir = Math.max(1.15, 2.7 - s.idx * 0.18 - s.loop * 0.35) * (0.8 + r() * 0.4);
      const airCount = s.foes.filter((f) => f.layer === 'air').length;
      if (airCount < 16) AIR[pickWeighted(L.air, r)]();
    }
    s.spawnGround -= dt;
    if (s.spawnGround <= 0) {
      s.spawnGround = Math.max(1.4, 2.6 - s.idx * 0.1 - s.loop * 0.3) * (0.8 + r() * 0.5);
      GROUND[pickWeighted(L.ground, r)]();
    }
  }

  function updatePlayer(dt) {
    const P = s.p;
    P.inv = Math.max(0, P.inv - dt);
    if (!P.alive) {
      P.respawn -= dt;
      if (P.respawn <= 0 && s.lives > 0) {
        P.alive = true; P.x = W / 2; P.y = H + 50; P.inv = 3; P.entering = true;
        P.shield = s.plane.armor; s.bombs = Math.max(s.bombs, s.plane.bombs);
      }
      return;
    }
    let ax = 0; let ay = 0;
    if (input.isDown('ArrowLeft', 'KeyA')) ax -= 1;
    if (input.isDown('ArrowRight', 'KeyD')) ax += 1;
    if (input.isDown('ArrowUp', 'KeyW')) ay -= 1;
    if (input.isDown('ArrowDown', 'KeyS')) ay += 1;
    if (P.entering || (s.phase === 'intro' && s.phaseT < 1.2)) {
      P.y += (660 - P.y) * Math.min(1, dt * 2.2);
      if (Math.abs(P.y - 660) < 6) P.entering = false;
    } else if (controllable()) {
      const n = Math.hypot(ax, ay) || 1;
      P.x = clamp(P.x + (ax / n) * s.plane.speed * dt, 22, W - 22);
      P.y = clamp(P.y + (ay / n) * s.plane.speed * dt, 110, H - 36);
    }
    const vx = ax * s.plane.speed + (P.dragVx || 0);
    P.dragVx = (P.dragVx || 0) * Math.max(0, 1 - dt * 10);
    P.tilt += (clamp(vx / 400, -1, 1) - P.tilt) * Math.min(1, dt * 8);
    snd.engineThrottle(Math.abs(P.tilt) + (ay < 0 ? 0.6 : 0));
    if (['play', 'warn', 'boss'].includes(s.phase) || (s.phase === 'intro' && s.phaseT > 1.6)) fireWeapons(dt);
  }

  function updateClouds(dt) {
    if (r() < dt * 0.45) s.clouds.push(newCloud(-80));
    for (const cl of s.clouds) cl.y += cl.v * dt;
    s.clouds = s.clouds.filter((cl) => cl.y < H + 90);
  }

  function updateWorld(dt) {
    const P = s.p;
    updateClouds(dt);
    for (const w of s.warnings) w.life -= dt;
    s.warnings = s.warnings.filter((w) => w.life > 0);

    // bomba speciale
    if (s.bombFx) {
      const B = s.bombFx; B.t += dt;
      if (!B.done && B.t >= 0.6) { B.done = true; bombDetonate(); }
      if (B.type === 'carpet' && B.t > 0.45 && B.t < 1.25 && r() < dt * 30) explode(30 + r() * (W - 60), H - (B.t - 0.45) * 900 + (r() - 0.5) * 60, 1.3, false);
      if ((B.type === 'rockets' || B.type === 'katyusha') && B.t > 0.45 && B.t < 1.1 && r() < dt * 28) explode(30 + r() * (W - 60), 40 + r() * 560, 1.2, false);
      if (B.t > 1.8) s.bombFx = null;
    }

    // colpi del giocatore
    for (const sh of s.shots) {
      sh.t += dt;
      if (sh.kind === 'homing') {
        let best = null; let bd = 1e9;
        for (const f of s.foes) { if (f.dead || f.y < 0) continue; const d = dist2(f.x, f.y, sh.x, sh.y); if (d < bd) { bd = d; best = f; } }
        const tx = best ? best.x : (s.boss && !s.boss.entering ? s.boss.x : sh.x); const ty = best ? best.y : (s.boss ? s.boss.y : -100);
        const want = Math.atan2(ty - sh.y, tx - sh.x); const cur = Math.atan2(sh.vy, sh.vx);
        const na = cur + clamp(Math.atan2(Math.sin(want - cur), Math.cos(want - cur)), -5 * dt, 5 * dt);
        const sp = Math.min(640, Math.hypot(sh.vx, sh.vy) + 900 * dt);
        sh.vx = Math.cos(na) * sp; sh.vy = Math.sin(na) * sp;
        if (r() < dt * 40) s.smoke.push({ x: sh.x, y: sh.y, r: 3, life: 0.35, max: 0.35, vy: 0 });
      } else if (sh.kind === 'rocket') {
        sh.vy -= 900 * dt;
        if (r() < dt * 40) s.smoke.push({ x: sh.x, y: sh.y + 10, r: 3.5, life: 0.4, max: 0.4, vy: 0 });
      }
      sh.x += sh.vx * dt; sh.y += sh.vy * dt;
      if (sh.y < -30 || sh.x < -30 || sh.x > W + 30 || sh.t > 2.5) { sh.dead = true; continue; }
      // boss
      const b = s.boss;
      if (b && !b.entering && !b.dying) {
        let done = false;
        for (const pt of b.parts) {
          if (pt.dead) continue;
          if (dist2(sh.x, sh.y, b.x + pt.dx, b.y + pt.dy) < (pt.r + 4) ** 2) { damagePart(b, pt, sh.dmg); snd.hit(sh.x); done = true; break; }
        }
        if (!done) {
          for (const [dx, dy, rr] of b.hits) {
            if (dist2(sh.x, sh.y, b.x + dx, b.y + dy) < rr * rr) { b.hp -= sh.dmg; b.flash = 0.04; snd.hit(sh.x); done = true; break; }
          }
        }
        if (done) { sh.dead = true; spark(sh.x, sh.y); if (b.hp <= 0) bossDown(); continue; }
      }
      for (const f of s.foes) {
        if (f.dead || f.y < -20) continue;
        if (f.kind === 'sub' && f.surf < 0.5) continue;
        let hit = false;
        if (f.hits) { for (const [dx, dy, rr] of f.hits) if (dist2(sh.x, sh.y, f.x + dx, f.y + dy) < rr * rr) { hit = true; break; } }
        else hit = dist2(sh.x, sh.y, f.x, f.y) < (f.r + 3) ** 2;
        if (hit) {
          sh.dead = true; spark(sh.x, sh.y);
          hitFoe(f, sh.dmg * (sh.ground && f.layer !== 'air' ? sh.ground : 1), sh.x);
          if (sh.kind === 'rocket' || sh.kind === 'homing') explode(sh.x, sh.y, 0.5, false);
          break;
        }
      }
    }
    s.shots = s.shots.filter((sh) => !sh.dead);

    // nemici
    for (const f of s.foes) {
      if (f.dead) continue;
      updateFoe(f, dt);
    }
    for (const f of s.foes) {
      if (f.dead || !f.gone) continue;
      if (f.group) { const g = s.groups.get(f.group); if (g) g.escaped += 1; }
    }
    s.foes = s.foes.filter((f) => !f.dead && !f.gone);

    // proiettili nemici
    const hitR = PLAYER_R;
    for (const b of s.ebul) {
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.x < -20 || b.x > W + 20 || b.y < -20 || b.y > H + 20) { b.dead = true; continue; }
      if (P.alive && dist2(b.x, b.y, P.x, P.y - 2) < (b.r * 0.7 + hitR) ** 2) { b.dead = true; hurtPlayer(); }
    }
    s.ebul = s.ebul.filter((b) => !b.dead);

    // contatto con gli aerei nemici e coi boss in volo
    if (P.alive && P.inv <= 0) {
      for (const f of s.foes) {
        if (f.dead || f.layer !== 'air') continue;
        if (dist2(f.x, f.y, P.x, P.y) < (f.r * 0.7 + 8) ** 2) { hitFoe(f, 10, f.x); hurtPlayer(); break; }
      }
      const b = s.boss;
      if (b && b.layer === 'air' && !b.entering && !b.dying && P.alive) {
        for (const [dx, dy, rr] of b.hits) if (dist2(b.x + dx, b.y + dy, P.x, P.y) < (rr * 0.8) ** 2) { hurtPlayer(); break; }
      }
    }

    // potenziamenti e medaglie
    for (const pk of s.pickups) {
      pk.t += dt;
      pk.vy = Math.min(pk.kind === 'M' ? 110 : 55, pk.vy + 160 * dt);
      pk.y += pk.vy * dt;
      if (pk.kind !== 'M') pk.x = clamp(pk.x0 + Math.sin(pk.t * 2) * 30, 18, W - 18);
      if (P.alive) {
        const d2 = dist2(pk.x, pk.y, P.x, P.y);
        if (d2 < 80 * 80) { const d = Math.sqrt(d2) || 1; pk.x += ((P.x - pk.x) / d) * 320 * dt; pk.y += ((P.y - pk.y) / d) * 320 * dt; pk.x0 = pk.x; }
        if (d2 < 26 * 26) { pk.dead = true; collect(pk); continue; }
      }
      if (pk.y > H + 30) { pk.dead = true; if (pk.kind === 'M' && s.medalChain > 0) { s.medalChain = 0; } }
    }
    s.pickups = s.pickups.filter((pk) => !pk.dead);

    // effetti
    for (const e of s.fx) {
      if (e.delay > 0) { e.delay -= dt; continue; }
      e.life -= dt;
      if (e.k === 'spark' || e.k === 'drop') { e.x += e.vx * dt; e.y += e.vy * dt; e.vx *= 0.96; e.vy = e.vy * 0.96 + (e.k === 'drop' ? 300 * dt : 0); }
      else if (e.k === 'ring') e.r += (e.max - e.r) * Math.min(1, dt * 10);
      else if (e.k === 'scorch' || e.k === 'wake') e.y += SCROLL * dt;
      else if (e.k === 'ball') e.y += SCROLL * 0.3 * dt;
    }
    s.fx = s.fx.filter((e) => e.life > 0);
    for (const sm of s.smoke) { sm.life -= dt; sm.r += dt * 14; sm.y += (sm.vy ?? SCROLL * 0.6) * dt; }
    s.smoke = s.smoke.filter((sm) => sm.life > 0);
    for (const tx of s.texts) { tx.life -= dt; tx.y -= dt * 40; }
    s.texts = s.texts.filter((tx) => tx.life > 0);
  }
  function spark(x, y) { if (s.fx.length < 560) s.fx.push({ k: 'spark', x, y, vx: (r() - 0.5) * 120, vy: -60 - r() * 80, life: 0.12 + r() * 0.1, color: '#fff6c0' }); }

  function updateFoe(f, dt) {
    f.t += dt; f.flash = Math.max(0, f.flash - dt);
    const P = s.p;
    let vx = f.vx; let vy = f.vy;
    switch (f.move) {
      case 'line':
        if (f.home && f.y < 140) f.vx += clamp(P.x - f.x, -1, 1) * 260 * dt;
        f.x += f.vx * dt; f.y += f.vy * dt; break;
      case 'sine': {
        f.y += f.vy * dt;
        const nx = f.x0 + Math.sin(f.t * f.freq + f.ph) * f.amp;
        vx = (nx - f.x) / Math.max(dt, 1e-4); f.x = nx; break;
      }
      case 'arc':
        if (f.t > f.delay && f.t < f.delay + f.turnT) {
          const a = f.turn * dt; const c = Math.cos(a); const sn = Math.sin(a);
          const nvx = f.vx * c - f.vy * sn; f.vy = f.vx * sn + f.vy * c; f.vx = nvx;
        }
        f.x += f.vx * dt; f.y += f.vy * dt; vx = f.vx; vy = f.vy; break;
      case 'loop':
        if (!f.turned && f.y > f.ty) f.turned = true;
        if (f.turned) { f.vy -= 520 * dt; f.vx += clamp(P.x - f.x, -1, 1) * 60 * dt; }
        f.x += f.vx * dt; f.y += f.vy * dt; vx = f.vx; vy = f.vy; break;
      case 'climb':
        if (f.t < f.delay) return;
        f.y += f.vy * dt; f.x = f.x0 + Math.sin(f.t * 2) * 20; vy = f.vy; break;
      case 'hover':
        if (f.t < f.stay) {
          f.y += (f.ty - f.y) * Math.min(1, dt * 1.6);
          const tx = clamp(P.x + Math.sin(f.t * 1.3) * 70, 40, W - 40);
          vx = (tx - f.x) * f.track; f.x += vx * dt; vy = 20;
        } else { f.leave = (f.leave || 0) + 340 * dt; f.y += f.leave * dt; vy = f.leave; vx = 0; }
        break;
      case 'ground':
        f.y += (SCROLL + (f.vy || 0)) * dt; f.x += (f.vx || 0) * dt;
        if (f.zig) f.x = f.x0 + Math.sin(f.t * 1.6) * 40;
        if (f.wake !== undefined) wake(f.x, f.y + (f.hits ? f.hits[f.hits.length - 1][1] + 20 : 22), f.kind === 'carrier' ? 2.4 : f.kind === 'gunboat' ? 0.8 : 1.6, dt);
        if (f.x < 24 || f.x > W - 24) f.vx = -(f.vx || 0);
        break;
      default: f.y += f.vy * dt;
    }
    if (f.layer === 'air') {
      const want = f.move === 'hover' ? clamp(-vx / 500, -0.5, 0.5) : Math.atan2(-vx, Math.max(vy, -1e9));
      const target = f.move === 'climb' ? Math.PI + Math.sin(f.t * 2) * 0.2 : (f.move === 'hover' ? want : Math.atan2(-vx, vy));
      f.rot += Math.atan2(Math.sin(target - f.rot), Math.cos(target - f.rot)) * Math.min(1, dt * 8);
    }
    // uscita dallo schermo
    if (f.y > H + 90 || f.x < -160 || f.x > W + 160 || (f.y < -220 && f.t > 3) || (f.move === 'climb' && f.y < -60)) { f.gone = true; return; }
    if (f.kind === 'sub') {
      f.dive += dt;
      const cyc = f.dive % 7;
      f.surf = cyc < 1 ? cyc : cyc < 5 ? 1 : cyc < 6 ? 6 - cyc : 0;
    }
    // fuoco
    if (!canFire(f.x, f.y)) return;
    if (f.kind === 'tank' || f.kind === 'flak' || f.guns) {
      const want = aimAt(f.x, f.y);
      if (f.aim !== undefined) f.aim += Math.atan2(Math.sin(want - f.aim), Math.cos(want - f.aim)) * Math.min(1, dt * 2.5);
      for (const g of f.guns || []) { const w = aimAt(f.x + g.dx, f.y + g.dy); g.aim += Math.atan2(Math.sin(w - g.aim), Math.cos(w - g.aim)) * Math.min(1, dt * 2.5); }
    }
    switch (f.kind) {
      case 'fighter': case 'jet':
        if (f.shots > 0 && f.y < P.y - 120 && f.y > 30) { f.fire -= dt * rate(); if (f.fire <= 0) { f.shots -= 1; f.fire = 1.3; shoot(f.x, f.y + 14, aimAt(f.x, f.y), 220, 'o', 4); snd.enemyShot(f.x); } }
        if (f.behind && f.shots > 0 && f.y < P.y - 80) { f.fire -= dt; if (f.fire <= 0) { f.shots = 0; shoot(f.x, f.y, aimAt(f.x, f.y), 200, 'o', 4); } }
        break;
      case 'seaplane':
        if (f.shots > 0) { f.fire -= dt * rate(); if (f.fire <= 0) { f.shots -= 1; f.fire = 1.6; fan(f.x, f.y + 12, aimAt(f.x, f.y), 2, 0.2, 200, 'o', 4); snd.enemyShot(f.x); } }
        break;
      case 'ace': stepBurst(f, dt, 5, 0.08, 1.6, () => { shoot(f.x, f.y + 16, aimAt(f.x, f.y), 260, 'p', 4); snd.enemyShot(f.x); }); break;
      case 'heavy': f.fire -= dt * rate(); if (f.fire <= 0) { f.fire = 1.5; fan(f.x, f.y + 18, aimAt(f.x, f.y), 3, 0.5, 200, 'o', 4); snd.enemyShot(f.x); } break;
      case 'bomber': stepBurst(f, dt, 3, 0.12, 1.1, () => { for (const sx of [-22, 22]) shoot(f.x + sx, f.y + 10, aimAt(f.x + sx, f.y), 200, 'o', 4); snd.enemyShot(f.x); }); break;
      case 'tank': f.fire -= dt * rate(); if (f.fire <= 0) { f.fire = 2.3; shoot(f.x + Math.cos(f.aim) * 20, f.y + Math.sin(f.aim) * 20, f.aim, 190, 'o', 5); snd.enemyShot(f.x); f.recoil = 0.2; } break;
      case 'flak': stepBurst(f, dt, 2, 0.12, 1.8, () => { shoot(f.x, f.y, f.aim, 230, 'y', 4); snd.enemyShot(f.x); }); break;
      case 'rocket': f.fire -= dt * rate(); if (f.fire <= 0) { f.fire = 3; fan(f.x, f.y, aimAt(f.x, f.y), 4, 0.7, 130, 'p', 6); snd.enemyShot(f.x, true); } break;
      case 'bunker': f.fire -= dt * rate(); if (f.fire <= 0) { f.fire = 2.6; fan(f.x, f.y + 12, aimAt(f.x, f.y), 5, 0.9, 160, 'o', 5); snd.enemyShot(f.x); } break;
      case 'gunboat': f.fire -= dt * rate(); if (f.fire <= 0) { f.fire = 1.6; shoot(f.x, f.y - 6, aimAt(f.x, f.y), 210, 'c', 4); snd.enemyShot(f.x); } break;
      case 'destroyer':
        f.fire -= dt * rate();
        if (f.fire <= 0) { f.fire = 1.8; const g = f.guns[f.gi = ((f.gi || 0) + 1) % 2]; fan(f.x + g.dx, f.y + g.dy, g.aim, 2, 0.14, 200, 'c', 5); snd.enemyShot(f.x, true); }
        break;
      case 'sub': if (f.surf >= 1) { f.fire -= dt * rate(); if (f.fire <= 0) { f.fire = 1.7; fan(f.x, f.y, aimAt(f.x, f.y), 3, 0.5, 170, 'c', 5); snd.enemyShot(f.x); } } break;
      case 'carrier': {
        f.fire -= dt * rate();
        if (f.fire <= 0) { f.fire = 1.3; for (const g of f.guns) shoot(f.x + g.dx, f.y + g.dy, g.aim, 210, 'o', 4); snd.enemyShot(f.x); }
        f.launch -= dt;
        if (f.launch <= 0 && f.launched < 6 && f.y > 60) {
          f.launch = 2.4; f.launched += 1;
          const side = f.launched % 2 ? 1 : -1;
          addFoe('fighter', { move: 'arc', x: f.x, y: f.y + 60, vx: 0, vy: -240 + SCROLL, turn: side * 3.4, delay: 0.45, turnT: 0.92, shots: 1, fire: 1.6 });
        }
        break;
      }
      default:
    }
  }

  // ------------------------------ disegno ---------------------------------------
  function render() {
    ctx.save();
    if (s.shake > 0) ctx.translate((r() - 0.5) * s.shake * 18, (r() - 0.5) * s.shake * 18);
    const L = s.plane ? lvl() : LEVELS[0];
    drawScroll(ctx, s.phase === 'select' ? 'fields' : L.terrain, s.scroll);
    if (s.phase !== 'select' && L.sea) drawGlints();
    // bruciature, scie
    for (const e of s.fx) {
      if (e.k === 'scorch') { ctx.fillStyle = `rgba(20,14,8,${Math.min(0.6, e.life / 4)})`; ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, TAU); ctx.fill(); }
      else if (e.k === 'wake') { const k = e.life / e.t0; ctx.strokeStyle = `rgba(255,255,255,${0.5 * k})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(e.x, e.y, (1 - k) * 16 * e.s + 2, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); }
    }
    if (s.phase === 'select') { drawSelect(); ctx.restore(); return; }
    // boss a terra / in mare sotto a tutto
    if (s.boss && s.boss.layer !== 'air') s.boss.def.draw(s.boss);
    for (const f of s.foes) if (f.layer !== 'air') drawFoe(f);
    // fumo basso
    for (const sm of s.smoke) { const k = sm.life / sm.max; ctx.globalAlpha = Math.min(0.8, k); const sp = smokeSprite(); ctx.drawImage(sp.c, sm.x - sm.r, sm.y - sm.r, sm.r * 2, sm.r * 2); }
    ctx.globalAlpha = 1;
    // nuvole basse
    for (const cl of s.clouds) if (!cl.high) { ctx.globalAlpha = cl.a; ctx.drawImage(A.cloudSprite(cl.seed).c, cl.x - 110, cl.y - 60); }
    ctx.globalAlpha = 1;
    // medaglie e potenziamenti
    for (const pk of s.pickups) {
      if (pk.kind === 'M') { const m = A.medalSprite(); const sx = Math.cos(pk.t * 5); ctx.save(); ctx.translate(pk.x, pk.y); ctx.scale(Math.abs(sx) < 0.15 ? 0.15 : sx, 1); ctx.drawImage(m.c, -m.w / 2, -m.h / 2); ctx.restore(); }
      else { const sp = A.pickupSprite(pk.kind); const sc = 1 + Math.sin(pk.t * 6) * 0.08; ctx.drawImage(sp.c, pk.x - 22 * sc, pk.y - 22 * sc, 44 * sc, 44 * sc); }
    }
    // colpi del giocatore
    for (const sh of s.shots) {
      if (sh.kind === 'homing' || sh.kind === 'rocket') {
        const rk = A.rocketSprite(); A.blit(ctx, rk, sh.x, sh.y, { rot: Math.atan2(sh.vx, -sh.vy) });
        ctx.fillStyle = `rgba(255,${160 + r() * 80},60,0.9)`; ctx.beginPath(); ctx.arc(sh.x - sh.vx * 0.02, sh.y - sh.vy * 0.02, 3 + r() * 2, 0, TAU); ctx.fill();
      } else {
        const tr = A.tracerSprite(sh.color);
        const big = sh.kind === 'shell' ? 1.35 : 1;
        if (sh.vx) A.blit(ctx, tr, sh.x, sh.y, { rot: Math.atan2(sh.vx, -sh.vy), sx: big, sy: big });
        else if (big !== 1) ctx.drawImage(tr.c, sh.x - 8, sh.y - 17, 16, 34);
        else ctx.drawImage(tr.c, sh.x - 6, sh.y - 13);
      }
    }
    // aerei nemici e boss in volo
    for (const f of s.foes) if (f.layer === 'air') drawFoe(f);
    if (s.boss && s.boss.layer === 'air') s.boss.def.draw(s.boss);
    // giocatore
    drawPlayer();
    // esplosioni
    const fs = fireSprite();
    ctx.globalCompositeOperation = 'lighter';
    for (const e of s.fx) {
      if (e.delay > 0) continue;
      if (e.k === 'ball') { const k = e.life / e.t0; const rr = e.r * (1.6 - k * 0.6); ctx.globalAlpha = Math.min(1, k * 1.4); ctx.drawImage(fs.c, e.x - rr, e.y - rr, rr * 2, rr * 2); }
      else if (e.k === 'spark') { ctx.globalAlpha = Math.min(1, e.life * 3); ctx.fillStyle = e.color; ctx.fillRect(e.x - 1.5, e.y - 1.5, 3, 3); }
    }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    for (const e of s.fx) {
      if (e.k === 'ring') { const k = e.life / e.t0; ctx.strokeStyle = e.color || `rgba(255,230,160,${k})`; ctx.globalAlpha = k; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; }
      else if (e.k === 'drop') { ctx.fillStyle = 'rgba(220,240,255,0.85)'; ctx.fillRect(e.x - 1.5, e.y - 1.5, 3, 3); }
    }
    // proiettili nemici (sopra a tutto: devono sempre vedersi)
    for (const b of s.ebul) { const sp = A.bulletSprite(b.kind, b.r); ctx.drawImage(sp.c, b.x - sp.w / 2, b.y - sp.h / 2); }
    // nuvole alte
    for (const cl of s.clouds) if (cl.high) { ctx.globalAlpha = cl.a * 0.6; ctx.drawImage(A.cloudSprite(cl.seed).c, cl.x - 110, cl.y - 60); }
    ctx.globalAlpha = 1;
    drawBombFx();
    // velatura del livello
    if (L.terrain === 'city') { const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(255,90,40,0.22)'); g.addColorStop(1, 'rgba(60,0,80,0.18)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
    else if (L.terrain === 'desert') { ctx.fillStyle = 'rgba(255,170,60,0.08)'; ctx.fillRect(0, 0, W, H); }
    ctx.restore();
    if (s.flash > 0) { ctx.globalAlpha = Math.min(0.7, s.flash * 1.6); ctx.fillStyle = s.flashColor; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
    drawHud();
  }

  const glints = Array.from({ length: 50 }, (_, i) => ({ x: Math.random() * W, y: Math.random() * TH, ph: i }));
  function drawGlints() {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.5;
    for (const gl of glints) {
      const y = (gl.y + s.scroll) % TH;
      if (y > H + 4) continue;
      const a = Math.sin(s.t * 2.5 + gl.ph);
      if (a < 0.3) continue;
      ctx.globalAlpha = a; ctx.beginPath(); ctx.moveTo(gl.x - 5, y); ctx.lineTo(gl.x + 5, y); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawFoe(f) {
    const fl = f.flash > 0;
    if (f.layer === 'air') {
      const spr = A.ENEMY_SPRITES[f.kind]();
      A.blit(ctx, spr, f.x, f.y, { rot: f.rot, flash: fl, alt: f.alt });
      if (f.red) { ctx.fillStyle = RED; ctx.beginPath(); ctx.arc(f.x, f.y, 3, 0, TAU); ctx.fill(); }
      if (f.kind === 'heavy' || f.kind === 'bomber' || f.kind === 'transport' || f.kind === 'ace') {
        if (f.hp < f.max * 0.5 && r() < 0.3) s.smoke.push({ x: f.x + (r() - 0.5) * f.r, y: f.y - 6, r: 5, life: 0.7, max: 0.7, vy: 100 });
      }
      if (f.kind === 'transport') { // cassa dei rifornimenti lampeggiante
        ctx.fillStyle = Math.sin(s.t * 8) > 0 ? '#ff3340' : '#ffd23a'; ctx.beginPath(); ctx.arc(f.x, f.y, 5, 0, TAU); ctx.fill();
      }
      return;
    }
    switch (f.kind) {
      case 'tank': {
        const col = lvl().tank || '#5d6a3c';
        A.blit(ctx, A.tankHull(col), f.x, f.y, { flash: fl });
        A.blit(ctx, A.tankTurret(col), f.x, f.y, { rot: f.aim - Math.PI / 2, flash: fl });
        break;
      }
      case 'flak': A.blit(ctx, A.GROUND_SPRITES.flak(), f.x, f.y, { flash: fl }); A.blit(ctx, A.GROUND_SPRITES.flakGun(), f.x, f.y, { rot: f.aim - Math.PI / 2, flash: fl }); break;
      case 'truck': A.blit(ctx, A.GROUND_SPRITES.truck(), f.x, f.y, { flash: fl }); break;
      case 'rocket': A.blit(ctx, A.GROUND_SPRITES.rocket(), f.x, f.y, { flash: fl }); break;
      case 'bunker': A.blit(ctx, A.GROUND_SPRITES.bunker(), f.x, f.y, { flash: fl }); break;
      case 'gunboat': A.blit(ctx, A.SHIP_SPRITES.gunboat(), f.x, f.y, { flash: fl }); break;
      case 'destroyer': case 'cargo': case 'carrier': {
        if (f.kind === 'carrier') { ctx.save(); ctx.translate(f.x, f.y); A.drawCarrierHull(ctx, 190, 50, s.t); ctx.restore(); A.drawIsland(ctx, f.x + 18, f.y - 10, 40, fl); }
        else A.blit(ctx, A.SHIP_SPRITES[f.kind](), f.x, f.y, { flash: fl });
        for (const g of f.guns || []) A.blit(ctx, A.shipTurret(0.9, 2, '#8a929c'), f.x + g.dx, f.y + g.dy, { rot: g.aim - Math.PI / 2, flash: fl });
        if (fl && f.kind === 'carrier') { ctx.globalAlpha = 0.35; ctx.fillStyle = '#fff'; ctx.fillRect(f.x - 25, f.y - 95, 50, 190); ctx.globalAlpha = 1; }
        break;
      }
      case 'sub': A.blit(ctx, A.SHIP_SPRITES.sub(), f.x, f.y, { flash: fl, alpha: 0.25 + f.surf * 0.75 }); break;
      default:
    }
    if (f.hp < f.max * 0.5 && r() < 0.25) s.smoke.push({ x: f.x + (r() - 0.5) * 10, y: f.y, r: 5, life: 0.8, max: 0.8 });
  }

  function drawPlayer() {
    const P = s.p;
    if (!P.alive || !s.plane) return;
    if (P.inv > 0 && Math.floor(s.t * 20) % 2 && !s.bombFx) return;
    const spr = A.playerSprite(s.plane.id);
    const sx = 1 - Math.abs(P.tilt) * 0.22;
    if (P.wing) for (const w of wingPos()) { A.blit(ctx, A.playerSprite(s.plane.id, true), w.x, w.y, { alt: 18, sx }); A.drawProps(ctx, s.plane.id, w.x, w.y, s.t, 0.55, sx); }
    // fiamme degli scarichi quando si sale
    A.blit(ctx, spr, P.x, P.y, { alt: 34, sx });
    A.drawProps(ctx, s.plane.id, P.x, P.y, s.t, 1, sx);
    if (P.shield > 0) {
      ctx.strokeStyle = `rgba(36,216,255,${0.45 + 0.25 * Math.sin(s.t * 6)})`; ctx.lineWidth = P.shield > 1 ? 4 : 2.5;
      ctx.beginPath(); ctx.arc(P.x, P.y, 38, 0, TAU); ctx.stroke();
    }
    // cabina (il punto che si deve proteggere)
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(P.x, P.y - 2, 2.2, 0, TAU); ctx.fill();
  }

  function drawBombFx() {
    const B = s.bombFx;
    if (!B) return;
    if (B.type === 'carpet') {
      // stormo di bombardieri alleati che passa sopra lo schermo
      const y = H + 120 - B.t * 700;
      for (let i = 0; i < 3; i++) {
        const x = 90 + i * 135; const yy = y + Math.abs(i - 1) * 60;
        A.blit(ctx, A.playerSprite(s.plane.id), x, yy, { sx: 2.2, sy: 2.2, alt: 50 });
      }
    } else if (B.type === 'rockets' || B.type === 'katyusha') {
      const n = 16;
      for (let i = 0; i < n; i++) {
        const sx = B.type === 'katyusha' ? (i + 0.5) * (W / n) : B.x;
        const sy = B.type === 'katyusha' ? H + 20 : B.y;
        const tx = 30 + ((i * 97) % (W - 60)); const ty = 60 + ((i * 53) % 500);
        const k = clamp(B.t / 0.6, 0, 1);
        if (k >= 1) continue;
        const x = sx + (tx - sx) * k; const y = sy + (ty - sy) * k;
        A.blit(ctx, A.rocketSprite(), x, y, { rot: Math.atan2(tx - sx, -(ty - sy)) });
        ctx.fillStyle = 'rgba(255,200,80,0.8)'; ctx.beginPath(); ctx.arc(x - (tx - sx) * 0.03, y - (ty - sy) * 0.03, 4, 0, TAU); ctx.fill();
      }
    } else if (B.type === 'shock') {
      const k = clamp((B.t - 0.55) / 0.9, 0, 1);
      if (B.t < 0.6) { ctx.strokeStyle = `rgba(190,232,255,${B.t})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(B.x, B.y, 60 - B.t * 80, 0, TAU); ctx.stroke(); }
      if (k > 0 && k < 1) {
        ctx.strokeStyle = `rgba(190,232,255,${1 - k})`; ctx.lineWidth = 18 * (1 - k) + 2;
        ctx.beginPath(); ctx.arc(B.x, B.y, k * 900, 0, TAU); ctx.stroke();
        // fulmini
        ctx.strokeStyle = `rgba(255,255,255,${1 - k})`; ctx.lineWidth = 2;
        for (let i = 0; i < 6; i++) {
          ctx.beginPath(); let x = B.x; let y = B.y; ctx.moveTo(x, y);
          const a = (i / 6) * TAU + B.t;
          for (let j = 0; j < 8; j++) { x += Math.cos(a) * 40 + (r() - 0.5) * 30; y += Math.sin(a) * 40 + (r() - 0.5) * 30; ctx.lineTo(x, y); }
          ctx.stroke();
        }
      }
    }
  }

  function drawHud() {
    const P = s.p;
    if (s.phase === 'select') return;
    const L = lvl();
    A.text(ctx, `OP.${levelNo()} ${L.name}`, 8, 8, '#ffffff', 8);
    if (s.plane) A.text(ctx, s.plane.plane, W - 8, 8, s.plane.color, 8, 'right');
    // bombe
    for (let i = 0; i < s.bombs; i++) {
      const x = 14 + i * 18; const y = H - 22;
      ctx.fillStyle = '#2a2a2a'; ctx.beginPath(); ctx.ellipse(x, y, 5, 9, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = FIRE; ctx.fillRect(x - 5, y - 12, 10, 3); ctx.fillStyle = '#888'; ctx.fillRect(x - 1, y - 2, 2, 6);
    }
    A.text(ctx, 'BOMBE', 8, H - 44, FIRE, 7);
    // potenza, scudo, gregari
    A.text(ctx, 'POT', W - 108, H - 44, '#ff6a6a', 7);
    for (let i = 0; i < MAX_POWER; i++) {
      ctx.fillStyle = i < P.power ? '#ff3340' : 'rgba(255,255,255,0.18)'; ctx.fillRect(W - 108 + i * 24, H - 30, 20, 12);
      ctx.strokeStyle = '#000'; ctx.lineWidth = 1; ctx.strokeRect(W - 108 + i * 24, H - 30, 20, 12);
    }
    if (P.shield > 0) A.text(ctx, `S${P.shield > 1 ? 'x2' : ''}`, W - 140, H - 30, '#24d8ff', 9);
    if (P.wing) A.text(ctx, 'G', W - 160, H - 30, '#3ddc6a', 9);
    if (s.medalChain > 1) A.text(ctx, `MEDAGLIE x${s.medalChain}`, W / 2, H - 22, '#ffe680', 8, 'center');
    // barra del boss
    const b = s.boss;
    if (b && !b.dying) {
      A.text(ctx, lvl().bossName, W / 2, 26, RED, 8, 'center');
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(40, 40, W - 80, 9);
      const k = clamp(b.hp / b.max, 0, 1);
      const g = ctx.createLinearGradient(40, 0, W - 40, 0); g.addColorStop(0, '#ff2a2a'); g.addColorStop(1, '#ffb020');
      ctx.fillStyle = g; ctx.fillRect(41, 41, (W - 82) * k, 7);
    }
    // nemici in arrivo da dietro
    for (const w of s.warnings) {
      if (Math.floor(w.life * 8) % 2) continue;
      ctx.fillStyle = RED; ctx.beginPath(); ctx.moveTo(w.x, H - 70); ctx.lineTo(w.x - 12, H - 52); ctx.lineTo(w.x + 12, H - 52); ctx.closePath(); ctx.fill();
      A.text(ctx, '!', w.x, H - 66, '#fff', 9, 'center', false);
    }
    // testi a comparsa
    for (const tx of s.texts) {
      ctx.globalAlpha = Math.min(1, tx.life * 2);
      A.text(ctx, tx.text, tx.x, tx.y, tx.color, tx.big ? 10 : 8, 'center');
    }
    ctx.globalAlpha = 1;
    // striscione
    const bn = s.banner;
    if (bn) {
      const k = Math.min(1, (bn.max - bn.life) * 4, bn.life * 3);
      ctx.globalAlpha = k;
      const y = bn.small ? 260 : 300;
      ctx.fillStyle = 'rgba(8,6,4,0.6)'; ctx.fillRect(0, y - 14, W, bn.small ? 56 : 92);
      ctx.fillStyle = bn.color; ctx.fillRect(0, y - 14, W, 2); ctx.fillRect(0, y + (bn.small ? 40 : 76), W, 2);
      A.text(ctx, bn.text, W / 2, y, bn.color, bn.small ? 13 : 20, 'center');
      if (bn.sub) A.text(ctx, bn.sub, W / 2, y + (bn.small ? 22 : 32), '#ffffff', bn.small ? 8 : 10, 'center');
      if (!bn.small && s.phase === 'intro' && s.bannerSub2) A.text(ctx, s.bannerSub2, W / 2, y + 52, '#ffe9a0', 8, 'center');
      ctx.globalAlpha = 1;
    }
    // resoconto di fine missione
    if (s.phase === 'clear' && s.tally) {
      const t = s.phaseT;
      ctx.fillStyle = 'rgba(8,6,4,0.7)'; ctx.fillRect(30, 220, W - 60, 300);
      ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.strokeRect(30, 220, W - 60, 300);
      A.text(ctx, 'MISSIONE COMPIUTA!', W / 2, 240, GOLD, 14, 'center');
      A.text(ctx, `${L.name} ${L.year}`, W / 2, 266, '#fff', 8, 'center');
      s.tally.items.forEach((it, i) => {
        if (t < 0.6 + i * 0.45) return;
        A.text(ctx, it[0], 50, 310 + i * 40, '#fff', 8);
        A.text(ctx, String(it[1]), 50, 324 + i * 40, '#aaa', 8);
        A.text(ctx, `+${it[2] * mult()}`, W - 50, 316 + i * 40, it[2] ? GOLD : '#777', 9, 'right');
      });
      if (t > 2.2) A.text(ctx, `BONUS +${s.tally.total * mult()}`, W / 2, 450, '#7fffd4', 12, 'center');
      if (t > 3) A.text(ctx, s.idx + 1 >= LEVELS.length ? 'CAMPAGNA COMPLETATA!' : `PROSSIMA: ${LEVELS[s.idx + 1].name}`, W / 2, 484, '#ffe9a0', 8, 'center');
    }
  }

  function drawSelect() {
    // velo scuro
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(8,6,16,0.85)'); g.addColorStop(0.5, 'rgba(8,6,16,0.55)'); g.addColorStop(1, 'rgba(8,6,16,0.9)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    for (const cl of s.clouds) { ctx.globalAlpha = cl.a * 0.5; ctx.drawImage(A.cloudSprite(cl.seed).c, cl.x - 110, cl.y - 60); }
    ctx.globalAlpha = 1;
    drawTitle(ctx, W / 2, 36, 26);
    A.text(ctx, 'SECONDA GUERRA MONDIALE', W / 2, 76, '#ffe9a0', 9, 'center');
    A.text(ctx, 'SCEGLI LA FAZIONE E IL TUO AEREO', W / 2, 132, '#ffffff', 9, 'center');
    A.PLANES.forEach((pl, i) => {
      const c = CARD(i); const on = s.sel === i;
      ctx.fillStyle = on ? 'rgba(30,26,18,0.92)' : 'rgba(16,14,12,0.8)';
      ctx.fillRect(c.x, c.y, c.w, c.h);
      ctx.strokeStyle = on ? pl.color : 'rgba(255,255,255,0.2)'; ctx.lineWidth = on ? 3 + Math.sin(s.t * 6) : 1.5;
      ctx.strokeRect(c.x, c.y, c.w, c.h);
      // insegna e nomi
      ctx.save(); A.insignia(ctx, pl.id, c.x + 20, c.y + 20, 10); ctx.restore();
      A.text(ctx, pl.faction, c.x + 36, c.y + 10, on ? pl.color : '#ddd', 7);
      A.text(ctx, pl.plane, c.x + 36, c.y + 24, '#fff', 8);
      const bob = on ? Math.sin(s.t * 2.4) * 4 : 0;
      const tilt = on ? Math.sin(s.t * 1.6) * 0.15 : 0;
      A.blit(ctx, A.playerSprite(pl.id), c.x + c.w / 2, c.y + 88 + bob, { sx: 1.35 * (1 - Math.abs(tilt)), sy: 1.35, alt: on ? 18 : 10 });
      A.drawProps(ctx, pl.id, c.x + c.w / 2, c.y + 88 + bob, s.t, 1.35, 1 - Math.abs(tilt));
      ['VELOCITA\'', 'FUOCO', 'CORAZZA'].forEach((lab, k) => {
        const y = c.y + 136 + k * 19;
        A.text(ctx, lab, c.x + 10, y, '#bbb', 6, 'left', false);
        for (let j = 0; j < 5; j++) { ctx.fillStyle = j < pl.stats[k] ? pl.color : 'rgba(255,255,255,0.15)'; ctx.fillRect(c.x + 96 + j * 18, y - 1, 14, 9); }
      });
    });
    const pl = A.PLANES[s.sel];
    A.text(ctx, pl.desc, W / 2, 610, '#fff', 7, 'center');
    A.text(ctx, `BOMBA: ${pl.bombName}`, W / 2, 630, FIRE, 7, 'center');
    A.text(ctx, '5 OPERAZIONI - NAVI, PORTAEREI E BOSS', W / 2, 652, '#ffe9a0', 7, 'center');
    const b = GO_BTN; const pulse = 0.6 + 0.4 * Math.sin(s.t * 5);
    ctx.fillStyle = `rgba(255,106,31,${0.25 + pulse * 0.25})`; ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.strokeStyle = FIRE; ctx.lineWidth = 3; ctx.strokeRect(b.x, b.y, b.w, b.h);
    A.text(ctx, 'DECOLLA!', W / 2, b.y + 18, '#fff', 14, 'center');
    A.text(ctx, 'TOCCA UN AEREO, O FRECCE + SPAZIO', W / 2, H - 26, '#aaa', 6, 'center', false);
  }

  const loop = createLoop(update, render);
  hooks.onLives?.(s.lives);
  return {
    start() { loop.start(); },
    stop() { loop.stop(); },
    destroy() { loop.stop(); input.destroy(); pointers.destroy(); snd.stopAll(); },
    // solo per le prove automatiche (screenshot e simulazioni): non cambia nulla nel gioco
    _test: { s, jump(idx, t) { s.idx = idx; s.boss = null; s.foes = []; s.ebul = []; startLevel(false); s.phase = 'play'; s.levelT = t; }, boss() { s.levelT = lvl().time; }, step(dt) { update(dt); }, bomb: useBomb },
  };
}
