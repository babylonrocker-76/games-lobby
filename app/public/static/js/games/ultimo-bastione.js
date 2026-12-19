// ULTIMO BASTIONE - sparatutto di difesa futuristico: un soldato in esoarmatura difende le mura della
// cittadella da un'orda di alieni biomeccanici. All'inizio spara da solo con armi sempre piu' forti; dopo la
// seconda ondata apre il cantiere e si costruiscono postazioni sulle mura: minigun, shotgun, lanciafiamme,
// missili, laser ed elettricita'. Ondate infinite e sempre piu' dure, un boss ogni 5 ondate. Si perde se
// crollano le mura o se cade l'eroe.
// Pensato prima di tutto per il telefono: la barra di controllo sotto lo schermo (o il dito sullo schermo)
// sposta l'eroe, si spara da soli, il pulsante BOMBARDA (o un secondo dito) chiama l'artiglieria. Tra un'ondata e l'altra c'e' l'ARMERIA.
import { createLoop, Input, bindPointers, buzz } from './engine.js';
import * as A from './bastione-art.js?v=7';
import { drawBoss, previewBoss } from './bastione-boss.js?v=5';
import { createBastioneAudio } from './bastione-audio.js?v=4';

export const SIZE = Object.freeze({ w: 450, h: 800 });
// pulsantiera touch sotto lo schermo (play.js): ogni tasto simula un tasto della tastiera
// la barra di controllo su tutta la larghezza: il dito sulla barra dice dove deve stare l'eroe (sinistra/destra),
// si usa con un pollice o con tutti e due; la BOMBARDA si tocca sul pannello in basso a destra del gioco
export const TOUCH_PAD = Object.freeze([
  { slider: true, label: 'TRASCINA PER MUOVERTI', color: '#00f0ff', side: 'l' },
]);

const { W, H, WALL_Y, WALK_Y, SLOT_X, SLOT_Y, GOLD, CYAN, PINK } = A;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist2 = (ax, ay, bx, by) => (ax - bx) ** 2 + (ay - by) ** 2;
const fmt = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

// ------------------------------ armi dell'eroe -----------------------------------
const WEAPONS = [
  { name: 'PISTOLA AL PLASMA', rate: 4, dmg: 10, n: 1, gap: 0, spread: 0, pierce: 0, color: '#3af0ff', cost: 0 },
  { name: 'DOPPIO BLASTER', rate: 5, dmg: 10, n: 2, gap: 8, spread: 0, pierce: 0, color: '#3af0ff', cost: 180 },
  { name: 'FUCILE A IONI', rate: 8, dmg: 11, n: 2, gap: 8, spread: 0.03, pierce: 0, color: '#7dff3a', cost: 480 },
  { name: 'VENTAGLIO FOTONICO', rate: 8, dmg: 13, n: 3, gap: 0, spread: 0.12, pierce: 0, color: '#ffb020', cost: 950 },
  { name: 'CANNONE PULSAR', rate: 9, dmg: 17, n: 3, gap: 0, spread: 0.1, pierce: 1, color: '#c45dff', cost: 1700 },
  { name: 'ANNIENTATORE', rate: 11, dmg: 21, n: 5, gap: 0, spread: 0.085, pierce: 2, color: '#ff2b6a', cost: 2800 },
  // armi pesanti: piu' colpi che trapassano piu' mostri; dall'8 ogni colpo esplode e ferisce chi sta vicino
  { name: 'FUCILE A ROTAIA', rate: 12, dmg: 25, n: 5, gap: 0, spread: 0.075, pierce: 3, color: '#a8c8ff', cost: 4200 },
  { name: 'TEMPESTA DI PLASMA', rate: 12, dmg: 30, n: 5, gap: 0, spread: 0.07, pierce: 3, splash: 26, color: '#2bffb0', cost: 6500 },
  { name: 'FALCE QUANTICA', rate: 13, dmg: 32, n: 6, gap: 0, spread: 0.065, pierce: 4, splash: 32, color: '#ffd23a', cost: 9500 },
  { name: 'GIUDIZIO STELLARE', rate: 14, dmg: 36, n: 7, gap: 0, spread: 0.06, pierce: 5, splash: 40, color: '#ff6ad8', cost: 14000 },
];
const MAX_LV = WEAPONS.length;

// ------------------------------ postazioni sulle mura ----------------------------
// unlock = ondate da superare prima che il cantiere la offra; i valori per livello sono [lv1, lv2, lv3]
const TURRETS = {
  minigun: { cost: 250, unlock: 2, range: 300, rate: [10, 13, 17], dmg: [6, 8, 11], desc: 'RAFFICA CONTINUA, COLPISCE ANCHE IN VOLO', bars: [2, 3, 5] },
  shotgun: { cost: 300, unlock: 2, range: 190, cd: [0.9, 0.8, 0.68], pellets: [7, 9, 11], dmg: [11, 15, 20], desc: 'ROSA DI COLPI A BREVE DISTANZA', bars: [4, 1, 2] },
  fiamme: { cost: 350, unlock: 4, range: 145, dps: [70, 110, 170], burn: [18, 30, 46], desc: 'INCENDIA I GRUPPI VICINO ALLE MURA', bars: [3, 1, 5] },
  missili: { cost: 450, unlock: 4, range: 600, cd: [1.6, 1.35, 1.1], count: [2, 2, 3], dmg: [60, 90, 130], splash: 48, desc: 'A RICERCA, ESPLODONO AD AREA', bars: [4, 5, 2] },
  laser: { cost: 500, unlock: 6, range: 430, dps: [45, 70, 105], desc: 'PERFORA LE CORAZZE, CRESCE COL TEMPO', bars: [5, 4, 4] },
  tesla: { cost: 550, unlock: 6, range: 250, cd: [0.7, 0.6, 0.5], chains: [5, 7, 10], dmg: [60, 95, 150], hop: 140, desc: 'FULMINI A CATENA SU TANTI MOSTRI, LI PARALIZZA', bars: [5, 3, 5] },
  criogeno: { cost: 650, unlock: 8, range: 240, cd: [1.2, 1.0, 0.8], radius: [60, 72, 86], dmg: [45, 70, 105], freeze: [1.6, 2, 2.5], desc: 'CONGELA I GRUPPI: QUASI FERMI E PIU\' FRAGILI', bars: [2, 3, 3] },
  rotaia: { cost: 800, unlock: 10, range: 600, cd: [2, 1.7, 1.4], dmg: [240, 380, 580], desc: 'TRAPASSA TUTTA LA FILA E IGNORA LE CORAZZE', bars: [5, 5, 1] },
  orbitale: { cost: 1000, unlock: 12, range: 540, cd: [3.2, 2.7, 2.2], radius: [70, 80, 95], dmg: [260, 400, 620], desc: 'UN RAGGIO DAL CIELO SUL GRUPPO PIU\' FITTO', bars: [5, 4, 1] },
};
const TURRET_ORDER = ['minigun', 'shotgun', 'fiamme', 'missili', 'laser', 'tesla', 'criogeno', 'rotaia', 'orbitale'];
const upgradeCost = (kind, level) => Math.round(TURRETS[kind].cost * (level === 1 ? 0.9 : 1.5));

// ------------------------------ mostri ------------------------------------------
// hp a ondata 1; cost = peso nel "budget" dell'ondata; from = prima ondata in cui compare
const FOES = {
  ratto: { hp: 14, r: 9, speed: 62, armor: 0, wall: 4, gold: 3, pts: 50, cost: 1, from: 1, w: 5, blood: '#ff3048' },
  predone: { hp: 30, r: 12, speed: 42, armor: 0, wall: 7, gold: 5, pts: 100, cost: 2, from: 1, w: 5, blood: '#7dff3a' },
  bruto: { hp: 115, r: 17, speed: 30, armor: 2, wall: 15, gold: 14, pts: 300, cost: 6, from: 2, w: 3, blood: '#ff6a1f' },
  arpia: { hp: 26, r: 12, speed: 100, armor: 0, wall: 0, gold: 8, pts: 250, cost: 3, from: 3, w: 2.4, blood: '#c45dff', flyer: true },
  sputacido: { hp: 60, r: 14, speed: 34, armor: 0, wall: 6, gold: 12, pts: 350, cost: 6, from: 4, w: 1.6, blood: '#7dff3a' },
  scarabeo: { hp: 150, r: 16, speed: 24, armor: 7, wall: 13, gold: 18, pts: 400, cost: 8, from: 4, w: 2, blood: '#5ad8ff' },
  melma: { hp: 90, r: 17, speed: 26, armor: 0, wall: 10, gold: 10, pts: 300, cost: 7, from: 5, w: 1.5, blood: '#ff2bd6' },
  mini: { hp: 24, r: 9, speed: 52, armor: 0, wall: 4, gold: 2, pts: 60, cost: 0, from: 99, w: 0, blood: '#ff2bd6' },
  troll: { hp: 620, r: 30, speed: 18, armor: 4, wall: 45, gold: 50, pts: 1200, cost: 22, from: 6, w: 0.9, blood: '#ff3048' },
  // alieni d'assalto (atk): dalla 7a ondata in poi, e ogni ondata ne arrivano di piu'
  // kamikaze: corre e si fa esplodere sulle mura (blast = danno dell'esplosione); se lo abbatti esplode tra i suoi
  kamikaze: { hp: 40, r: 11, speed: 66, armor: 0, wall: 0, blast: 34, gold: 9, pts: 400, cost: 4, from: 7, w: 1.5, blood: '#ffb020', atk: true },
  // cecchino: si ferma lontano, prende la mira con un raggio rosso e spara un colpo velocissimo sull'eroe
  cecchino: { hp: 70, r: 13, speed: 34, armor: 1, wall: 5, gold: 16, pts: 500, cost: 7, from: 8, w: 1.2, blood: '#ff3048', atk: true },
  // mortaio: dalle retrovie tira bombe a parabola sulle mura, sulle torri (le stordisce) e sull'eroe
  mortaio: { hp: 170, r: 18, speed: 22, armor: 3, wall: 8, gold: 22, pts: 650, cost: 10, from: 9, w: 1.0, blood: '#ffb020', atk: true },
  // drone bomba: vola, sceglie una torre o un tratto di mura e ci si schianta sopra
  drone: { hp: 34, r: 11, speed: 120, armor: 0, wall: 0, blast: 28, gold: 10, pts: 450, cost: 4, from: 11, w: 1.2, blood: '#ff8a2a', flyer: true, atk: true },
};
// dalla 10a ondata gli assaltatori sparano col cannone a braccio mentre avanzano
const BRUTO_GUN_WAVE = 10;
const BOSSES = [
  { kind: 'golem', name: 'COLOSSO MECCANICO', sub: 'CAMMINATORE CON MORTAI AL PLASMA', hp: 2600, r: 50, speed: 14, armor: 3, gold: 400, pts: 25000 },
  { kind: 'regina', name: 'MADRE ALVEARE', sub: 'REGINA DEI PREDATORI ALATI', hp: 3600, r: 46, speed: 40, armor: 0, gold: 600, pts: 40000, flyer: true },
  { kind: 'behemoth', name: 'BEHEMOTH', sub: 'LA BESTIA CHE STORDISCE LE TORRI', hp: 6200, r: 54, speed: 16, armor: 12, gold: 900, pts: 60000 },
  { kind: 'divoratore', name: 'IL NUCLEO', sub: 'LA SINGOLARITA\' DELL\'ORDA', hp: 8200, r: 56, speed: 10, armor: 5, gold: 1300, pts: 90000 },
];
// moltiplicatore di resistenza dell'orda per ondata
const hpScale = (w) => 1 + 0.16 * (w - 1) + 0.017 * (w - 1) ** 2;
const goldScale = (w) => 1 + 0.035 * (w - 1);

// ------------------------------ schermata d'attesa / locandina ---------------------
// nomi mostrati al giocatore
const FOE_NAMES = { ratto: 'RAZZIATORI', predone: 'SOLDATI XENO', bruto: 'ASSALTATORI', arpia: 'PREDATORI ALATI', sputacido: 'ARTIGLIERI', scarabeo: 'CORAZZATI', melma: 'REPLICANTI', troll: 'TITANI', kamikaze: 'KAMIKAZE', cecchino: 'CECCHINI', mortaio: 'MORTAI', drone: 'DRONI BOMBA' };

