// ULTIMO BASTIONE - sparatutto di difesa: l'eroe difende le mura della citta' da un'orda di mostri.
// All'inizio spara da solo con armi sempre piu' forti; dopo la seconda ondata apre il cantiere e si possono
// costruire postazioni di fuoco sulle mura: minigun, shotgun, lanciafiamme, missili, laser ed elettricita'.
// Ondate infinite e sempre piu' dure, un boss ogni 5 ondate. Si perde se crollano le mura o se cade l'eroe.
// Pensato prima di tutto per il telefono: si trascina il dito ovunque per spostare l'eroe, si spara da soli,
// un secondo dito (o il pulsante BOMBARDA) chiama l'artiglieria. Tra un'ondata e l'altra c'e' l'ARMERIA.
import { createLoop, Input, bindPointers, buzz } from './engine.js';
import * as A from './bastione-art.js';
import { createBastioneAudio } from './bastione-audio.js';

export const SIZE = Object.freeze({ w: 450, h: 800 });
// pulsantiera touch sotto lo schermo (play.js): ogni tasto simula un tasto della tastiera
export const TOUCH_PAD = Object.freeze([
  { code: 'ArrowLeft', icon: 'left', color: '#00f0ff' },
  { code: 'ArrowRight', icon: 'right', color: '#00f0ff' },
  { code: 'Space', label: 'BOMBARDA', color: '#ff4a1a', wide: true },
]);

const { W, H, WALL_Y, WALK_Y, SLOT_X, SLOT_Y, GOLD } = A;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist2 = (ax, ay, bx, by) => (ax - bx) ** 2 + (ay - by) ** 2;
const fmt = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

// ------------------------------ armi dell'eroe -----------------------------------
const WEAPONS = [
  { name: 'PISTOLA AL PLASMA', rate: 4, dmg: 10, n: 1, gap: 0, spread: 0, pierce: 0, color: '#3ad7ff', cost: 0 },
  { name: 'DOPPIA CANNA', rate: 5, dmg: 10, n: 2, gap: 8, spread: 0, pierce: 0, color: '#3ad7ff', cost: 180 },
  { name: "FUCILE D'ASSALTO", rate: 8, dmg: 11, n: 2, gap: 8, spread: 0.03, pierce: 0, color: '#ffe23a', cost: 480 },
  { name: 'TRIPLO VENTAGLIO', rate: 8, dmg: 13, n: 3, gap: 0, spread: 0.12, pierce: 0, color: '#ff8a2a', cost: 950 },
  { name: 'CANNONE PULSAR', rate: 9, dmg: 17, n: 3, gap: 0, spread: 0.1, pierce: 1, color: '#c86bff', cost: 1700 },
  { name: 'ANNIENTATORE', rate: 11, dmg: 21, n: 5, gap: 0, spread: 0.085, pierce: 2, color: '#ff3d6e', cost: 2800 },
];

// ------------------------------ postazioni sulle mura ----------------------------
// unlock = ondate da superare prima che il cantiere la offra; i valori per livello sono [lv1, lv2, lv3]
const TURRETS = {
  minigun: { cost: 250, unlock: 2, range: 300, rate: [10, 13, 17], dmg: [6, 8, 11], desc: 'RAFFICA CONTINUA' },
  shotgun: { cost: 300, unlock: 2, range: 190, cd: [0.9, 0.8, 0.68], pellets: [7, 9, 11], dmg: [11, 15, 20], desc: 'ROSA DI PALLINI' },
  fiamme: { cost: 350, unlock: 4, range: 145, dps: [70, 110, 170], burn: [18, 30, 46], desc: 'BRUCIA I GRUPPI' },
  missili: { cost: 450, unlock: 4, range: 600, cd: [1.6, 1.35, 1.1], count: [2, 2, 3], dmg: [60, 90, 130], splash: 48, desc: 'A RICERCA, AD AREA' },
  laser: { cost: 500, unlock: 6, range: 430, dps: [45, 70, 105], desc: 'PERFORA LE CORAZZE' },
  tesla: { cost: 550, unlock: 6, range: 210, cd: [0.75, 0.65, 0.55], chains: [3, 5, 7], dmg: [30, 45, 65], desc: 'CATENA E RALLENTA' },
};
const TURRET_ORDER = ['minigun', 'shotgun', 'fiamme', 'missili', 'laser', 'tesla'];
const upgradeCost = (kind, level) => Math.round(TURRETS[kind].cost * (level === 1 ? 0.9 : 1.5));

// ------------------------------ mostri ------------------------------------------
// hp a ondata 1; cost = peso nel "budget" dell'ondata; from = prima ondata in cui compare
const FOES = {
  ratto: { hp: 14, r: 9, speed: 62, armor: 0, wall: 4, gold: 3, pts: 50, cost: 1, from: 1, w: 5, blood: '#8a1a1a' },
  predone: { hp: 30, r: 12, speed: 42, armor: 0, wall: 7, gold: 5, pts: 100, cost: 2, from: 1, w: 5, blood: '#5aa020' },
  bruto: { hp: 115, r: 17, speed: 30, armor: 2, wall: 15, gold: 14, pts: 300, cost: 6, from: 2, w: 3, blood: '#5aa020' },
  arpia: { hp: 26, r: 12, speed: 100, armor: 0, wall: 0, gold: 8, pts: 250, cost: 3, from: 3, w: 2.4, blood: '#8a3ac0', flyer: true },
  sputacido: { hp: 60, r: 14, speed: 34, armor: 0, wall: 6, gold: 12, pts: 350, cost: 6, from: 4, w: 1.6, blood: '#9dff3a' },
  scarabeo: { hp: 150, r: 16, speed: 24, armor: 7, wall: 13, gold: 18, pts: 400, cost: 8, from: 4, w: 2, blood: '#3a8ad0' },
  melma: { hp: 90, r: 17, speed: 26, armor: 0, wall: 10, gold: 10, pts: 300, cost: 7, from: 5, w: 1.5, blood: '#d23ac0' },
  mini: { hp: 24, r: 9, speed: 52, armor: 0, wall: 4, gold: 2, pts: 60, cost: 0, from: 99, w: 0, blood: '#d23ac0' },
  troll: { hp: 620, r: 30, speed: 18, armor: 4, wall: 45, gold: 50, pts: 1200, cost: 22, from: 6, w: 0.9, blood: '#5a7a9a' },
};
const BOSSES = [
  { kind: 'golem', name: 'GOLEM DI LAVA', sub: 'IL COLOSSO DI PIETRA', hp: 2600, r: 50, speed: 14, armor: 3, gold: 400, pts: 25000 },
  { kind: 'regina', name: 'REGINA DELLO SCIAME', sub: 'MADRE DELLE ARPIE', hp: 3600, r: 46, speed: 40, armor: 0, gold: 600, pts: 40000, flyer: true },
  { kind: 'behemoth', name: 'BEHEMOTH', sub: 'LA BESTIA CORAZZATA', hp: 6200, r: 54, speed: 16, armor: 12, gold: 900, pts: 60000 },
  { kind: 'divoratore', name: 'IL DIVORATORE', sub: 'CIO\' CHE VIENE DAL PROFONDO', hp: 8200, r: 56, speed: 10, armor: 5, gold: 1300, pts: 90000 },
];
// moltiplicatore di resistenza dell'orda per ondata
const hpScale = (w) => 1 + 0.16 * (w - 1) + 0.017 * (w - 1) ** 2;
const goldScale = (w) => 1 + 0.035 * (w - 1);

// ------------------------------ schermata d'attesa / locandina ---------------------
function attractScene(ctx, t, yMin = 140) {
  ctx.drawImage(A.background(), 0, 0);
  const kinds = ['ratto', 'predone', 'bruto', 'scarabeo', 'sputacido', 'melma'];
  for (let i = 0; i < 14; i++) {
    const k = kinds[i % kinds.length];
    const x = 30 + ((i * 97) % 390) + Math.sin(t + i) * 6;
    const y = yMin + ((t * 26 + i * 53) % (585 - yMin));
    A.blit(ctx, A.monsterSprite(k, Math.floor(t * 4 + i) % 2), x, y);
  }
  const trollX = 225 + Math.sin(t * 0.5) * 80; const trollY = yMin - 20 + ((t * 14) % (580 - yMin));
  A.blit(ctx, A.monsterSprite('troll', Math.floor(t * 3) % 2), trollX, trollY);
  for (let i = 0; i < 3; i++) {
    const x = 60 + i * 160 + Math.sin(t * 1.4 + i * 2) * 40; const y = yMin + 80 + Math.sin(t * 2 + i) * 50;
    A.blit(ctx, A.monsterSprite('arpia', Math.floor(t * 8 + i) % 2), x, y);
  }
  ctx.drawImage(A.wallSprite(0), 0, WALL_Y - 6);
  const kinds2 = ['minigun', 'laser', null, 'missili', 'tesla'];
  SLOT_X.forEach((x, i) => {
    A.blit(ctx, A.towerBase(Boolean(kinds2[i])), x, SLOT_Y);
    if (kinds2[i]) A.blit(ctx, A.turretHead(kinds2[i], 2), x, SLOT_Y - 2, { rot: Math.sin(t + i) * 0.4 });
  });
  const hx = 225 + Math.sin(t * 1.1) * 60;
  for (let k = 0; k < 6; k++) {
    const by = WALK_Y - 40 - ((t * 600 + k * 90) % 520);
    A.blit(ctx, A.boltSprite('#ffe23a'), hx - 4, by); A.blit(ctx, A.boltSprite('#ffe23a'), hx + 4, by);
  }
  A.blit(ctx, A.heroSprite(3, Math.floor(t * 4) % 2), hx, WALK_Y);
  // laser della torre 2 sul troll
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const [wd, col] of [[9, 'rgba(255,43,214,0.35)'], [3, 'rgba(255,200,250,0.95)']]) {
    ctx.strokeStyle = col; ctx.lineWidth = wd; ctx.beginPath(); ctx.moveTo(SLOT_X[1], SLOT_Y - 34); ctx.lineTo(trollX, trollY); ctx.stroke();
  }
  ctx.restore();
}
function drawTitle(ctx, x, y, size) {
  ctx.save();
  ctx.font = `${size}px "Press Start 2P", monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  ctx.fillStyle = 'rgba(0,0,0,0.75)'; ctx.fillText('ULTIMO', x + 3, y + 3); ctx.fillText('BASTIONE', x + 3, y + size * 1.25 + 3);
  const gr = ctx.createLinearGradient(0, y, 0, y + size * 2.3);
  gr.addColorStop(0, '#d8f0ff'); gr.addColorStop(0.5, '#4f8bff'); gr.addColorStop(1, '#ff3d6e');
  ctx.fillStyle = gr; ctx.shadowColor = '#4f8bff'; ctx.shadowBlur = 16;
  ctx.fillText('ULTIMO', x, y); ctx.fillText('BASTIONE', x, y + size * 1.25);
  ctx.restore();
}
function drawPoster(ctx, w, h, t) {
  const sc = w / W;
  ctx.save(); ctx.scale(sc, sc);
  const vh = h / sc;
  ctx.translate(0, vh - 700);
  attractScene(ctx, t, 700 - vh + 40);
  ctx.restore();
  ctx.save(); ctx.scale(sc, sc);
  const gr = ctx.createLinearGradient(0, 0, 0, vh);
  gr.addColorStop(0, 'rgba(8,4,16,0.8)'); gr.addColorStop(0.45, 'rgba(8,4,16,0.1)'); gr.addColorStop(1, 'rgba(8,4,16,0.35)');
  ctx.fillStyle = gr; ctx.fillRect(0, 0, W, vh);
  drawTitle(ctx, W / 2, vh * 0.07, 24);
  A.text(ctx, "DIFENDI LE MURA DALL'ORDA", W / 2, vh * 0.07 + 66, '#fff', 9, 'center');
  ctx.restore();
}
export function drawPreview(ctx, w, h, t) {
  if (w > h) { drawPoster(ctx, w, h, t); return; }
  ctx.fillStyle = '#08040c'; ctx.fillRect(0, 0, w, h);
  const sc = Math.min(w / W, h / H);
  ctx.save();
  ctx.translate((w - W * sc) / 2, (h - H * sc) / 2); ctx.scale(sc, sc);
  ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
  attractScene(ctx, t);
  drawTitle(ctx, W / 2, 50, 30);
  A.text(ctx, "DIFENDI LE MURA DALL'ORDA", W / 2, 140, '#fff', 10, 'center');
  ctx.restore();
}

// =============================== IL GIOCO ======================================
export function createGame(canvas, hooks) {
  const ctx = canvas.getContext('2d');
  const input = new Input(canvas);
  const snd = createBastioneAudio();
  const r = Math.random;

  // tela delle "macchie" sul terreno (sangue dei mostri, bruciature): si accumula durante la partita
  const decal = document.createElement('canvas'); decal.width = W; decal.height = WALL_Y;
  const dg = decal.getContext('2d');

  const s = {
    phase: 'intro', phaseT: 0, t: 0, wave: 0, score: 0, gold: 60, lives: 3, over: false, overWhy: '',
    wallHp: 1500, wallMax: 1500, reinforced: 0, livesBought: 0,
    hero: { x: W / 2, tx: W / 2, fire: 0, level: 1, inv: 0, frameT: 0, vx: 0, mouse: false },
    specials: 1, killsForSpecial: 0, kills: 0, bombard: null,
    towers: [null, null, null, null, null],
    foes: [], shots: [], eshots: [], missiles: [], fx: [], texts: [], bolts: [], coins: [],
    queue: [], waveT: 0, boss: null, banner: null, shake: 0, flash: 0, flashColor: '#fff',
    shop: { slot: -1, focusId: 'go', msg: '', msgT: 0 }, tally: null, waveLeaks: 0, help: 6,
  };
  const wave = () => s.wave;

  // ------------------------------ punteggio e oro ------------------------------
  function addScore(n, x, y, color = GOLD) {
    const p = Math.round(n);
    s.score += p;
    hooks.onScore?.(s.score);
    if (x !== undefined) s.texts.push({ text: String(p), x, y, life: 0.8, color, small: true });
  }
  function addGold(n, x, y) {
    const g = Math.max(1, Math.round(n));
    s.gold += g;
    if (x !== undefined) {
      for (let i = 0; i < Math.min(5, 1 + Math.floor(g / 6)); i++) s.coins.push({ x: x + (r() - 0.5) * 14, y: y + (r() - 0.5) * 10, t: -i * 0.05, vx: (r() - 0.5) * 120, vy: -60 - r() * 80 });
    }
  }
  function banner(text, sub = '', color = GOLD, life = 2.4) { s.banner = { text, sub, color, life, max: life }; }

  // ------------------------------ effetti --------------------------------------
  function explode(x, y, size = 1, sound = true) {
    s.fx.push({ k: 'ring', x, y, r: 4, max: 20 + size * 30, life: 0.3, t0: 0.3 });
    for (let i = 0; i < 2 + Math.round(size * 2); i++) s.fx.push({ k: 'ball', x: x + (r() - 0.5) * 14 * size, y: y + (r() - 0.5) * 14 * size, r: 8 * size + r() * 6 * size, life: 0.3 + r() * 0.2, t0: 0.5 });
    for (let i = 0; i < 5 + size * 6; i++) {
      const a = r() * TAU; const v = 60 + r() * 200 * Math.sqrt(size);
      s.fx.push({ k: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.2 + r() * 0.4, color: r() < 0.5 ? GOLD : '#ff6a1f' });
    }
    if (y < WALL_Y) A.scorch(dg, x, y, 12 + size * 14);
    s.shake = Math.max(s.shake, Math.min(0.4, 0.04 * size));
    if (sound) snd.boom(x, size);
    trimFx();
  }
  function gore(x, y, color, size) {
    for (let i = 0; i < 4 + size * 4; i++) {
      const a = r() * TAU; const v = 40 + r() * 150;
      s.fx.push({ k: 'drop', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 0.3 + r() * 0.4, color, sz: 1.5 + r() * 2 });
    }
    if (y < WALL_Y - 4) A.splat(dg, x, y, color, 3 + size * 3, r);
    trimFx();
  }
  function trimFx() { if (s.fx.length > 700) s.fx.splice(0, s.fx.length - 700); }

  // ------------------------------ ondate ---------------------------------------
  function makeWave(w) {
    const bossWave = w % 5 === 0;
    let budget = 20 + w * 12 + w ** 1.6 * 2.4;
    if (bossWave) budget *= 0.55;
    const pool = Object.entries(FOES).filter(([, f]) => f.from <= w && f.w > 0);
    const dur = Math.min(46, 16 + w * 1.5);
    const list = [];
    while (budget > 0) {
      let tot = 0;
      const weights = pool.map(([k, f]) => { const wt = f.w * (k === 'troll' ? 1 + (w - 6) * 0.12 : 1) * (k === 'ratto' || k === 'predone' ? Math.max(0.4, 1 - w * 0.03) : 1); tot += wt; return wt; });
      let x = r() * tot; let pick = pool[0];
      for (let i = 0; i < pool.length; i++) { x -= weights[i]; if (x <= 0) { pick = pool[i]; break; } }
      list.push(pick[0]); budget -= pick[1].cost;
    }
    // a gruppi: ogni branco arriva insieme da una zona del campo
    const queue = [];
    const packs = Math.max(3, Math.round(list.length / 5));
    list.sort(() => r() - 0.5);
    list.forEach((kind, i) => {
      const pack = i % packs;
      const t = 1.5 + (pack / packs) * dur + r() * 2.2;
      const cx = 50 + ((pack * 137 + w * 61) % 350);
      queue.push({ t, kind, x: clamp(cx + (r() - 0.5) * 120, 24, W - 24) });
    });
    if (bossWave) queue.push({ t: 3, kind: 'boss' });
    queue.sort((a, b) => a.t - b.t);
    return queue;
  }
  function startWave() {
    s.wave += 1;
    s.queue = makeWave(s.wave);
    s.waveT = 0; s.waveLeaks = 0; s.waveWallStart = s.wallHp;
    s.phase = 'wave'; s.phaseT = 0; s.shop.slot = -1;
    const bossWave = s.wave % 5 === 0;
    banner(`ONDATA ${s.wave}`, bossWave ? 'ARRIVA IL BOSS!' : waveHint(s.wave), bossWave ? '#ff3d6e' : '#4f8bff', 2.6);
    snd.waveStart(bossWave);
    snd.music(bossWave ? 'boss' : 'battle');
  }
  function waveHint(w) {
    const firsts = Object.entries(FOES).filter(([, f]) => f.from === w).map(([k]) => k);
    const names = { bruto: 'ARRIVANO I BRUTI', arpia: 'ARPIE IN VOLO: PUNTANO ALL\'EROE', sputacido: 'SPUTACIDO: TIRANO DA LONTANO', scarabeo: 'SCARABEI CORAZZATI', melma: 'MELME: SI DIVIDONO', troll: 'I TROLL SFONDANO LE MURA' };
    return firsts.map((k) => names[k]).filter(Boolean)[0] || '';
  }
  function spawnFoe(kind, x, y = -20) {
    const f = FOES[kind]; const sc = hpScale(wave());
    const hp = f.hp * sc;
    const foe = {
      kind, x, y, hp, max: hp, r: f.r, speed: f.speed * (0.9 + r() * 0.2) * (1 + Math.min(0.35, wave() * 0.012)), armor: f.armor * (1 + wave() * 0.03),
      flyer: Boolean(f.flyer), state: 'walk', atkT: 0.5 + r(), frame: 0, frameT: r(), flash: 0, slow: 0, burn: 0, burnDps: 0,
      sway: r() * TAU, stopY: 300 + r() * 160, dive: null, cool: 2 + r() * 2,
    };
    if (foe.flyer) { foe.state = 'hover'; foe.hoverY = 160 + r() * 200; foe.cool = 1.5 + r() * 2.5; }
    s.foes.push(foe);
    return foe;
  }
  function spawnBoss() {
    const idx = Math.floor(wave() / 5 - 1) % BOSSES.length;
    const cycle = Math.floor((wave() / 5 - 1) / BOSSES.length);
    const b = BOSSES[idx];
    const hp = b.hp * hpScale(wave()) * 0.62 * (1 + cycle * 0.25);
    const boss = {
      kind: b.kind, boss: b, x: W / 2, y: -70, hp, max: hp, r: b.r, speed: b.speed, armor: b.armor * (1 + cycle * 0.5), flyer: Boolean(b.flyer),
      state: 'walk', atkT: 2, frame: 0, frameT: 0, flash: 0, slow: 0, burn: 0, burnDps: 0, sway: 0, cool: 3, cool2: 5, cycle, isBoss: true,
    };
    s.foes.push(boss); s.boss = boss;
    banner(b.name, b.sub, '#ff3d6e', 3);
    snd.roar(); s.shake = 0.5;
  }

  // ------------------------------ danni ---------------------------------------
  function damage(f, dmg, { pierceArmor = false, x, silent = false } = {}) {
    if (f.hp <= 0) return false;
    let d = dmg;
    if (!pierceArmor && f.armor > 0) {
      d = Math.max(dmg * 0.25, dmg - f.armor);
      if (d < dmg * 0.6 && !silent) snd.armor(x ?? f.x);
    }
    f.hp -= d;
    if (!silent) { f.flash = 0.06; snd.hit(f.x); }
    if (f.hp <= 0) { kill(f); return true; }
    return false;
  }
  function kill(f) {
    const w = wave();
    if (f.isBoss) {
      const b = f.boss;
      for (let i = 0; i < 10; i++) setTimeoutFx(i * 0.12, () => explode(f.x + (r() - 0.5) * f.r * 2, f.y + (r() - 0.5) * f.r * 2, 1.6));
      explode(f.x, f.y, 3);
      gore(f.x, f.y, '#ff6a1f', 6);
      addScore(b.pts * (1 + f.cycle), f.x, f.y - 30, '#ff3df2');
      addGold(b.gold * goldScale(w), f.x, f.y);
      s.specials = Math.min(3, s.specials + 1);
      banner(`${b.name} ABBATTUTO!`, `+${fmt(b.pts * (1 + f.cycle))}`, GOLD, 3);
      snd.bossDown(); s.flash = 0.4; s.flashColor = '#fff'; s.shake = 0.8;
      s.boss = null;
      buzz(120);
      return;
    }
    const d = FOES[f.kind];
    const size = f.r / 12;
    gore(f.x, f.y, d.blood, size);
    snd.die(f.x, size);
    addScore(d.pts * (1 + 0.1 * (w - 1)), f.x, f.y - 10);
    addGold(d.gold * goldScale(w), f.x, f.y);
    s.kills += 1; s.killsForSpecial += 1;
    if (s.killsForSpecial >= 40) { s.killsForSpecial = 0; if (s.specials < 3) { s.specials += 1; s.texts.push({ text: '+1 BOMBARDA', x: W - 70, y: 720, life: 1.4, color: '#ff8a2a' }); } }
    if (f.kind === 'melma') {
      for (let i = 0; i < 3; i++) {
        const m = spawnFoe('mini', clamp(f.x + (i - 1) * 16, 15, W - 15), f.y + (r() - 0.5) * 10);
        m.hp = m.max = FOES.mini.hp * hpScale(w); if (f.state === 'attack') m.y = Math.min(m.y, WALL_Y - 12);
      }
    }
    if (f.kind === 'troll') { explode(f.x, f.y, 1.2, false); s.shake = Math.max(s.shake, 0.2); }
  }
  const timers = [];
  function setTimeoutFx(delay, fn) { timers.push({ t: delay, fn }); }
  function hurtWall(n, x, big = false) {
    if (s.phase !== 'wave') return;
    s.wallHp = Math.max(0, s.wallHp - n);
    snd.wallHit(x, big);
    for (let i = 0; i < (big ? 8 : 2); i++) s.fx.push({ k: 'rubble', x: x + (r() - 0.5) * 20, y: WALL_Y + 2, vx: (r() - 0.5) * 120, vy: -60 - r() * 120, life: 0.6 + r() * 0.3 });
    if (big) s.shake = Math.max(s.shake, 0.3);
    if (s.wallHp <= 0) gameOver('LE MURA SONO CROLLATE');
  }
  function hurtHero() {
    const h = s.hero;
    if (h.inv > 0 || s.phase !== 'wave') return;
    s.lives -= 1; hooks.onLives?.(s.lives);
    h.inv = 2.2; s.flash = 0.25; s.flashColor = '#ff2040'; s.shake = 0.35;
    snd.hurt(); buzz(80);
    explode(h.x, WALK_Y - 10, 0.8, false);
    if (s.lives <= 0) gameOver("L'EROE E' CADUTO");
  }
  function gameOver(why) {
    if (s.phase === 'over') return;
    s.phase = 'over'; s.phaseT = 0; s.overWhy = why;
    snd.music(null); snd.gameOver();
    banner('GAME OVER', why, '#ff3d6e', 99);
  }

  // ------------------------------ bombarda (artiglieria) -------------------------
  function useSpecial() {
    if (s.phase !== 'wave' || s.specials <= 0 || s.bombard) return;
    s.specials -= 1;
    s.bombard = { t: 0, hits: [] };
    // colpi distribuiti sul campo, piu' fitti dove ci sono mostri
    const targets = s.foes.filter((f) => !f.flyer && f.y > 0).sort((a, b) => b.y - a.y).slice(0, 8);
    for (let i = 0; i < 14; i++) {
      const tg = targets[i % Math.max(1, targets.length)];
      const x = tg && i < 10 ? tg.x + (r() - 0.5) * 30 : 30 + r() * (W - 60);
      const y = tg && i < 10 ? tg.y + (r() - 0.5) * 30 : 140 + r() * 440;
      s.bombard.hits.push({ x, y, t: 0.5 + i * 0.06, done: false });
    }
    snd.special(); buzz(40);
    s.texts.push({ text: 'BOMBARDA!', x: W / 2, y: 330, life: 1.2, color: '#ff8a2a', big: true });
  }

  // ------------------------------ armeria --------------------------------------
  function shopMsg(m) { s.shop.msg = m; s.shop.msgT = 2; }
  function spend(n) { if (s.gold < n) { snd.error(); shopMsg('ORO INSUFFICIENTE'); return false; } s.gold -= n; return true; }
  const repairCost = () => Math.round(90 + wave() * 14);
  const reinforceCost = () => 400 + s.reinforced * 300;
  const specialCost = () => Math.round(140 + wave() * 12);
  const lifeCost = () => 700 * 2 ** s.livesBought;
  const shopActions = {
    weapon() {
      const nx = WEAPONS[s.hero.level];
      if (!nx) return;
      if (!spend(nx.cost)) return;
      s.hero.level += 1; snd.upgrade(); shopMsg(`NUOVA ARMA: ${nx.name}`);
    },
    repair() {
      if (s.wallHp >= s.wallMax) { snd.error(); shopMsg('LE MURA SONO INTATTE'); return; }
      if (!spend(repairCost())) return;
      s.wallHp = Math.min(s.wallMax, s.wallHp + s.wallMax * 0.2); snd.repair();
    },
    reinforce() {
      if (s.reinforced >= 5) { snd.error(); shopMsg('MURA GIA\' AL MASSIMO'); return; }
      if (!spend(reinforceCost())) return;
      s.reinforced += 1; s.wallMax += 300; s.wallHp += 300; snd.build(); shopMsg('MURA RINFORZATE +300');
    },
    special() {
      if (s.specials >= 3) { snd.error(); shopMsg('MASSIMO 3 BOMBARDE'); return; }
      if (!spend(specialCost())) return;
      s.specials += 1; snd.select();
    },
    life() {
      if (s.lives >= 5) { snd.error(); shopMsg('MASSIMO 5 VITE'); return; }
      if (!spend(lifeCost())) return;
      s.livesBought += 1; s.lives += 1; hooks.onLives?.(s.lives); snd.oneUp();
    },
    slot(i) {
      s.shop.slot = s.shop.slot === i ? -1 : i; snd.select();
      // il cursore della tastiera passa al primo pulsante utile della postazione
      if (s.shop.slot >= 0) s.shop.focusId = s.towers[i] ? (s.towers[i].level < 3 ? 'upTower' : 'sell') : `build-${TURRET_ORDER.find((k) => wave() >= TURRETS[k].unlock && s.gold >= TURRETS[k].cost) || 'minigun'}`;
    },
    build(kind) {
      const i = s.shop.slot; if (i < 0 || s.towers[i]) return;
      const T = TURRETS[kind];
      if (wave() < T.unlock) { snd.error(); shopMsg(`DISPONIBILE DOPO L'ONDATA ${T.unlock}`); return; }
      if (!spend(T.cost)) return;
      s.towers[i] = { kind, level: 1, ang: 0, cool: 0, target: null, beamT: 0, spent: T.cost, spin: 0, fx: 0 };
      snd.build(); shopMsg(`${A.TURRET_INFO[kind].name} COSTRUITO`);
    },
    upTower() {
      const tw = s.towers[s.shop.slot]; if (!tw || tw.level >= 3) return;
      const c = upgradeCost(tw.kind, tw.level);
      if (!spend(c)) return;
      tw.level += 1; tw.spent += c; snd.upgrade(); shopMsg(`${A.TURRET_INFO[tw.kind].name} LIVELLO ${tw.level}`);
    },
    sell() {
      const i = s.shop.slot; const tw = s.towers[i]; if (!tw) return;
      const back = Math.round(tw.spent * 0.5);
      s.gold += back; s.towers[i] = null; snd.sell(); shopMsg(`VENDUTO: +${back} ORO`);
    },
    go() { snd.select(); startWave(); },
  };
  // pulsanti dell'armeria, ricostruiti a ogni fotogramma (servono sia al disegno sia ai tocchi)
  function shopButtons() {
    const b = [];
    const nx = WEAPONS[s.hero.level];
    b.push({ id: 'weapon', x: 24, y: 112, w: 402, h: 46, act: () => shopActions.weapon(), dis: !nx, cost: nx?.cost });
    const row = [['repair', 'RIPARA', '+20%', repairCost()], ['reinforce', 'RINFORZA', '+300 MURA', reinforceCost()], ['special', 'BOMBARDA', '+1', specialCost()], ['life', 'VITA', '+1', lifeCost()]];
    row.forEach(([id, label, sub, cost], i) => b.push({ id, label, sub, cost, x: 24 + i * 102, y: 188, w: 96, h: 58, act: () => shopActions[id]() }));
    if (wave() >= 2) {
      SLOT_X.forEach((x, i) => b.push({ id: `slot${i}`, slot: i, x: x - 36, y: 266, w: 72, h: 40, act: () => shopActions.slot(i) }));
      const tw = s.towers[s.shop.slot];
      if (s.shop.slot >= 0 && !tw) {
        TURRET_ORDER.forEach((kind, k) => b.push({ id: `build-${kind}`, kind, x: 24 + (k % 3) * 136, y: 318 + Math.floor(k / 3) * 98, w: 130, h: 92, act: () => shopActions.build(kind) }));
      } else if (tw) {
        if (tw.level < 3) b.push({ id: 'upTower', x: 24, y: 420, w: 260, h: 46, act: () => shopActions.upTower(), cost: upgradeCost(tw.kind, tw.level) });
        b.push({ id: 'sell', x: 292, y: 420, w: 134, h: 46, act: () => shopActions.sell(), cost: Math.round(tw.spent * 0.5) });
      }
    }
    b.push({ id: 'go', x: 74, y: 522, w: 302, h: 50, act: () => shopActions.go() });
    // le torri vere sulle mura si toccano anche direttamente (senza evidenziazione da tastiera)
    if (wave() >= 2) SLOT_X.forEach((x, i) => b.push({ id: `tower${i}`, hidden: true, x: x - 32, y: SLOT_Y - 30, w: 64, h: 56, act: () => shopActions.slot(i) }));
    return b;
  }
  function openShop() {
    s.phase = 'shop'; s.phaseT = 0;
    s.shop.slot = -1; s.shop.msg = '';
    s.shop.focusId = 'go';
    snd.music('shop');
    if (wave() === 2) shopMsg('CANTIERE APERTO: TOCCA UNA TORRE');
  }

  // ------------------------------ comandi --------------------------------------
  function tapShop(x, y) {
    const btns = shopButtons();
    for (const b of btns) {
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        if (!b.hidden) s.shop.focusId = b.id;
        b.act(); return true;
      }
    }
    return false;
  }
  const SPECIAL_BTN = { x: W - 104, y: 742, w: 96, h: 50 };
  const pointers = bindPointers(canvas, W, H, {
    down(pt) {
      snd.unlock();
      if (s.phase === 'shop') { tapShop(pt.x, pt.y); pt.lx = undefined; return; }
      if (s.phase === 'over') return;
      const sb = SPECIAL_BTN;
      if (pt.x > sb.x && pt.x < sb.x + sb.w && pt.y > sb.y - 6 && pt.y < sb.y + sb.h) { useSpecial(); return; }
      pt.lx = pt.x;
      s.hero.mouse = false;
      // secondo dito appoggiato mentre si sposta l'eroe: bombarda
      if (pointers && pointers.active.size >= 2) useSpecial();
    },
    move(pt) {
      if (pt.lx === undefined) return;
      const first = pointers.active.values().next().value;
      if (first !== pt) { pt.lx = pt.x; return; }
      s.hero.tx = clamp(s.hero.tx + (pt.x - pt.lx) * 1.5, 18, W - 18);
      pt.lx = pt.x;
    },
  });
  // col mouse su desktop l'eroe segue il puntatore anche senza cliccare
  const onMouse = (e) => {
    if (e.pointerType !== 'mouse' || e.buttons) return;
    const rc = canvas.getBoundingClientRect();
    s.hero.tx = clamp(((e.clientX - rc.left) / rc.width) * W, 18, W - 18); s.hero.mouse = true;
  };
  canvas.addEventListener('pointermove', onMouse);

  // ------------------------------ aggiornamento ----------------------------------
  function update(dt) {
    s.t += dt; s.phaseT += dt;
    snd.tick();
    if (input.wasPressed('KeyM')) { const on = snd.toggleMusic(); s.texts.push({ text: on ? 'MUSICA ON' : 'MUSICA OFF', x: W / 2, y: 380, life: 1, color: '#fff', big: true }); }
    s.shake = Math.max(0, s.shake - dt); s.flash = Math.max(0, s.flash - dt);
    if (s.banner) { s.banner.life -= dt; if (s.banner.life <= 0) s.banner = null; }
    if (s.shop.msgT > 0) s.shop.msgT -= dt;
    for (let i = timers.length - 1; i >= 0; i--) { timers[i].t -= dt; if (timers[i].t <= 0) { const fn = timers[i].fn; timers.splice(i, 1); fn(); } }

    if (s.phase === 'intro') {
      if (s.phaseT > 0.6) startWave();
    } else if (s.phase === 'shop') {
      updateShopKeys();
    } else if (s.phase === 'clear') {
      if (s.phaseT > 3) openShop();
    } else if (s.phase === 'over') {
      if (s.phaseT > 2.6 && !s.over) { s.over = true; snd.stopAll(); hooks.onGameOver?.(s.score); }
    }
    if (s.phase === 'wave' || s.phase === 'clear') updateHero(dt);
    if (s.phase === 'wave') updateWave(dt);
    if (s.phase === 'wave' || s.phase === 'clear' || s.phase === 'over') {
      updateFoes(dt);
      updateTowers(dt);
      updateShots(dt);
    }
    updateFx(dt);
    input.endFrame();
  }
  function updateShopKeys() {
    const vis = shopButtons().filter((b) => !b.hidden);
    const n = vis.length;
    let i = vis.findIndex((b) => b.id === s.shop.focusId);
    if (i < 0) i = vis.length - 1;
    if (input.wasPressed('ArrowRight', 'KeyD', 'ArrowDown', 'KeyS', 'Tab')) { i = (i + 1) % n; snd.select(); }
    if (input.wasPressed('ArrowLeft', 'KeyA', 'ArrowUp', 'KeyW')) { i = (i - 1 + n) % n; snd.select(); }
    s.shop.focusId = vis[i].id;
    if (input.wasPressed('Space', 'Enter', 'NumpadEnter')) vis[i].act();
  }
  function updateHero(dt) {
    const h = s.hero;
    const sp = 330;
    if (input.isDown('ArrowLeft', 'KeyA')) { h.tx = clamp(h.x - 40, 18, W - 18); h.mouse = false; h.keyed = true; }
    else if (input.isDown('ArrowRight', 'KeyD')) { h.tx = clamp(h.x + 40, 18, W - 18); h.mouse = false; h.keyed = true; }
    else if (h.keyed) { h.tx = h.x; h.keyed = false; }
    const dx = h.tx - h.x;
    const mv = clamp(dx, -sp * dt * (h.mouse ? 1.3 : 1), sp * dt * (h.mouse ? 1.3 : 1));
    h.x += mv; h.vx = mv / Math.max(dt, 1e-3);
    if (Math.abs(mv) > 0.5) h.frameT += dt * 8;
    h.inv = Math.max(0, h.inv - dt);
    if (input.wasPressed('Space', 'KeyX', 'Enter')) useSpecial();
    // fuoco automatico
    if (s.phase !== 'wave') return;
    h.fire -= dt;
    if (h.fire <= 0) {
      const wpn = WEAPONS[h.level - 1];
      h.fire += 1 / wpn.rate;
      if (h.fire < -0.1) h.fire = 0;
      for (let i = 0; i < wpn.n; i++) {
        const k = i - (wpn.n - 1) / 2;
        const a = k * wpn.spread + (r() - 0.5) * 0.02;
        s.shots.push({ x: h.x + k * wpn.gap, y: WALK_Y - 34, vx: Math.sin(a) * 760, vy: -Math.cos(a) * 760, dmg: wpn.dmg, pierce: wpn.pierce, hit: null, color: wpn.color, rot: a });
      }
      s.fx.push({ k: 'muzzle', x: h.x, y: WALK_Y - 36, life: 0.05, color: wpn.color });
      snd.shot(h.level, h.x);
    }
  }
  function updateWave(dt) {
    s.waveT += dt;
    if (s.help > 0) s.help -= dt;
    while (s.queue.length && s.queue[0].t <= s.waveT) {
      const q = s.queue.shift();
      if (q.kind === 'boss') spawnBoss(); else spawnFoe(q.kind, q.x, q.kind === 'arpia' ? -30 : -20 - r() * 20);
    }
    // bombarda
    if (s.bombard) {
      const b = s.bombard; b.t += dt;
      for (const hpt of b.hits) {
        if (hpt.done || b.t < hpt.t) continue;
        hpt.done = true;
        explode(hpt.x, hpt.y, 1.6, false);
        const dmg = 140 * hpScale(wave()) ** 0.85;
        for (const f of s.foes) if (dist2(f.x, f.y, hpt.x, hpt.y) < (62 + f.r) ** 2) damage(f, f.isBoss ? dmg * 0.6 : dmg, { pierceArmor: true, silent: true });
      }
      if (b.hits.every((x) => x.done)) s.bombard = null;
    }
    if (!s.queue.length && !s.foes.length && s.phase === 'wave') {
      // ondata respinta
      const pct = s.wallHp / s.wallMax;
      const bonus = Math.round(300 * wave() + pct * 200 * wave());
      const goldB = Math.round(40 + wave() * 14);
      addScore(bonus); s.gold += goldB;
      s.tally = { bonus, goldB, pct };
      s.phase = 'clear'; s.phaseT = 0; s.eshots = []; s.bombard = null;
      banner(`ONDATA ${wave()} RESPINTA`, `BONUS ${fmt(bonus)}  ORO +${goldB}`, '#7cff6a', 3);
      snd.waveClear();
    }
  }
  function aimAtHero(x, y, speed, spread = 0) {
    const tx = s.hero.x + s.hero.vx * 0.25 * r(); const ty = WALK_Y - 8;
    const a = Math.atan2(ty - y, tx - x) + spread;
    return { vx: Math.cos(a) * speed, vy: Math.sin(a) * speed };
  }
  function updateFoes(dt) {
    const w = wave();
    for (const f of s.foes) {
      f.flash = Math.max(0, f.flash - dt);
      f.frameT += dt * (f.flyer ? 9 : 5) * (f.slow > 0 ? 0.5 : 1);
      f.frame = Math.floor(f.frameT) % 2;
      const slowK = f.slow > 0 ? 0.55 : 1;
      f.slow = Math.max(0, f.slow - dt);
      if (f.burn > 0) { f.burn -= dt; damage(f, f.burnDps * dt, { pierceArmor: true, silent: true }); if (f.hp <= 0) continue; if (r() < dt * 14) s.fx.push({ k: 'flame', x: f.x + (r() - 0.5) * f.r, y: f.y - r() * f.r * 0.5, vx: 0, vy: -40, life: 0.35, sz: 4 + r() * 4 }); }
      if (f.isBoss) { updateBoss(f, dt, slowK); continue; }
      if (f.flyer) { updateFlyer(f, dt, slowK); continue; }
      const stopAt = WALL_Y - f.r * 0.55;
      if (f.kind === 'sputacido' && f.state === 'walk' && f.y >= f.stopY) f.state = 'spit';
      if (f.state === 'walk') {
        f.sway += dt * 2;
        f.y += f.speed * slowK * dt;
        f.x += Math.sin(f.sway) * 8 * dt;
        if (f.y >= stopAt) { f.y = stopAt; f.state = 'attack'; }
      } else if (f.state === 'attack') {
        f.atkT -= dt * slowK;
        if (f.atkT <= 0) {
          f.atkT = f.kind === 'troll' ? 1.4 : 1;
          const d = FOES[f.kind].wall * (1 + w * 0.04) * (f.kind === 'troll' ? 1.4 : 1);
          hurtWall(d, f.x, f.kind === 'troll');
          f.bump = 0.15;
        }
      } else if (f.state === 'spit') {
        f.cool -= dt * slowK;
        if (f.cool <= 0 && s.phase === 'wave') {
          f.cool = Math.max(1.3, 2.6 - w * 0.04) + r() * 0.8;
          const v = aimAtHero(f.x, f.y + 8, 210 + w * 3);
          s.eshots.push({ k: 'acid', x: f.x, y: f.y + 10, vx: v.vx, vy: v.vy, r: 6 });
          snd.spit(f.x); f.bump = 0.15;
        }
      }
      if (f.bump) f.bump = Math.max(0, f.bump - dt);
      f.x = clamp(f.x, f.r, W - f.r);
    }
    // separazione: i mostri a terra non si sovrappongono troppo
    const ground = s.foes.filter((f) => !f.flyer && !f.isBoss);
    for (let i = 0; i < ground.length; i++) {
      const a = ground[i];
      for (let j = i + 1; j < ground.length; j++) {
        const b = ground[j];
        const dx = b.x - a.x; const dy = b.y - a.y; const min = (a.r + b.r) * 0.8;
        if (Math.abs(dx) > min || Math.abs(dy) > min) continue;
        const d = Math.hypot(dx, dy) || 0.01;
        if (d >= min) continue;
        const push = (min - d) * 0.5; const nx = dx / d; const ny = dy / d;
        a.x -= nx * push; b.x += nx * push;
        if (a.state === 'walk') a.y -= ny * push * 0.5;
        if (b.state === 'walk') b.y += ny * push * 0.5;
      }
    }
    s.foes = s.foes.filter((f) => f.hp > 0);
  }
  function updateFlyer(f, dt, slowK) {
    const w = wave();
    if (f.state === 'hover') {
      f.sway += dt * 1.6;
      f.y += (f.hoverY - f.y) * Math.min(1, dt * 1.2) + (f.y < 0 ? f.speed * dt : 0);
      f.x += Math.sin(f.sway) * 90 * dt * slowK;
      f.cool -= dt * slowK;
      if (f.cool <= 0 && s.phase === 'wave') {
        // picchiata verso l'eroe
        f.state = 'dive';
        const tx = s.hero.x + s.hero.vx * 0.3; const ty = WALK_Y - 6;
        const a = Math.atan2(ty - f.y, tx - f.x);
        const v = (190 + w * 4) * (0.9 + r() * 0.2);
        f.dive = { vx: Math.cos(a) * v, vy: Math.sin(a) * v };
        snd.screech(f.x);
      }
    } else if (f.state === 'dive') {
      f.x += f.dive.vx * dt * slowK; f.y += f.dive.vy * dt * slowK;
      if (dist2(f.x, f.y, s.hero.x, WALK_Y - 8) < (f.r + 9) ** 2) { hurtHero(); f.state = 'climb'; }
      else if (f.y >= WALK_Y + 10) { f.state = 'climb'; hurtWall(6 * (1 + w * 0.04), f.x); }
    } else if (f.state === 'climb') {
      f.y -= 170 * dt; f.x += Math.sin(f.sway += dt * 3) * 60 * dt;
      if (f.y < f.hoverY) { f.state = 'hover'; f.cool = Math.max(1.2, 3.2 - w * 0.06) + r() * 1.5; }
    }
    f.x = clamp(f.x, 14, W - 14);
  }
  function updateBoss(f, dt, slowK) {
    const w = wave(); const cyc = f.cycle;
    f.cool -= dt * slowK; f.cool2 -= dt * slowK;
    const shoot = s.phase === 'wave';
    if (f.kind === 'regina') {
      f.sway += dt * 0.8;
      const ty = 170;
      if (f.y < ty) f.y += 50 * dt; else f.y = ty + Math.sin(f.sway * 1.7) * 14;
      f.x = W / 2 + Math.sin(f.sway) * 150;
      if (f.cool <= 0 && shoot) {
        f.cool = 2.6 - cyc * 0.3;
        for (let i = -2; i <= 2; i++) { const v = aimAtHero(f.x, f.y + 40, 220, i * 0.16); s.eshots.push({ k: 'acid', x: f.x, y: f.y + 40, vx: v.vx, vy: v.vy, r: 6 }); }
        snd.spit(f.x);
      }
      if (f.cool2 <= 0 && shoot) {
        f.cool2 = 5.5 - cyc * 0.5;
        for (let i = 0; i < 2 + cyc; i++) { const a = spawnFoe('arpia', f.x + (i - 0.5) * 50, f.y); a.hoverY = 200 + r() * 150; }
        for (let i = 0; i < 3; i++) spawnFoe('ratto', 40 + r() * (W - 80), -20);
        snd.screech(f.x);
      }
      return;
    }
    if (f.kind === 'divoratore') {
      const ty = 300;
      if (f.y < ty) f.y += 30 * dt * slowK;
      f.sway += dt * 0.5; f.x = W / 2 + Math.sin(f.sway) * 110;
      if (f.cool <= 0 && shoot) {
        f.cool = 2.4 - cyc * 0.3;
        const n = 10 + cyc * 2; const off = r() * TAU;
        for (let i = 0; i < n; i++) { const a = off + (i / n) * TAU; s.eshots.push({ k: 'acid', x: f.x, y: f.y + 26, vx: Math.cos(a) * 150, vy: Math.sin(a) * 150, r: 6 }); }
        for (let i = -1; i <= 1; i++) { const v = aimAtHero(f.x, f.y + 26, 250, i * 0.1); s.eshots.push({ k: 'acid', x: f.x, y: f.y + 26, vx: v.vx, vy: v.vy, r: 7 }); }
        snd.spit(f.x);
      }
      if (f.cool2 <= 0 && shoot) {
        f.cool2 = 6 - cyc * 0.5;
        for (let i = 0; i < 2; i++) spawnFoe('melma', clamp(f.x + (i - 0.5) * 80, 30, W - 30), f.y + 30);
        s.shake = 0.3; snd.roar();
      }
      return;
    }
    // golem e behemoth: camminano fino alle mura
    const stopAt = WALL_Y - f.r * 0.7;
    if (f.state === 'walk') {
      f.y += f.speed * slowK * dt * (f.kind === 'behemoth' && f.y > 200 && f.y < 420 ? 2.2 : 1);
      f.sway += dt; f.x += Math.sin(f.sway * 0.7) * 20 * dt;
      if (f.y >= stopAt) { f.y = stopAt; f.state = 'attack'; f.atkT = 1; }
    } else {
      f.atkT -= dt * slowK;
      if (f.atkT <= 0) {
        f.atkT = f.kind === 'behemoth' ? 2.1 : 2;
        hurtWall((f.kind === 'behemoth' ? 220 : 130) * (1 + w * 0.03) * (1 + cyc * 0.3), f.x, true);
        f.bump = 0.3;
      }
    }
    if (f.bump) f.bump = Math.max(0, f.bump - dt);
    if (f.kind === 'golem' && f.cool <= 0 && shoot && f.y > 0) {
      f.cool = 2.4 - cyc * 0.3;
      const n = 1 + Math.min(2, cyc + (f.hp < f.max * 0.5 ? 1 : 0));
      for (let i = 0; i < n; i++) { const v = aimAtHero(f.x, f.y, 240, (i - (n - 1) / 2) * 0.22); s.eshots.push({ k: 'rock', x: f.x, y: f.y, vx: v.vx, vy: v.vy, r: 10, rot: 0 }); }
      snd.wallHit(f.x);
    }
    if (f.kind === 'behemoth' && f.cool <= 0 && shoot && f.y > 0) {
      // ruggito: onda d'urto che stordisce le torri piu' vicine (smettono di sparare per un attimo)
      f.cool = 6 - cyc * 0.5;
      s.fx.push({ k: 'ring', x: f.x, y: f.y, r: 10, max: 260, life: 0.7, t0: 0.7, color: 'rgba(255,80,40,0.8)' });
      for (let i = 0; i < 5; i++) { const tw = s.towers[i]; if (tw && Math.abs(SLOT_X[i] - f.x) < 190) tw.stun = 1.6; }
      snd.roar(); s.shake = 0.4;
    }
    f.x = clamp(f.x, f.r, W - f.r);
  }

  // ------------------------------ torri ------------------------------------------
  function pickTarget(x, y, range, preferFlyers = false) {
    let best = null; let bestScore = -1e9;
    for (const f of s.foes) {
      if (f.hp <= 0 || f.y < -10) continue;
      const d2 = dist2(f.x, f.y, x, y);
      if (d2 > (range + f.r) ** 2) continue;
      let sc = f.y + (f.flyer && f.state === 'dive' ? 400 : 0) + (preferFlyers && f.flyer ? 200 : 0) + (f.isBoss ? 60 : 0);
      if (f.state === 'attack') sc += 150;
      if (sc > bestScore) { bestScore = sc; best = f; }
    }
    return best;
  }
  function updateTowers(dt) {
    const active = s.phase === 'wave';
    s.towers.forEach((tw, i) => {
      if (!tw) return;
      const x = SLOT_X[i]; const y = SLOT_Y - 4;
      const T = TURRETS[tw.kind]; const L = tw.level - 1;
      tw.cool -= dt; tw.fx = Math.max(0, tw.fx - dt);
      if (tw.stun > 0) { tw.stun -= dt; tw.beamT = 0; tw.target = null; return; }
      if (!active) { tw.target = null; tw.beamT = 0; return; }
      if (!tw.target || tw.target.hp <= 0 || dist2(tw.target.x, tw.target.y, x, y) > (T.range + tw.target.r) ** 2) {
        const nt = pickTarget(x, y, T.range, tw.kind === 'tesla' || tw.kind === 'minigun');
        if (nt !== tw.target) tw.beamT = 0;
        tw.target = nt;
      }
      const tg = tw.target;
      if (!tg) { tw.beamT = 0; return; }
      const want = Math.atan2(tg.x - x, -(tg.y - y));
      let da = want - tw.ang; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
      tw.ang += clamp(da, -dt * 9, dt * 9);
      const aimed = Math.abs(da) < 0.25;
      const mx = x + Math.sin(tw.ang) * 30; const my = y - Math.cos(tw.ang) * 30;
      if (tw.kind === 'minigun') {
        tw.spin += dt * 30;
        if (tw.cool <= 0 && aimed) {
          tw.cool += 1 / T.rate[L]; if (tw.cool < -0.1) tw.cool = 0;
          const a = tw.ang + (r() - 0.5) * 0.08;
          s.shots.push({ x: mx, y: my, vx: Math.sin(a) * 820, vy: -Math.cos(a) * 820, dmg: T.dmg[L], pierce: 0, hit: null, color: '#ffd23a', rot: a, small: true, life: 0.6 });
          tw.fx = 0.04; snd.turret('minigun', x);
        }
      } else if (tw.kind === 'shotgun') {
        if (tw.cool <= 0 && aimed) {
          tw.cool = T.cd[L];
          for (let k = 0; k < T.pellets[L]; k++) {
            const a = tw.ang + (r() - 0.5) * 0.42; const v = 560 + r() * 160;
            s.shots.push({ x: mx, y: my, vx: Math.sin(a) * v, vy: -Math.cos(a) * v, dmg: T.dmg[L], pierce: 0, hit: null, color: '#ffb060', rot: a, small: true, life: 0.42 });
          }
          tw.fx = 0.1; s.fx.push({ k: 'muzzle', x: mx, y: my, life: 0.08, color: '#ffb060', big: true }); snd.turret('shotgun', x);
        }
      } else if (tw.kind === 'fiamme') {
        if (aimed) {
          for (const f of s.foes) {
            if (dist2(f.x, f.y, x, y) > (T.range + f.r) ** 2) continue;
            const fa = Math.atan2(f.x - x, -(f.y - y)); let d = fa - tw.ang; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU;
            if (Math.abs(d) > 0.5) continue;
            damage(f, T.dps[L] * dt, { silent: true, pierceArmor: f.armor < 8 });
            f.burn = 2.5; f.burnDps = Math.max(f.burnDps || 0, T.burn[L] * (1 + wave() * 0.05));
          }
          for (let k = 0; k < 3; k++) {
            const a = tw.ang + (r() - 0.5) * 0.7; const v = 220 + r() * 140;
            s.fx.push({ k: 'flame', x: mx, y: my, vx: Math.sin(a) * v, vy: -Math.cos(a) * v, life: 0.4 + r() * 0.15, sz: 5 + r() * 4, grow: true });
          }
          snd.turret('fiamme', x);
        }
      } else if (tw.kind === 'missili') {
        if (tw.cool <= 0) {
          tw.cool = T.cd[L];
          for (let k = 0; k < T.count[L]; k++) {
            const a = tw.ang + (k - (T.count[L] - 1) / 2) * 0.5;
            s.missiles.push({ x: x + (k - 0.5) * 8, y: y - 10, vx: Math.sin(a) * 140, vy: -Math.cos(a) * 140, target: tg, dmg: T.dmg[L], life: 3.5, trail: 0 });
          }
          snd.turret('missili', x);
        }
      } else if (tw.kind === 'laser') {
        if (aimed) {
          tw.beamT += dt;
          const k = 1 + 2 * Math.min(1, tw.beamT / 1.5);
          damage(tg, T.dps[L] * k * dt, { pierceArmor: true, silent: true });
          if (r() < dt * 30) s.fx.push({ k: 'spark', x: tg.x + (r() - 0.5) * 6, y: tg.y + (r() - 0.5) * 6, vx: (r() - 0.5) * 160, vy: (r() - 0.5) * 160, life: 0.25, color: '#ff8af0' });
          snd.turret('laser', x);
        }
      } else if (tw.kind === 'tesla') {
        if (tw.cool <= 0) {
          tw.cool = T.cd[L];
          const chain = [tg]; let cur = tg;
          for (let k = 1; k < T.chains[L]; k++) {
            let nx = null; let nd = 115 ** 2;
            for (const f of s.foes) { if (chain.includes(f) || f.hp <= 0) continue; const d = dist2(f.x, f.y, cur.x, cur.y); if (d < nd) { nd = d; nx = f; } }
            if (!nx) break; chain.push(nx); cur = nx;
          }
          let px = x; let py = y - 30;
          for (const f of chain) {
            s.bolts.push({ x1: px, y1: py, x2: f.x, y2: f.y, life: 0.16 });
            px = f.x; py = f.y;
            f.slow = 1.2;
            damage(f, T.dmg[L], { pierceArmor: true, silent: true });
          }
          tw.fx = 0.12; snd.turret('tesla', x); snd.zap(tg.x);
        }
      }
    });
  }

  // ------------------------------ proiettili ---------------------------------------
  function updateShots(dt) {
    for (const sh of s.shots) {
      sh.x += sh.vx * dt; sh.y += sh.vy * dt;
      if (sh.life !== undefined) { sh.life -= dt; if (sh.life <= 0) sh.dead = true; }
      if (sh.y < -20 || sh.x < -20 || sh.x > W + 20) sh.dead = true;
      if (sh.dead) continue;
      for (const f of s.foes) {
        if (f.hp <= 0 || (sh.hit && sh.hit.has(f))) continue;
        const rr = f.r + 3;
        if (Math.abs(f.x - sh.x) > rr || Math.abs(f.y - sh.y) > rr + 6) continue;
        if (dist2(f.x, f.y, sh.x, sh.y) > rr * rr) continue;
        damage(f, sh.dmg, { x: sh.x });
        s.fx.push({ k: 'spark', x: sh.x, y: sh.y, vx: (r() - 0.5) * 120, vy: 40 + r() * 80, life: 0.12, color: sh.color });
        if (sh.pierce > 0) { sh.pierce -= 1; (sh.hit ||= new Set()).add(f); } else { sh.dead = true; break; }
      }
    }
    s.shots = s.shots.filter((x) => !x.dead);
    for (const m of s.missiles) {
      m.life -= dt;
      if (!m.target || m.target.hp <= 0) m.target = pickTarget(m.x, m.y, 700);
      const sp = Math.hypot(m.vx, m.vy);
      if (m.target) {
        const a = Math.atan2(m.target.y - m.y, m.target.x - m.x); const cur = Math.atan2(m.vy, m.vx);
        let d = a - cur; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU;
        const na = cur + clamp(d, -dt * 5, dt * 5); const nsp = Math.min(520, sp + dt * 600);
        m.vx = Math.cos(na) * nsp; m.vy = Math.sin(na) * nsp;
      }
      m.x += m.vx * dt; m.y += m.vy * dt;
      m.trail -= dt;
      if (m.trail <= 0) { m.trail = 0.02; s.fx.push({ k: 'smoke', x: m.x, y: m.y, r: 3, life: 0.4 }); }
      let boom = m.life <= 0 || m.y < -30;
      for (const f of s.foes) { if (f.hp > 0 && dist2(f.x, f.y, m.x, m.y) < (f.r + 4) ** 2) { boom = true; break; } }
      if (boom) {
        m.dead = true;
        explode(m.x, m.y, 0.8);
        for (const f of s.foes) if (dist2(f.x, f.y, m.x, m.y) < (TURRETS.missili.splash + f.r) ** 2) damage(f, m.dmg, { silent: true });
      }
    }
    s.missiles = s.missiles.filter((x) => !x.dead);
    // colpi nemici: acido e massi
    const hx = s.hero.x; const hy = WALK_Y - 8;
    for (const e of s.eshots) {
      e.x += e.vx * dt; e.y += e.vy * dt;
      if (e.rot !== undefined) e.rot += dt * 6;
      if (dist2(e.x, e.y, hx, hy) < (e.r + 8) ** 2) { e.dead = true; hurtHero(); continue; }
      if (e.y > WALK_Y + 30 || e.x < -20 || e.x > W + 20 || e.y < -40) {
        e.dead = true;
        if (e.y > WALL_Y) { hurtWall(e.k === 'rock' ? 25 : 8, e.x); if (e.k === 'acid') s.fx.push({ k: 'drop', x: e.x, y: e.y, vx: 0, vy: -30, life: 0.3, color: A.ACID, sz: 4 }); else explode(e.x, e.y, 0.7); }
      }
    }
    s.eshots = s.eshots.filter((x) => !x.dead);
  }
  function updateFx(dt) {
    for (const f of s.fx) {
      if (f.delay > 0) { f.delay -= dt; continue; }
      f.life -= dt;
      if (f.vx !== undefined) { f.x += f.vx * dt; f.y += f.vy * dt; }
      if (f.k === 'drop' || f.k === 'rubble') f.vy += 420 * dt;
      if (f.k === 'ring') f.r += (f.max - f.r) * Math.min(1, dt * 12);
      if (f.k === 'flame') { f.vx *= 0.92; f.vy *= 0.92; if (f.grow) f.sz += dt * 18; }
      if (f.k === 'smoke') f.r += dt * 14;
    }
    s.fx = s.fx.filter((f) => f.life > 0);
    for (const b of s.bolts) b.life -= dt;
    s.bolts = s.bolts.filter((b) => b.life > 0);
    for (const t of s.texts) { t.life -= dt; t.y -= dt * 24; }
    s.texts = s.texts.filter((t) => t.life > 0);
    // monete che volano verso il contatore dell'oro
    for (const c of s.coins) {
      c.t += dt;
      if (c.t < 0) continue;
      if (c.t < 0.35) { c.x += c.vx * dt; c.y += c.vy * dt; c.vy += 300 * dt; } else {
        const tx = W - 60; const ty = 18; const k = Math.min(1, dt * (4 + c.t * 10));
        c.x += (tx - c.x) * k; c.y += (ty - c.y) * k;
        if (dist2(c.x, c.y, tx, ty) < 100) { c.dead = true; snd.coin(); }
      }
    }
    s.coins = s.coins.filter((c) => !c.dead);
    if (s.coins.length > 80) s.coins.splice(0, s.coins.length - 80);
  }

  // ------------------------------ disegno ------------------------------------------
  function render() {
    ctx.save();
    if (s.shake > 0) ctx.translate((r() - 0.5) * s.shake * 22, (r() - 0.5) * s.shake * 22);
    ctx.drawImage(A.background(), 0, 0);
    ctx.drawImage(decal, 0, 0);
    // mostri a terra (dal piu' lontano al piu' vicino)
    const ground = s.foes.filter((f) => !f.flyer).sort((a, b) => a.y - b.y);
    for (const f of ground) drawFoe(f);
    for (const e of s.eshots) if (e.k === 'rock') { ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(e.x + 8, e.y + 14, 9, 4, 0, 0, TAU); ctx.fill(); }
    // mura
    const pct = s.wallHp / s.wallMax;
    ctx.drawImage(A.wallSprite(pct > 0.75 ? 0 : pct > 0.5 ? 1 : pct > 0.25 ? 2 : 3), 0, WALL_Y - 6);
    // torri
    s.towers.forEach((tw, i) => drawTower(tw, i));
    // eroe
    const h = s.hero;
    if (!(h.inv > 0 && Math.floor(s.t * 12) % 2)) A.blit(ctx, A.heroSprite(h.level, Math.floor(h.frameT) % 2), h.x, WALK_Y);
    // fasci laser e fulmini
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    s.towers.forEach((tw, i) => {
      if (!tw || tw.kind !== 'laser' || !tw.target || tw.beamT <= 0 || s.phase !== 'wave') return;
      const x = SLOT_X[i] + Math.sin(tw.ang) * 34; const y = SLOT_Y - 4 - Math.cos(tw.ang) * 34;
      const k = Math.min(1, tw.beamT / 1.5);
      for (const [wd, col] of [[7 + k * 5, `rgba(255,43,214,${0.25 + k * 0.2})`], [2.5 + k * 2, 'rgba(255,200,250,0.95)']]) {
        ctx.strokeStyle = col; ctx.lineWidth = wd; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(tw.target.x, tw.target.y); ctx.stroke();
      }
    });
    for (const b of s.bolts) {
      ctx.strokeStyle = `rgba(150,230,255,${b.life / 0.16})`; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(b.x1, b.y1);
      const n = 6;
      for (let k = 1; k < n; k++) { const t = k / n; ctx.lineTo(b.x1 + (b.x2 - b.x1) * t + (r() - 0.5) * 16, b.y1 + (b.y2 - b.y1) * t + (r() - 0.5) * 16); }
      ctx.lineTo(b.x2, b.y2); ctx.stroke();
      ctx.lineWidth = 6; ctx.strokeStyle = `rgba(60,160,255,${(b.life / 0.16) * 0.3})`; ctx.stroke();
    }
    ctx.restore();
    // mostri volanti sopra a tutto
    for (const f of s.foes) if (f.flyer) drawFoe(f);
    // proiettili
    for (const sh of s.shots) {
      if (sh.small) { ctx.fillStyle = sh.color; ctx.fillRect(sh.x - 1.5, sh.y - 4, 3, 8); continue; }
      A.blit(ctx, A.boltSprite(sh.color), sh.x, sh.y, { rot: sh.rot });
    }
    for (const m of s.missiles) A.blit(ctx, A.missileSprite(), m.x, m.y, { rot: Math.atan2(m.vy, m.vx) + Math.PI / 2 });
    for (const e of s.eshots) {
      if (e.k === 'rock') A.blit(ctx, A.rockSprite(), e.x, e.y, { rot: e.rot });
      else A.blit(ctx, A.glowDot(A.ACID, 3), e.x, e.y);
    }
    drawFx();
    // bombarda: mirini prima dei colpi
    if (s.bombard) for (const hp of s.bombard.hits) if (!hp.done) { const k = 1 - (hp.t - s.bombard.t) / 0.6; ctx.strokeStyle = `rgba(255,90,30,${clamp(k, 0.2, 1)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(hp.x, hp.y, 20 - k * 10, 0, TAU); ctx.stroke(); }
    for (const c of s.coins) if (c.t >= 0) A.blit(ctx, A.coinSprite(), c.x, c.y);
    for (const t of s.texts) {
      ctx.globalAlpha = Math.min(1, t.life * 2);
      A.text(ctx, t.text, t.x, t.y, t.color, t.big ? 16 : 8, 'center', !t.small);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    if (s.flash > 0) { ctx.globalAlpha = Math.min(0.6, s.flash * 2); ctx.fillStyle = s.flashColor; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
    drawHud();
    if (s.phase === 'shop') drawShop();
    if (s.banner) drawBanner();
    if (s.phase === 'wave' && s.wave === 1 && s.help > 0) drawHelp();
  }
  function drawFoe(f) {
    const spr = f.isBoss ? A.bossSprite(f.kind, f.frame) : A.monsterSprite(f.kind, f.frame);
    const bump = f.bump ? Math.sin((f.bump / 0.15) * Math.PI) * 5 : 0;
    // ombra
    if (!f.flyer || f.isBoss) { ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(f.x, f.y + f.r * 0.7, f.r * 0.9, f.r * 0.35, 0, 0, TAU); ctx.fill(); }
    else { ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(f.x + 10, f.y + 30, f.r * 0.8, f.r * 0.3, 0, 0, TAU); ctx.fill(); }
    let rot = 0;
    if (f.flyer && f.state === 'dive') rot = Math.atan2(f.dive.vx, f.dive.vy) * -0.5;
    A.blit(ctx, spr, f.x, f.y + bump, { rot });
    if (f.flash > 0) A.blit(ctx, spr, f.x, f.y + bump, { rot, flash: true, alpha: 0.55 });
    if (f.slow > 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.35; ctx.fillStyle = '#5ad8ff'; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, TAU); ctx.fill(); ctx.restore(); }
    if (f.isBoss) return;
    if (f.hp < f.max && f.max > 40) {
      const w = Math.max(16, f.r * 1.6); const p = f.hp / f.max;
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(f.x - w / 2, f.y - f.r - 8, w, 4);
      ctx.fillStyle = p > 0.5 ? '#7cff6a' : p > 0.25 ? '#ffd23a' : '#ff3d3d'; ctx.fillRect(f.x - w / 2, f.y - f.r - 8, w * p, 4);
    }
  }
  function drawTower(tw, i) {
    const x = SLOT_X[i]; const y = SLOT_Y;
    const selectable = s.phase === 'shop' && wave() >= 2;
    A.blit(ctx, A.towerBase(Boolean(tw)), x, y);
    if (tw) {
      const recoil = tw.fx > 0 ? 3 : 0;
      A.blit(ctx, A.turretHead(tw.kind, tw.level), x - Math.sin(tw.ang) * recoil, y - 4 + Math.cos(tw.ang) * recoil, { rot: tw.ang });
      if (tw.stun > 0) A.text(ctx, '!', x, y - 34, '#ff6a1f', 10, 'center');
    }
    if (selectable && s.shop.slot === i) {
      ctx.save(); ctx.strokeStyle = GOLD; ctx.lineWidth = 3; ctx.shadowColor = GOLD; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.ellipse(x, y + 2, 32, 26, 0, 0, TAU); ctx.stroke(); ctx.restore();
    }
  }
  function drawFx() {
    for (const f of s.fx) {
      if (f.delay > 0) continue;
      const k = Math.max(0, f.life / (f.t0 || 0.5));
      if (f.k === 'ball') { ctx.globalAlpha = Math.min(1, k * 1.6); A.blit(ctx, A.glowDot('#ff8a2a', Math.max(2, f.r / 3)), f.x, f.y, { sc: 1 + (1 - k) * 0.5 }); }
      else if (f.k === 'ring') { ctx.strokeStyle = f.color || `rgba(255,220,150,${k})`; ctx.globalAlpha = k; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, TAU); ctx.stroke(); }
      else if (f.k === 'spark') { ctx.globalAlpha = Math.min(1, f.life * 4); ctx.fillStyle = f.color; ctx.fillRect(f.x - 1, f.y - 1, 2.5, 2.5); }
      else if (f.k === 'drop') { ctx.globalAlpha = Math.min(1, f.life * 3); ctx.fillStyle = f.color; ctx.fillRect(f.x - f.sz / 2, f.y - f.sz / 2, f.sz, f.sz); }
      else if (f.k === 'rubble') { ctx.globalAlpha = Math.min(1, f.life * 3); ctx.fillStyle = '#6a6672'; ctx.fillRect(f.x - 2, f.y - 2, 4, 4); }
      else if (f.k === 'smoke') { ctx.globalAlpha = Math.min(0.5, f.life); ctx.fillStyle = '#8a8890'; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, TAU); ctx.fill(); }
      else if (f.k === 'flame') {
        ctx.globalAlpha = Math.min(1, f.life * 3);
        A.blit(ctx, A.glowDot(f.life > 0.25 ? '#ffb020' : '#ff4a1a', Math.max(2, Math.round(f.sz / 2))), f.x, f.y);
      } else if (f.k === 'muzzle') { ctx.globalAlpha = 1; A.blit(ctx, A.glowDot(f.color, f.big ? 6 : 4), f.x, f.y); }
    }
    ctx.globalAlpha = 1;
  }
  function drawHud() {
    // barra in alto
    ctx.fillStyle = 'rgba(6,4,12,0.82)'; ctx.fillRect(0, 0, W, 36);
    ctx.fillStyle = '#4f8bff'; ctx.fillRect(0, 36, W, 2);
    A.text(ctx, `ONDATA ${Math.max(1, s.wave)}`, 10, 8, '#4f8bff', 10);
    const left = s.queue.length + s.foes.length;
    if (s.phase === 'wave') A.text(ctx, `NEMICI ${left}`, 10, 22, '#aab', 7);
    A.blit(ctx, A.coinSprite(), W - 60 - Math.max(0, String(s.gold).length - 3) * 9, 18);
    A.text(ctx, fmt(s.gold), W - 10, 12, GOLD, 10, 'right');
    A.text(ctx, fmt(s.score), W / 2, 6, '#fff', 9, 'center');
    // barra vita del boss
    if (s.boss && s.phase === 'wave') {
      const b = s.boss; const p = Math.max(0, b.hp / b.max);
      ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(60, 44, W - 120, 12);
      ctx.fillStyle = '#ff3d6e'; ctx.fillRect(62, 46, (W - 124) * p, 8);
      A.text(ctx, b.boss.name, W / 2, 59, '#ff8aa8', 7, 'center');
    }
    // in basso: mura, arma, vite, bombarda
    const y0 = 704;
    ctx.fillStyle = 'rgba(6,4,12,0.72)'; ctx.fillRect(0, y0, W, H - y0);
    const pct = s.wallHp / s.wallMax;
    A.text(ctx, 'MURA', 10, y0 + 8, '#ccd', 8);
    ctx.fillStyle = '#222'; ctx.fillRect(56, y0 + 6, 240, 12);
    ctx.fillStyle = pct > 0.5 ? '#7cff6a' : pct > 0.25 ? '#ffd23a' : (Math.floor(s.t * 6) % 2 ? '#ff3d3d' : '#a01010'); ctx.fillRect(58, y0 + 8, 236 * pct, 8);
    A.text(ctx, `${fmt(s.wallHp)}/${fmt(s.wallMax)}`, 300, y0 + 8, '#ccd', 7);
    const wpn = WEAPONS[s.hero.level - 1];
    A.text(ctx, `ARMA LV${s.hero.level}`, 10, y0 + 30, wpn.color, 8);
    A.fitText(ctx, wpn.name, 10, y0 + 44, '#fff', 8, 210);
    for (let i = 0; i < s.lives; i++) {
      ctx.save(); ctx.translate(18 + i * 20, y0 + 72); ctx.fillStyle = '#ff2b6a'; ctx.shadowColor = '#ff2b6a'; ctx.shadowBlur = 6;
      ctx.beginPath(); ctx.moveTo(0, 6); ctx.bezierCurveTo(-10, -2, -6, -10, 0, -4); ctx.bezierCurveTo(6, -10, 10, -2, 0, 6); ctx.fill(); ctx.restore();
    }
    // pulsante bombarda (si tocca)
    const sb = SPECIAL_BTN; const on = s.specials > 0 && s.phase === 'wave' && !s.bombard;
    ctx.save();
    ctx.fillStyle = on ? 'rgba(255,74,26,0.22)' : 'rgba(80,80,90,0.2)'; ctx.strokeStyle = on ? '#ff6a1f' : '#555';
    ctx.lineWidth = 2; A.roundRect(ctx, sb.x, sb.y - 10, sb.w, sb.h, 8); ctx.fill(); ctx.stroke();
    ctx.restore();
    A.text(ctx, 'BOMBARDA', sb.x + sb.w / 2, sb.y - 2, on ? '#ffb080' : '#888', 7, 'center');
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < s.specials ? '#ff6a1f' : '#333';
      ctx.beginPath(); ctx.arc(sb.x + sb.w / 2 + (i - 1) * 22, sb.y + 22, 7, 0, TAU); ctx.fill();
    }
    // armeria: le torri costruite
    A.text(ctx, 'TORRI', 232, y0 + 30, '#ccd', 7);
    s.towers.forEach((tw, i) => {
      ctx.fillStyle = tw ? A.TURRET_INFO[tw.kind].color : '#333';
      ctx.fillRect(232 + i * 22, y0 + 44, 16, 8);
      if (tw) for (let k = 0; k < tw.level; k++) ctx.fillRect(232 + i * 22 + k * 6, y0 + 56, 4, 4);
    });
  }
  function drawBanner() {
    const b = s.banner;
    const a = Math.min(1, b.life * 2, (b.max - b.life) * 4);
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, 300, W, b.sub ? 78 : 54);
    ctx.save(); ctx.shadowColor = b.color; ctx.shadowBlur = 16;
    A.fitText(ctx, b.text, W / 2, 314, b.color, 20, W - 30, 'center');
    ctx.restore();
    if (b.sub) A.fitText(ctx, b.sub, W / 2, 348, '#fff', 9, W - 30, 'center');
    ctx.globalAlpha = 1;
  }
  function drawHelp() {
    const a = Math.min(1, s.help);
    ctx.globalAlpha = a * 0.9;
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(20, 420, W - 40, 92);
    ctx.globalAlpha = a;
    A.text(ctx, "TRASCINA IL DITO PER MUOVERTI", W / 2, 432, '#fff', 8, 'center');
    A.text(ctx, "SI SPARA DA SOLI", W / 2, 450, '#fff', 8, 'center');
    A.text(ctx, "2 DITA = BOMBARDA", W / 2, 468, '#ff8a2a', 8, 'center');
    A.text(ctx, "NON FAR CROLLARE LE MURA!", W / 2, 490, '#ff3d6e', 8, 'center');
    ctx.globalAlpha = 1;
  }
  function drawButton(b, focused, { label, sub, color = '#4f8bff', disabled = false, cost } = {}) {
    ctx.save();
    const afford = cost === undefined || s.gold >= cost;
    ctx.fillStyle = disabled ? 'rgba(40,40,50,0.8)' : focused ? 'rgba(79,139,255,0.35)' : 'rgba(20,18,40,0.92)';
    ctx.strokeStyle = disabled ? '#444' : focused ? '#fff' : color; ctx.lineWidth = focused ? 3 : 2;
    if (focused) { ctx.shadowColor = color; ctx.shadowBlur = 12; }
    A.roundRect(ctx, b.x, b.y, b.w, b.h, 7); ctx.fill(); ctx.stroke();
    ctx.restore();
    if (label) A.fitText(ctx, label, b.x + b.w / 2, b.y + (sub || cost !== undefined ? 8 : b.h / 2 - 5), disabled ? '#777' : '#fff', 9, b.w - 10, 'center');
    if (sub) A.fitText(ctx, sub, b.x + b.w / 2, b.y + 24, disabled ? '#666' : '#bcd', 7, b.w - 8, 'center');
    if (cost !== undefined && !disabled) {
      A.blit(ctx, A.coinSprite(), b.x + b.w / 2 - 22, b.y + b.h - 13);
      A.text(ctx, fmt(cost), b.x + b.w / 2 - 12, b.y + b.h - 17, afford ? GOLD : '#ff5050', 8);
    }
  }
  function drawShop() {
    const btns = shopButtons();
    const focusId = btns.some((b) => b.id === s.shop.focusId) ? s.shop.focusId : 'go';
    ctx.fillStyle = 'rgba(6,4,14,0.88)'; A.roundRect(ctx, 12, 50, W - 24, 536, 10); ctx.fill();
    ctx.strokeStyle = '#4f8bff'; ctx.lineWidth = 2; ctx.stroke();
    A.text(ctx, 'ARMERIA', 26, 62, '#4f8bff', 14);
    A.blit(ctx, A.coinSprite(), W - 110, 69);
    A.text(ctx, fmt(s.gold), W - 26, 64, GOLD, 12, 'right');
    A.text(ctx, "ARMA DELL'EROE", 26, 96, '#9ab', 7);
    for (const b of btns) {
      if (b.hidden) continue;
      const f = b.id === focusId;
      if (b.id === 'weapon') {
        const cur = WEAPONS[s.hero.level - 1]; const nx = WEAPONS[s.hero.level];
        drawButton(b, f, { color: nx?.color || '#555', disabled: !nx, cost: nx?.cost, label: nx ? `POTENZIA: ${nx.name}` : `${cur.name} (MAX)` });
        if (nx) A.text(ctx, `LV${s.hero.level + 1}`, b.x + b.w - 10, b.y + b.h - 17, nx.color, 8, 'right');
      } else if (['repair', 'reinforce', 'special', 'life'].includes(b.id)) {
        if (b.id === 'repair') A.text(ctx, 'MURA E SCORTE', 26, 174, '#9ab', 7);
        const dis = (b.id === 'repair' && s.wallHp >= s.wallMax) || (b.id === 'special' && s.specials >= 3) || (b.id === 'life' && s.lives >= 5) || (b.id === 'reinforce' && s.reinforced >= 5);
        drawButton(b, f, { label: b.label, sub: b.sub, cost: b.cost, disabled: dis, color: b.id === 'life' ? '#ff2b6a' : b.id === 'special' ? '#ff6a1f' : '#7cff6a' });
      } else if (b.slot !== undefined) {
        if (b.slot === 0) A.text(ctx, 'POSTAZIONI SULLE MURA', 26, 254, '#9ab', 7);
        const tw = s.towers[b.slot];
        drawButton(b, f || s.shop.slot === b.slot, { color: tw ? A.TURRET_INFO[tw.kind].color : '#888' });
        if (tw) { A.blit(ctx, A.turretHead(tw.kind, tw.level), b.x + 18, b.y + 22, { sc: 0.42 }); A.fitText(ctx, `LV${tw.level}`, b.x + 48, b.y + 16, '#fff', 8, 34, 'center'); }
        else A.text(ctx, '+', b.x + b.w / 2, b.y + 12, GOLD, 14, 'center');
      } else if (b.kind) {
        const T = TURRETS[b.kind]; const info = A.TURRET_INFO[b.kind]; const locked = wave() < T.unlock;
        drawButton(b, f, { color: info.color, disabled: locked });
        A.blit(ctx, A.turretHead(b.kind, 1), b.x + 22, b.y + 36, { sc: 0.6, alpha: locked ? 0.35 : 1 });
        A.fitText(ctx, info.name, b.x + 76, b.y + 10, locked ? '#777' : info.color, 8, 88, 'center');
        if (locked) { A.fitText(ctx, `DOPO L'ONDATA`, b.x + 76, b.y + 36, '#888', 6, 88, 'center'); A.text(ctx, String(T.unlock), b.x + 76, b.y + 50, '#aaa', 10, 'center'); }
        else {
          A.fitText(ctx, T.desc, b.x + 76, b.y + 30, '#bcd', 6, 86, 'center');
          A.blit(ctx, A.coinSprite(), b.x + 56, b.y + 70);
          A.text(ctx, fmt(T.cost), b.x + 66, b.y + 66, s.gold >= T.cost ? GOLD : '#ff5050', 8);
        }
      } else if (b.id === 'upTower') {
        const tw = s.towers[s.shop.slot];
        drawButton(b, f, { label: `POTENZIA A LV${tw.level + 1}`, cost: b.cost, color: A.TURRET_INFO[tw.kind].color });
      } else if (b.id === 'sell') {
        drawButton(b, f, { label: 'VENDI', color: '#ff5050' });
        A.text(ctx, `+${fmt(b.cost)}`, b.x + b.w / 2, b.y + 28, GOLD, 8, 'center');
      } else if (b.id === 'go') {
        drawButton(b, f, { label: `▶ ONDATA ${s.wave + 1}`, color: (s.wave + 1) % 5 === 0 ? '#ff3d6e' : '#7cff6a' });
        if ((s.wave + 1) % 5 === 0) A.text(ctx, 'BOSS IN ARRIVO', W / 2, b.y - 16, '#ff3d6e', 8, 'center');
      }
    }
    // pannello della torre scelta o messaggio del cantiere
    if (wave() < 2) {
      A.text(ctx, 'POSTAZIONI SULLE MURA', 26, 254, '#9ab', 7);
      A.text(ctx, 'IL CANTIERE APRE', W / 2, 320, '#888', 10, 'center');
      A.text(ctx, "DOPO L'ONDATA 2", W / 2, 340, '#888', 10, 'center');
    } else if (s.shop.slot < 0) {
      A.text(ctx, 'TOCCA UNA POSTAZIONE', W / 2, 350, '#bcd', 9, 'center');
      A.text(ctx, 'PER COSTRUIRE O POTENZIARE', W / 2, 370, '#bcd', 9, 'center');
      A.text(ctx, '(ANCHE LE TORRI SULLE MURA)', W / 2, 394, '#778', 7, 'center');
    } else if (s.towers[s.shop.slot]) {
      const tw = s.towers[s.shop.slot]; const T = TURRETS[tw.kind]; const info = A.TURRET_INFO[tw.kind];
      A.blit(ctx, A.turretHead(tw.kind, tw.level), 70, 370, { sc: 1.2 });
      A.text(ctx, `${info.name} LV${tw.level}`, 130, 330, info.color, 11);
      A.text(ctx, T.desc, 130, 352, '#bcd', 7);
      A.text(ctx, towerStats(tw.kind, tw.level), 130, 372, '#fff', 7);
      if (tw.level < 3) A.text(ctx, `LV${tw.level + 1}: ${towerStats(tw.kind, tw.level + 1)}`, 130, 392, '#7cff6a', 7);
    }
    if (s.shop.msgT > 0) {
      ctx.globalAlpha = Math.min(1, s.shop.msgT * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.85)'; ctx.fillRect(30, 476, W - 60, 28);
      A.fitText(ctx, s.shop.msg, W / 2, 485, GOLD, 9, W - 70, 'center');
      ctx.globalAlpha = 1;
    }
  }
  function towerStats(kind, lv) {
    const T = TURRETS[kind]; const L = lv - 1;
    if (kind === 'minigun') return `${T.rate[L]} COLPI/S x ${T.dmg[L]}`;
    if (kind === 'shotgun') return `${T.pellets[L]} PALLINI x ${T.dmg[L]}`;
    if (kind === 'fiamme') return `${T.dps[L]} DANNI/S + FUOCO`;
    if (kind === 'missili') return `${T.count[L]} MISSILI x ${T.dmg[L]}`;
    if (kind === 'laser') return `${T.dps[L]}-${T.dps[L] * 3} DANNI/S`;
    return `${T.chains[L]} BERSAGLI x ${T.dmg[L]}`;
  }

  const loop = createLoop(update, render);
  hooks.onLives?.(s.lives);
  hooks.onScore?.(0);
  render();
  return {
    start() { loop.start(); },
    stop() { loop.stop(); },
    destroy() { loop.stop(); input.destroy(); pointers.destroy(); canvas.removeEventListener('pointermove', onMouse); snd.stopAll(); },
    // solo per le prove automatiche (screenshot e simulazioni): non cambia nulla nel gioco
    _test: { s, draw: () => render(), step(dt) { update(dt); }, shop: shopActions, special: useSpecial, startWave, openShop, TURRETS, WEAPONS },
  };
}