// ------------------------------ schermata d'attesa / locandina ---------------------
function searchlights(ctx, t) {
  for (const [bx, ph] of [[18, 0], [W - 18, 2.1]]) {
    const a = Math.sin(t * 0.45 + ph) * 0.5 + (bx < W / 2 ? 0.45 : -0.45);
    A.blit(ctx, A.searchlight(), bx + Math.sin(a) * 230, WALL_Y - 6 - Math.cos(a) * 230, { rot: a, add: true });
  }
}
function attractScene(ctx, t, yMin = 150) {
  ctx.drawImage(A.background().c, 0, 0, W, H);
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.6 + Math.sin(t * 2) * 0.3;
  ctx.drawImage(A.circuits().c, 0, 0, W, WALL_Y); ctx.restore();
  searchlights(ctx, t);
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
  ctx.drawImage(A.shieldBand(CYAN).c, 0, WALL_Y - 34, W, 36);
  const ws = A.wallSprite(0); ctx.drawImage(ws.c, 0, WALL_Y - 6, W, 110);
  const kinds2 = ['minigun', 'laser', null, 'missili', 'tesla'];
  SLOT_X.forEach((x, i) => {
    A.blit(ctx, A.towerBase(Boolean(kinds2[i])), x, SLOT_Y);
    if (kinds2[i]) A.blit(ctx, A.turretHead(kinds2[i], 2), x, SLOT_Y - 2, { rot: Math.sin(t + i) * 0.4 });
  });
  const hx = 225 + Math.sin(t * 1.1) * 60;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 6; k++) {
    const by = WALK_Y - 40 - ((t * 600 + k * 90) % 520);
    A.blit(ctx, A.boltSprite('#7dff3a'), hx - 15, by); A.blit(ctx, A.boltSprite('#7dff3a'), hx + 15, by);
  }
  // laser della torre 2 sul titano e scarica elettrica della torre 5
  for (const [wd, col] of [[10, 'rgba(255,43,214,0.35)'], [3, 'rgba(255,210,250,0.95)']]) {
    ctx.strokeStyle = col; ctx.lineWidth = wd; ctx.beginPath(); ctx.moveTo(SLOT_X[1], SLOT_Y - 34); ctx.lineTo(trollX, trollY); ctx.stroke();
  }
  A.blit(ctx, A.light(PINK), trollX, trollY, { sc: 0.8 });
  ctx.restore();
  A.blit(ctx, A.heroSprite(3, Math.floor(t * 4) % 2), hx, WALK_Y);
  ctx.drawImage(A.overlay().c, 0, 0, W, H);
}
function drawTitle(ctx, x, y, size) {
  ctx.save();
  ctx.font = `900 ${size}px ${A.FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  const gr = ctx.createLinearGradient(0, y, 0, y + size * 2.3);
  gr.addColorStop(0, '#e8fbff'); gr.addColorStop(0.45, CYAN); gr.addColorStop(1, PINK);
  ctx.shadowColor = CYAN; ctx.shadowBlur = 22;
  ctx.fillStyle = gr; ctx.fillText('ULTIMO', x, y); ctx.fillText('BASTIONE', x, y + size * 1.1);
  ctx.shadowBlur = 0; ctx.globalAlpha = 0.7; ctx.fillStyle = '#ffffff'; ctx.fillRect(x - size * 3.2, y + size * 2.25, size * 6.4, 1.5);
  ctx.restore();
}
function drawPoster(ctx, w, h, t) {
  const sc = w / W;
  const vh = h / sc;
  ctx.save(); ctx.scale(sc, sc);
  ctx.translate(0, vh - 700);
  attractScene(ctx, t, 700 - vh + 40);
  ctx.restore();
  ctx.save(); ctx.scale(sc, sc);
  const gr = ctx.createLinearGradient(0, 0, 0, vh);
  gr.addColorStop(0, 'rgba(4,2,16,0.85)'); gr.addColorStop(0.5, 'rgba(4,2,16,0.15)'); gr.addColorStop(1, 'rgba(4,2,16,0.3)');
  ctx.fillStyle = gr; ctx.fillRect(0, 0, W, vh);
  previewBoss(ctx, 'divoratore', W - 70, vh * 0.32, t, { x: W / 2, y: vh });
  drawTitle(ctx, W / 2 - 40, vh * 0.07, 30);
  A.text(ctx, "DIFENDI LA CITTADELLA DALL'ORDA", W / 2 - 40, vh * 0.07 + 74, '#fff', 10, 'center');
  ctx.restore();
}
export function drawPreview(ctx, w, h, t) {
  if (w > h) { drawPoster(ctx, w, h, t); return; }
  ctx.fillStyle = '#03020a'; ctx.fillRect(0, 0, w, h);
  const sc = Math.min(w / W, h / H);
  ctx.save();
  ctx.translate((w - W * sc) / 2, (h - H * sc) / 2); ctx.scale(sc, sc);
  ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
  attractScene(ctx, t);
  previewBoss(ctx, 'golem', W / 2, 250 + Math.sin(t * 0.6) * 10, t, { x: W / 2, y: WALK_Y });
  drawTitle(ctx, W / 2, 46, 36);
  A.text(ctx, "DIFENDI LA CITTADELLA DALL'ORDA", W / 2, 136, '#fff', 11, 'center');
  ctx.restore();
}

export function createGame(canvas, hooks) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const input = new Input(canvas);
  const snd = createBastioneAudio();
  const r = Math.random;

  // tela delle "macchie" sul terreno (sangue dei mostri, bruciature): si accumula durante la partita
  const decal = document.createElement('canvas'); decal.width = W * 2; decal.height = WALL_Y * 2;
  const dg = decal.getContext('2d'); dg.scale(2, 2);
  // tela ad alta risoluzione che segue la densita' dello schermo. Sui telefoni si parte piu' bassi (1.5x) e
  // se il gioco non regge 45 fps la risoluzione e gli effetti scendono da soli (vedi frame()).
  const MOBILE = Boolean(window.matchMedia?.('(pointer: coarse)').matches);
  const fitDpr = clamp(((canvas.getBoundingClientRect().height || H) / H) * (window.devicePixelRatio || 1), 1, MOBILE ? 1.5 : 2.5);
  let DPR = 1;
  if (MOBILE) A.setSpriteScale(1.5); // sprite meno pesanti: la tela sul telefono e' al massimo 1.5x
  // q 2 = tutto (desktop), 1 = telefono (niente scanline e bagliori sulle scritte), 0 = telefono lento (meno luci)
  let q = MOBILE ? 1 : 2;
  // terreno precomposto: sfondo + circuiti + macchie in un'unica immagine (una sola copia a schermo intero per frame)
  const groundCv = document.createElement('canvas'); const gg = groundCv.getContext('2d', { alpha: false });
  function rebuildGround() {
    gg.setTransform(DPR, 0, 0, DPR, 0, 0);
    gg.globalCompositeOperation = 'source-over'; gg.globalAlpha = 1;
    gg.drawImage(A.background().c, 0, 0, W, H);
    gg.globalCompositeOperation = 'lighter'; gg.globalAlpha = q >= 2 ? 0.2 : 0.5;
    gg.drawImage(A.circuits().c, 0, 0, W, WALL_Y);
    gg.globalCompositeOperation = 'source-over'; gg.globalAlpha = 1;
    gg.drawImage(decal, 0, 0, W, WALL_Y);
    if (q < 2) {
      gg.drawImage(A.overlay().c, 0, 0, W, H);
      // sul telefono questi strati grandi servono solo qui: si liberano (si rifanno se serve ricostruire)
      A.dropSprite('bg'); A.dropSprite('circuits'); A.dropSprite('overlay');
    }
  }
  function setQuality(dpr, quality) {
    DPR = dpr; q = quality; A.Q.glow = q >= 2;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    groundCv.width = canvas.width; groundCv.height = canvas.height;
    rebuildGround();
  }
  // Memoria grafica persa (il telefono puo' toglierla al browser sotto carico): tutte le tele tornano vuote e
  // si vedrebbe solo una parte del gioco su fondo nero o bianco. Al ripristino si rifanno sprite e terreno.
  let needRecover = false;
  const recover = () => { needRecover = true; };
  A.onSpritesLost(recover);
  for (const c of [canvas, groundCv, decal]) c.addEventListener('contextrestored', recover);
  const onVisible = () => { if (document.visibilityState === 'visible') recover(); };
  document.addEventListener('visibilitychange', onVisible);
  function doRecover() {
    needRecover = false;
    A.clearSprites();
    rebuildGround();
  }
  // le macchie vanno sia sulla tela di riserva (per ricostruire il terreno) sia sul terreno a schermo
  function stain(fn) { fn(dg); gg.save(); gg.setTransform(DPR, 0, 0, DPR, 0, 0); fn(gg); gg.restore(); }
  setQuality(fitDpr, q);

  const s = {
    phase: 'intro', phaseT: 0, t: 0, wave: 0, score: 0, gold: 60, lives: 3, over: false, overWhy: '',
    wallHp: 1500, wallMax: 1500, reinforced: 0, livesBought: 0,
    hero: { x: W / 2, tx: W / 2, fire: 0, level: 1, inv: 0, frameT: 0, vx: 0, mouse: false },
    specials: 1, killsForSpecial: 0, kills: 0, bombard: null,
    towers: [null, null, null, null, null],
    foes: [], shots: [], eshots: [], missiles: [], fx: [], texts: [], bolts: [], rails: [], strikes: [], coins: [],
    queue: [], waveT: 0, boss: null, banner: null, shake: 0, flash: 0, flashColor: '#fff',
    shop: { slot: -1, focusId: 'go', msg: '', msgT: 0 }, tally: null, waveLeaks: 0, help: 7,
    lights: [], shieldHits: [], shieldFlash: 0, dust: [],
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
  // esplosione al plasma: lampo, onda d'urto, palle di fuoco, scintille e luce sul terreno
  function explode(x, y, size = 1, sound = true, color = '#ff8a2a') {
    s.fx.push({ k: 'flash', x, y, r: 20 + size * 26, life: 0.16, t0: 0.16, color });
    s.fx.push({ k: 'ring', x, y, r: 4, max: 22 + size * 34, life: 0.35, t0: 0.35, color });
    if (size >= 1.2) s.fx.push({ k: 'ring', x, y, r: 2, max: 40 + size * 40, life: 0.5, t0: 0.5, color: '#ffffff' });
    for (let i = 0; i < 2 + Math.round(size * 2); i++) s.fx.push({ k: 'ball', x: x + (r() - 0.5) * 14 * size, y: y + (r() - 0.5) * 14 * size, r: 8 * size + r() * 6 * size, life: 0.3 + r() * 0.25, t0: 0.55, color });
    for (let i = 0; i < 6 + size * 7; i++) {
      const a = r() * TAU; const v = 80 + r() * 240 * Math.sqrt(size);
      s.fx.push({ k: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.25 + r() * 0.45, color: r() < 0.4 ? '#ffffff' : r() < 0.5 ? color : '#ffd23a' });
    }
    for (let i = 0; i < 1 + size; i++) s.fx.push({ k: 'smoke', x: x + (r() - 0.5) * 10, y: y + (r() - 0.5) * 10, r: 6 + size * 4, life: 0.8 + r() * 0.5, vx: (r() - 0.5) * 20, vy: -14 });
    if (y < WALL_Y) stain((g) => A.scorch(g, x, y, 12 + size * 14));
    s.shake = Math.max(s.shake, Math.min(0.4, 0.04 * size));
    if (sound) snd.boom(x, size);
    trimFx();
  }
  // morte di un alieno: schizzi di icore luminoso, frammenti di corazza e un lampo del suo colore
  function gore(x, y, color, size) {
    s.fx.push({ k: 'flash', x, y, r: 10 + size * 10, life: 0.12, t0: 0.12, color });
    for (let i = 0; i < 5 + size * 4; i++) {
      const a = r() * TAU; const v = 40 + r() * 170;
      s.fx.push({ k: 'drop', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 0.3 + r() * 0.4, color, sz: 1.5 + r() * 2 });
    }
    for (let i = 0; i < 2 + size; i++) { const a = r() * TAU; const v = 60 + r() * 120; s.fx.push({ k: 'shard', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0.5 + r() * 0.3, rot: r() * 6, sz: 2 + r() * 2.5 }); }
    if (y < WALL_Y - 4) { const seed = r(); stain((g) => { let k = seed; A.splat(g, x, y, color, 3 + size * 3, () => { k = (k * 9301 + 49297) % 233280 / 233280 || 0.5; return k; }); }); }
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
      const weights = pool.map(([k, f]) => {
        let wt = f.w * (k === 'troll' ? 1 + (w - 6) * 0.12 : 1) * (k === 'ratto' || k === 'predone' ? Math.max(0.4, 1 - w * 0.03) : 1);
        // chi colpisce a distanza o esplode diventa sempre piu' frequente (fino al triplo)
        if (f.atk || k === 'sputacido') wt *= Math.min(3, 1 + (w - f.from) * 0.12);
        tot += wt; return wt;
      });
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
    const names = { bruto: 'ARRIVANO GLI ASSALTATORI', arpia: 'PREDATORI ALATI: PUNTANO SU DI TE, SCHIVALI!', sputacido: 'ARTIGLIERI: SPARANO DA LONTANO, SCHIVA I COLPI', scarabeo: 'CORAZZATI: LASER ED ELETTRICITA\' LI PERFORANO', melma: 'REPLICANTI: SI DIVIDONO IN TRE', troll: 'TITANI: SFONDANO LE MURA, FERMALI PRESTO',
      kamikaze: 'KAMIKAZE: ESPLODONO SULLE MURA, ABBATTILI PRIMA', cecchino: 'CECCHINI: QUANDO VEDI IL RAGGIO ROSSO, SPOSTATI!',
      mortaio: 'MORTAI: BOMBE SU MURA E TORRI, OCCHIO AI CERCHI', drone: 'DRONI BOMBA: SI SCHIANTANO SULLE TORRI' };
    if (w === BRUTO_GUN_WAVE) return 'GLI ASSALTATORI ORA SPARANO!';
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
    // tiratori: si fermano nelle retrovie
    if (kind === 'cecchino') { foe.stopY = 110 + r() * 140; foe.cool = 0.3 + r() * 0.8; }
    if (kind === 'mortaio') { foe.stopY = 90 + r() * 120; foe.cool = 0.6 + r() * 1.2; }
    if (kind === 'drone') { foe.hoverY = 140 + r() * 160; foe.cool = 1 + r() * 2; }
    if (kind === 'bruto') foe.gunT = 1.5 + r() * 2.5;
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
    if (f.frost > 0) d *= 1.3; // congelato dal criogeno: piu' fragile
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
    // abbattuti in campo, kamikaze e droni scoppiano e feriscono gli alieni vicini (reazioni a catena)
    if ((f.kind === 'kamikaze' || f.kind === 'drone') && !f.detonated) {
      f.detonated = true;
      explode(f.x, f.y, 0.9, true, '#ffb020');
      setTimeoutFx(0.05, () => { for (const o of s.foes) if (o !== f && o.hp > 0 && dist2(o.x, o.y, f.x, f.y) < (46 + o.r) ** 2) damage(o, 40 * hpScale(w) * 0.5, { silent: true }); });
    }
  }
  // kamikaze o drone che arriva a segno: esplosione sulle mura, stordisce le torri vicine e ferisce l'eroe se e' li' accanto
  function detonate(f) {
    if (f.hp <= 0) return;
    f.detonated = true; f.hp = 0;
    const w = wave();
    const x = f.x; const y = Math.max(f.y, WALL_Y - 8);
    explode(x, y, 1.4, true, '#ffb020');
    hurtWall(FOES[f.kind].blast * (1 + w * 0.05), x, true);
    for (let i = 0; i < 5; i++) { const tw = s.towers[i]; if (tw && Math.abs(SLOT_X[i] - x) < 55) tw.stun = Math.max(tw.stun || 0, f.kind === 'drone' ? 2.4 : 1.4); }
    if (Math.abs(s.hero.x - x) < 30) hurtHero();
    s.flash = Math.max(s.flash, 0.12); s.flashColor = '#ffb020';
  }
  const timers = [];
  function setTimeoutFx(delay, fn) { timers.push({ t: delay, fn }); }
  function hurtWall(n, x, big = false) {
    if (s.phase !== 'wave') return;
    s.wallHp = Math.max(0, s.wallHp - n);
    snd.wallHit(x, big);
    // lo scudo d'energia delle mura si accende dove viene colpito
    s.shieldHits.push({ x, life: big ? 0.6 : 0.35, max: big ? 0.6 : 0.35, big });
    if (s.shieldHits.length > 24) s.shieldHits.shift();
    s.shieldFlash = Math.min(1, s.shieldFlash + (big ? 0.6 : 0.12));
    for (let i = 0; i < (big ? 10 : 3); i++) s.fx.push({ k: 'spark', x: x + (r() - 0.5) * 20, y: WALL_Y - 6, vx: (r() - 0.5) * 160, vy: -40 - r() * 160, life: 0.3 + r() * 0.3, color: r() < 0.5 ? '#ffffff' : '#5ad8ff' });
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
  function spend(n) { if (s.gold < n) { snd.error(); shopMsg('CREDITI INSUFFICIENTI'); return false; } s.gold -= n; return true; }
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
      s.gold += back; s.towers[i] = null; snd.sell(); shopMsg(`VENDUTO: +${back} CREDITI`);
    },
    go() { snd.select(); startWave(); },
  };
  // pulsanti dell'armeria, ricostruiti a ogni fotogramma (servono sia al disegno sia ai tocchi)
  // ------------------------------ armeria: pulsanti ------------------------------
  // Due viste: quella principale (arma, mura, scorte, postazioni) e la scheda di una postazione
  // (costruisci / potenzia / vendi). I pulsanti si ricostruiscono a ogni fotogramma e servono sia
  // al disegno sia ai tocchi; tutti hanno almeno 44 px di lato per il dito.
  const PANEL = { x: 10, y: 44, w: W - 20, h: 548 };
  const GO_BTN = { x: 40, y: 534, w: W - 80, h: 50 };
  const dpsOf = (lv) => { const wp = WEAPONS[lv - 1]; return Math.round(wp.rate * wp.dmg * wp.n * (1 + wp.pierce * 0.5) * (wp.splash ? 1.3 : 1)); };
  function shopButtons() {
    const b = [];
    const sl = s.shop.slot;
    if (sl < 0) {
      const nx = WEAPONS[s.hero.level];
      b.push({ id: 'weapon', x: 22, y: 128, w: W - 44, h: 54, act: () => shopActions.weapon(), cost: nx?.cost, dis: !nx });
      const row = [['repair', 'RIPARA', '+20% SCUDO', repairCost(), s.wallHp >= s.wallMax], ['reinforce', 'RINFORZA', '+300 MURA', reinforceCost(), s.reinforced >= 5],
        ['special', 'BOMBARDA', `${s.specials}/3`, specialCost(), s.specials >= 3], ['life', 'VITA', `${s.lives}/5`, lifeCost(), s.lives >= 5]];
      row.forEach(([id, label, sub, cost, dis], i) => b.push({ id, label, sub, cost, dis, x: 22 + i * 103, y: 218, w: 97, h: 82, act: () => shopActions[id]() }));
      if (wave() >= 2) SLOT_X.forEach((x, i) => b.push({ id: `slot${i}`, slot: i, x: 22 + i * 82, y: 340, w: 76, h: 100, act: () => shopActions.slot(i) }));
    } else {
      b.push({ id: 'back', x: 22, y: 96, w: 118, h: 44, act: () => { s.shop.slot = -1; s.shop.focusId = 'go'; snd.select(); } });
      const tw = s.towers[sl];
      if (!tw) {
        // nove armi in una griglia 3 x 3
        TURRET_ORDER.forEach((kind, k) => b.push({ id: `build-${kind}`, kind, x: 22 + (k % 3) * 137, y: 150 + Math.floor(k / 3) * 125, w: 131, h: 119, act: () => shopActions.build(kind) }));
      } else {
        if (tw.level < 3) b.push({ id: 'upTower', x: 22, y: 440, w: 250, h: 56, act: () => shopActions.upTower(), cost: upgradeCost(tw.kind, tw.level) });
        b.push({ id: 'sell', x: 280, y: 440, w: W - 302, h: 56, act: () => shopActions.sell(), cost: Math.round(tw.spent * 0.5) });
      }
    }
    b.push({ id: 'go', ...GO_BTN, act: () => shopActions.go() });
    // le postazioni vere sulle mura si toccano anche direttamente
    if (wave() >= 2) SLOT_X.forEach((x, i) => b.push({ id: `tower${i}`, hidden: true, x: x - 36, y: SLOT_Y - 30, w: 72, h: 64, act: () => { if (s.shop.slot !== i) shopActions.slot(i); } }));
    return b;
  }
  function openShop() {
    s.phase = 'shop'; s.phaseT = 0;
    s.shop.slot = -1; s.shop.msg = '';
    s.shop.focusId = 'go';
    snd.music('shop');
    if (wave() === 2) shopMsg('CANTIERE APERTO: TOCCA UNA POSTAZIONE');
  }

  // ------------------------------ comandi --------------------------------------
  function tapShop(x, y) {
    for (const b of shopButtons()) {
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        if (!b.hidden) s.shop.focusId = b.id;
        b.press = 0.15; pressed.set(b.id, 0.15);
        b.act(); buzz(10); return true;
      }
    }
    return false;
  }
  const pressed = new Map();
  const SPECIAL_BTN = { x: W - 118, y: 730, w: 108, h: 62 };
  // TOUCH: finche' il dito resta appoggiato l'eroe corre sotto il dito (in orizzontale);
  // pulsante BOMBARDA in basso a destra, oppure un secondo dito ovunque.
  const pointers = bindPointers(canvas, W, H, {
    down(pt) {
      snd.unlock();
      if (s.phase === 'shop') { tapShop(pt.x, pt.y); pt.steer = false; return; }
      if (s.phase === 'over') return;
      const sb = SPECIAL_BTN;
      if (pt.x > sb.x - 12 && pt.y > sb.y - 32) { s.specialPress = 0.18; useSpecial(); pt.steer = false; return; }
      if (pointers && [...pointers.active.values()].filter((p) => p.steer).length >= 1) { useSpecial(); pt.steer = false; return; }
      pt.steer = true;
      s.hero.tx = clamp(pt.x, 18, W - 18); s.hero.mouse = true; s.touchX = pt.x; s.touchT = 0.6;
    },
    move(pt) {
      if (!pt.steer) return;
      s.hero.tx = clamp(pt.x, 18, W - 18); s.hero.mouse = true; s.touchX = pt.x; s.touchT = 0.6;
    },
    up(pt) { if (pt.steer) s.hero.tx = s.hero.x + clamp(s.hero.vx * 0.05, -20, 20); },
  });
  // col mouse su desktop l'eroe segue il puntatore anche senza cliccare
  const onMouse = (e) => {
    if (e.pointerType !== 'mouse' || e.buttons || s.phase === 'shop') return;
    const rc = canvas.getBoundingClientRect();
    s.hero.tx = clamp(((e.clientX - rc.left) / rc.width) * W, 18, W - 18); s.hero.mouse = true;
  };
  canvas.addEventListener('pointermove', onMouse);
  // barra di controllo sotto lo schermo (touch-pad.js): posizione assoluta 0..1 -> posizione dell'eroe
  const SLIDE_MIN = 18; const SLIDE_MAX = W - 18;
  let sliding = false; let slideSent = -1;
  const onSlider = (e) => {
    const d = e.detail || {}; sliding = Boolean(d.active);
    if (!sliding || s.phase === 'over' || !Number.isFinite(d.value)) return;
    snd.unlock();
    s.hero.tx = SLIDE_MIN + clamp(d.value, 0, 1) * (SLIDE_MAX - SLIDE_MIN); s.hero.mouse = true; s.touchT = 0.6;
  };
  window.addEventListener('pad-slider', onSlider);
  // il cursore della barra segue l'eroe quando si muove in altri modi (frecce, dito sullo schermo)
  function syncSlider() {
    if (sliding) return;
    const v = clamp((s.hero.x - SLIDE_MIN) / (SLIDE_MAX - SLIDE_MIN), 0, 1);
    if (Math.abs(v - slideSent) < 0.004) return;
    slideSent = v; window.dispatchEvent(new CustomEvent('pad-slider-set', { detail: { value: v } }));
  }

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
    if (MOBILE) syncSlider();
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
        // dal livello 7 meta' dei colpi parte dai cannoni sulle spalle
        const ox = h.level >= 7 && i % 2 ? (k < 0 ? -17 : 17) : k * wpn.gap;
        s.shots.push({ x: h.x + ox, y: WALK_Y - 34, vx: Math.sin(a) * 780, vy: -Math.cos(a) * 780, dmg: wpn.dmg, pierce: wpn.pierce, splash: wpn.splash || 0, hit: null, color: wpn.color, rot: a, heavy: h.level >= 7 });
      }
      const muz = h.level >= 7 ? [-17, 0, 17] : h.level >= 6 ? [-7, 0, 7] : h.level >= 2 ? [-4, 4] : [0];
      for (const mx of muz) s.fx.push({ k: 'muzzle', x: h.x + mx, y: WALK_Y - 38 - Math.min(h.level, 6) * 2 + (Math.abs(mx) > 10 ? 12 : 0), life: 0.05, color: wpn.color });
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
      let slowK = f.slow > 0 ? 0.55 : 1;
      // gelo del criogeno: quasi fermi; scossa dell'elettricita': paralizzati per un attimo (i boss solo rallentati)
      if (f.frost > 0) slowK = Math.min(slowK, f.isBoss ? 0.5 : 0.2);
      if (f.shock > 0) slowK = f.isBoss ? Math.min(slowK, 0.4) : 0;
      f.slow = Math.max(0, f.slow - dt); f.frost = Math.max(0, (f.frost || 0) - dt); f.shock = Math.max(0, (f.shock || 0) - dt);
      if (f.burn > 0) { f.burn -= dt; damage(f, f.burnDps * dt, { pierceArmor: true, silent: true }); if (f.hp <= 0) continue; if (r() < dt * 14) s.fx.push({ k: 'flame', x: f.x + (r() - 0.5) * f.r, y: f.y - r() * f.r * 0.5, vx: 0, vy: -40, life: 0.35, sz: 4 + r() * 4 }); }
      if (f.isBoss) { updateBoss(f, dt, slowK); continue; }
      if (f.flyer) { updateFlyer(f, dt, slowK); continue; }
      const stopAt = WALL_Y - f.r * 0.55;
      if (f.kind === 'sputacido' && f.state === 'walk' && f.y >= f.stopY) f.state = 'spit';
      if ((f.kind === 'cecchino' || f.kind === 'mortaio') && f.state === 'walk' && f.y >= f.stopY) f.state = f.kind === 'cecchino' ? 'snipe' : 'mortar';
      // il kamikaze, arrivato a meta' campo, accende la sacca e scatta verso le mura
      if (f.kind === 'kamikaze' && f.state === 'walk' && f.y > 360) { f.state = 'rush'; snd.beep(f.x); }
      if (f.state === 'walk' || f.state === 'rush') {
        f.sway += dt * (f.state === 'rush' ? 6 : 2);
        f.y += f.speed * slowK * dt * (f.state === 'rush' ? 1.9 : 1);
        f.x += Math.sin(f.sway) * (f.state === 'rush' ? 30 : 8) * dt;
        if (f.kind === 'bruto' && w >= BRUTO_GUN_WAVE && f.y > 60 && s.phase === 'wave') {
          f.gunT -= dt * slowK;
          if (f.gunT <= 0) {
            f.gunT = Math.max(2.2, 4.5 - (w - BRUTO_GUN_WAVE) * 0.08) + r() * 1.5;
            const v = aimAtHero(f.x - 14, f.y - 8, 240 + w * 2);
            s.eshots.push({ k: 'bolt', x: f.x - 14, y: f.y - 8, vx: v.vx, vy: v.vy, r: 5 });
            snd.spit(f.x); f.bump = 0.12;
          }
        }
        if (f.y >= stopAt) {
          f.y = stopAt;
          if (f.kind === 'kamikaze') { detonate(f); continue; }
          f.state = 'attack';
        }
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
      } else if (f.state === 'snipe') {
        // cecchino: ricarica, poi prende la mira (raggio rosso che segue l'eroe), lo blocca e spara
        if (f.aim) {
          f.aim.t += dt * slowK;
          if (f.aim.t < f.aim.lock) { f.aim.tx = s.hero.x; }
          if (f.aim.t >= f.aim.max) {
            const a = Math.atan2(WALK_Y - 8 - (f.y + 14), f.aim.tx - f.x);
            const sp = 620 + w * 6;
            s.eshots.push({ k: 'laser', x: f.x, y: f.y + 14, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 4 });
            snd.snipe(f.x); f.bump = 0.15; f.aim = null;
            f.cool = Math.max(1.8, 3.4 - (w - 8) * 0.05) + r() * 1.2;
          }
        } else {
          f.cool -= dt * slowK;
          // non piu' di 3 cecchini in mira nello stesso momento: si deve poter schivare
          if (f.cool <= 0 && s.phase === 'wave') {
            if (s.foes.filter((o) => o.aim).length < 3) { f.aim = { t: 0, lock: 0.75, max: 1.15, tx: s.hero.x }; snd.charge(f.x); } else f.cool = 0.4;
          }
        }
      } else if (f.state === 'mortar') {
        f.cool -= dt * slowK;
        if (f.cool <= 0 && s.phase === 'wave') {
          f.cool = Math.max(2.4, 4.6 - (w - 9) * 0.07) + r() * 1.4;
          // bersaglio: una torre costruita, l'eroe o un tratto di mura
          const built = s.towers.map((tw, i) => (tw ? i : -1)).filter((i) => i >= 0);
          let tx; let ty = WALL_Y + 4; let onHero = false;
          const roll = r();
          if (built.length && roll < 0.45) tx = SLOT_X[built[Math.floor(r() * built.length)]] + (r() - 0.5) * 16;
          else if (roll < 0.75) { tx = s.hero.x + s.hero.vx * 0.4; ty = WALK_Y - 6; onHero = true; }
          else tx = f.x + (r() - 0.5) * 120;
          tx = clamp(tx, 16, W - 16);
          s.eshots.push({ k: 'shell', x: f.x, y: f.y - 6, x0: f.x, y0: f.y - 6, tx, ty, t: 0, T: 1.5 + r() * 0.3, h: 0, onHero, r: 8 });
          snd.thump(f.x); f.bump = 0.2;
          s.fx.push({ k: 'smoke', x: f.x, y: f.y - 8, r: 7, life: 0.6, vx: 0, vy: -20 });
        }
      }
      if (f.bump) f.bump = Math.max(0, f.bump - dt);
      f.x = clamp(f.x, f.r, W - f.r);
    }
    // separazione: i mostri a terra non si sovrappongono troppo
    const walkers = s.foes.filter((f) => !f.flyer && !f.isBoss);
    for (let i = 0; i < walkers.length; i++) {
      const a = walkers[i];
      for (let j = i + 1; j < walkers.length; j++) {
        const b = walkers[j];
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
    if (f.kind === 'drone') { updateDrone(f, dt, slowK); return; }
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
  // drone bomba: si porta in quota, sceglie una torre (o le mura) e ci piomba sopra
  function updateDrone(f, dt, slowK) {
    const w = wave();
    if (f.state === 'hover') {
      f.sway += dt * 2.4;
      f.y += (f.hoverY - f.y) * Math.min(1, dt * 1.4) + (f.y < 0 ? f.speed * dt : 0);
      f.x += Math.sin(f.sway) * 50 * dt * slowK;
      f.cool -= dt * slowK;
      if (f.cool <= 0 && s.phase === 'wave' && f.y > 40) {
        const built = s.towers.map((tw, i) => (tw ? i : -1)).filter((i) => i >= 0);
        const tx = built.length && r() < 0.7 ? SLOT_X[built[Math.floor(r() * built.length)]] : clamp(f.x + (r() - 0.5) * 160, 20, W - 20);
        const a = Math.atan2(WALL_Y - f.y, tx - f.x);
        const v = (170 + w * 3) * (0.9 + r() * 0.2);
        f.state = 'dive'; f.dive = { vx: Math.cos(a) * v, vy: Math.sin(a) * v, tx };
        snd.beep(f.x);
      }
    } else if (f.state === 'dive') {
      f.x += f.dive.vx * dt * slowK; f.y += f.dive.vy * dt * slowK;
      if (r() < dt * 30) s.fx.push({ k: 'smoke', x: f.x - f.dive.vx * 0.04, y: f.y - f.dive.vy * 0.04, r: 3, life: 0.35 });
      if (dist2(f.x, f.y, s.hero.x, WALK_Y - 8) < (f.r + 9) ** 2 || f.y >= WALL_Y - 6) detonate(f);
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
        const nt = pickTarget(x, y, T.range, tw.kind === 'tesla' || tw.kind === 'minigun' || tw.kind === 'criogeno');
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
            let nx = null; let nd = T.hop ** 2;
            for (const f of s.foes) { if (chain.includes(f) || f.hp <= 0) continue; const d = dist2(f.x, f.y, cur.x, cur.y); if (d < nd) { nd = d; nx = f; } }
            if (!nx) break; chain.push(nx); cur = nx;
          }
          let px = x; let py = y - 30;
          for (const f of chain) {
            s.bolts.push({ x1: px, y1: py, x2: f.x, y2: f.y, life: 0.2, big: tw.level });
            px = f.x; py = f.y;
            f.slow = 1.8; f.shock = Math.max(f.shock || 0, 0.3);
            damage(f, T.dmg[L], { pierceArmor: true, silent: true });
            if (r() < 0.6) s.fx.push({ k: 'spark', x: f.x, y: f.y, vx: (r() - 0.5) * 220, vy: (r() - 0.5) * 220, life: 0.2, color: '#bff0ff' });
          }
          tw.fx = 0.12; snd.turret('tesla', x); snd.zap(tg.x);
        }
      } else if (tw.kind === 'criogeno') {
        // getto di gelo sul bersaglio: congela tutto il gruppo intorno
        if (tw.cool <= 0 && aimed) {
          tw.cool = T.cd[L];
          const rad = T.radius[L];
          for (const f of s.foes) {
            if (f.hp <= 0 || dist2(f.x, f.y, tg.x, tg.y) > (rad + f.r) ** 2) continue;
            f.frost = Math.max(f.frost || 0, T.freeze[L] * (f.isBoss ? 0.5 : 1));
            damage(f, T.dmg[L], { pierceArmor: true, silent: true });
          }
          s.rails.push({ x1: mx, y1: my, x2: tg.x, y2: tg.y, life: 0.22, max: 0.22, color: '#bff6ff', w: 5 });
          s.fx.push({ k: 'ring', x: tg.x, y: tg.y, r: 6, max: rad, life: 0.4, t0: 0.4, color: '#c8f8ff' });
          for (let k = 0; k < 10; k++) { const a = r() * TAU; const v = 60 + r() * 160; s.fx.push({ k: 'spark', x: tg.x, y: tg.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.35, color: r() < 0.5 ? '#ffffff' : '#8ae8ff' }); }
          tw.fx = 0.12; snd.turret('criogeno', x);
        }
      } else if (tw.kind === 'rotaia') {
        // proiettile a rotaia: una linea che trapassa ogni mostro sul suo percorso
        if (tw.cool <= 0 && aimed) {
          tw.cool = T.cd[L];
          const dx = Math.sin(tw.ang); const dy = -Math.cos(tw.ang);
          const len = 900; const ex = mx + dx * len; const ey = my + dy * len;
          for (const f of s.foes) {
            if (f.hp <= 0) continue;
            const t = (f.x - mx) * dx + (f.y - my) * dy;
            if (t < 0) continue;
            const px = mx + dx * t; const py = my + dy * t;
            if (dist2(f.x, f.y, px, py) > (f.r + 8) ** 2) continue;
            damage(f, T.dmg[L], { pierceArmor: true, silent: true });
            s.fx.push({ k: 'flash', x: f.x, y: f.y, r: 16, life: 0.12, t0: 0.12, color: '#d8ff7a' });
          }
          s.rails.push({ x1: mx, y1: my, x2: ex, y2: ey, life: 0.3, max: 0.3, color: '#b6ff3a', w: 6 + tw.level * 2 });
          s.fx.push({ k: 'muzzle', x: mx, y: my, life: 0.1, color: '#d8ff7a', big: true });
          tw.fx = 0.2; s.shake = Math.max(s.shake, 0.08); snd.turret('rotaia', x);
        }
      } else if (tw.kind === 'orbitale') {
        // raggio orbitale: mira al punto con piu' mostri, colpisce dopo un attimo
        if (tw.cool <= 0) {
          tw.cool = T.cd[L];
          const rad = T.radius[L];
          let best = tg; let bestN = -1;
          for (const f of s.foes) {
            if (f.hp <= 0 || f.y < 20 || dist2(f.x, f.y, x, y) > (T.range + f.r) ** 2) continue;
            let n = f.isBoss ? 3 : 0;
            for (const o of s.foes) if (o.hp > 0 && dist2(o.x, o.y, f.x, f.y) < rad * rad) n++;
            if (n > bestN) { bestN = n; best = f; }
          }
          s.strikes.push({ x: best.x, y: best.y + best.speed * 0.3, t: 0.6, max: 0.6, r: rad, dmg: T.dmg[L] });
          tw.fx = 0.15; snd.turret('orbitale', x);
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
        if (sh.splash) {
          // colpo esplosivo delle armi pesanti: meta' del danno a chi sta intorno
          for (const o of s.foes) if (o !== f && o.hp > 0 && dist2(o.x, o.y, sh.x, sh.y) < (sh.splash + o.r) ** 2) damage(o, sh.dmg * 0.5, { silent: true });
          if (r() < 0.3) s.fx.push({ k: 'ring', x: sh.x, y: sh.y, r: 3, max: sh.splash, life: 0.22, t0: 0.22, color: sh.color });
        }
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
      if (e.k === 'shell') {
        // bomba del mortaio: vola alta (non tocca nessuno in volo) e scoppia dove era mirata
        e.t += dt; const p = Math.min(1, e.t / e.T);
        e.x = e.x0 + (e.tx - e.x0) * p; e.y = e.y0 + (e.ty - e.y0) * p; e.h = Math.sin(p * Math.PI) * 170;
        if (p >= 1) {
          e.dead = true;
          explode(e.tx, e.ty, 1.1, true, '#ff8a1f');
          if (dist2(e.tx, e.ty, hx, hy) < 32 ** 2) hurtHero();
          const w = wave();
          if (!e.onHero || Math.abs(e.tx - hx) >= 32) hurtWall(18 * (1 + w * 0.04), e.tx);
          for (let i = 0; i < 5; i++) { const tw = s.towers[i]; if (tw && Math.abs(SLOT_X[i] - e.tx) < 40) tw.stun = Math.max(tw.stun || 0, 1.8); }
        }
        continue;
      }
      e.x += e.vx * dt; e.y += e.vy * dt;
      if (e.rot !== undefined) e.rot += dt * 6;
      if (dist2(e.x, e.y, hx, hy) < (e.r + 8) ** 2) { e.dead = true; hurtHero(); continue; }
      if (e.y > WALK_Y + 30 || e.x < -20 || e.x > W + 20 || e.y < -40) {
        e.dead = true;
        if (e.y > WALL_Y) { hurtWall(e.k === 'rock' ? 25 : e.k === 'laser' ? 5 : 8, e.x); if (e.k === 'acid') s.fx.push({ k: 'drop', x: e.x, y: e.y, vx: 0, vy: -30, life: 0.3, color: A.ACID, sz: 4 }); else explode(e.x, e.y, e.k === 'rock' ? 0.7 : 0.35, e.k === 'rock'); }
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
      if (f.k === 'shard') { f.vy += 380 * dt; f.rot += dt * 10; }
    }
    s.fx = s.fx.filter((f) => f.life > 0);
    for (const b of s.bolts) b.life -= dt;
    s.bolts = s.bolts.filter((b) => b.life > 0);
    for (const b of s.rails) b.life -= dt;
    s.rails = s.rails.filter((b) => b.life > 0);
    for (const st of s.strikes) {
      st.t -= dt;
      if (st.t > 0 || st.done) continue;
      st.done = true;
      for (const f of s.foes) if (f.hp > 0 && dist2(f.x, f.y, st.x, st.y) < (st.r + f.r) ** 2) damage(f, st.dmg, { pierceArmor: true, silent: true });
      explode(st.x, st.y, 1.4, true, '#b48cff');
      st.beam = 0.35;
    }
    for (const st of s.strikes) if (st.done) st.beam -= dt;
    s.strikes = s.strikes.filter((st) => !st.done || st.beam > 0);
    for (const t of s.texts) { t.life -= dt; t.y -= dt * 24; }
    for (const h of s.shieldHits) h.life -= dt;
    s.shieldHits = s.shieldHits.filter((h) => h.life > 0);
    s.shieldFlash = Math.max(0, s.shieldFlash - dt * 1.5);
    // pulviscolo che fluttua nella luce dei riflettori
    while (s.dust.length < 36) s.dust.push({ x: r() * W, y: 120 + r() * 480, vx: 4 + r() * 10, vy: -3 - r() * 6, a: 0.2 + r() * 0.5, ph: r() * TAU });
    for (const d of s.dust) { d.x += d.vx * dt; d.y += d.vy * dt; if (d.x > W + 4) d.x = -4; if (d.y < 110) d.y = 600; }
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
  // luci additive raccolte durante il disegno e stese tutte insieme alla fine
  const fxApi = {
    light(x, y, rad, color, a = 1) { s.lights.push([x, y, rad, color, a]); },
    damaged(x, y, rad) { if (r() < 0.25) s.fx.push({ k: 'spark', x: x + (r() - 0.5) * rad * 2, y: y + (r() - 0.5) * rad, vx: (r() - 0.5) * 120, vy: -40 - r() * 80, life: 0.4, color: r() < 0.5 ? '#ffd23a' : '#ff6a1f' }); if (r() < 0.12) s.fx.push({ k: 'smoke', x: x + (r() - 0.5) * rad, y: y + (r() - 0.5) * rad * 0.6, r: 8, life: 1, vx: 0, vy: -20 }); },
  };
  const light = fxApi.light;
  const shieldColor = () => { const p = s.wallHp / s.wallMax; return p > 0.5 ? CYAN : p > 0.25 ? '#ffd23a' : '#ff3048'; };
  function render() {
    s.lights.length = 0;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.save();
    if (s.shake > 0) ctx.translate((r() - 0.5) * s.shake * 22, (r() - 0.5) * s.shake * 22);
    ctx.drawImage(groundCv, 0, 0, W, H);
    // circuiti nel terreno che pulsano (solo a qualita' piena: sul telefono restano accesi fissi)
    if (q >= 2) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.3 + Math.sin(s.t * 2.2) * 0.3;
      ctx.drawImage(A.circuits().c, 0, 0, W, WALL_Y); ctx.restore();
    }
    searchlights(ctx, s.t);
    // pulviscolo
    ctx.fillStyle = '#bfe8ff';
    if (q > 0) for (const d of s.dust) { ctx.globalAlpha = d.a * (0.5 + Math.sin(s.t * 2 + d.ph) * 0.5); ctx.fillRect(d.x, d.y, 1.3, 1.3); }
    ctx.globalAlpha = 1;
    // alieni a terra (dal piu' lontano al piu' vicino) e boss che camminano
    const walkers = s.foes.filter((f) => !f.flyer || f.isBoss).sort((a, b) => a.y - b.y);
    for (const f of walkers) drawFoe(f);
    // raggi di mira dei cecchini: sottili mentre seguono l'eroe, lampeggianti quando il colpo e' bloccato
    for (const f of s.foes) if (f.aim) {
      const locked = f.aim.t >= f.aim.lock; const a = locked ? 0.5 + Math.sin(s.t * 50) * 0.45 : 0.18 + (f.aim.t / f.aim.lock) * 0.3;
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = `rgba(255,40,70,${a})`; ctx.lineWidth = locked ? 2 : 1;
      ctx.beginPath(); ctx.moveTo(f.x, f.y + 14); ctx.lineTo(f.aim.tx, WALK_Y - 8); ctx.stroke(); ctx.restore();
      A.blit(ctx, A.glowDot('#ff3048', 2), f.x, f.y + 14, { add: true, alpha: a });
    }
    for (const e of s.eshots) if (e.k === 'rock') { ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(e.x + 8, e.y + 14, 9, 4, 0, 0, TAU); ctx.fill(); }
    // bombe dei mortai: ombra a terra e cerchio rosso dove cadranno
    for (const e of s.eshots) if (e.k === 'shell') {
      const k = Math.min(1, e.t / e.T);
      ctx.fillStyle = `rgba(0,0,0,${0.15 + k * 0.25})`; ctx.beginPath(); ctx.ellipse(e.x, e.y, 6 + k * 4, 3 + k * 2, 0, 0, TAU); ctx.fill();
    }
    drawShield();
    // mura
    const pct = s.wallHp / s.wallMax;
    ctx.drawImage(A.wallSprite(pct > 0.75 ? 0 : pct > 0.5 ? 1 : pct > 0.25 ? 2 : 3).c, 0, WALL_Y - 6, W, 110);
    if (pct < 0.5 && r() < (0.5 - pct) * 0.5) s.fx.push({ k: 'spark', x: r() * W, y: WALL_Y + r() * 10, vx: (r() - 0.5) * 80, vy: -60 - r() * 60, life: 0.3, color: '#ff8a2a' });
    s.towers.forEach((tw, i) => drawTower(tw, i));
    drawHero();
    // fasci laser e fulmini
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    s.towers.forEach((tw, i) => {
      if (!tw || tw.kind !== 'laser' || !tw.target || tw.beamT <= 0 || s.phase !== 'wave') return;
      const x = SLOT_X[i] + Math.sin(tw.ang) * 36; const y = SLOT_Y - 4 - Math.cos(tw.ang) * 36;
      const k = Math.min(1, tw.beamT / 1.5); const jit = 1 + Math.sin(s.t * 60) * 0.15;
      for (const [wd, col] of [[(10 + k * 8) * jit, `rgba(255,43,214,${0.18 + k * 0.15})`], [(4 + k * 3) * jit, 'rgba(255,120,240,0.7)'], [1.6 + k, 'rgba(255,255,255,0.95)']]) {
        ctx.strokeStyle = col; ctx.lineWidth = wd; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(tw.target.x, tw.target.y); ctx.stroke();
      }
      // raggio intero: con un valore continuo ogni fotogramma creava un nuovo sprite in cache (memoria che cresceva
      // senza limite finche' il telefono si bloccava)
      A.blit(ctx, A.glowDot(PINK, 4 + Math.round(k * 3)), tw.target.x, tw.target.y, { add: true });
      light(tw.target.x, tw.target.y, 50 + k * 40, PINK, 0.8); light(x, y, 40, PINK, 0.6);
    });
    for (const b of s.bolts) {
      const a = Math.min(1, b.life / 0.16); const big = b.big || 1;
      // due rami per fulmine: piu' spessi col livello della torre
      for (let br = 0; br < 2; br++) {
        ctx.beginPath(); ctx.moveTo(b.x1, b.y1);
        const n = 8;
        for (let k = 1; k < n; k++) { const t = k / n; ctx.lineTo(b.x1 + (b.x2 - b.x1) * t + (r() - 0.5) * 22, b.y1 + (b.y2 - b.y1) * t + (r() - 0.5) * 22); }
        ctx.lineTo(b.x2, b.y2);
        if (br === 0) { ctx.lineWidth = 9 + big * 3; ctx.strokeStyle = `rgba(60,160,255,${a * 0.32})`; ctx.stroke(); }
        ctx.lineWidth = br ? 1.2 : 2.2 + big * 0.6; ctx.strokeStyle = `rgba(190,240,255,${a * (br ? 0.6 : 1)})`; ctx.stroke();
        if (br === 0) { ctx.lineWidth = 1; ctx.strokeStyle = `rgba(255,255,255,${a})`; ctx.stroke(); }
      }
      A.blit(ctx, A.glowDot('#bff0ff', 3 + big), b.x2, b.y2, { alpha: a });
      light(b.x2, b.y2, 50 + big * 8, '#5ad8ff', a);
    }
    // colpi del cannone a rotaia e getti del criogeno
    for (const b of s.rails) {
      const a = b.life / b.max;
      for (const [wd, al] of [[b.w * 2.2, 0.25], [b.w, 0.6], [Math.max(1.5, b.w * 0.3), 1]]) {
        ctx.strokeStyle = al === 1 ? `rgba(255,255,255,${a})` : b.color; ctx.globalAlpha = al === 1 ? 1 : a * al;
        ctx.lineWidth = wd * (0.5 + a * 0.5); ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      light(b.x1, b.y1, 60, b.color, a);
    }
    // raggi orbitali: prima il mirino che si stringe, poi la colonna di luce dal cielo
    for (const st of s.strikes) {
      if (!st.done) {
        const k = 1 - st.t / st.max;
        ctx.strokeStyle = `rgba(180,140,255,${0.35 + k * 0.6})`; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(st.x, st.y, st.r * (1.2 - k * 0.5), 0, TAU); ctx.stroke();
        ctx.beginPath(); ctx.arc(st.x, st.y, st.r * 0.25, s.t * 6, s.t * 6 + Math.PI); ctx.stroke();
        ctx.globalAlpha = k * 0.5; ctx.fillStyle = '#b48cff'; ctx.fillRect(st.x - 2, 0, 4, st.y); ctx.globalAlpha = 1;
      } else {
        const a = clamp(st.beam / 0.35, 0, 1);
        for (const [wd, col] of [[st.r * 0.9, `rgba(160,110,255,${a * 0.3})`], [st.r * 0.4, `rgba(210,180,255,${a * 0.7})`], [st.r * 0.12, `rgba(255,255,255,${a})`]]) {
          ctx.fillStyle = col; ctx.fillRect(st.x - wd / 2, 0, wd, st.y);
        }
        light(st.x, st.y, st.r * 2, '#b48cff', a);
      }
    }
    ctx.restore();
    // alieni in volo sopra a tutto
    for (const f of s.foes) if (f.flyer && !f.isBoss) drawFoe(f);
    // proiettili luminosi
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const sh of s.shots) {
      if (sh.small) {
        ctx.strokeStyle = sh.color; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(sh.x, sh.y); ctx.lineTo(sh.x - sh.vx * 0.012, sh.y - sh.vy * 0.012); ctx.stroke();
        continue;
      }
      A.blit(ctx, A.boltSprite(sh.color, sh.heavy ? 24 : 18), sh.x, sh.y, { rot: sh.rot });
      A.blit(ctx, A.glowDot(sh.color, 3), sh.x, sh.y + 4, { alpha: 0.5 });
    }
    ctx.restore();
    if (s.shots.length) light(s.hero.x, WALK_Y - 120, 70, WEAPONS[s.hero.level - 1].color, 0.25);
    for (const m of s.missiles) {
      const a = Math.atan2(m.vy, m.vx);
      A.blit(ctx, A.glowDot('#ffb020', 4), m.x - Math.cos(a) * 10, m.y - Math.sin(a) * 10, { add: true, sc: 0.8 + r() * 0.4 });
      A.blit(ctx, A.missileSprite(), m.x, m.y, { rot: a + Math.PI / 2 });
      light(m.x, m.y, 40, '#ff8a2a', 0.6);
    }
    for (const e of s.eshots) {
      if (e.k === 'shell') {
        const k = Math.min(1, e.t / e.T); const blink = 0.5 + Math.sin(s.t * (10 + k * 20)) * 0.5;
        ctx.save(); ctx.strokeStyle = `rgba(255,70,40,${0.35 + k * 0.5 * blink})`; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(e.tx, e.ty, 30 - k * 8, 0, TAU); ctx.stroke();
        ctx.beginPath(); ctx.arc(e.tx, e.ty, 4, 0, TAU); ctx.stroke(); ctx.restore();
        A.blit(ctx, A.rockSprite(), e.x, e.y - e.h, { sc: 0.8 + (e.h / 170) * 0.5 }); light(e.x, e.y - e.h, 50, '#ff8a1f', 0.7);
        continue;
      }
      if (e.k === 'laser') {
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; const n = Math.hypot(e.vx, e.vy);
        for (const [wd, col] of [[6, 'rgba(255,40,70,0.35)'], [2, 'rgba(255,220,230,0.95)']]) { ctx.strokeStyle = col; ctx.lineWidth = wd; ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x - (e.vx / n) * 34, e.y - (e.vy / n) * 34); ctx.stroke(); }
        ctx.restore(); light(e.x, e.y, 36, '#ff3048', 0.7);
        continue;
      }
      if (e.k === 'bolt') { A.blit(ctx, A.glowDot('#ff8a2a', 3), e.x, e.y, { add: true }); A.blit(ctx, A.glowDot('#fff0c0', 1.5), e.x, e.y, { add: true }); light(e.x, e.y, 34, '#ff8a2a', 0.6); continue; }
      if (e.k === 'rock') { A.blit(ctx, A.rockSprite(), e.x, e.y, { rot: e.rot }); light(e.x, e.y, 60, '#ff8a1f', 0.8); }
      else { A.blit(ctx, A.glowDot(A.ACID, 3), e.x, e.y, { add: true }); A.blit(ctx, A.glowDot('#d8ff9a', 1.5), e.x, e.y, { add: true }); light(e.x, e.y, 34, A.ACID, 0.6); }
    }
    drawFx();
    // bombarda: mirini olografici prima dei colpi
    if (s.bombard) for (const hp of s.bombard.hits) if (!hp.done) {
      const k = clamp(1 - (hp.t - s.bombard.t) / 0.6, 0, 1);
      ctx.save(); ctx.strokeStyle = `rgba(255,90,30,${0.3 + k * 0.7})`; ctx.shadowColor = '#ff5a1a'; ctx.shadowBlur = q > 1 ? 8 : 0; ctx.lineWidth = 1.6;
      const rr = 22 - k * 12; ctx.beginPath(); ctx.arc(hp.x, hp.y, rr, 0, TAU); ctx.moveTo(hp.x - rr - 6, hp.y); ctx.lineTo(hp.x - rr + 4, hp.y); ctx.moveTo(hp.x + rr - 4, hp.y); ctx.lineTo(hp.x + rr + 6, hp.y); ctx.stroke(); ctx.restore();
    }
    for (const c of s.coins) if (c.t >= 0) A.blit(ctx, A.coinSprite(), c.x, c.y);
    // luci sul mondo
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const [x, y, rad, col, a] of s.lights) { if (q === 0 && a < 0.5) continue; ctx.globalAlpha = Math.min(1, a); ctx.drawImage(A.light(col).c, x - rad, y - rad, rad * 2, rad * 2); }
    ctx.restore();
    for (const t of s.texts) {
      ctx.globalAlpha = Math.min(1, t.life * 2);
      A.text(ctx, t.text, t.x, t.y, t.color, t.big ? 18 : 9, 'center', !t.small);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    if (q >= 2) ctx.drawImage(A.overlay().c, 0, 0, W, H);
    if (s.flash > 0) { ctx.globalAlpha = Math.min(0.55, s.flash * 2); ctx.fillStyle = s.flashColor; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
    drawHud();
    if (s.phase === 'shop') drawShop();
    if (s.banner) drawBanner();
    if (s.phase === 'wave' && s.wave === 1 && s.help > 0) drawHelp();
  }
  function drawShield() {
    const col = shieldColor(); const pct = s.wallHp / s.wallMax;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.35 + pct * 0.35 + Math.sin(s.t * 3) * 0.08 + s.shieldFlash * 0.5;
    ctx.drawImage(A.shieldBand(col).c, 0, WALL_Y - 34, W, 36);
    for (const h of s.shieldHits) {
      const k = h.life / h.max;
      ctx.globalAlpha = k;
      const rx = (h.big ? 70 : 34) * (1.3 - k * 0.6);
      ctx.strokeStyle = col; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(h.x, WALL_Y - 8, rx, rx * 0.3, 0, Math.PI, TAU); ctx.stroke();
      A.blit(ctx, A.glowDot(col, h.big ? 10 : 5), h.x, WALL_Y - 8, { alpha: k });
      light(h.x, WALL_Y - 8, h.big ? 110 : 60, col, k);
    }
    ctx.restore();
  }
  function drawHero() {
    const h = s.hero;
    const col = WEAPONS[h.level - 1].color;
    // getti dello zaino
    const fl = 0.7 + r() * 0.3;
    A.blit(ctx, A.glowDot(col, 3), h.x - 7, WALK_Y + 21, { add: true, sc: fl });
    A.blit(ctx, A.glowDot(col, 3), h.x + 7, WALK_Y + 21, { add: true, sc: fl });
    light(h.x, WALK_Y + 10, 60, col, 0.55);
    if (!(h.inv > 0 && Math.floor(s.t * 12) % 2)) A.blit(ctx, A.heroSprite(h.level, Math.floor(h.frameT) % 2), h.x, WALK_Y);
    if (h.inv > 0) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = `rgba(58,240,255,${0.4 + Math.sin(s.t * 20) * 0.3})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(h.x, WALK_Y - 4, 26, 30, 0, 0, TAU); ctx.stroke(); ctx.restore();
    }
    // indicatore del dito (touch)
    if (s.touchT > 0 && s.phase === 'wave') {
      s.touchT -= 1 / 60;
      ctx.save(); ctx.globalAlpha = Math.min(0.7, s.touchT * 2); ctx.strokeStyle = CYAN; ctx.lineWidth = 1.5; ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(h.tx, WALK_Y + 32); ctx.lineTo(h.tx, WALK_Y + 44); ctx.stroke();
      ctx.setLineDash([]); ctx.beginPath(); ctx.moveTo(h.tx - 6, WALK_Y + 46); ctx.lineTo(h.tx, WALK_Y + 40); ctx.lineTo(h.tx + 6, WALK_Y + 46); ctx.stroke(); ctx.restore();
    }
  }
  function drawFoe(f) {
    if (f.isBoss) { drawBoss(ctx, f, s.t, { x: s.hero.x, y: WALK_Y }, fxApi); return; }
    const spr = A.monsterSprite(f.kind, f.frame);
    const bump = f.bump ? Math.sin((f.bump / 0.15) * Math.PI) * 5 : 0;
    if (!f.flyer) { ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.ellipse(f.x, f.y + f.r * 0.7, f.r * 0.95, f.r * 0.35, 0, 0, TAU); ctx.fill(); }
    else { ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.beginPath(); ctx.ellipse(f.x + 10, f.y + 30, f.r * 0.8, f.r * 0.3, 0, 0, TAU); ctx.fill(); }
    let rot = 0;
    if (f.flyer && f.state === 'dive') rot = Math.atan2(f.dive.vx, f.dive.vy) * -0.5;
    A.blit(ctx, spr, f.x, f.y + bump, { rot });
    if (f.flash > 0) A.blit(ctx, spr, f.x, f.y + bump, { rot, flash: true, alpha: 0.6 });
    // bagliore dei punti luminosi dell'alieno sul terreno
    const glowCol = FOES[f.kind].blood;
    if (f.r >= 14 || f.flyer) light(f.x, f.y + 4, f.r * 2.4, glowCol, 0.35);
    if (f.flyer && f.state === 'dive') { A.blit(ctx, A.glowDot('#ff3df2', 4), f.x - f.dive.vx * 0.05, f.y - f.dive.vy * 0.05, { add: true, alpha: 0.6 }); }
    if (f.slow > 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.3 + r() * 0.2; ctx.strokeStyle = '#8ae8ff'; ctx.lineWidth = 1.2; ctx.beginPath(); for (let k = 0; k < 4; k++) { const a = r() * TAU; ctx.moveTo(f.x + Math.cos(a) * f.r * 0.4, f.y + Math.sin(a) * f.r * 0.4); ctx.lineTo(f.x + Math.cos(a) * f.r * 1.1, f.y + Math.sin(a) * f.r * 1.1); } ctx.stroke(); ctx.restore(); }
    if (f.burn > 0) light(f.x, f.y, f.r * 2.6, '#ff6a1f', 0.5);
    // sacca del kamikaze in corsa e testata del drone in picchiata: luce che lampeggia sempre piu' in fretta
    if ((f.kind === 'kamikaze' && f.state === 'rush') || (f.kind === 'drone' && f.state === 'dive')) {
      const k = 0.5 + Math.sin(s.t * (f.kind === 'kamikaze' ? 10 + Math.max(0, f.y - 360) * 0.08 : 30)) * 0.5;
      A.blit(ctx, A.glowDot('#ffb020', 4), f.x, f.y - 3, { add: true, alpha: 0.4 + k * 0.6 }); light(f.x, f.y, 40, '#ffb020', 0.3 + k * 0.6);
    }
    if (f.frost > 0) {
      // congelato: velo di ghiaccio sopra il mostro
      ctx.save(); ctx.globalAlpha = Math.min(0.55, f.frost); A.blit(ctx, spr, f.x, f.y + bump, { rot, flash: true, alpha: 0.5 });
      ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = '#c8f8ff'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.ellipse(f.x, f.y, f.r * 1.05, f.r * 0.9, 0, 0, TAU); ctx.stroke(); ctx.restore();
      light(f.x, f.y, f.r * 2.2, '#8ae8ff', 0.4);
    }
    if (f.hp < f.max && f.max > 40) {
      const w = Math.max(18, f.r * 1.6); const p = f.hp / f.max;
      ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(f.x - w / 2 - 1, f.y - f.r - 9, w + 2, 5);
      ctx.fillStyle = p > 0.5 ? '#3af0ff' : p > 0.25 ? '#ffd23a' : '#ff3048'; ctx.fillRect(f.x - w / 2, f.y - f.r - 8, w * p, 3);
    }
  }
  function drawTower(tw, i) {
    const x = SLOT_X[i]; const y = SLOT_Y;
    A.blit(ctx, A.towerBase(Boolean(tw)), x, y);
    if (tw) {
      const col = A.TURRET_INFO[tw.kind].color;
      const recoil = tw.fx > 0 ? 3 : 0;
      A.blit(ctx, A.turretHead(tw.kind, tw.level), x - Math.sin(tw.ang) * recoil, y - 4 + Math.cos(tw.ang) * recoil, { rot: tw.ang });
      light(x, y, 40 + (tw.fx > 0 ? 30 : 0), col, tw.fx > 0 ? 0.9 : 0.35);
      if (tw.stun > 0) A.text(ctx, 'STORDITA', x, y - 40, '#ff6a1f', 7, 'center');
    } else if (s.phase === 'shop' && wave() >= 2) {
      // postazione vuota: "+" che pulsa per invitare al tocco
      ctx.save(); ctx.globalAlpha = 0.6 + Math.sin(s.t * 5 + i) * 0.4; A.text(ctx, 'COSTRUISCI', x, y - 42, GOLD, 7, 'center'); ctx.restore();
    }
    if (s.phase === 'shop' && s.shop.slot === i) {
      ctx.save(); ctx.strokeStyle = GOLD; ctx.lineWidth = 3; ctx.shadowColor = GOLD; ctx.shadowBlur = q > 1 ? 14 : 0;
      ctx.beginPath(); ctx.ellipse(x, y + 3, 35, 28, 0, 0, TAU); ctx.stroke(); ctx.restore();
    }
  }
  function drawFx() {
    ctx.save();
    for (const f of s.fx) {
      if (f.delay > 0) continue;
      const k = Math.max(0, f.life / (f.t0 || 0.5));
      if (f.k === 'smoke') { ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = Math.min(0.45, f.life * 0.6); ctx.fillStyle = '#3a3448'; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, TAU); ctx.fill(); continue; }
      if (f.k === 'shard') { ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = Math.min(1, f.life * 3); ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.rot); ctx.fillStyle = '#4a5674'; ctx.fillRect(-f.sz, -f.sz * 0.5, f.sz * 2, f.sz); ctx.restore(); continue; }
      ctx.globalCompositeOperation = 'lighter';
      if (f.k === 'ball') { ctx.globalAlpha = Math.min(1, k * 1.6); A.blit(ctx, A.glowDot(f.color || '#ff8a2a', Math.max(2, Math.round(f.r / 3))), f.x, f.y, { sc: 1 + (1 - k) * 0.6 }); light(f.x, f.y, f.r * 4, f.color || '#ff8a2a', k * 0.6); }
      else if (f.k === 'flash') { ctx.globalAlpha = k; A.blit(ctx, A.glowDot('#ffffff', Math.max(2, Math.round(f.r / 4))), f.x, f.y); light(f.x, f.y, f.r * 4, f.color || '#ffffff', k); }
      else if (f.k === 'ring') { ctx.strokeStyle = f.color || '#ffd8a0'; ctx.globalAlpha = k; ctx.lineWidth = 3 * k + 1; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, TAU); ctx.stroke(); }
      else if (f.k === 'spark') { ctx.globalAlpha = Math.min(1, f.life * 4); ctx.strokeStyle = f.color; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x - f.vx * 0.03, f.y - f.vy * 0.03); ctx.stroke(); }
      else if (f.k === 'drop') { ctx.globalAlpha = Math.min(1, f.life * 3); ctx.fillStyle = f.color; ctx.fillRect(f.x - f.sz / 2, f.y - f.sz / 2, f.sz, f.sz); }
      else if (f.k === 'flame') {
        ctx.globalAlpha = Math.min(1, f.life * 3);
        A.blit(ctx, A.glowDot(f.life > 0.28 ? '#ffd080' : f.life > 0.15 ? '#ff6a1f' : '#c42a10', Math.max(2, Math.round(f.sz / 2))), f.x, f.y);
        if (r() < 0.15) light(f.x, f.y, 50, '#ff6a1f', 0.4);
      } else if (f.k === 'muzzle') { ctx.globalAlpha = 1; A.blit(ctx, A.glowDot(f.color, f.big ? 7 : 5), f.x, f.y); light(f.x, f.y, f.big ? 80 : 50, f.color, 0.8); }
    }
    ctx.restore();
  }

  // ------------------------------ interfaccia ---------------------------------------
  const RED = '#ff3048';
  function heart(x, y, sz, col) {
    ctx.save(); ctx.translate(x, y); ctx.scale(sz / 10, sz / 10); ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = q > 1 ? 8 : 0;
    ctx.beginPath(); ctx.moveTo(0, 6); ctx.bezierCurveTo(-10, -2, -6, -10, 0, -4); ctx.bezierCurveTo(6, -10, 10, -2, 0, 6); ctx.fill(); ctx.restore();
  }
  function bar(x, y, w, h, p, col) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x, y, w, h);
    ctx.save(); ctx.shadowColor = col; ctx.shadowBlur = q > 1 ? 8 : 0; ctx.fillStyle = col; ctx.fillRect(x + 1, y + 1, (w - 2) * clamp(p, 0, 1), h - 2); ctx.restore();
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; for (let k = x + 8; k < x + w; k += 8) ctx.fillRect(k, y + 1, 1, h - 2);
  }
  function drawHud() {
    // barra alta olografica
    A.holoPanel(ctx, 4, 4, W - 8, 34, CYAN, 'rgba(2,8,20,0.78)', 8);
    A.text(ctx, `ONDATA ${Math.max(1, s.wave)}`, 14, 9, CYAN, 11);
    const left = s.queue.length + s.foes.length;
    if (s.phase === 'wave') A.text(ctx, `NEMICI ${left}`, 14, 24, '#9ab8d8', 7, 'left', false);
    A.text(ctx, fmt(s.score), W / 2, 13, '#ffffff', 11, 'center');
    A.blit(ctx, A.coinSprite(), W - 22, 21, { sc: 1.1 });
    A.text(ctx, fmt(s.gold), W - 34, 14, GOLD, 11, 'right');
    if (s.boss && s.phase === 'wave') {
      const b = s.boss; const p = Math.max(0, b.hp / b.max);
      A.holoPanel(ctx, 40, 42, W - 80, 28, RED, 'rgba(30,2,10,0.75)', 6);
      bar(50, 47, W - 100, 8, p, RED);
      A.text(ctx, b.boss.name, W / 2, 58, '#ffb0c0', 8, 'center');
    }
    // pannello basso: scudo delle mura, arma, vite, bombarda
    const y0 = 706;
    A.holoPanel(ctx, 4, y0, W - 128, H - y0 - 6, CYAN, 'rgba(2,8,20,0.8)', 8);
    const pct = s.wallHp / s.wallMax; const sc = shieldColor();
    A.text(ctx, 'SCUDO MURA', 14, y0 + 8, sc, 8);
    A.text(ctx, `${Math.ceil(pct * 100)}%`, W - 138, y0 + 8, sc, 8, 'right');
    bar(14, y0 + 22, W - 152, 10, pct, pct < 0.25 && Math.floor(s.t * 6) % 2 ? '#ffffff' : sc);
    const wpn = WEAPONS[s.hero.level - 1];
    A.fitText(ctx, `${wpn.name}  LV${s.hero.level}`, 14, y0 + 42, wpn.color, 8, 200);
    for (let i = 0; i < 5; i++) heart(20 + i * 22, y0 + 70, 11, i < s.lives ? '#ff2b6a' : 'rgba(255,255,255,0.12)');
    // torri attive
    s.towers.forEach((tw, i) => {
      const x = 222 + i * 20; const y = y0 + 62;
      ctx.fillStyle = tw ? A.TURRET_INFO[tw.kind].color : 'rgba(255,255,255,0.1)';
      ctx.fillRect(x, y, 14, 6);
      if (tw) for (let k = 0; k < tw.level; k++) ctx.fillRect(x + k * 5, y + 9, 3, 3);
    });
    // pulsante bombarda (grande, per il pollice)
    const sb = SPECIAL_BTN; const on = s.specials > 0 && s.phase === 'wave' && !s.bombard;
    const pulse = on ? 0.5 + Math.sin(s.t * 4) * 0.5 : 0;
    // pulsante BOMBARDA con i colpi rimasti: si preme qui (rimpicciolisce un attimo quando lo tocchi)
    const pr = Math.max(0, s.specialPress || 0) / 0.18; s.specialPress = Math.max(0, (s.specialPress || 0) - 1 / 60);
    ctx.save(); ctx.translate(sb.x + sb.w / 2, sb.y + sb.h / 2 - 12); ctx.scale(1 - pr * 0.06, 1 - pr * 0.06); ctx.translate(-(sb.x + sb.w / 2), -(sb.y + sb.h / 2 - 12));
    A.holoPanel(ctx, sb.x, sb.y - 24, sb.w, sb.h + 20, on ? (pr > 0 ? '#ffffff' : '#ff6a1f') : '#555', on ? `rgba(${60 + pr * 120},${16 + pr * 40},4,${0.75 + pulse * 0.15})` : 'rgba(20,20,24,0.8)', 10);
    if (on && MOBILE) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.08 + pulse * 0.12; ctx.fillStyle = '#ff6a1f'; ctx.fillRect(sb.x + 3, sb.y - 21, sb.w - 6, sb.h + 14); ctx.restore(); }
    A.text(ctx, 'BOMBARDA', sb.x + sb.w / 2, sb.y - 14, on ? '#ffb080' : '#777', 9, 'center');
    for (let i = 0; i < 3; i++) {
      ctx.save(); const cx = sb.x + sb.w / 2 + (i - 1) * 26; const cy = sb.y + 22;
      if (i < s.specials) { ctx.shadowColor = '#ff6a1f'; ctx.shadowBlur = q > 1 ? 10 : 0; ctx.fillStyle = '#ff6a1f'; } else ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath(); ctx.arc(cx, cy, 8, 0, TAU); ctx.fill(); ctx.restore();
    }
    A.text(ctx, s.phase !== 'wave' ? '' : s.specials <= 0 ? 'ESAURITA' : MOBILE ? 'TOCCA QUI' : 'SPAZIO', sb.x + sb.w / 2, sb.y + 36, on ? '#ffd0b0' : '#777', 7, 'center', false);
    ctx.restore();
  }
  function drawBanner() {
    const b = s.banner;
    const a = Math.min(1, b.life * 2, (b.max - b.life) * 4);
    ctx.globalAlpha = a;
    const hh = b.sub ? 84 : 58;
    A.holoPanel(ctx, 14, 296, W - 28, hh, b.color, 'rgba(2,6,18,0.82)', 12);
    A.fitText(ctx, b.text, W / 2, 310, b.color, 22, W - 50, 'center');
    if (b.sub) A.fitText(ctx, b.sub, W / 2, 346, '#ffffff', 9, W - 50, 'center');
    ctx.globalAlpha = 1;
  }
  function drawHelp() {
    const a = Math.min(1, s.help);
    ctx.globalAlpha = a;
    A.holoPanel(ctx, 30, 410, W - 60, 128, CYAN, 'rgba(2,8,20,0.85)', 10);
    A.text(ctx, 'COME SI GIOCA', W / 2, 422, CYAN, 11, 'center');
    if (MOBILE) {
      A.text(ctx, 'TRASCINA IL DITO SULLA BARRA', W / 2, 446, '#fff', 8, 'center', false);
      A.text(ctx, "SOTTO LO SCHERMO PER MUOVERE L'EROE", W / 2, 460, '#fff', 8, 'center', false);
    } else {
      A.text(ctx, 'MOUSE, FRECCE O A-D', W / 2, 446, '#fff', 8, 'center', false);
      A.text(ctx, "PER MUOVERE L'EROE", W / 2, 460, '#fff', 8, 'center', false);
    }
    A.text(ctx, 'SPARA DA SOLO', W / 2, 478, '#7dff3a', 8, 'center', false);
    A.text(ctx, MOBILE ? 'TOCCA BOMBARDA (IN BASSO A DESTRA) = ARTIGLIERIA' : 'SPAZIO O BOMBARDA = ARTIGLIERIA', W / 2, 496, '#ffb080', 7, 'center', false);
    A.text(ctx, 'NON FAR CADERE LO SCUDO DELLE MURA', W / 2, 514, RED, 8, 'center', false);
    // mano che indica di trascinare
    const hx = W / 2 + Math.sin(s.t * 2.5) * 60;
    ctx.save(); ctx.globalAlpha = a * 0.8; ctx.strokeStyle = CYAN; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(hx, 568, 12, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.arc(hx, 568, 4, 0, TAU); ctx.fillStyle = CYAN; ctx.fill();
    if (MOBILE) { // freccia verso la barra sotto lo schermo
      const by = 772 + Math.sin(s.t * 6) * 4; ctx.fillStyle = CYAN; ctx.beginPath(); ctx.moveTo(W / 2 - 14, by - 12); ctx.lineTo(W / 2 + 14, by - 12); ctx.lineTo(W / 2, by + 4); ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }
  // pulsante olografico: piu' acceso se si puo' comprare, rosso il prezzo se mancano i crediti
  function drawBtn(b, focused, color, { dis = false, cost } = {}) {
    const afford = cost === undefined || s.gold >= cost;
    const ok = !dis && afford;
    const pr = pressed.get(b.id) || 0;
    const col = dis ? '#555' : color;
    A.holoPanel(ctx, b.x + pr * 6, b.y + pr * 6, b.w - pr * 12, b.h - pr * 12, focused ? '#ffffff' : col, ok ? 'rgba(8,24,48,0.92)' : 'rgba(10,12,20,0.9)', 8);
    if (ok) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.08 + (focused ? 0.1 : 0); ctx.fillStyle = col; ctx.fillRect(b.x + 2, b.y + 2, b.w - 4, b.h - 4); ctx.restore(); }
    if (cost !== undefined && !dis) {
      A.blit(ctx, A.coinSprite(), b.x + b.w - 14, b.y + b.h - 13);
      A.text(ctx, fmt(cost), b.x + b.w - 24, b.y + b.h - 18, afford ? GOLD : RED, 9, 'right');
    }
    return ok;
  }
  function statBars(x, y, vals, w = 70, short = false) {
    const lw = short ? 26 : 50; const rh = short ? 10 : 12;
    (short ? ['DAN', 'GIT', 'CAD'] : ['DANNO', 'GITTATA', 'CADENZA']).forEach((lab, i) => {
      A.text(ctx, lab, x, y + i * rh, '#8aa0c0', short ? 5 : 6, 'left', false);
      for (let k = 0; k < 5; k++) { ctx.fillStyle = k < vals[i] ? CYAN : 'rgba(255,255,255,0.12)'; ctx.fillRect(x + lw + k * ((w - lw) / 5), y + i * rh, (w - lw) / 5 - 1, 6); }
    });
  }
  function pointer(x, y, label) {
    const b = Math.sin(s.t * 6) * 5;
    ctx.save(); ctx.fillStyle = GOLD; ctx.shadowColor = GOLD; ctx.shadowBlur = q > 1 ? 10 : 0;
    ctx.beginPath(); ctx.moveTo(x, y + b); ctx.lineTo(x - 9, y - 14 + b); ctx.lineTo(x + 9, y - 14 + b); ctx.fill(); ctx.restore();
    if (label) A.text(ctx, label, clamp(x, 100, W - 100), y - 30 + b, GOLD, 8, 'center');
  }
  function drawShop() {
    for (const [k, v] of pressed) { if (v <= 1 / 60) pressed.delete(k); else pressed.set(k, v - 1 / 60); }
    const btns = shopButtons();
    const focusId = btns.some((b) => b.id === s.shop.focusId && !b.hidden) ? s.shop.focusId : 'go';
    const P = PANEL;
    A.holoPanel(ctx, P.x, P.y, P.w, P.h, CYAN, 'rgba(2,6,18,0.9)', 14);
    A.text(ctx, 'ARMERIA', 24, 54, CYAN, 16);
    A.text(ctx, `ONDATA ${s.wave} SUPERATA`, 24, 76, '#9ab8d8', 7, 'left', false);
    A.blit(ctx, A.coinSprite(), W - 30, 66, { sc: 1.3 });
    A.text(ctx, fmt(s.gold), W - 44, 57, GOLD, 15, 'right');
    A.text(ctx, 'CREDITI', W - 44, 76, '#bfa060', 6, 'right', false);
    const sl = s.shop.slot;
    if (sl < 0) {
      A.text(ctx, "1  ARMA DELL'EROE", 22, 108, '#9ab8d8', 8, 'left', false);
      A.text(ctx, '2  MURA E SCORTE', 22, 198, '#9ab8d8', 8, 'left', false);
      A.text(ctx, '3  POSTAZIONI SULLE MURA', 22, 318, '#9ab8d8', 8, 'left', false);
    }
    for (const b of btns) {
      if (b.hidden) continue;
      const f = b.id === focusId;
      if (b.id === 'weapon') {
        const cur = WEAPONS[s.hero.level - 1]; const nx = WEAPONS[s.hero.level];
        drawBtn(b, f, nx?.color || '#555', { dis: !nx, cost: nx?.cost });
        A.blit(ctx, A.heroSprite(Math.min(MAX_LV, s.hero.level + (nx ? 1 : 0)), 0), b.x + 26, b.y + 30, { sc: 0.62 });
        if (nx) {
          A.fitText(ctx, `POTENZIA: ${nx.name}`, b.x + 52, b.y + 10, '#ffffff', 10, b.w - 120);
          A.text(ctx, `DANNO/S ${dpsOf(s.hero.level)} > ${dpsOf(s.hero.level + 1)}`, b.x + 52, b.y + 30, '#7dff3a', 8, 'left', false);
        } else A.text(ctx, `${cur.name}: AL MASSIMO`, b.x + 52, b.y + 20, '#888', 9);
      } else if (['repair', 'reinforce', 'special', 'life'].includes(b.id)) {
        const col = b.id === 'life' ? '#ff2b6a' : b.id === 'special' ? '#ff6a1f' : CYAN;
        drawBtn(b, f, col, { dis: b.dis, cost: b.cost });
        const ix = b.x + b.w / 2; const iy = b.y + 22;
        if (b.id === 'life') heart(ix, iy, 13, b.dis ? '#555' : '#ff2b6a');
        else if (b.id === 'special') { ctx.save(); ctx.fillStyle = b.dis ? '#555' : '#ff6a1f'; ctx.shadowColor = '#ff6a1f'; ctx.shadowBlur = q > 1 ? 10 : 0; ctx.beginPath(); ctx.arc(ix, iy, 8, 0, TAU); ctx.fill(); ctx.restore(); }
        else { ctx.save(); ctx.strokeStyle = b.dis ? '#555' : CYAN; ctx.shadowColor = CYAN; ctx.shadowBlur = q > 1 ? 8 : 0; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(ix - 10, iy + 6); ctx.lineTo(ix - 10, iy - 4); ctx.quadraticCurveTo(ix, iy - 12, ix + 10, iy - 4); ctx.lineTo(ix + 10, iy + 6); ctx.stroke(); if (b.id === 'reinforce') { ctx.beginPath(); ctx.moveTo(ix - 4, iy); ctx.lineTo(ix + 4, iy); ctx.moveTo(ix, iy - 4); ctx.lineTo(ix, iy + 4); ctx.stroke(); } ctx.restore(); }
        A.fitText(ctx, b.label, ix, b.y + 38, b.dis ? '#777' : '#ffffff', 8, b.w - 8, 'center');
        A.fitText(ctx, b.sub, ix, b.y + 50, '#9ab8d8', 6, b.w - 8, 'center');
      } else if (b.slot !== undefined) {
        const tw = s.towers[b.slot]; const col = tw ? A.TURRET_INFO[tw.kind].color : GOLD;
        drawBtn(b, f, col);
        A.blit(ctx, A.towerBase(Boolean(tw)), b.x + b.w / 2, b.y + 44, { sc: 0.8 });
        if (tw) A.blit(ctx, A.turretHead(tw.kind, tw.level), b.x + b.w / 2, b.y + 40, { sc: 0.8 });
        A.fitText(ctx, tw ? A.TURRET_INFO[tw.kind].name : 'VUOTA', b.x + b.w / 2, b.y + 74, tw ? col : '#bfa060', 7, b.w - 6, 'center');
        A.text(ctx, tw ? `LV ${tw.level}/3` : 'COSTRUISCI', b.x + b.w / 2, b.y + 86, tw ? '#fff' : GOLD, 6, 'center', false);
      } else if (b.id === 'back') {
        drawBtn(b, f, '#9ab8d8');
        A.text(ctx, '< INDIETRO', b.x + b.w / 2, b.y + 16, '#ffffff', 9, 'center');
      } else if (b.kind) {
        const T = TURRETS[b.kind]; const info = A.TURRET_INFO[b.kind]; const locked = wave() < T.unlock;
        drawBtn(b, f, info.color, { dis: locked, cost: locked ? undefined : T.cost });
        A.blit(ctx, A.towerBase(true), b.x + 24, b.y + 34, { sc: 0.55, alpha: locked ? 0.3 : 1 });
        A.blit(ctx, A.turretHead(b.kind, 1), b.x + 24, b.y + 30, { sc: 0.6, alpha: locked ? 0.3 : 1 });
        A.fitText(ctx, info.name, b.x + 48, b.y + 10, locked ? '#777' : info.color, 9, b.w - 54);
        if (locked) {
          A.text(ctx, 'BLOCCATA', b.x + 48, b.y + 28, '#888', 7, 'left', false);
          A.text(ctx, `DOPO L'ONDATA ${T.unlock}`, b.x + 8, b.y + 64, '#aaa', 7, 'left', false);
        } else {
          // descrizione su massimo tre righe sotto l'icona
          const words = T.desc.split(' '); let line = ''; let ly = b.y + 56; let nl = 0;
          ctx.font = `700 6px ${A.FONT}`;
          for (const wd of words) { const t2 = line ? `${line} ${wd}` : wd; if (ctx.measureText(t2).width > b.w - 16 && nl < 2) { A.text(ctx, line, b.x + 8, ly, '#bcd0e8', 6, 'left', false); ly += 9; nl++; line = wd; } else line = t2; }
          if (line) A.fitText(ctx, line, b.x + 8, ly, '#bcd0e8', 6, b.w - 16, 'left');
          statBars(b.x + 48, b.y + 22, T.bars, b.w - 54, true);
        }
      } else if (b.id === 'upTower') {
        const tw = s.towers[sl];
        drawBtn(b, f, A.TURRET_INFO[tw.kind].color, { cost: b.cost });
        A.text(ctx, `POTENZIA A LV${tw.level + 1}`, b.x + 14, b.y + 12, '#ffffff', 10);
        A.fitText(ctx, towerStats(tw.kind, tw.level + 1), b.x + 14, b.y + 32, '#7dff3a', 7, b.w - 90);
      } else if (b.id === 'sell') {
        drawBtn(b, f, RED);
        A.text(ctx, 'VENDI', b.x + b.w / 2, b.y + 12, '#ffffff', 10, 'center');
        A.text(ctx, `+${fmt(b.cost)}`, b.x + b.w / 2, b.y + 32, GOLD, 9, 'center');
      } else if (b.id === 'go') {
        const boss = (s.wave + 1) % 5 === 0;
        drawBtn(b, f, boss ? RED : '#7dff3a');
        A.text(ctx, `INIZIA ONDATA ${s.wave + 1}  >`, b.x + b.w / 2, b.y + 14, boss ? '#ff8aa0' : '#b8ffa0', 13, 'center');
        if (boss) A.text(ctx, 'ATTENZIONE: ARRIVA UN BOSS', b.x + b.w / 2, b.y + 34, RED, 7, 'center', false);
      }
    }
    if (sl < 0) {
      if (wave() < 2) {
        A.holoPanel(ctx, 22, 340, W - 44, 100, '#555', 'rgba(10,12,20,0.9)', 8);
        A.text(ctx, 'IL CANTIERE SI APRE', W / 2, 370, '#9ab8d8', 10, 'center');
        A.text(ctx, "DOPO L'ONDATA 2", W / 2, 392, '#9ab8d8', 10, 'center');
      } else A.text(ctx, 'TOCCA UNA POSTAZIONE PER COSTRUIRE, POTENZIARE O VENDERE', W / 2, 450, '#8aa0c0', 6, 'center', false);
      // suggerimenti per chi gioca la prima volta
      if (wave() === 1 && WEAPONS[s.hero.level] && s.gold >= WEAPONS[s.hero.level].cost) pointer(W / 2, 126, 'POTENZIA LA TUA ARMA');
      else if (wave() >= 2 && s.towers.every((t) => !t) && s.gold >= TURRETS.minigun.cost) pointer(22 + 38, 338, 'COSTRUISCI UNA TORRE');
    } else {
      const tw = s.towers[sl];
      A.text(ctx, `POSTAZIONE ${sl + 1}`, W - 24, 106, GOLD, 10, 'right');
      A.text(ctx, tw ? 'GESTISCI LA TORRE' : 'SCEGLI COSA COSTRUIRE', W - 24, 122, '#9ab8d8', 7, 'right', false);
      if (tw) {
        const T = TURRETS[tw.kind]; const info = A.TURRET_INFO[tw.kind];
        A.holoPanel(ctx, 22, 150, W - 44, 280, info.color, 'rgba(6,14,30,0.9)', 10);
        A.blit(ctx, A.towerBase(true), 100, 260, { sc: 1.8 });
        A.blit(ctx, A.turretHead(tw.kind, tw.level), 100, 252, { sc: 1.8, rot: Math.sin(s.t) * 0.4 });
        A.text(ctx, info.name, 190, 172, info.color, 13);
        A.text(ctx, `LIVELLO ${tw.level}/3`, 190, 194, '#ffffff', 9);
        for (let k = 0; k < 3; k++) { ctx.fillStyle = k < tw.level ? info.color : 'rgba(255,255,255,0.12)'; ctx.fillRect(190 + k * 22, 210, 18, 6); }
        const words = T.desc; A.fitText(ctx, words, 190, 228, '#bcd0e8', 7, W - 220);
        statBars(190, 250, T.bars, 200);
        A.text(ctx, 'ORA', 190, 300, '#8aa0c0', 7, 'left', false);
        A.fitText(ctx, towerStats(tw.kind, tw.level), 190, 312, '#ffffff', 8, W - 220);
        if (tw.level < 3) { A.text(ctx, `LIVELLO ${tw.level + 1}`, 190, 334, '#8aa0c0', 7, 'left', false); A.fitText(ctx, towerStats(tw.kind, tw.level + 1), 190, 346, '#7dff3a', 8, W - 220); }
        else A.text(ctx, 'AL MASSIMO', 190, 340, GOLD, 9);
      }
    }
    if (s.shop.msgT > 0) {
      ctx.globalAlpha = Math.min(1, s.shop.msgT * 2);
      A.holoPanel(ctx, 30, 500, W - 60, 28, GOLD, 'rgba(20,14,2,0.95)', 6);
      A.fitText(ctx, s.shop.msg, W / 2, 509, GOLD, 9, W - 80, 'center');
      ctx.globalAlpha = 1;
    }
  }
  function towerStats(kind, lv) {
    const T = TURRETS[kind]; const L = lv - 1;
    if (kind === 'minigun') return `${T.rate[L]} COLPI/S DA ${T.dmg[L]}`;
    if (kind === 'shotgun') return `${T.pellets[L]} COLPI DA ${T.dmg[L]} OGNI ${T.cd[L]} S`;
    if (kind === 'fiamme') return `${T.dps[L]} DANNI/S + FUOCO ${T.burn[L]}/S`;
    if (kind === 'missili') return `${T.count[L]} MISSILI DA ${T.dmg[L]} OGNI ${T.cd[L]} S`;
    if (kind === 'laser') return `DA ${T.dps[L]} A ${T.dps[L] * 3} DANNI/S`;
    if (kind === 'criogeno') return `${T.dmg[L]} DANNI, GELO ${T.freeze[L]} S, +30% DANNI`;
    if (kind === 'rotaia') return `${T.dmg[L]} A OGNI MOSTRO DELLA FILA OGNI ${T.cd[L]} S`;
    if (kind === 'orbitale') return `${T.dmg[L]} DANNI AD AREA OGNI ${T.cd[L]} S`;
    return `${T.chains[L]} BERSAGLI DA ${T.dmg[L]}, PARALIZZA`;
  }

  // controllo della fluidita': se durante l'ondata la media scende sotto ~45 fps si abbassa la risoluzione
  // (fino a 1x) e poi gli effetti; misura solo i frame veri (niente pause o schede in background)
  const perf = { last: 0, sum: 0, n: 0 };
  function frame() {
    if (ctx.isContextLost?.()) return; // si aspetta il ripristino (evento contextrestored)
    if (needRecover) doRecover();
    const now = performance.now(); const gap = now - perf.last; perf.last = now;
    if (s.phase === 'wave' && gap > 0 && gap < 250) {
      perf.sum += gap; perf.n++;
      if (perf.n >= 90) {
        const avg = perf.sum / perf.n; perf.sum = 0; perf.n = 0;
        if (avg > 22) {
          if (DPR > 1.01) setQuality(Math.max(1, DPR * 0.8), q);
          else if (q > 0) setQuality(1, q - 1);
        }
      }
    }
    render();
  }
  // un errore imprevisto in un solo fotogramma non deve fermare per sempre il ciclo del gioco
  let errLogged = 0;
  const safe = (fn) => (dt) => { try { fn(dt); } catch (e) { if (errLogged++ < 5) console.error('Ultimo Bastione:', e); } };
  const loop = createLoop(safe(update), safe(frame));
  hooks.onLives?.(s.lives);
  hooks.onScore?.(0);
  render();
  return {
    start() { loop.start(); },
    stop() { loop.stop(); },
    quality: () => ({ dpr: DPR, q }),
    destroy() { window.removeEventListener('pad-slider', onSlider); document.removeEventListener('visibilitychange', onVisible); A.onSpritesLost(null); loop.stop(); input.destroy(); pointers.destroy(); canvas.removeEventListener('pointermove', onMouse); snd.stopAll(); },
    // solo per le prove automatiche (screenshot e simulazioni): non cambia nulla nel gioco
    _test: { s, draw: () => render(), frame: () => frame(), step(dt) { update(dt); }, shop: shopActions, special: useSpecial, startWave, openShop, tap: tapShop, TURRETS, WEAPONS },
  };
}
