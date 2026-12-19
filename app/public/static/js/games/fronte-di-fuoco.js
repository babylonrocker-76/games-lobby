// FRONTE DI FUOCO - flipper di guerra su due piani + battaglia aerea, ambientazione originale.
// La Brigata Falco difende la valle di Kastra dalla Legione di Ferro.
// PIANO 1 - LA VALLE (tavolo inferiore): trincea (orbita e orbita inversa) con radar (spinner),
//   plotone nemico (4 bersagli), 3 bunker (bumper), carro armato nemico che pattuglia (bersaglio mobile
//   da colpire 3+ volte), sacchi di sabbia (slingshot), batterie in alto (moltiplicatore), quartier
//   generale nemico (buca), galleria/pista (al centro) e la STRADA DEL PASSO (rampa) che porta in alto.
// PIANO 2 - LA FORTEZZA (tavolo superiore, con le sue palette): portone ferrato da sfondare, bandiera da
//   conquistare, 3 cannoni (bumper), 6 sentinelle, polveriera (buca). Quando la pallina scende tra le
//   palette torna nella valle dal tubo: lassu' non si perde la pallina.
// PIANO 3 - IL CIELO: col DECOLLO acceso la pista apre la BATTAGLIA AEREA (fronte-cielo.js): si pilota
//   il caccia e si spara a stormi, bombardieri, contraeree e al COLOSSO.
// Sei operazioni (TRINCEA, PLOTONE, CARRO, PASSO, FORTEZZA, CIELO), ognuna vale una medaglia: con 5
// medaglie il QG scatena il BOMBARDAMENTO (multiball a 4 palline, jackpot su ogni tiro); tutte e sei
// aprono l'OFFENSIVA FINALE (super jackpot nel QG) e si sale di grado. Il carro distrutto accende i
// RINFORZI: CONTRATTACCO, multiball a 3 con jackpot sulla rampa e sul carro.
import { createLoop, Input, glow, noGlow, bindPointers, buzz } from './engine.js';
import { createWarAudio } from './fronte-audio.js?v=2';
import { createSkyBattle, drawSkyScene } from './fronte-cielo.js?v=2';
import { POSTER_H, seeded, cachedLayer, fitFont, drawLogo, drawPlate, drawCabinet, cabinetLayout, scanlines, vignette, throttled } from './pinball-poster.js?v=1';

export const SIZE = Object.freeze({ w: 450, h: 800 });
// pulsantiera touch sotto lo schermo (play.js): una barra a tutta larghezza, meta' sinistra = paletta sinistra,
// meta' destra = paletta destra (un pollice per parte); quando la pallina aspetta, la barra diventa il LANCIO
export const TOUCH_PAD = Object.freeze([
  { flipbar: true,
    l: { code: 'ArrowLeft', label: 'SINISTRA', color: '#ffb238' },
    r: { code: 'ArrowRight', label: 'DESTRA', color: '#ffb238' },
    c: { code: 'Space', label: 'LANCIO', color: '#ff3340' } },
]);

const SW = SIZE.w;
const SH = SIZE.h;
const TAU = Math.PI * 2;
const R = 9;
const GRAVITY = 1100;
const MAX_V = 1700;
const SUBSTEPS = 12;
const LANE_X = 398;
const LANE_OUT = 432;
const BALL_HOME = { x: (LANE_X + LANE_OUT) / 2, y: 748 };
const AMBER = '#ffb238';
const FIRE = '#ff6a1f';
const RED = '#ff3340';
const OLIVE = '#9bbf3a';
const GOLD = '#ffd23a';
const KHAKI = '#d8c38a';
const STEEL = '#8fb8d0';
const CYAN = '#3de8ff';
const MAGENTA = '#ff3df0';
const LIME = '#a6ff3d';
const VIOLET = '#b06bff';
const BLUE = '#3d8bff';
const RAINBOW = [RED, FIRE, GOLD, LIME, CYAN, BLUE, VIOLET, MAGENTA];
const RANKS = ['RECLUTA', 'CAPORALE', 'SERGENTE', 'TENENTE', 'CAPITANO', 'MAGGIORE', 'COLONNELLO', 'GENERALE'];

// ------------------------------ geometria ------------------------------------
const seg = (list, x1, y1, x2, y2, kind = 'wall') => list.push({ x1, y1, x2, y2, kind });
function arcWalls(list, cx, cy, r, x0) {
  let px = x0; let py = cy;
  for (let a = 190; a <= 360; a += 10) {
    const x = cx + Math.cos((a * Math.PI) / 180) * r; const y = cy + Math.sin((a * Math.PI) / 180) * r;
    seg(list, px, py, x, y); px = x; py = y;
  }
}
const FLIP_LEN = 72;
const FLIP_R = 8;
const FLIPPERS = [
  { px: 130, py: 700, rest: 0.5, up: -0.45 },
  { px: 300, py: 700, rest: Math.PI - 0.5, up: Math.PI + 0.45 },
];

// PIANO 1: la valle
const LOW_ARC = { cx: (20 + LANE_OUT) / 2, cy: 210, r: (LANE_OUT - 20) / 2 };
const LOW = { segs: [] };
(() => {
  const L = LOW.segs;
  arcWalls(L, LOW_ARC.cx, LOW_ARC.cy, LOW_ARC.r, 20);
  seg(L, 20, LOW_ARC.cy, 20, 600);
  // gli scivoli arrivano tangenti al perno delle palette: niente tasche dove la pallina si ferma
  seg(L, 20, 600, 135.4, 694.1);
  seg(L, LANE_X, 612, 294.7, 694);
  seg(L, LANE_X, 262, LANE_X, 790);
  seg(L, LANE_OUT, LOW_ARC.cy, LANE_OUT, 790);
  seg(L, LANE_X, BALL_HOME.y + R, LANE_OUT, BALL_HOME.y + R);
  seg(L, LANE_X, 262, LANE_OUT, 226, 'gate');
  // corridoio della trincea a sinistra (il plotone e' schierato sulla faccia destra del muro)
  seg(L, 58, 250, 58, 470);
  seg(L, 58, 250, 82, 214);
  // sacchi di sabbia
  seg(L, 72, 512, 72, 586); seg(L, 72, 586, 114, 616); seg(L, 114, 616, 72, 512, 'sling');
  seg(L, 358, 512, 358, 586); seg(L, 358, 586, 316, 616); seg(L, 316, 616, 358, 512, 'sling');
  // batterie in alto
  for (const x of [112, 187, 262, 337]) seg(L, x, 92, x, 128);
  // corridoio della trincea a destra (il suo muro e' anche il lato destro dell'imbocco della rampa)
  seg(L, 362, 290, 362, 395);
  // imbocco della strada del passo
  seg(L, 278, 382, 278, 412); seg(L, 350, 382, 350, 412);
  // imbocco della galleria / pista
  seg(L, 202, 382, 202, 412); seg(L, 240, 382, 240, 412);
  // imbocco del circuito del PONTE (a sinistra)
  seg(L, 94, 382, 94, 412); seg(L, 154, 382, 154, 412);
})();
const PLATOON = [0, 1, 2, 3].map((i) => ({ x: 61, y1: 292 + i * 32, y2: 314 + i * 32 }));
const BUNKERS = [{ x: 158, y: 262, r: 25 }, { x: 290, y: 262, r: 25 }, { x: 222, y: 340, r: 25 }];
const ROLLOVERS = [{ x: 150, y: 110 }, { x: 225, y: 110 }, { x: 300, y: 110 }];
const QG = { x: 352, y: 186, r: 15 };
const RAMP_MOUTH = { x1: 282, x2: 346, y2: 404 };
const TUNNEL_MOUTH = { x1: 205, x2: 237 };
const TUNNEL_OUT = { x: 226, y: 214 };
const TUNNEL_TIME = 0.8;
const SPINNER = { x: 380, y: 330 };
const TANK_Y = 172;
const TANK_X0 = 140;
const TANK_X1 = 282;
// rampa di ritorno (multiball): sopra la valle, giu' fino alla paletta sinistra
const RAMP_BACK = [[314, 392], [338, 250], [318, 150], [226, 92], [132, 150], [100, 260], [92, 420], [96, 560], [106, 650]];
const RAMP_BACK_TIME = 1.0;
// giro completo attorno a un centro (il "giro della morte" dei circuiti sopraelevati)
function loopPts(cx, cy, r, a0, turns, dir = 1) {
  const n = Math.round(20 * turns);
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + dir * (i / n) * turns * TAU;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  });
}
// circuito del PONTE: su a sinistra, giro della morte sopra le batterie, giu' a destra fino alla paletta destra
const PONTE_MOUTH = { x1: 98, x2: 150, y2: 404 };
const PONTE_PATH = [[124, 392], [116, 300], [104, 210], [134, 128], [194, 82], ...loopPts(226, 64, 32, Math.PI * 0.85, 1.15, 1), [300, 70], [360, 108], [392, 180], [388, 300], [388, 450], [372, 540], [338, 628]];
const PONTE_TIME = 2.1;
const PONTE_OUT = { vx: -110, vy: 220 };

// PIANO 2: la fortezza (coordinate del suo schermo; nel "mondo" sta SH pixel piu' in alto)
const UP_ARC = { cx: 215, cy: 210, r: 195 };
const UP = { segs: [] };
const DOOR = { x1: 165, x2: 265, y: 128 };
(() => {
  const L = UP.segs;
  arcWalls(L, UP_ARC.cx, UP_ARC.cy, UP_ARC.r, 20);
  seg(L, 20, UP_ARC.cy, 20, 600);
  seg(L, 410, UP_ARC.cy, 410, 600);
  seg(L, 20, 600, 135.4, 694.1);
  seg(L, 410, 600, 294.6, 694.1);
  seg(L, 72, 512, 72, 586); seg(L, 72, 586, 114, 616); seg(L, 114, 616, 72, 512, 'sling');
  seg(L, 358, 512, 358, 586); seg(L, 358, 586, 316, 616); seg(L, 316, 616, 358, 512, 'sling');
  // nicchia del portone (la bandiera e' dietro)
  seg(L, DOOR.x1, DOOR.y, DOOR.x1, 22);
  seg(L, DOOR.x2, DOOR.y, DOOR.x2, 22);
  // bastioni sotto le torri
  seg(L, 20, 440, 44, 470); seg(L, 410, 440, 386, 470);
  // imbocchi del CAMMINO DI RONDA (sinistra) e della TORRE (destra)
  seg(L, 66, 382, 66, 412); seg(L, 124, 382, 124, 412);
  seg(L, 296, 382, 296, 412); seg(L, 354, 382, 354, 412);
})();
const CANNONS = [{ x: 122, y: 262, r: 24 }, { x: 308, y: 262, r: 24 }, { x: 215, y: 350, r: 24 }];
const SENTRIES = [
  ...[0, 1, 2].map((i) => ({ x: 23, y1: 300 + i * 34, y2: 324 + i * 34, side: 1 })),
  ...[0, 1, 2].map((i) => ({ x: 407, y1: 300 + i * 34, y2: 324 + i * 34, side: -1 })),
];
const FLAG = { x: 215, y: 68, r: 15 };
const POWDER = { x: 352, y: 152, r: 15 };
const UP_ENTRY = { x: 300, y: 108, vx: -230, vy: 60 };
const FORT_TIME = 55; // secondi di assedio: poi arrivano i rinforzi nemici e si ripiega nella valle
// casse di munizioni: tre bersagli che cadono, al centro sotto il cannone basso
const AMMO = [0, 1, 2].map((i) => ({ x1: 170 + i * 32, x2: 196 + i * 32, y: 446 }));
// rampe della fortezza (coordinate del suo schermo)
const RONDA_MOUTH = { x1: 70, x2: 120, y2: 404 };
const RONDA_PATH = [[95, 392], [84, 300], [58, 190], [86, 92], [150, 38], [215, 18], [282, 36], [340, 70], ...loopPts(378, 108, 22, Math.PI, 1, 1), [398, 210], [398, 420], [380, 540], [338, 628]];
const RONDA_TIME = 2.0;
const TORRE_MOUTH = { x1: 300, x2: 350, y2: 404 };
const TORRE_PATH = [[325, 392], [338, 300], [352, 236], ...loopPts(352, 196, 30, Math.PI / 2, 1.5, -1), [300, 120], [215, 160], [120, 120], [60, 190], [46, 260], [48, 430], [70, 540], [98, 628]];
const TORRE_TIME = 2.2;
const SPIN2 = { x: 325, y: 372 };
const LOOT_SHOTS = ['ronda', 'torre', 'door', 'powder', 'ammo'];
// MAELSTROM: il vortice di fuoco al centro della valle
const VORTEX = { x: 222, y: 286, r: 150, core: 22 };

// percorsi nel "mondo": la valle va da y 0 a 800, la fortezza da -800 a 0
// la strada sale sopra la corsia di lancio, entra nella fortezza dal bordo destro (fuori dal muro) e scavalca le mura in alto
const RAMP_UP = [[314, 392], [336, 260], [342, 176], ...loopPts(376, 134, 26, Math.PI * 0.75, 1, 1), [372, 50], [428, -40], [432, -480], [424, -620], [372, -690], [UP_ENTRY.x, UP_ENTRY.y - SH]];
const RAMP_UP_TIME = 1.9;
const RAMP_UP_LOW = RAMP_UP.filter(([, y]) => y >= -40); // tratto che si vede nella valle
const PIPE = [[215, -10], [140, 20], [39, 110], [39, 480]];
const PIPE_TIME = 0.9;

const OPS = [
  { key: 'trench', name: 'TRINCEA', need: 3 },
  { key: 'platoon', name: 'PLOTONE', need: 1 },
  { key: 'tank', name: 'CARRO', need: 1 },
  { key: 'pass', name: 'PASSO', need: 2 },
  { key: 'fort', name: 'FORTEZZA', need: 1 },
  { key: 'sky', name: 'CIELO', need: 1 },
];
const freshProg = () => ({ trench: 0, platoon: 0, tank: 0, pass: 0, fort: 0, sky: 0 });

// trincea: su per il corridoio destro, sotto l'arco, giu' per il corridoio sinistro (al contrario per l'inversa)
const ORBIT_PATH = (() => {
  const pts = [[380, 380], [382, 240]];
  for (let a = 345; a >= 195; a -= 10) {
    const rr = LOW_ARC.r - 16;
    pts.push([LOW_ARC.cx + Math.cos((a * Math.PI) / 180) * rr, LOW_ARC.cy + Math.sin((a * Math.PI) / 180) * rr]);
  }
  pts.push([39, 260], [39, 470]);
  return pts;
})();
const ORBIT_TIME = 1.1;
function pathTool(path) {
  const len = [0];
  for (let i = 1; i < path.length; i++) len.push(len[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  return (f) => {
    const d = f * len[len.length - 1];
    let i = 1;
    while (i < len.length - 1 && len[i] < d) i++;
    const t = (d - len[i - 1]) / (len[i] - len[i - 1] || 1);
    return [path[i - 1][0] + (path[i][0] - path[i - 1][0]) * t, path[i - 1][1] + (path[i][1] - path[i - 1][1]) * t];
  };
}
const rampBackPoint = pathTool(RAMP_BACK);
const rampUpPoint = pathTool(RAMP_UP);
const pipePoint = pathTool(PIPE);
const pontePoint = pathTool(PONTE_PATH);
const rondaPoint = pathTool(RONDA_PATH);
const torrePoint = pathTool(TORRE_PATH);
const orbitPoint = pathTool(ORBIT_PATH);

function closest(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1; const dy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)));
  return [x1 + dx * t, y1 + dy * t];
}

// ------------------------------ disegno: fondali ------------------------------
function rnd(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

function drawWalls(g, segs, main, sling) {
  g.save(); g.lineCap = 'round';
  for (const s of segs) {
    if (s.kind === 'gate') continue;
    g.shadowColor = s.kind === 'sling' ? RED : main; g.shadowBlur = 12;
    g.strokeStyle = s.kind === 'sling' ? RED : main;
    g.lineWidth = s.kind === 'sling' ? 6 : 5;
    g.beginPath(); g.moveTo(s.x1, s.y1); g.lineTo(s.x2, s.y2); g.stroke();
  }
  g.shadowBlur = 0;
  for (const s of segs) {
    if (s.kind === 'gate') continue;
    g.strokeStyle = s.kind === 'sling' ? '#ffd0c8' : sling; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(s.x1, s.y1); g.lineTo(s.x2, s.y2); g.stroke();
  }
  g.restore();
}

function sandbags(g, x1, y1, x2, y2) {
  const n = Math.max(2, Math.round(Math.hypot(x2 - x1, y2 - y1) / 14));
  for (let i = 0; i < n; i++) {
    const x = x1 + ((x2 - x1) * (i + 0.5)) / n; const y = y1 + ((y2 - y1) * (i + 0.5)) / n;
    g.fillStyle = i % 2 ? '#6e5c38' : '#7d6a42';
    g.beginPath(); g.ellipse(x, y, 8, 5, Math.atan2(y2 - y1, x2 - x1), 0, TAU); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1; g.stroke();
  }
}

function offsetPath(g, path, off) {
  g.beginPath();
  path.forEach(([x, y], i) => {
    const [nx, ny] = path[Math.min(i + 1, path.length - 1)]; const [qx, qy] = path[Math.max(i - 1, 0)];
    const dx = nx - qx; const dy = ny - qy; const l = Math.hypot(dx, dy) || 1;
    const ox = (-dy / l) * off; const oy = (dx / l) * off;
    if (i) g.lineTo(x + ox, y + oy); else g.moveTo(x + ox, y + oy);
  });
}

// rampa sopraelevata: fascia traslucida, traversine e due fili al neon del suo colore
function drawRail(g, path, color, rgb, w = 15) {
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = `rgba(${rgb},0.13)`; g.lineWidth = w * 2;
  g.beginPath(); path.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
  // traversine
  g.strokeStyle = `rgba(${rgb},0.35)`; g.lineWidth = 1.5;
  for (let i = 1; i < path.length; i++) {
    const [x0, y0] = path[i - 1]; const [x1, y1] = path[i];
    const l = Math.hypot(x1 - x0, y1 - y0); const nx = -(y1 - y0) / (l || 1); const ny = (x1 - x0) / (l || 1);
    for (let d = 0; d < l; d += 12) {
      const x = x0 + ((x1 - x0) * d) / l; const y = y0 + ((y1 - y0) * d) / l;
      g.beginPath(); g.moveTo(x - nx * w, y - ny * w); g.lineTo(x + nx * w, y + ny * w); g.stroke();
    }
  }
  g.shadowColor = color; g.shadowBlur = 10; g.strokeStyle = color; g.lineWidth = 2;
  for (const off of [-w, w]) { offsetPath(g, path, off); g.stroke(); }
  g.shadowBlur = 0; g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 0.8;
  for (const off of [-w, w]) { offsetPath(g, path, off); g.stroke(); }
  g.restore();
}
// le rampe stanno sopra a bunker, carro e cannoni: si disegnano dopo, su un livello a parte
let railCache = {};
function railsImage(which) {
  if (railCache[which]) return railCache[which];
  const c = document.createElement('canvas');
  c.width = SW; c.height = SH;
  const g = c.getContext('2d');
  if (which === 'low') {
    drawRail(g, PONTE_PATH, CYAN, '61,232,255', 13);
    drawRail(g, RAMP_UP_LOW, LIME, '166,255,61');
  } else {
    drawRail(g, RAMP_UP.slice(RAMP_UP_LOW.length - 1).map(([x, y]) => [x, y + SH]), LIME, '166,255,61');
    drawRail(g, RONDA_PATH, MAGENTA, '255,61,240', 13);
    drawRail(g, TORRE_PATH, VIOLET, '176,107,255', 13);
  }
  railCache[which] = c;
  return c;
}

let valleyCache = null;
function valleyImage() {
  if (valleyCache) return valleyCache;
  const c = document.createElement('canvas');
  c.width = SW; c.height = SH;
  const g = c.getContext('2d');
  const r = rnd(5);
  // terreno di notte: fango, erba bruciata, il bagliore degli incendi all'orizzonte
  const sky = g.createLinearGradient(0, 0, 0, SH);
  sky.addColorStop(0, '#1a0d08'); sky.addColorStop(0.35, '#16140c'); sky.addColorStop(1, '#0c0d08');
  g.fillStyle = sky; g.fillRect(0, 0, SW, SH);
  const glowAt = (x, y, rr, rgb, a) => {
    const n = g.createRadialGradient(x, y, 4, x, y, rr);
    n.addColorStop(0, `rgba(${rgb},${a})`); n.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = n; g.fillRect(0, 0, SW, SH);
  };
  glowAt(226, 40, 260, '255,90,20', 0.24);
  glowAt(80, 520, 220, '61,232,255', 0.1);
  glowAt(360, 640, 200, '255,61,240', 0.1);
  glowAt(222, 286, 170, '176,107,255', 0.12);
  glowAt(120, 260, 140, '166,255,61', 0.06);
  // griglia tattica al neon
  g.strokeStyle = 'rgba(61,232,255,0.05)'; g.lineWidth = 1;
  for (let x = 0; x < SW; x += 30) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, SH); g.stroke(); }
  for (let y = 0; y < SH; y += 30) { g.beginPath(); g.moveTo(0, y); g.lineTo(SW, y); g.stroke(); }
  // chiazze di terreno
  for (let i = 0; i < 90; i++) {
    g.fillStyle = `rgba(${60 + r() * 40},${55 + r() * 35},${25 + r() * 20},${0.12 + r() * 0.12})`;
    g.beginPath(); g.ellipse(r() * SW, r() * SH, 10 + r() * 40, 6 + r() * 20, r() * 3, 0, TAU); g.fill();
  }
  // crateri
  for (let i = 0; i < 22; i++) {
    const x = 30 + r() * 380; const y = 140 + r() * 620; const rr = 5 + r() * 12;
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.beginPath(); g.arc(x, y, rr, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(140,110,70,0.35)'; g.lineWidth = 2; g.beginPath(); g.arc(x - 1, y - 1, rr + 1, Math.PI, TAU * 0.95); g.stroke();
  }
  // mappa tattica al centro: fiume, linea del fronte e frecce d'attacco
  g.save(); g.globalAlpha = 0.5;
  g.strokeStyle = '#2a5a78'; g.lineWidth = 8; g.beginPath();
  g.moveTo(80, 470); g.bezierCurveTo(160, 520, 200, 470, 260, 520); g.bezierCurveTo(300, 555, 330, 540, 350, 560); g.stroke();
  g.setLineDash([6, 5]); g.strokeStyle = RED; g.lineWidth = 2;
  g.beginPath(); g.moveTo(90, 540); g.bezierCurveTo(170, 580, 250, 520, 340, 590); g.stroke(); g.setLineDash([]);
  g.fillStyle = OLIVE;
  for (const [x, y, a] of [[140, 600, -1.2], [225, 590, -1.5], [300, 612, -1.9]]) {
    g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(16, 0); g.lineTo(0, -8); g.lineTo(0, -3); g.lineTo(-14, -3); g.lineTo(-14, 3); g.lineTo(0, 3); g.lineTo(0, 8); g.closePath(); g.fill(); g.restore();
  }
  g.restore();
  g.save(); g.globalAlpha = 0.35; g.font = '6px "Press Start 2P", monospace'; g.textAlign = 'center'; g.fillStyle = KHAKI;
  g.fillText('VALLE DI KASTRA', 215, 628); g.restore();
  // filo spinato
  g.strokeStyle = 'rgba(160,160,150,0.45)'; g.lineWidth = 1;
  for (const [x0, y0, x1] of [[86, 470, 190], [250, 470, 340]]) {
    g.beginPath();
    for (let x = x0; x <= x1; x += 6) g.lineTo(x, y0 + Math.sin(x * 0.9) * 3);
    g.stroke();
    for (let x = x0; x <= x1; x += 14) { g.beginPath(); g.moveTo(x - 2, y0 - 3); g.lineTo(x + 2, y0 + 3); g.moveTo(x + 2, y0 - 3); g.lineTo(x - 2, y0 + 3); g.stroke(); }
  }
  // tubo di ritorno dalla fortezza (lungo il muro sinistro)
  g.save(); g.strokeStyle = 'rgba(143,184,208,0.18)'; g.lineWidth = 22; g.lineCap = 'round';
  g.beginPath(); PIPE.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, Math.max(0, y)))); g.stroke();
  g.strokeStyle = 'rgba(143,184,208,0.4)'; g.lineWidth = 1;
  for (const off of [-11, 11]) { offsetPath(g, PIPE, off); g.stroke(); }
  g.restore();
  // trincea (guida tratteggiata)
  g.save(); g.setLineDash([3, 7]); g.strokeStyle = 'rgba(255,178,56,0.35)'; g.lineWidth = 2;
  g.beginPath(); ORBIT_PATH.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
  g.restore();
  // binario del carro
  g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 22; g.beginPath(); g.moveTo(TANK_X0 - 30, TANK_Y); g.lineTo(TANK_X1 + 30, TANK_Y); g.stroke();
  g.strokeStyle = 'rgba(110,92,56,0.5)'; g.lineWidth = 1;
  for (let x = TANK_X0 - 30; x < TANK_X1 + 30; x += 7) { g.beginPath(); g.moveTo(x, TANK_Y - 10); g.lineTo(x, TANK_Y - 6); g.moveTo(x, TANK_Y + 6); g.lineTo(x, TANK_Y + 10); g.stroke(); }
  // muri: binari metallici al neon ambra, sacchi di sabbia sugli slingshot
  drawWalls(g, LOW.segs, AMBER, '#fff0d0');
  sandbags(g, 76, 520, 108, 606); sandbags(g, 354, 520, 322, 606);
  // scritte del tavolo
  g.globalAlpha = 0.65; g.textAlign = 'center'; g.textBaseline = 'top';
  g.font = '6px "Press Start 2P", monospace';
  g.fillStyle = AMBER; g.fillText('TRINCEA', 380, 416);
  g.fillStyle = LIME; g.fillText('PASSO', 314, 416);
  g.fillStyle = CYAN; g.fillText('PONTE', 124, 416);
  g.fillStyle = STEEL; g.fillText('PISTA', 221, 416);
  g.fillStyle = RED; g.fillText('QG', QG.x, QG.y + 22);
  g.fillStyle = STEEL; g.save(); g.translate(30, 540); g.rotate(-Math.PI / 2); g.fillText('TUBO', 0, 0); g.restore();
  g.globalAlpha = 1;
  valleyCache = c;
  return c;
}

let fortCache = null;
function fortressImage() {
  if (fortCache) return fortCache;
  const c = document.createElement('canvas');
  c.width = SW; c.height = SH;
  const g = c.getContext('2d');
  const r = rnd(9);
  const bg = g.createLinearGradient(0, 0, 0, SH);
  bg.addColorStop(0, '#120d14'); bg.addColorStop(0.5, '#151217'); bg.addColorStop(1, '#0d0c0e');
  g.fillStyle = bg; g.fillRect(0, 0, SW, SH);
  // cortile lastricato
  for (let y = 0; y < SH; y += 22) {
    for (let x = (y / 22) % 2 ? -18 : 0; x < SW; x += 36) {
      const v = 26 + r() * 14;
      g.fillStyle = `rgb(${v},${v - 3},${v + 2})`; g.fillRect(x + 1, y + 1, 34, 20);
    }
  }
  g.fillStyle = 'rgba(8,6,10,0.55)'; g.fillRect(0, 0, SW, SH);
  const glowAt = (x, y, rr, rgb, a) => {
    const n = g.createRadialGradient(x, y, 4, x, y, rr);
    n.addColorStop(0, `rgba(${rgb},${a})`); n.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = n; g.fillRect(0, 0, SW, SH);
  };
  glowAt(215, 80, 200, '255,60,40', 0.2);
  glowAt(215, 420, 260, '255,150,60', 0.08);
  glowAt(60, 300, 170, '255,61,240', 0.12);
  glowAt(380, 300, 170, '176,107,255', 0.14);
  glowAt(215, 640, 200, '61,232,255', 0.08);
  // vetrate colorate sulle mura
  for (const [x, y, col] of [[44, 160, '255,61,240'], [386, 160, '176,107,255'], [44, 560, '61,232,255'], [386, 560, '255,210,58']]) {
    g.fillStyle = `rgba(${col},0.22)`; g.beginPath(); g.moveTo(x - 8, y + 18); g.lineTo(x - 8, y - 6); g.arc(x, y - 6, 8, Math.PI, 0); g.lineTo(x + 8, y + 18); g.closePath(); g.fill();
    g.strokeStyle = `rgba(${col},0.5)`; g.lineWidth = 1; g.stroke();
  }
  // stemma della Legione di Ferro (originale): ingranaggio con occhio
  g.save(); g.translate(215, 470); g.globalAlpha = 0.3;
  g.strokeStyle = RED; g.lineWidth = 3;
  g.beginPath(); for (let k = 0; k < 24; k++) { const a = (k / 24) * TAU; const rr = k % 2 ? 46 : 54; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); g.stroke();
  g.beginPath(); g.ellipse(0, 0, 26, 14, 0, 0, TAU); g.stroke();
  g.fillStyle = RED; g.beginPath(); g.arc(0, 0, 7, 0, TAU); g.fill();
  g.restore();
  g.save(); g.globalAlpha = 0.35; g.font = '6px "Press Start 2P", monospace'; g.textAlign = 'center'; g.fillStyle = KHAKI;
  g.fillText('FORTEZZA DELLA LEGIONE', 215, 540); g.restore();
  // torri agli angoli (muri spessi in pietra)
  for (const x of [20, 410]) {
    g.fillStyle = '#2e2a30'; g.fillRect(x - 14, 430, 28, 60);
    g.fillStyle = '#3a353c'; for (let k = 0; k < 4; k++) g.fillRect(x - 14 + k * 8, 424, 5, 7);
  }
  // nicchia del portone: buio, con la bandiera nemica in fondo
  g.fillStyle = '#060406'; g.fillRect(DOOR.x1, 22, DOOR.x2 - DOOR.x1, DOOR.y - 22);
  g.save(); g.globalAlpha = 0.6; g.font = '6px "Press Start 2P", monospace'; g.textAlign = 'center';
  g.fillStyle = STEEL; g.fillText('TUBO PER LA VALLE', 215, 784);
  g.fillStyle = RED; g.fillText('POLVERIERA', POWDER.x, POWDER.y + 22);
  g.fillStyle = MAGENTA; g.fillText('RONDA', 95, 416);
  g.fillStyle = VIOLET; g.fillText('TORRE', 325, 416);
  g.fillStyle = GOLD; g.fillText('MUNIZIONI', 215, 462);
  g.restore();
  drawWalls(g, UP.segs, '#c9b48a', '#fff4dc');
  sandbags(g, 76, 520, 108, 606); sandbags(g, 354, 520, 322, 606);
  fortCache = c;
  return c;
}

// ------------------------------ disegno: pezzi --------------------------------
function label(ctx, text, x, y, color, size = 12, align = 'left') {
  ctx.font = `${size}px "Press Start 2P", monospace`;
  ctx.textAlign = align; ctx.textBaseline = 'top';
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}

function drawFlipper(ctx, f, angle, on) {
  const tx = f.px + Math.cos(angle) * FLIP_LEN; const ty = f.py + Math.sin(angle) * FLIP_LEN;
  ctx.save(); glow(ctx, AMBER, on ? 26 : 10);
  ctx.strokeStyle = AMBER; ctx.lineCap = 'round'; ctx.lineWidth = FLIP_R * 2 + 2;
  ctx.beginPath(); ctx.moveTo(f.px, f.py); ctx.lineTo(tx, ty); ctx.stroke();
  noGlow(ctx);
  const nx = -Math.sin(angle) * FLIP_R; const ny = Math.cos(angle) * FLIP_R;
  const metal = ctx.createLinearGradient(f.px - nx, f.py - ny, f.px + nx, f.py + ny);
  metal.addColorStop(0, '#f4f0d8'); metal.addColorStop(0.45, '#8f9a5a'); metal.addColorStop(1, '#2f3818');
  ctx.strokeStyle = metal; ctx.lineWidth = FLIP_R * 2 - 3;
  ctx.beginPath(); ctx.moveTo(f.px, f.py); ctx.lineTo(tx, ty); ctx.stroke();
  ctx.fillStyle = '#e9eef8'; ctx.beginPath(); ctx.arc(f.px, f.py, 4, 0, TAU); ctx.fill();
  ctx.restore();
}

// bunker di cemento (bumper) con feritoia che fa fuoco
function drawBunker(ctx, b, flash, t, hot, color = AMBER) {
  ctx.save(); ctx.translate(b.x, b.y);
  const ring = hot ? RED : color;
  // anello di luci che gira attorno al bunker
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * TAU + t * 1.5;
    const on = flash > 0 || Math.floor(t * 10 + k) % 5 === 0;
    ctx.fillStyle = on ? ring : 'rgba(255,255,255,0.08)';
    ctx.beginPath(); ctx.arc(Math.cos(a) * (b.r + 6), Math.sin(a) * (b.r + 6), 1.6, 0, TAU); ctx.fill();
  }
  glow(ctx, ring, flash > 0 ? 34 : 12);
  ctx.strokeStyle = flash > 0 ? '#fff' : ring; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, 0, b.r, 0, TAU); ctx.stroke();
  noGlow(ctx);
  const conc = ctx.createRadialGradient(-6, -8, 2, 0, 0, b.r);
  conc.addColorStop(0, flash > 0 ? '#fff6e0' : '#8a8676'); conc.addColorStop(1, flash > 0 ? '#ffb060' : '#3a3830');
  ctx.fillStyle = conc;
  ctx.beginPath();
  for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU + Math.PI / 8; const rr = b.r * 0.82; if (k) ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1; ctx.stroke();
  // feritoia
  ctx.fillStyle = '#0a0806'; ctx.fillRect(-11, -3, 22, 6);
  if (flash > 0 || Math.sin(t * 7 + b.x) > 0.97) {
    ctx.save(); glow(ctx, GOLD, 14); ctx.fillStyle = '#fff2a0'; ctx.fillRect(-9, -2, 18, 4); noGlow(ctx); ctx.restore();
  }
  ctx.restore();
}

// soldato del plotone (bersaglio) visto dall'alto: elmetto e fucile
function drawSoldier(ctx, tg, up, lit, t, faceLeft = false) {
  const cy = (tg.y1 + tg.y2) / 2;
  ctx.save(); ctx.translate(tg.x + (faceLeft ? -9 : 9), cy);
  if (faceLeft) ctx.scale(-1, 1);
  if (!up) { ctx.globalAlpha = 0.4; ctx.fillStyle = '#3a2a1a'; ctx.fillRect(-6, -3, 10, 6); ctx.restore(); return; }
  glow(ctx, lit ? GOLD : RED, 10);
  ctx.fillStyle = lit ? GOLD : '#8a3030'; ctx.fillRect(-8, -9, 6, 18);
  noGlow(ctx);
  ctx.fillStyle = '#5a5e52'; ctx.beginPath(); ctx.arc(1, 0, 6, 0, TAU); ctx.fill(); // elmetto
  ctx.fillStyle = '#2a2a2a'; ctx.fillRect(2, 3, 12, 2); // fucile
  if (Math.sin(t * 9 + cy) > 0.93) { ctx.fillStyle = GOLD; ctx.fillRect(14, 2, 4, 4); }
  ctx.restore();
}

// carro armato nemico visto dall'alto, torretta che punta la pallina
function drawTank(ctx, x, y, aim, flash, hp, max, t, moving) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(-30, -14, 64, 32);
  // cingoli che scorrono
  for (const sy of [-13, 9]) {
    ctx.fillStyle = '#1e1e1a'; ctx.fillRect(-30, sy, 60, 6);
    ctx.fillStyle = '#4a4a40';
    const off = moving ? (t * 60) % 6 : 0;
    for (let k = -30 + off; k < 30; k += 6) ctx.fillRect(k, sy, 2, 6);
  }
  const hull = ctx.createLinearGradient(0, -8, 0, 8);
  hull.addColorStop(0, flash > 0 ? '#fff' : '#6a6e5a'); hull.addColorStop(1, flash > 0 ? '#ffd0a0' : '#3a3e30');
  ctx.fillStyle = hull; ctx.fillRect(-26, -8, 52, 17);
  ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 1; ctx.strokeRect(-26, -8, 52, 17);
  ctx.fillStyle = RED; ctx.fillRect(-22, -5, 4, 4); // insegna della Legione
  // torretta
  ctx.rotate(aim);
  ctx.fillStyle = flash > 0 ? '#fff' : '#555a48'; ctx.beginPath(); ctx.arc(0, 0, 9, 0, TAU); ctx.fill();
  ctx.fillStyle = '#25271e'; ctx.fillRect(6, -2, 22, 4);
  ctx.restore();
  // corazza rimasta
  for (let k = 0; k < max; k++) {
    ctx.fillStyle = k < hp ? RED : '#3a1a1a';
    ctx.fillRect(x - max * 4 + k * 8, y - 24, 6, 3);
  }
}
function drawWreck(ctx, x, y, t) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = '#16140f'; ctx.fillRect(-26, -10, 52, 20);
  ctx.fillStyle = '#2a2418'; ctx.beginPath(); ctx.arc(4, 0, 8, 0, TAU); ctx.fill();
  for (let k = 0; k < 3; k++) {
    const fl = 0.5 + 0.5 * Math.sin(t * 13 + k * 2);
    ctx.fillStyle = `rgba(255,${100 + fl * 100},20,${0.6 + fl * 0.3})`;
    ctx.beginPath(); ctx.arc(-14 + k * 12, -2 + Math.sin(t * 9 + k) * 2, 4 + fl * 3, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

// cannone della fortezza (bumper): affusto, canna che rincula
function drawCannon(ctx, b, flash, t) {
  ctx.save(); ctx.translate(b.x, b.y);
  glow(ctx, flash > 0 ? GOLD : '#c9b48a', flash > 0 ? 30 : 10);
  ctx.strokeStyle = flash > 0 ? '#fff' : '#c9b48a'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, 0, b.r, 0, TAU); ctx.stroke(); noGlow(ctx);
  ctx.fillStyle = '#2a2420'; ctx.beginPath(); ctx.arc(0, 0, b.r - 3, 0, TAU); ctx.fill();
  const rec = flash > 0 ? 5 : 0;
  ctx.rotate(Math.PI / 2 + Math.sin(t * 0.7 + b.x) * 0.5);
  ctx.fillStyle = flash > 0 ? '#ffe0a0' : '#4a4a48'; ctx.fillRect(-4 - rec, -5, 24, 10);
  ctx.fillStyle = '#1a1a18'; ctx.beginPath(); ctx.arc(20 - rec, 0, 3, 0, TAU); ctx.fill();
  ctx.fillStyle = '#6a5a3a'; ctx.beginPath(); ctx.arc(-4, 0, 8, 0, TAU); ctx.fill();
  if (flash > 0) { ctx.save(); glow(ctx, FIRE, 20); ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(26, 0, 6, 0, TAU); ctx.fill(); noGlow(ctx); ctx.restore(); }
  ctx.restore();
}

function drawBall(ctx, x, y, scale = 1, tint = '#9aa08a') {
  ctx.save(); glow(ctx, '#ffffff', 14);
  const r = R * scale;
  const g = ctx.createRadialGradient(x - 3, y - 3, 1, x, y, r);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.6, '#dcdcd0'); g.addColorStop(1, tint);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  noGlow(ctx); ctx.restore();
}

function arrow(ctx, x, y, color, on) {
  ctx.save();
  if (on) glow(ctx, color, 14);
  ctx.fillStyle = on ? color : 'rgba(255,255,255,0.12)';
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 9, y + 14); ctx.lineTo(x + 9, y + 14); ctx.closePath(); ctx.fill();
  noGlow(ctx); ctx.restore();
}

function hole(ctx, h, color, on, blink, flashing) {
  ctx.save(); glow(ctx, color, flashing || (on && blink) ? 26 : 8);
  ctx.fillStyle = '#0a0004'; ctx.strokeStyle = on ? color : '#5a2a20'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(h.x, h.y, h.r, 0, TAU); ctx.fill(); ctx.stroke();
  noGlow(ctx); ctx.restore();
}

// fari che spazzano la valle
function drawSearchlights(ctx, t, alarm) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const [x, ph] of [[40, 0], [410, 2]]) {
    const a = -Math.PI / 2 + Math.sin(t * 0.45 + ph) * 0.6;
    const len = 700;
    const g = ctx.createLinearGradient(x, 790, x + Math.cos(a) * len, 790 + Math.sin(a) * len);
    g.addColorStop(0, alarm ? 'rgba(255,60,40,0.16)' : 'rgba(255,240,200,0.1)'); g.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(x, 790);
    ctx.lineTo(x + Math.cos(a - 0.09) * len, 790 + Math.sin(a - 0.09) * len);
    ctx.lineTo(x + Math.cos(a + 0.09) * len, 790 + Math.sin(a + 0.09) * len);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

// fuochi che bruciano sul campo
const FIRES = [[46, 196], [396, 206], [120, 455], [330, 455], [215, 640]];
function drawFires(ctx, t, list = FIRES) {
  for (const [x, y] of list) {
    for (let k = 0; k < 3; k++) {
      const fl = 0.5 + 0.5 * Math.sin(t * (11 + k * 3) + x);
      ctx.fillStyle = `rgba(255,${90 + fl * 120},20,${0.35 + fl * 0.35})`;
      ctx.beginPath(); ctx.arc(x + (k - 1) * 4, y - fl * 4, 2.5 + fl * 2.5, 0, TAU); ctx.fill();
    }
  }
}

// inserti luminosi del piano di gioco (frecce e pallini sotto il vetro)
function drawInsert(ctx, x, y, color, on, shape = 'tri', size = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(size, size);
  if (on) glow(ctx, color, 14);
  ctx.fillStyle = on ? color : 'rgba(255,255,255,0.09)';
  ctx.beginPath();
  if (shape === 'tri') { ctx.moveTo(0, -7); ctx.lineTo(8, 6); ctx.lineTo(-8, 6); ctx.closePath(); }
  else if (shape === 'dia') { ctx.moveTo(0, -7); ctx.lineTo(6, 0); ctx.lineTo(0, 7); ctx.lineTo(-6, 0); ctx.closePath(); }
  else ctx.arc(0, 0, 5, 0, TAU);
  ctx.fill();
  if (on) { noGlow(ctx); ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.arc(-1.5, -1.5, 1.6, 0, TAU); ctx.fill(); }
  ctx.restore();
}
// colonna di frecce sotto un tiro: inseguimento quando il tiro e' acceso, lampo quando lo colpisci
function shotLamps(ctx, x, y, color, lit, t, flashT = 0, show = 0, n = 3) {
  for (let k = 0; k < n; k++) {
    const chase = lit && Math.floor(t * 8) % n === n - 1 - k;
    const col = show > 0 ? RAINBOW[(Math.floor(t * 12) + k) % RAINBOW.length] : color;
    drawInsert(ctx, x, y - k * 17, col, show > 0 || flashT > 0 || chase || (lit && k === 0), 'tri', 0.9);
  }
}
// MAELSTROM: bracci di fuoco a spirale che girano, scintille risucchiate, cuore bianco
function drawVortex(ctx, t, power, parts) {
  ctx.save(); ctx.translate(VORTEX.x, VORTEX.y);
  ctx.globalCompositeOperation = 'lighter';
  const arms = 6;
  for (let k = 0; k < arms; k++) {
    const base = (k / arms) * TAU + t * 3.2;
    ctx.strokeStyle = RAINBOW[(k * 2 + Math.floor(t * 4)) % RAINBOW.length];
    ctx.globalAlpha = 0.28 * power; ctx.lineWidth = 6 * power + 1;
    ctx.beginPath();
    for (let i = 0; i <= 30; i++) {
      const f = i / 30; const r = VORTEX.r * (1 - f) * 0.95 + 4;
      const a = base + f * 4.2;
      if (i) ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); else ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.stroke();
  }
  const core = ctx.createRadialGradient(0, 0, 0, 0, 0, VORTEX.core * 2.2);
  core.addColorStop(0, `rgba(255,255,255,${0.9 * power})`); core.addColorStop(0.4, `rgba(255,61,240,${0.6 * power})`); core.addColorStop(1, 'rgba(61,232,255,0)');
  ctx.globalAlpha = 1; ctx.fillStyle = core; ctx.beginPath(); ctx.arc(0, 0, VORTEX.core * 2.2, 0, TAU); ctx.fill();
  for (const v of parts) {
    ctx.globalAlpha = Math.min(1, v.life) * (0.4 + 0.6 * power);
    ctx.fillStyle = v.c; ctx.fillRect(Math.cos(v.a) * v.r - 1.5, Math.sin(v.a) * v.r - 1.5, 3, 3);
  }
  ctx.restore();
}
function drawScint(ctx, x, y, n, t, blink) {
  for (let k = 0; k < 3; k++) {
    const on = k < n;
    drawInsert(ctx, x - 20 + k * 20, y, [CYAN, MAGENTA, VIOLET][k], on && (n < 3 || blink), 'dia', 1.1);
  }
  label(ctx, 'MAELSTROM', x, y + 10, n >= 3 ? (blink ? MAGENTA : CYAN) : 'rgba(255,255,255,0.35)', 5, 'center');
}

let dotCache = null;
function dotPattern(ctx) {
  if (!dotCache) {
    const c = document.createElement('canvas'); c.width = 3; c.height = 3;
    const g = c.getContext('2d'); g.fillStyle = 'rgba(255,178,56,0.18)'; g.fillRect(0, 0, 2, 2);
    dotCache = c;
  }
  return ctx.createPattern(dotCache, 'repeat');
}

// ------------------------------ anteprime ------------------------------------
function drawValleyScene(ctx, t) {
  ctx.drawImage(valleyImage(), 0, 0);
  drawSearchlights(ctx, t, Math.floor(t / 4) % 2 === 1);
  drawFires(ctx, t);
  const pulse = Math.floor(t * 3) % 3;
  BUNKERS.forEach((b, i) => drawBunker(ctx, b, i === pulse ? 1 : 0, t, false));
  PLATOON.forEach((tg, i) => drawSoldier(ctx, tg, true, (Math.floor(t * 4) % 4) === i, t));
  const tx = (TANK_X0 + TANK_X1) / 2 + Math.sin(t * 0.6) * ((TANK_X1 - TANK_X0) / 2);
  drawTank(ctx, tx, TANK_Y, Math.PI / 2 + Math.sin(t) * 0.8, 0, 3, 3, t, true);
  hole(ctx, QG, RED, true, Math.floor(t * 6) % 2 === 0, false);
  for (let k = 0; k < 5; k++) {
    const cx = 175 + k * 20; const on = k <= Math.floor(t * 1.5) % 6 - 1;
    ctx.fillStyle = on ? GOLD : '#3a3010';
    ctx.beginPath(); ctx.arc(cx, 596, 6, 0, TAU); ctx.fill();
  }
  FLIPPERS.forEach((f, i) => drawFlipper(ctx, f, Math.sin(t * 4 + i * 2) > 0.6 ? f.up : f.rest, false));
  const [rx, ry] = rampUpPoint((t * 0.25) % 0.5);
  drawBall(ctx, rx, ry, 1.3);
  const [ox, oy] = orbitPoint((t * 0.4 + 0.5) % 1);
  drawBall(ctx, ox, oy, 1);
}

function drawFortressScene(ctx, t) {
  ctx.drawImage(fortressImage(), 0, 0);
  drawFires(ctx, t, [[60, 200], [370, 210], [215, 600]]);
  CANNONS.forEach((b, i) => drawCannon(ctx, b, Math.floor(t * 3) % 3 === i ? 0.1 : 0, t));
  SENTRIES.forEach((tg) => drawSoldier(ctx, tg, true, false, t, tg.side < 0));
  ctx.fillStyle = '#4a3a28'; ctx.fillRect(DOOR.x1, DOOR.y - 6, DOOR.x2 - DOOR.x1, 10);
  FLIPPERS.forEach((f, i) => drawFlipper(ctx, f, Math.sin(t * 4 + i * 2) > 0.6 ? f.up : f.rest, false));
}

// ------------------------------ locandina -----------------------------------------
// locandina orizzontale per le schede della lobby e i cabinati della sala:
// la valle di Kastra al tramonto sotto le bombe e, a destra, il cabinato del flipper
const FORT_X = 0.5; // posizione della fortezza nello spazio libero a sinistra (frazione)
function paintValley(g, W, H) {
  const r = seeded(21);
  const L = cabinetLayout(W);
  // cielo al tramonto, arrossato dagli incendi
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#0a0a1e'); sky.addColorStop(0.32, '#2a1236'); sky.addColorStop(0.55, '#8a2a1c');
  sky.addColorStop(0.68, '#ff8a2a'); sky.addColorStop(0.75, '#5a1a0c'); sky.addColorStop(1, '#0c0706');
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  // sole basso dietro le montagne
  const sx = L.left * 0.2; const sy = H * 0.64;
  const sun = g.createRadialGradient(sx, sy, 2, sx, sy, 90);
  sun.addColorStop(0, 'rgba(255,240,190,1)'); sun.addColorStop(0.12, 'rgba(255,190,90,0.9)'); sun.addColorStop(0.4, 'rgba(255,110,40,0.35)'); sun.addColorStop(1, 'rgba(255,80,20,0)');
  g.fillStyle = sun; g.fillRect(0, 0, W, H);
  // stelle nella parte alta
  for (let i = 0; i < 90; i++) { g.globalAlpha = 0.2 + r() * 0.5; g.fillStyle = '#fff'; g.fillRect(r() * W, r() * H * 0.3, 0.5, 0.5); }
  g.globalAlpha = 1;
  // nuvole lunghe illuminate da sotto
  for (let i = 0; i < 9; i++) {
    const cx = r() * W; const cy = H * (0.22 + r() * 0.3); const cw = 40 + r() * 90; const ch = 3 + r() * 5;
    g.fillStyle = 'rgba(40,14,30,0.75)'; g.beginPath(); g.ellipse(cx, cy, cw, ch, 0, 0, TAU); g.fill();
    g.fillStyle = `rgba(255,${120 + r() * 60},60,${0.25 + r() * 0.25})`; g.beginPath(); g.ellipse(cx + 4, cy + ch * 0.55, cw * 0.85, ch * 0.4, 0, 0, TAU); g.fill();
  }
  // tre catene di montagne, sempre piu' scure e vicine
  const ridge = (base, amp, col, seed, rough) => {
    const rr = seeded(seed);
    g.fillStyle = col; g.beginPath(); g.moveTo(0, H);
    let y = base;
    for (let x = 0; x <= W + 8; x += 6) { y += (rr() - 0.5) * rough; y = Math.max(base - amp, Math.min(base + amp * 0.4, y)); g.lineTo(x, y); }
    g.lineTo(W, H); g.closePath(); g.fill();
  };
  ridge(H * 0.6, 22, '#4a1c22', 3, 9);
  ridge(H * 0.67, 16, '#2a1016', 5, 7);
  // collina della fortezza
  const fx = L.left * FORT_X; const fy = H * 0.6;
  g.fillStyle = '#160a0c';
  g.beginPath(); g.moveTo(0, H); g.lineTo(0, H * 0.78);
  g.bezierCurveTo(fx - 70, H * 0.74, fx - 40, fy + 8, fx, fy + 6);
  g.bezierCurveTo(fx + 40, fy + 8, fx + 70, H * 0.76, W, H * 0.8); g.lineTo(W, H); g.closePath(); g.fill();
  // la fortezza in controluce
  g.fillStyle = '#0c0607';
  g.fillRect(fx - 34, fy - 12, 68, 20);
  for (let x = fx - 34; x < fx + 34; x += 5) g.fillRect(x, fy - 15, 3, 3);
  for (const [tx, th, tw] of [[-34, 30, 12], [-12, 40, 14], [14, 34, 12], [34, 26, 11]]) {
    g.fillRect(fx + tx - tw / 2, fy - th, tw, th);
    for (let x = fx + tx - tw / 2; x < fx + tx + tw / 2; x += 4) g.fillRect(x, fy - th - 3, 2.4, 3);
  }
  g.fillRect(fx - 13, fy - 52, 1, 14); // asta della bandiera
  // filo spinato e trincea in primo piano
  g.fillStyle = '#080404'; g.fillRect(0, H * 0.9, W, H * 0.1);
  g.strokeStyle = 'rgba(30,18,14,1)'; g.lineWidth = 0.7;
  for (let x = 4; x < W; x += 16) { g.beginPath(); g.moveTo(x, H * 0.9); g.lineTo(x + 1, H * 0.86); g.stroke(); }
  g.beginPath();
  for (let x = 0; x < W; x += 2) g.lineTo(x, H * 0.875 + Math.sin(x * 0.9) * 1.2);
  g.stroke();
}

// bombardiere della Legione di Ferro visto di lato, in controluce
function drawBomberSide(ctx, x, y, sc, t) {
  ctx.save(); ctx.translate(x, y); ctx.scale(sc, sc);
  ctx.fillStyle = '#140a0a';
  ctx.beginPath(); ctx.moveTo(-20, 0); ctx.quadraticCurveTo(-20, -4, -12, -4); ctx.lineTo(14, -3); ctx.lineTo(20, -10); ctx.lineTo(23, -10);
  ctx.lineTo(22, -1); ctx.lineTo(16, 2); ctx.lineTo(-14, 3); ctx.quadraticCurveTo(-20, 3, -20, 0); ctx.fill();
  ctx.fillRect(-6, -1, 14, 2.2); // ala
  ctx.fillRect(-4, -0.5, 4, 3); ctx.fillRect(3, -0.5, 4, 3); // motori
  // luce del tramonto sulla pancia
  ctx.strokeStyle = 'rgba(255,140,60,0.7)'; ctx.lineWidth = 0.6;
  ctx.beginPath(); ctx.moveTo(-18, 2); ctx.lineTo(15, 1.6); ctx.stroke();
  ctx.strokeStyle = `rgba(200,200,200,${0.3 + 0.2 * Math.sin(t * 50)})`; ctx.lineWidth = 0.5;
  ctx.beginPath(); ctx.moveTo(-2, -3); ctx.lineTo(-2, 5); ctx.moveTo(5, -3); ctx.lineTo(5, 5); ctx.stroke();
  ctx.fillStyle = Math.floor(t * 3 + x) % 2 ? RED : '#4a1010'; ctx.fillRect(-1, 1, 1.2, 1.2);
  ctx.restore();
}

// carro della Brigata Falco in primo piano
function drawTankPoster(ctx, x, y, sc, t, fire) {
  ctx.save(); ctx.translate(x, y); ctx.scale(sc, sc);
  // cingoli
  ctx.fillStyle = '#121208';
  ctx.beginPath(); ctx.moveTo(-30, 2); ctx.lineTo(28, 2); ctx.quadraticCurveTo(36, 2, 32, 10); ctx.lineTo(-28, 10); ctx.quadraticCurveTo(-36, 6, -30, 2); ctx.fill();
  ctx.fillStyle = '#2c2a1c';
  for (let k = -24; k <= 24; k += 8) { ctx.beginPath(); ctx.arc(k, 6.5, 3, 0, TAU); ctx.fill(); }
  ctx.strokeStyle = 'rgba(255,160,80,0.35)'; ctx.lineWidth = 0.5;
  for (let k = -28; k <= 30; k += 3) { const kk = k + ((t * 12) % 3); ctx.beginPath(); ctx.moveTo(kk, 9.6); ctx.lineTo(kk + 1, 10.4); ctx.stroke(); }
  // scafo
  const hull = ctx.createLinearGradient(0, -8, 0, 3);
  hull.addColorStop(0, '#8a8a52'); hull.addColorStop(0.4, '#4e5030'); hull.addColorStop(1, '#22231a');
  ctx.fillStyle = hull;
  ctx.beginPath(); ctx.moveTo(-32, 2); ctx.lineTo(-28, -6); ctx.lineTo(26, -6); ctx.lineTo(34, 2); ctx.closePath(); ctx.fill();
  // torretta e cannone
  ctx.fillStyle = '#5a5c38';
  ctx.beginPath(); ctx.moveTo(-14, -6); ctx.lineTo(-11, -15); ctx.lineTo(10, -15); ctx.lineTo(14, -6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#3a3c24'; ctx.fillRect(10, -12.5, 30, 2.6); ctx.fillRect(38, -13.2, 4, 4);
  ctx.fillStyle = '#6e7044'; ctx.fillRect(-8, -18, 8, 3);
  // controluce del tramonto sui bordi
  ctx.strokeStyle = 'rgba(255,170,90,0.75)'; ctx.lineWidth = 0.6;
  ctx.beginPath(); ctx.moveTo(-28, -6); ctx.lineTo(26, -6); ctx.moveTo(-11, -15); ctx.lineTo(10, -15); ctx.moveTo(10, -12.5); ctx.lineTo(40, -12.5); ctx.stroke();
  // emblema della brigata
  ctx.fillStyle = FIRE;
  ctx.beginPath(); ctx.moveTo(-4, -12); ctx.lineTo(0, -9); ctx.lineTo(4, -12); ctx.lineTo(4, -10); ctx.lineTo(0, -7); ctx.lineTo(-4, -10); ctx.closePath(); ctx.fill();
  if (fire > 0) {
    const g = ctx.createRadialGradient(46, -11, 0, 46, -11, 16 * fire + 4);
    g.addColorStop(0, `rgba(255,250,210,${fire})`); g.addColorStop(0.4, `rgba(255,170,60,${fire * 0.8})`); g.addColorStop(1, 'rgba(255,90,20,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(46, -11, 16 * fire + 4, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

// scoppio della contraerea: lampo e nuvoletta nera che si allarga
function drawFlakBurst(ctx, x, y, ph) {
  if (ph < 0.12) {
    const rr = 3 + ph * 60;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rr);
    g.addColorStop(0, 'rgba(255,245,200,0.95)'); g.addColorStop(0.5, 'rgba(255,150,50,0.6)'); g.addColorStop(1, 'rgba(255,80,20,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rr, 0, TAU); ctx.fill();
  }
  ctx.fillStyle = `rgba(24,14,16,${0.4 * (1 - ph)})`;
  for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(x + Math.cos(i * 1.7) * (1 + ph * 6), y + Math.sin(i * 2.3) * (1 + ph * 3), 1.2 + ph * 3.5, 0, TAU); ctx.fill(); }
}

// vetro dipinto della testata
function drawBackglass(g, w, h, t) {
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#1a0c24'); sky.addColorStop(0.55, '#a8361a'); sky.addColorStop(0.8, '#ffb050'); sky.addColorStop(1, '#3a1208');
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  // fasci dei riflettori
  g.save(); g.globalCompositeOperation = 'lighter';
  for (const [bx, ph] of [[w * 0.2, 0], [w * 0.8, 2]]) {
    const a = -Math.PI / 2 + Math.sin(t * 0.7 + ph) * 0.5;
    g.fillStyle = 'rgba(255,240,200,0.14)';
    g.beginPath(); g.moveTo(bx, h); g.lineTo(bx + Math.cos(a - 0.07) * h * 1.5, h + Math.sin(a - 0.07) * h * 1.5); g.lineTo(bx + Math.cos(a + 0.07) * h * 1.5, h + Math.sin(a + 0.07) * h * 1.5); g.closePath(); g.fill();
  }
  g.restore();
  // fortezza in controluce
  g.fillStyle = '#120808';
  g.beginPath(); g.moveTo(0, h); g.lineTo(0, h * 0.85); g.quadraticCurveTo(w / 2, h * 0.62, w, h * 0.85); g.lineTo(w, h); g.fill();
  const fx = w * 0.5; const fy = h * 0.74;
  g.fillRect(fx - w * 0.16, fy - h * 0.1, w * 0.32, h * 0.12);
  for (const [dx, hh] of [[-0.16, 0.2], [-0.05, 0.26], [0.06, 0.22], [0.16, 0.18]]) g.fillRect(fx + dx * w - w * 0.025, fy - hh * h, w * 0.05, hh * h);
  for (let k = 0; k < 3; k++) drawBomberSide(g, ((t * 14 + k * 40) % (w + 40)) - 20, h * (0.38 + (k % 2) * 0.08), w / 240, t);
  g.save();
  const logo = 'FRONTE DI FUOCO';
  const ls = fitFont(g, logo, w * 0.92, h * 0.16);
  g.textAlign = 'center'; g.textBaseline = 'top';
  g.fillStyle = '#200800'; g.fillText(logo, w / 2 + 1, h * 0.07 + 1);
  glow(g, FIRE, 6);
  const gr = g.createLinearGradient(0, h * 0.07, 0, h * 0.07 + ls);
  gr.addColorStop(0, '#fff6c0'); gr.addColorStop(1, '#ff4a10');
  g.fillStyle = gr; g.fillText(logo, w / 2, h * 0.07);
  noGlow(g); g.restore();
}

// titolo in alto a sinistra con la targhetta del sottotitolo
function paintTitle(g, W, H) {
  const L = cabinetLayout(W);
  const avail = L.left - 10;
  const fs = Math.min(24, avail / 8.3);
  const ty = 12 + fs;
  // velo scuro dietro al titolo
  g.save(); g.translate(L.left * 0.35, ty * 0.6); g.scale(1, 0.45);
  const veil = g.createRadialGradient(0, 0, 0, 0, 0, L.left * 0.85);
  veil.addColorStop(0, 'rgba(6,4,12,0.6)'); veil.addColorStop(1, 'rgba(6,4,12,0)');
  g.fillStyle = veil; g.fillRect(-L.left, -L.left, L.left * 2, L.left * 2);
  g.restore();
  drawLogo(g, ['FRONTE', 'DI FUOCO'], 9, ty, fs, {
    depth: '#2a0800', edge: '#140400', glow: FIRE, top: '#fffbe0', mid: '#ffd060', mid2: '#ffa020', bot: '#ff3a10',
  });
  drawPlate(g, 'FLIPPER DI GUERRA A DUE PIANI', 9, ty + fs * 1.28 + fs * 0.45, avail, 7, AMBER);
  vignette(g, W, H);
  const k = g.getTransform().d;
  scanlines(g, W * k, H * k, k);
}

const POSTER_DMD = [
  { text: 'MAELSTROM' }, { score: 3420000 }, { text: '6 PALLINE!', blink: true }, { text: 'BATTAGLIA AEREA  BOSS COLOSSO' },
];

function drawPoster(ctx, w, h, t) {
  if (throttled(ctx, t)) return;
  const k = h / POSTER_H; const W = w / k; const H = POSTER_H;
  ctx.save();
  ctx.drawImage(cachedLayer('fronte-valle', w, h, paintValley), 0, 0);
  ctx.scale(k, k);
  const L = cabinetLayout(W);
  const fx = L.left * FORT_X; const fy = H * 0.6;
  // riflettori della fortezza
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const [bx, ph] of [[fx - 34, 0], [fx + 34, 1.9], [fx - 12, 3.4]]) {
    const a = -Math.PI / 2 + Math.sin(t * 0.45 + ph) * 0.6;
    const len = 200;
    const g = ctx.createLinearGradient(bx, fy - 28, bx + Math.cos(a) * len, fy - 28 + Math.sin(a) * len);
    g.addColorStop(0, 'rgba(255,244,210,0.22)'); g.addColorStop(1, 'rgba(255,244,210,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(bx, fy - 28);
    ctx.lineTo(bx + Math.cos(a - 0.05) * len, fy - 28 + Math.sin(a - 0.05) * len);
    ctx.lineTo(bx + Math.cos(a + 0.05) * len, fy - 28 + Math.sin(a + 0.05) * len); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // finestre accese e bandiera della Legione
  for (let i = 0; i < 9; i++) {
    ctx.fillStyle = Math.sin(t * 2 + i * 1.9) > -0.2 ? '#ffb040' : '#3a1808';
    ctx.fillRect(fx - 30 + i * 7, fy - 6 + (i % 2) * 5, 1.6, 2);
  }
  ctx.fillStyle = RED;
  ctx.beginPath(); ctx.moveTo(fx - 12, fy - 52);
  for (let i = 0; i <= 6; i++) ctx.lineTo(fx - 12 + i * 2, fy - 52 + Math.sin(t * 6 - i) * 0.8);
  for (let i = 6; i >= 0; i--) ctx.lineTo(fx - 12 + i * 2, fy - 46 + Math.sin(t * 6 - i) * 0.8);
  ctx.closePath(); ctx.fill();
  // stormo di bombardieri e contraerea
  for (let i = 0; i < 4; i++) {
    const bx = ((t * 9 + i * 34) % (W + 60)) - 30; const by = 76 + (i % 2) * 7 + Math.sin(t + i) * 1.2 - i * 2;
    drawBomberSide(ctx, bx, by, 0.62 - i * 0.04, t);
  }
  for (let i = 0; i < 7; i++) {
    const ph = (t * 0.55 + i * 0.29) % 1;
    const seedX = (i * 0.618) % 1;
    drawFlakBurst(ctx, 14 + seedX * (L.left + 60), 66 + ((i * 0.37) % 1) * 30, ph);
  }
  // traccianti dalla collina
  ctx.save(); ctx.strokeStyle = 'rgba(255,220,120,0.85)'; ctx.lineWidth = 0.8;
  for (let i = 0; i < 6; i++) {
    const p = (t * 1.1 + i * 0.19) % 1; const x0 = fx - 30 + i * 12;
    ctx.globalAlpha = 1 - p;
    ctx.beginPath(); ctx.moveTo(x0 + p * 30, fy - 10 - p * 70); ctx.lineTo(x0 + p * 30 + 2, fy - 10 - p * 70 - 5); ctx.stroke();
  }
  ctx.restore();
  // lampi di esplosioni sulla linea del fronte
  for (let i = 0; i < 4; i++) {
    const ph = (t * 0.6 + i * 0.31) % 1;
    if (ph > 0.3) continue;
    const ex = L.left * (0.08 + i * 0.27); const ey = H * 0.79 - (i % 2) * 4; const rr = 5 + ph * 50;
    const g = ctx.createRadialGradient(ex, ey, 0, ex, ey, rr);
    g.addColorStop(0, `rgba(255,240,180,${1 - ph * 3})`); g.addColorStop(0.4, `rgba(255,120,30,${0.8 - ph * 2.4})`); g.addColorStop(1, 'rgba(120,20,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(ex, ey, rr, 0, TAU); ctx.fill();
  }
  // carri in primo piano
  const fire = (ph) => (ph < 0.12 ? 1 - ph * 8 : 0);
  drawTankPoster(ctx, L.left * 0.2, H - 18, 0.95, t, fire((t * 0.5) % 1));
  drawTankPoster(ctx, L.left * 0.72, H - 11, 1.15, t, fire((t * 0.5 + 0.5) % 1));

  // il cabinato
  drawCabinet(ctx, k, {
    ...L, sw: SW, sh: SH, t, scene: drawValleyScene, backglass: drawBackglass,
    dmd: POSTER_DMD, dmdColor: '#ff9a1a', neon: AMBER, neon2: 'rgba(255,106,31,0.85)', halo: 'rgba(255,106,31,0.3)',
  });
  ctx.restore();
  ctx.drawImage(cachedLayer('fronte-titolo', w, h, paintTitle, true), 0, 0);
}

// la lobby disegna la locandina alla risoluzione reale dello schermo (non a 400x225 ingrandito)
export const PREVIEW_HD = true;

export function drawPreview(ctx, w, h, t) {
  if (w > h) { drawPoster(ctx, w, h, t); return; }
  ctx.fillStyle = '#0c0d08'; ctx.fillRect(0, 0, w, h);
  const sc = Math.min(w / SW, h / SH);
  ctx.save();
  ctx.translate((w - SW * sc) / 2, (h - SH * sc) / 2); ctx.scale(sc, sc);
  // la schermata d'attesa mostra a turno i tre piani
  const ph = Math.floor(t / 6) % 3;
  if (ph === 0) drawValleyScene(ctx, t);
  else if (ph === 1) drawFortressScene(ctx, t);
  else drawSkyScene(ctx, t);
  label(ctx, ['PIANO 1: LA VALLE', 'PIANO 2: LA FORTEZZA', 'PIANO 3: IL CIELO'][ph], SW / 2, 16, GOLD, 9, 'center');
  ctx.restore();
}

// ------------------------------ gioco --------------------------------------
export function createGame(canvas, hooks) {
  const ctx = canvas.getContext('2d');
  const input = new Input(canvas);
  const s = {
    t: 0, score: 0, ballsLeft: 3, mult: 1, lanes: [false, false, false],
    balls: [], charge: 0, charging: false, save: 0, over: false, drained: 0,
    flip: FLIPPERS.map((f) => ({ angle: f.rest, omega: 0, held: false })),
    platoon: [true, true, true, true], platoonReset: 0,
    sentries: SENTRIES.map(() => true), sentryReset: 0,
    tank: { x: (TANK_X0 + TANK_X1) / 2, dir: 1, hp: 3, max: 3, flash: 0, wreck: 0, aim: Math.PI / 2, fire: 5, muzzle: 0 },
    door: { hp: 4, max: 4, flash: 0, open: false },
    prog: freshProg(), done: OPS.map(() => false), level: 1,
    offensive: false, rinforzi: false, multiball: false, bombard: false, jackpot: 10000, bombJackpots: 0,
    decollo: false, medals: 0, lastJackpot: -9, bombardT: 0, multiT: 0, spent: false,
    combo: { n: 0, t: -9 }, comboMedal: false, extraLit: false, extraGiven: false,
    spin: { a: 0, v: 0, acc: 0 }, skillLane: -1, skillLive: false, saveGiven: false,
    bumpHits: 0, bonus: 0, nextBall: 400000,
    bumpFlash: [0, 0, 0], canFlash: [0, 0, 0], qgFlash: 0, laneFlash: 0, tunnelFlash: 0, powderFlash: 0,
    fx: [], smoke: [], rings: [], scorch: [], shells: [], texts: [], banner: null, shake: 0, flash: null,
    camY: 0, fortT: 0, sky: null, skyFade: 0, skyBall: null, bombsT: 0,
    ammo: [true, true, true], ammoReset: 0, spin2: { a: 0, v: 0, acc: 0 },
    scint: 0, loot: null, lootNext: 2, lootLast: '', mael: null, vortex: [], show: 0, shotFlash: {},
  };
  const snd = createWarAudio();
  const touchFlip = [new Set(), new Set()];
  let touchLaunch = new Set();

  // barra touch dei flipper (touch-pad.js): le dice cosa fare (palette, lancio, bomba); la manda solo se cambia
  let padKey = '';
  function padState(d) {
    const k = JSON.stringify(d);
    if (k === padKey) return;
    padKey = k;
    window.dispatchEvent(new CustomEvent('pad-flipbar', { detail: d }));
  }
  function padLaunch(laneB) {
    if (!laneB) { padState({ mode: 'flip' }); return; }
    const fill = Math.round(s.charge * 20) / 20;
    // pallina pronta e nessun'altra sul tavolo: tutta la barra e' la molla; durante il multiball resta al centro
    if (s.balls.some((b) => b.st !== 'lane' && b.st !== 'gone')) padState({ mode: 'center', label: 'LANCIO', sub: 'TIENI', fill });
    else padState({ mode: 'launch', label: 'LANCIO', fill });
  }

  const pointers = bindPointers(canvas, SW, SH, {
    down(p) {
      if (!s.sky && s.balls.some((b) => b.st === 'lane') && p.x > LANE_X - 10 && p.y > 300 && s.camY > -10) { touchLaunch.add(p.id); p.launch = true; return; }
      p.side = p.x < SW / 2 ? 0 : 1;
      touchFlip[p.side].add(p.id);
      // battaglia aerea: due dita insieme = bomba
      if (s.sky && touchFlip[0].size && touchFlip[1].size) s.touchBomb = true;
    },
    up(p) {
      if (p.launch) touchLaunch.delete(p.id);
      else touchFlip[p.side]?.delete(p.id);
    },
  });

  // ------------------------------ punteggio e messaggi ----------------------
  function addScore(n, mult = true) {
    const pts = Math.round(n * (mult ? s.mult : 1));
    s.score += pts;
    hooks.onScore?.(s.score);
    if (s.score >= s.nextBall) {
      s.nextBall += 800000; s.ballsLeft += 1; hooks.onLives?.(s.ballsLeft);
      callout('PALLINA EXTRA!', GOLD, 'PUNTEGGIO RAGGIUNTO', 2); snd.extraBall();
    }
    return pts;
  }
  function callout(text, color, sub = '', prio = 1) {
    if (s.banner && s.banner.prio > prio && s.banner.life > 0.9) return;
    s.banner = { text, color, sub, life: 2.2, prio };
  }
  function flash(color, life = 0.35) { s.flash = { color, life, max: life }; }
  // coordinate del "mondo": la fortezza sta sopra la valle
  const wy = (b) => (b.tb === 'up' ? b.y - SH : b.y);
  function floatPts(x, y, pts, color) { s.texts.push({ text: String(pts), color, x, y, life: 0.8 }); }

  // esplosione sul tavolo (coordinate del mondo): palla di fuoco, onda d'urto, schegge, fumo, bruciatura
  function explode(x, y, size = 1, scorch = true, colors = null) {
    s.rings.push({ x, y, r: 3, max: 20 + size * 34, life: 0.3 });
    s.fx.push({ kind: 'ball', x, y, r: 4 * size, max: 22 * size, life: 0.45 + size * 0.12, t0: 0.45 + size * 0.12 });
    for (let i = 0; i < 8 + size * 10; i++) {
      const a = Math.random() * TAU; const v = 50 + Math.random() * 240 * Math.sqrt(size);
      s.fx.push({ kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.25 + Math.random() * 0.45, color: colors ? colors[i % colors.length] : Math.random() < 0.5 ? GOLD : FIRE });
    }
    if (colors) s.rings.push({ x, y, r: 2, max: 30 + size * 40, life: 0.4, color: colors[0] });
    for (let i = 0; i < 2 + size * 2; i++) s.smoke.push({ x: x + (Math.random() - 0.5) * 16 * size, y, r: 6 + Math.random() * 8 * size, life: 1 + Math.random(), max: 2 });
    if (scorch) s.scorch.push({ x, y, r: 8 + size * 8, life: 8 });
    if (s.fx.length > 450) s.fx.splice(0, s.fx.length - 450);
    if (s.smoke.length > 90) s.smoke.splice(0, s.smoke.length - 90);
    if (s.scorch.length > 20) s.scorch.shift();
  }
  function sparks(x, y, color, n = 10, speed = 220) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU; const v = 40 + Math.random() * speed;
      s.fx.push({ kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.3 + Math.random() * 0.35, color });
    }
  }

  // ------------------------------ palline -----------------------------------
  function laneBall() {
    s.balls.push({ x: BALL_HOME.x, y: BALL_HOME.y, vx: 0, vy: 0, st: 'lane', tb: 'low', trail: [], rt: 0, hold: 0 });
    s.skillLane = Math.floor(Math.random() * 3); s.skillLive = true;
  }
  const multi = () => s.multiball || s.bombard || Boolean(s.mael) || s.spent;
  // giochi di luce: tutti gli inserti girano nei colori dell'arcobaleno
  function lightShow(sec = 2) { s.show = Math.max(s.show, sec); }
  function shotLit(key) { s.shotFlash[key] = 0.6; }
  // lo stesso circuito ripetuto di fila rende sempre meno: premia chi varia i tiri
  function repeatFactor(key) {
    s.rep = s.repKey === key ? (s.rep || 0) + 1 : 0; s.repKey = key;
    return Math.max(0.2, 1 - 0.2 * Math.max(0, s.rep - 1));
  }
  // la pallina si ferma in una buca e riparte dopo `delay` secondi con la spinta `out`
  function holdBall(b, tb, x, y, delay, out, sound = 'eject') {
    Object.assign(b, { st: 'held', tb, x, y, vx: 0, vy: 0, hold: delay, out, sound });
  }
  const QG_OUT = { x: QG.x - 18, y: QG.y + 14, vx: -300, vy: 220 };
  function ejectQG(b, delay) { holdBall(b, 'low', QG.x, QG.y, delay, { ...QG_OUT, vx: QG_OUT.vx - Math.random() * 120 }); }
  function heldBall(delay) {
    const b = { trail: [], rt: 0 };
    ejectQG(b, delay);
    s.balls.push(b);
  }

  // ------------------------------ regole ------------------------------------
  function addMedal(n, why) {
    const before = s.medals;
    s.medals = Math.min(5, s.medals + n);
    if (s.medals >= 5 && before < 5) {
      callout('BOMBARDAMENTO PRONTO', RED, '5 MEDAGLIE: ENTRA NEL QG', 3);
      snd.medalsReady(); flash(RED);
    } else if (s.medals > before) {
      snd.medal();
      s.texts.push({ text: `MEDAGLIA ${why}`, color: GOLD, x: 215, y: 575, life: 1.3 });
    }
  }

  function opProgress(key, n = 1) {
    const i = OPS.findIndex((m) => m.key === key);
    if (s.done[i] || s.offensive) return;
    s.prog[key] += n;
    if (s.prog[key] >= OPS[i].need) {
      s.done[i] = true;
      const pts = addScore(6000 * s.level);
      callout(`OPERAZIONE ${OPS[i].name}`, OLIVE, `COMPIUTA +${pts}`, 2);
      snd.mission(); buzz(40);
      addMedal(1, 'AL VALORE');
      if (s.done.every(Boolean)) {
        s.offensive = true;
        callout('OFFENSIVA FINALE', RED, 'OPERAZIONI COMPIUTE: ATTACCA IL QG!', 3);
        flash(RED); snd.offensive();
      }
    }
  }

  function combo() {
    s.combo.n = s.t - s.combo.t < 4 ? s.combo.n + 1 : 1;
    s.combo.t = s.t;
    const n = s.combo.n;
    if (n < 2) return;
    const pts = addScore(1500 * Math.min(n, 5));
    s.texts.push({ text: `COMBO x${n} +${pts}`, color: GOLD, x: 215, y: 400, life: 1.1 });
    snd.combo(n);
    if (n === 3 && !s.comboMedal) { s.comboMedal = true; addMedal(1, 'COMBO'); }
    if (n === 4 && !s.extraGiven && !s.extraLit) {
      s.extraLit = true;
      callout('PALLINA EXTRA ACCESA', GOLD, 'COMBO x4: VAI AL QG', 2);
    }
  }

  function jackpot(x, y, wyY = y) {
    // un jackpot alla volta: le raffiche di 4 palline non moltiplicano i premi
    if (!s.multiball && !s.bombard) { addScore(1500); return; }
    if (s.t - s.lastJackpot < 1.2) { addScore(2000); return; }
    s.lastJackpot = s.t;
    if (s.bombard) {
      s.bombJackpots += 1;
      const pts = addScore(6000 * s.level, false);
      callout('JACKPOT BOMBARDAMENTO', RED, `+${pts}`, 2);
    } else {
      const pts = addScore(s.jackpot, false);
      callout('JACKPOT!', GOLD, `+${pts}`, 2);
      s.jackpot = Math.min(40000, s.jackpot + 2500);
    }
    snd.jackpot(); buzz(50); flash(GOLD, 0.2);
    explode(x, wyY, 1.2);
  }

  function onOrbit(b, reverse) {
    shotLit('trench');
    b.st = 'orbit'; b.rt = 0; b.rev = reverse;
    s.spin.v = 18 + Math.random() * 8;
    const pts = addScore(reverse ? 3500 : 2000);
    snd.orbit(reverse);
    callout(reverse ? 'TRINCEA INVERSA' : 'TRINCEA', AMBER, `+${pts}`);
    if (multi()) jackpot(380, 380);
    opProgress('trench');
    combo();
  }

  function onTunnel(b) {
    shotLit('pista');
    snd.tunnel(); buzz(25);
    sparks(220, 396, STEEL, 14, 200);
    if (s.decollo && !multi()) { startSky(b); return; }
    b.st = 'tunnel'; b.rt = 0; s.tunnelFlash = 1;
    const pts = addScore(2500);
    if (multi()) jackpot(220, 396);
    else callout('GALLERIA', STEEL, `+${pts}`);
    combo();
  }

  function onRamp(b) {
    shotLit('passo');
    combo();
    if (multi()) {
      // in multiball la strada del passo gira e torna giu': jackpot
      b.st = 'ramp'; b.rt = 0; snd.rampJackpotPath();
      jackpot(314, 380);
      return;
    }
    b.st = 'rampUp'; b.rt = 0; b.tb = 'path';
    snd.rampUp(); buzz(15);
    const pts = addScore(3000);
    callout('STRADA DEL PASSO', OLIVE, `SI SALE ALLA FORTEZZA +${pts}`);
    opProgress('pass');
  }

  function arriveFortress(b) {
    Object.assign(b, { st: 'play', tb: 'up', x: UP_ENTRY.x, y: UP_ENTRY.y, vx: UP_ENTRY.vx, vy: UP_ENTRY.vy });
    s.fortT = FORT_TIME;
    snd.fortress();
    callout('LA FORTEZZA', KHAKI, s.door.open ? 'IL PORTONE E APERTO: BANDIERA!' : 'SFONDA IL PORTONE', 1);
  }

  function startBombard(b) {
    s.bombard = true; s.medals = 0; s.save = 20; s.bombardT = 40; s.bombJackpots = 0; s.rinforzi = false;
    callout('BOMBARDAMENTO', RED, '4 PALLINE - OGNI TIRO E JACKPOT', 3);
    snd.bombard(); buzz(150); flash(RED, 0.6); s.shake = 0.6;
    for (let i = 0; i < 6; i++) explode(60 + Math.random() * 330, 160 + Math.random() * 480, 1.2);
    ejectQG(b, 0.8);
    for (let i = 0; i < 3; i++) heldBall(1.4 + i * 0.5);
  }

  function startCounter(b) {
    s.multiball = true; s.multiT = 45; s.rinforzi = false; s.jackpot = 10000; s.save = 10;
    callout('CONTRATTACCO!', GOLD, 'JACKPOT SUL PASSO E SUL CARRO', 3);
    snd.multiball(); buzz(100); flash(GOLD, 0.4);
    ejectQG(b, 0.6);
    for (let i = 0; i < 2; i++) heldBall(1.2 + i * 0.6);
  }

  function onQG(b) {
    s.qgFlash = 1; sparks(QG.x, QG.y, RED, 14); buzz(30); snd.qg();
    if (s.extraLit) {
      s.extraLit = false; s.extraGiven = true; s.ballsLeft += 1; hooks.onLives?.(s.ballsLeft);
      callout('PALLINA EXTRA!', GOLD, 'UNA PALLINA IN PIU', 2); snd.extraBall();
    }
    if (s.offensive) {
      const pts = addScore(60000 * s.level, false);
      callout('QG NEMICO DISTRUTTO!', GOLD, `SUPER JACKPOT +${pts}`, 3); snd.superJackpot(); snd.rankUp(); buzz(150); s.shake = 0.9;
      flash('#ffffff', 0.5);
      for (let i = 0; i < 7; i++) explode(QG.x + (Math.random() - 0.5) * 200, QG.y + (Math.random() - 0.3) * 120, 1.5);
      s.offensive = false; s.done = OPS.map(() => false); s.prog = freshProg(); s.level += 1;
      s.platoon = [true, true, true, true];
      addMedal(2, 'OFFENSIVA');
      s.texts.push({ text: `GRADO: ${RANKS[Math.min(RANKS.length - 1, s.level - 1)]}`, color: GOLD, x: 215, y: 540, life: 2.6 });
      ejectQG(b, 1.6);
      return;
    }
    if (s.scint >= 3 && !multi()) { startMael(b); return; }
    if (s.bombard) { addScore(2500); ejectQG(b, 0.8); combo(); return; }
    if (s.medals >= 5 && !multi()) { startBombard(b); return; }
    if (s.rinforzi && !multi()) { startCounter(b); return; }
    const pts = addScore(2500);
    callout('QUARTIER GENERALE', RED, `+${pts}`);
    combo();
    ejectQG(b, 1.0);
  }

  // ------------------------------ battaglia aerea -----------------------------
  function startSky(b) {
    s.decollo = false;
    b.st = 'sky'; b.tb = 'low'; b.x = 221; b.y = 396; b.vx = 0; b.vy = 0;
    s.skyBall = b; s.skyFade = 1;
    callout('DECOLLO!', STEEL, 'BATTAGLIA AEREA', 3);
    snd.takeoff(); buzz(60);
    touchFlip.forEach((tf) => tf.clear());
    s.sky = createSkyBattle({
      level: s.level, snd,
      hooks: {
        score: (p) => { s.score += p; hooks.onScore?.(s.score); },
        boom: (size) => { if (size > 1.5) buzz(40); },
        buzz,
      },
    });
  }
  function endSky() {
    const res = s.sky.result;
    s.sky = null; s.skyFade = -1;
    const b = s.skyBall; s.skyBall = null;
    if (res.win) {
      const pts = addScore(10000 * s.level, false);
      callout('VITTORIA NEI CIELI', GOLD, `${res.kills} ABBATTUTI +${pts}`, 3);
      opProgress('sky');
    } else {
      callout(res.end === 'down' ? 'RIENTRO COL PARACADUTE' : 'RIENTRO ALLA BASE', KHAKI, `${res.kills} ABBATTUTI`, 2);
    }
    if (b) ejectQG(b, 1.0);
    s.save = Math.max(s.save, 5);
  }

  // ------------------------------ elementi della valle ------------------------
  function onPlatoon(i) {
    s.platoon[i] = false;
    const pts = addScore(600);
    floatPts(PLATOON[i].x + 24, PLATOON[i].y1, pts, GOLD);
    snd.soldier(i, PLATOON[i].x); sparks(PLATOON[i].x + 8, (PLATOON[i].y1 + PLATOON[i].y2) / 2, RED, 12);
    if (s.platoon.every((t) => !t)) {
      const p2 = addScore(5000);
      callout('PLOTONE ABBATTUTO', OLIVE, 'DECOLLO ACCESO: VAI ALLA PISTA', 2); snd.squadDown(70);
      s.decollo = true; snd.decolloLit();
      if (multi()) jackpot(70, 350);
      floatPts(110, 300, p2, GOLD);
      opProgress('platoon');
      combo();
      s.platoonReset = 1.5;
    }
  }

  function onTankHit(b) {
    const tk = s.tank;
    tk.flash = 0.15; tk.hp -= 1;
    snd.tankHit(tk.x); buzz(25); sparks(b.x, b.y, GOLD, 12, 260);
    if (tk.hp > 0) { const pts = addScore(1000); floatPts(tk.x, TANK_Y - 34, pts, RED); return; }
    // carro distrutto
    const pts = addScore(8000 * s.level);
    callout('CARRO DISTRUTTO!', RED, s.multiball || s.bombard ? `+${pts}` : `RINFORZI ACCESI AL QG +${pts}`, 2);
    snd.tankDestroyed(tk.x); buzz(120); s.shake = 0.6; flash(FIRE, 0.3);
    explode(tk.x, TANK_Y, 2.2);
    setTimeout(() => explode(tk.x + 12, TANK_Y - 6, 1.2), 350);
    tk.wreck = 9; tk.max = Math.min(6, tk.max + 1);
    if (multi()) jackpot(tk.x, TANK_Y); else s.rinforzi = true;
    opProgress('tank');
    combo();
  }

  function onRollover(i) {
    if (s.skillLive) {
      s.skillLive = false;
      if (i === s.skillLane) { const pts = addScore(10000, false); callout("TIRO D'ASSO!", GOLD, `+${pts}`, 2); snd.skillShot(); }
    }
    if (s.lanes[i]) { addScore(100); return; }
    s.lanes[i] = true; addScore(500); snd.rollover(i);
    if (s.lanes.every(Boolean)) {
      s.mult = Math.min(5, s.mult + 1); s.lanes = [false, false, false]; s.laneFlash = 1;
      addScore(2000);
      if (s.mult >= 3 && !multi()) {
        s.save = Math.max(s.save, 10);
        callout(`BATTERIE x${s.mult}`, OLIVE, 'PARACADUTE PRONTO 10 SECONDI');
      } else callout(`BATTERIE x${s.mult}`, OLIVE);
      snd.lanesComplete(s.mult);
    }
  }

  // ------------------------------ elementi della fortezza ---------------------
  function onDoorHit() {
    const d = s.door;
    d.hp -= 1; d.flash = 0.2;
    checkLoot('door', 215, DOOR.y + 20);
    snd.doorHit(d.hp); buzz(30); sparks(215, DOOR.y - SH, GOLD, 14, 240);
    if (d.hp > 0) { const pts = addScore(1500); floatPts(215, DOOR.y + 14 - SH, pts, GOLD); return; }
    d.open = true;
    const pts = addScore(10000 * s.level);
    callout('PORTONE SFONDATO!', FIRE, `CONQUISTA LA BANDIERA +${pts}`, 3);
    snd.doorBreach(); s.shake = 0.7; flash(FIRE, 0.4); buzz(120);
    explode(215, DOOR.y - SH, 2.4);
    explode(180, DOOR.y - 10 - SH, 1); explode(250, DOOR.y - 10 - SH, 1);
  }
  function onFlag(b) {
    const pts = addScore(25000 * s.level, false);
    callout('BANDIERA CONQUISTATA!', GOLD, `+${pts}`, 3);
    snd.flag(); buzz(100); flash(GOLD, 0.4);
    s.door = { hp: s.door.max + 2, max: Math.min(12, s.door.max + 2), flash: 0, open: false };
    holdBall(b, 'up', FLAG.x, FLAG.y, 2.2, { x: 215, y: DOOR.y + 22, vx: (Math.random() - 0.5) * 160, vy: 260 });
    opProgress('fort');
    if (multi()) jackpot(FLAG.x, FLAG.y, FLAG.y - SH);
    combo();
  }
  function onSentry(i) {
    s.sentries[i] = false;
    const tg = SENTRIES[i];
    const pts = addScore(700);
    floatPts(tg.x + tg.side * 26, tg.y1 - SH, pts, GOLD);
    snd.sentry(i, tg.x); sparks(tg.x + tg.side * 8, (tg.y1 + tg.y2) / 2 - SH, RED, 10);
    if (s.sentries.every((x) => !x)) {
      const p2 = addScore(6000);
      // le sentinelle non sparano piu': il portone perde due rinforzi
      if (!s.door.open) { s.door.hp = Math.max(1, s.door.hp - 2); s.door.flash = 0.3; }
      callout('SENTINELLE ELIMINATE', OLIVE, `PORTONE INDEBOLITO +${p2}`, 2);
      snd.squadDown(tg.x);
      s.sentryReset = 2;
    }
  }
  function onPowder(b) {
    s.powderFlash = 1;
    checkLoot('powder', POWDER.x, POWDER.y);
    if (s.scint >= 3 && !multi()) { snd.powder(); explode(POWDER.x, POWDER.y - SH, 2, true, [MAGENTA, VIOLET, CYAN]); startMael(b); return; }
    const pts = addScore(4000 * s.level);
    snd.powder(); buzz(90); s.shake = 0.6; flash(FIRE, 0.3);
    for (let i = 0; i < 4; i++) setTimeout(() => explode(POWDER.x - i * 26 + Math.random() * 10, POWDER.y - SH + Math.random() * 30, 1.2), i * 220);
    explode(POWDER.x, POWDER.y - SH, 1.8);
    if (!s.decollo) { s.decollo = true; callout('POLVERIERA SALTATA', FIRE, `DECOLLO ACCESO NELLA VALLE +${pts}`, 2); }
    else callout('POLVERIERA SALTATA', FIRE, `+${pts}`, 2);
    if (multi()) jackpot(POWDER.x, POWDER.y, POWDER.y - SH);
    holdBall(b, 'up', POWDER.x, POWDER.y, 1.2, { x: POWDER.x - 18, y: POWDER.y + 14, vx: -260 - Math.random() * 100, vy: 180 });
    combo();
  }

  // ------------------------------ circuiti, bottino e maelstrom -----------------
  function addScint(why) {
    if (s.mael) return;
    const before = s.scint;
    s.scint = Math.min(3, s.scint + 1);
    if (s.scint >= 3 && before < 3) {
      callout('MAELSTROM PRONTO', MAGENTA, '3 SCINTILLE: QG O POLVERIERA', 3);
      snd.maelReady(); flash(MAGENTA, 0.3); lightShow(1.5);
    } else if (s.scint > before) {
      snd.scint(s.scint);
      s.texts.push({ text: `SCINTILLA ${why}`, color: CYAN, x: 215, y: 520, life: 1.3 });
    }
  }
  function onPonte(b) {
    b.st = 'ponte'; b.rt = 0;
    const pts = addScore(4000 * repeatFactor('ponte'));
    callout('CIRCUITO DEL PONTE', CYAN, `GIRO DELLA MORTE +${pts}`);
    snd.circuit(0); buzz(20); shotLit('ponte'); lightShow(0.8);
    if (multi()) jackpot(124, 392);
    addScint('PONTE');
    combo();
  }
  function onRonda(b) {
    b.st = 'ronda'; b.rt = 0;
    const pts = addScore(4500 * repeatFactor('ronda'));
    callout('CAMMINO DI RONDA', MAGENTA, `+${pts}  ASSEDIO +5`);
    s.fortT += 5;
    snd.circuit(1); buzz(20); shotLit('ronda');
    checkLoot('ronda', 95, 392);
    addScint('RONDA');
    combo();
  }
  function onTorre(b) {
    b.st = 'torre'; b.rt = 0;
    s.spin2.v = 16 + Math.random() * 8;
    const pts = addScore(5000 * repeatFactor('torre'));
    callout('LA TORRE', VIOLET, `SPIRALE +${pts}  ASSEDIO +5`);
    s.fortT += 5;
    snd.circuit(2); buzz(20); shotLit('torre');
    checkLoot('torre', 325, 392);
    addScint('TORRE');
    combo();
  }
  function onAmmo(i) {
    s.ammo[i] = false;
    const t = AMMO[i];
    const pts = addScore(800);
    floatPts((t.x1 + t.x2) / 2, t.y - 20 - SH, pts, GOLD);
    snd.ammo(i); sparks((t.x1 + t.x2) / 2, t.y - SH, GOLD, 10);
    if (s.ammo.every((x) => !x)) {
      const p2 = addScore(7000);
      callout('MUNIZIONI RECUPERATE', GOLD, `+${p2}`, 2);
      snd.ammoDone(); lightShow(1);
      explode(215, t.y - SH, 1, false, [GOLD, LIME, CYAN]);
      checkLoot('ammo', 215, t.y);
      addScint('MUNIZIONI');
      s.ammoReset = 2;
    }
  }
  // BOTTINO DI GUERRA: un tiro della fortezza si accende d'oro per 12 secondi
  function checkLoot(key, x, y) {
    if (!s.loot || s.loot.shot !== key) return;
    const pts = addScore(12000 * s.level, false);
    callout('BOTTINO DI GUERRA!', GOLD, `+${pts}`, 2);
    snd.loot(); buzz(60); lightShow(1.5); flash(GOLD, 0.2);
    explode(x, y - SH, 1.2, false, [GOLD, '#ffffff', LIME]);
    s.lootLast = key; s.loot = null; s.lootNext = 3;
  }
  function startMael(b) {
    s.mael = { t: 35, mult: 1, jps: 0, total: 0, lastJp: -9 };
    s.scint = 0; s.save = 15; s.rinforzi = false;
    callout('MAELSTROM!', MAGENTA, '6 PALLINE NEL VORTICE DI FUOCO', 3);
    snd.maelstrom(); buzz(200); flash(MAGENTA, 0.6); s.shake = 0.8; lightShow(4);
    for (let i = 0; i < 8; i++) explode(VORTEX.x + Math.cos(i) * 90, VORTEX.y + Math.sin(i) * 90, 1, false, [MAGENTA, VIOLET, CYAN, FIRE]);
    if (b.tb === 'up' || b.tb === 'path') {
      Object.assign(b, { st: 'pipe', tb: 'path', rt: 0 });
      snd.fortressDown();
    } else ejectQG(b, 1.0);
    // le altre cinque palline escono dal vortice, una alla volta, girando
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      const nb = { trail: [], rt: 0 };
      holdBall(nb, 'low', VORTEX.x, VORTEX.y, 1.0 + i * 0.45, {
        x: VORTEX.x + Math.cos(a) * 34, y: VORTEX.y + Math.sin(a) * 34,
        vx: -Math.sin(a) * 620 + Math.cos(a) * 260, vy: Math.cos(a) * 620 + Math.sin(a) * 260,
      }, 'vortex');
      s.balls.push(nb);
    }
  }
  function endMael() {
    const m = s.mael;
    s.mael = null;
    callout('FINE MAELSTROM', MAGENTA, `${m.jps} JACKPOT  +${m.total}`, 3);
    snd.maelEnd();
    explode(VORTEX.x, VORTEX.y, 2.2, true, [MAGENTA, VIOLET, CYAN, GOLD]);
    const left = s.balls.filter((b) => b.st !== 'gone');
    if (left.length > 1) { s.multiball = true; s.multiT = 20; s.jackpot = 10000; }
  }
  // il vortice: trascina le palline in tondo verso il centro; chi passa nel cuore fa jackpot e viene sparata fuori
  function vortexPull(b, dt) {
    const dx = b.x - VORTEX.x; const dy = b.y - VORTEX.y; const d = Math.hypot(dx, dy);
    if (d > VORTEX.r || d < 1) return;
    const k = 1 - d / VORTEX.r;
    const tang = 1700 * k; const rad = 650 * k;
    b.vx += (-dy / d * tang - dx / d * rad) * dt;
    b.vy += (dx / d * tang - dy / d * rad) * dt;
    if (d < VORTEX.core && (b.vgate ?? -9) < s.t) {
      b.vgate = s.t + 0.9;
      const m = s.mael;
      if (s.t - m.lastJp > 0.35) {
        m.lastJp = s.t;
        const pts = addScore(1500 * s.level * m.mult, false);
        m.jps += 1; m.total += pts;
        callout(`MAELSTROM x${m.mult}`, RAINBOW[m.jps % RAINBOW.length], `JACKPOT +${pts}`, 2);
        snd.maelJackpot(m.mult); buzz(40); lightShow(0.6);
        explode(VORTEX.x, VORTEX.y, 1.1, false, [RAINBOW[m.jps % 8], RAINBOW[(m.jps + 3) % 8], '#ffffff']);
        m.mult = Math.min(5, m.mult + 1);
      }
      const a = Math.random() * TAU;
      b.x = VORTEX.x + Math.cos(a) * (VORTEX.core + 4); b.y = VORTEX.y + Math.sin(a) * (VORTEX.core + 4);
      b.vx = Math.cos(a) * 900; b.vy = Math.sin(a) * 900 - 200;
    }
  }

  function loseBall() {
    const bonus = addScore(s.bonus, true);
    s.bonus = 0;
    s.ballsLeft -= 1; hooks.onLives?.(s.ballsLeft);
    s.shake = 0.4; buzz(80);
    s.mult = 1; s.lanes = [false, false, false];
    s.combo = { n: 0, t: -9 }; s.mael = null; s.loot = null;
    if (s.ballsLeft <= 0) { s.over = true; callout('FINE DELLA GUERRA', RED, `BONUS +${bonus}`, 3); snd.gameOver(); hooks.onGameOver?.(s.score); return; }
    callout(`BONUS +${bonus}`, AMBER, `PALLINE ${s.ballsLeft}`, 3); snd.drain();
    s.drained = 1.6;
  }

  function drain(b) {
    b.st = 'gone';
    if (s.save > 0) {
      callout('PARACADUTE', STEEL, 'PALLINA SALVATA');
      snd.save();
      if (multi()) ejectQG(b, 0.5); else { s.save = 0; laneBall(); }
      if (multi()) b.st = 'held';
      return;
    }
    const left = s.balls.filter((x) => x.st !== 'gone' && x !== b);
    if (left.length) {
      if (left.length === 1) {
        if (s.mael) endMael();
        if (s.bombard) { s.bombard = false; callout('FINE BOMBARDAMENTO', RED, `${s.bombJackpots} JACKPOT`, 2); snd.multiballEnd(); }
        if (s.multiball) { s.multiball = false; callout('FINE CONTRATTACCO', AMBER); snd.multiballEnd(); }
        s.spent = false;
      }
      return;
    }
    s.multiball = false; s.bombard = false; s.mael = null; s.spent = false;
    loseBall();
  }

  // ------------------------------ fisica ------------------------------------
  function collideSeg(b, sg) {
    if (sg.kind === 'gate' && b.st === 'lane') return;
    const [cx, cy] = closest(b.x, b.y, sg.x1, sg.y1, sg.x2, sg.y2);
    let dx = b.x - cx; let dy = b.y - cy;
    const d = Math.hypot(dx, dy);
    if (d >= R || d === 0) return;
    dx /= d; dy /= d;
    b.x = cx + dx * R; b.y = cy + dy * R;
    const vn = b.vx * dx + b.vy * dy;
    if (vn < 0) {
      b.vx -= 1.45 * vn * dx; b.vy -= 1.45 * vn * dy;
      if (sg.kind === 'sling' && -vn > 80) {
        b.vx += dx * 520; b.vy += dy * 520;
        addScore(50); s.bonus += 50; snd.sling(cx); sparks(cx, b.tb === 'up' ? cy - SH : cy, RED, 8);
      }
    }
  }

  // bersagli verticali (plotone e sentinelle)
  function collideTargets(b, list, up, onHit) {
    list.forEach((tg, i) => {
      if (!up[i]) return;
      const [cx, cy] = closest(b.x, b.y, tg.x, tg.y1, tg.x, tg.y2);
      const dx = b.x - cx; const dy = b.y - cy; const d = Math.hypot(dx, dy);
      if (d >= R + 3 || d === 0) return;
      const nx = dx / d; const ny = dy / d;
      b.x = cx + nx * (R + 3); b.y = cy + ny * (R + 3);
      const vn = b.vx * nx + b.vy * ny;
      if (vn < 0) { b.vx -= 1.5 * vn * nx; b.vy -= 1.5 * vn * ny; }
      onHit(i);
    });
  }

  function collideFlipper(b, f, st) {
    const tx = f.px + Math.cos(st.angle) * FLIP_LEN; const ty = f.py + Math.sin(st.angle) * FLIP_LEN;
    const [cx, cy] = closest(b.x, b.y, f.px, f.py, tx, ty);
    let dx = b.x - cx; let dy = b.y - cy;
    const d = Math.hypot(dx, dy);
    const min = R + FLIP_R;
    if (d >= min || d === 0) return;
    dx /= d; dy /= d;
    b.x = cx + dx * min; b.y = cy + dy * min;
    const svx = -st.omega * (cy - f.py); const svy = st.omega * (cx - f.px);
    const rvx = b.vx - svx; const rvy = b.vy - svy;
    const vn = rvx * dx + rvy * dy;
    if (vn < 0) { b.vx = svx + rvx - 1.3 * vn * dx; b.vy = svy + rvy - 1.3 * vn * dy; }
  }

  function collideBumpers(b, list, flashes, onHit) {
    list.forEach((bm, i) => {
      const dx = b.x - bm.x; const dy = b.y - bm.y; const d = Math.hypot(dx, dy);
      if (d < bm.r + R && d > 0) {
        const nx = dx / d; const ny = dy / d;
        b.x = bm.x + nx * (bm.r + R); b.y = bm.y + ny * (bm.r + R);
        const out = Math.max(560, Math.hypot(b.vx, b.vy) * 0.9);
        b.vx = nx * out; b.vy = ny * out;
        if (flashes[i] <= 0.05) onHit(i, bm, nx, ny);
        flashes[i] = 0.12;
      }
    });
  }

  // carro: capsula (segmento con raggio) che si muove sul binario
  function collideTank(b) {
    const tk = s.tank;
    if (tk.wreck > 0) return;
    const [cx, cy] = closest(b.x, b.y, tk.x - 18, TANK_Y, tk.x + 18, TANK_Y);
    let dx = b.x - cx; let dy = b.y - cy;
    const d = Math.hypot(dx, dy);
    const min = R + 13;
    if (d >= min || d === 0) return;
    dx /= d; dy /= d;
    b.x = cx + dx * min; b.y = cy + dy * min;
    const tvx = tk.dir * tk.speed;
    const rvx = b.vx - tvx; const rvy = b.vy;
    const vn = rvx * dx + rvy * dy;
    if (vn < 0) {
      b.vx = tvx + rvx - 1.6 * vn * dx; b.vy = rvy - 1.6 * vn * dy;
      if (-vn > 160 && tk.flash <= 0.02) onTankHit(b);
    }
  }

  function stepLow(b, dt, py) {
    if (s.mael && b.st === 'play') vortexPull(b, dt);
    for (const sg of LOW.segs) collideSeg(b, sg);
    collideTargets(b, PLATOON, s.platoon, onPlatoon);
    collideTank(b);
    collideBumpers(b, BUNKERS, s.bumpFlash, (i, bm, nx, ny) => {
      const pts = addScore(s.bombard ? 300 : 120); s.bonus += 100; s.bumpHits += 1;
      floatPts(bm.x, bm.y - 34, pts, s.bombard ? RED : AMBER);
      snd.bunker(i, bm.x, s.bombard); buzz(10); sparks(bm.x + nx * bm.r, bm.y + ny * bm.r, GOLD, 10);
      if (s.bumpHits % 25 === 0) { const p2 = addScore(5000); callout('BUNKER CONQUISTATI', AMBER, `+${p2}`); }
    });
    if (b.st === 'lane' && b.y < 215) b.st = 'play';
    if (b.st !== 'play') return;
    if (b.x > 362 && b.x < LANE_X && b.y > 290 && b.y < 385 && b.vy < -420) { onOrbit(b, false); return; }
    if (b.x > 22 && b.x < 56 && b.y > 300 && b.y < 440 && b.vy < -420) { onOrbit(b, true); return; }
    const up = py >= RAMP_MOUTH.y2 - 4 && b.y < RAMP_MOUTH.y2 && b.vy < -320;
    if (up && b.x > RAMP_MOUTH.x1 && b.x < RAMP_MOUTH.x2) { onRamp(b); return; }
    if (up && b.x > TUNNEL_MOUTH.x1 && b.x < TUNNEL_MOUTH.x2) { onTunnel(b); return; }
    if (up && b.x > PONTE_MOUTH.x1 && b.x < PONTE_MOUTH.x2) { onPonte(b); return; }
    if (Math.hypot(b.x - QG.x, b.y - QG.y) < QG.r - 2) { onQG(b); return; }
    ROLLOVERS.forEach((r, i) => {
      const inside = Math.abs(b.x - r.x) < 16 && Math.abs(b.y - r.y) < 14;
      if (inside && !b[`ro${i}`]) onRollover(i);
      b[`ro${i}`] = inside;
    });
    if (b.y > SH + 20) drain(b);
  }

  function stepUp(b, py) {
    for (const sg of UP.segs) collideSeg(b, sg);
    collideTargets(b, SENTRIES, s.sentries, onSentry);
    // casse di munizioni (bersagli orizzontali)
    AMMO.forEach((t, i) => {
      if (!s.ammo[i]) return;
      const [cx, cy] = closest(b.x, b.y, t.x1, t.y, t.x2, t.y);
      let dx = b.x - cx; let dy = b.y - cy; const d = Math.hypot(dx, dy);
      if (d >= R + 4 || d === 0) return;
      dx /= d; dy /= d;
      b.x = cx + dx * (R + 4); b.y = cy + dy * (R + 4);
      const vn = b.vx * dx + b.vy * dy;
      if (vn < 0) { b.vx -= 1.5 * vn * dx; b.vy -= 1.5 * vn * dy; }
      onAmmo(i);
    });
    // portone (finche' e' chiuso)
    if (!s.door.open) {
      const [cx, cy] = closest(b.x, b.y, DOOR.x1, DOOR.y, DOOR.x2, DOOR.y);
      let dx = b.x - cx; let dy = b.y - cy; const d = Math.hypot(dx, dy);
      if (d < R + 4 && d > 0) {
        dx /= d; dy /= d;
        b.x = cx + dx * (R + 4); b.y = cy + dy * (R + 4);
        const vn = b.vx * dx + b.vy * dy;
        if (vn < 0) { b.vx -= 1.5 * vn * dx; b.vy -= 1.5 * vn * dy; if (-vn > 150 && s.door.flash <= 0.02) onDoorHit(); }
      }
    }
    collideBumpers(b, CANNONS, s.canFlash, (i, bm, nx, ny) => {
      const pts = addScore(150); s.bonus += 120;
      floatPts(bm.x, bm.y - 34 - SH, pts, KHAKI);
      snd.cannon(i, bm.x); buzz(12); sparks(bm.x + nx * bm.r, bm.y + ny * bm.r - SH, GOLD, 10);
      s.smoke.push({ x: bm.x, y: bm.y - SH, r: 8, life: 1, max: 1.5 });
    });
    if (b.st !== 'play') return;
    const up = py >= RONDA_MOUTH.y2 - 4 && b.y < RONDA_MOUTH.y2 && b.vy < -320;
    if (up && b.x > RONDA_MOUTH.x1 && b.x < RONDA_MOUTH.x2) { onRonda(b); return; }
    if (up && b.x > TORRE_MOUTH.x1 && b.x < TORRE_MOUTH.x2) { onTorre(b); return; }
    if (s.door.open && Math.hypot(b.x - FLAG.x, b.y - FLAG.y) < FLAG.r - 1) { onFlag(b); return; }
    if (Math.hypot(b.x - POWDER.x, b.y - POWDER.y) < POWDER.r - 2) { onPowder(b); return; }
    // tra le palette: giu' nel tubo, si torna nella valle
    if (b.y > SH + 20) {
      Object.assign(b, { st: 'pipe', tb: 'path', rt: 0 });
      snd.fortressDown();
      callout('RITORNO ALLA VALLE', STEEL, '', 0);
    }
  }

  function stepBall(b, dt) {
    if (b.st === 'lane' && b.y > BALL_HOME.y - 2 && Math.abs(b.vy) < 30) { b.vy = 0; b.y = BALL_HOME.y; return; }
    b.vy += GRAVITY * dt;
    b.vx *= 0.9997; b.vy *= 0.9997;
    const v = Math.hypot(b.vx, b.vy);
    if (v > MAX_V) { b.vx *= MAX_V / v; b.vy *= MAX_V / v; }
    const py = b.y;
    b.x += b.vx * dt; b.y += b.vy * dt;
    FLIPPERS.forEach((f, i) => collideFlipper(b, f, s.flip[i]));
    if (b.tb === 'up') stepUp(b, py); else stepLow(b, dt, py);
  }

  function collideBalls(list) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i]; const c = list[j];
        if (a.tb !== c.tb) continue;
        const dx = c.x - a.x; const dy = c.y - a.y; const d = Math.hypot(dx, dy);
        if (d === 0 || d >= R * 2) continue;
        const nx = dx / d; const ny = dy / d; const push = (R * 2 - d) / 2;
        a.x -= nx * push; a.y -= ny * push; c.x += nx * push; c.y += ny * push;
        const rv = (c.vx - a.vx) * nx + (c.vy - a.vy) * ny;
        if (rv < 0) { a.vx += rv * nx; a.vy += rv * ny; c.vx -= rv * nx; c.vy -= rv * ny; }
      }
    }
  }

  // ------------------------------ aggiornamento -------------------------------
  function updateEffects(dt) {
    for (const f of s.fx) {
      f.life -= dt;
      if (f.kind === 'spark') { f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 0.97; f.vy *= 0.97; }
      else f.r += (f.max - f.r) * Math.min(1, dt * 10);
    }
    s.fx = s.fx.filter((f) => f.life > 0);
    for (const m of s.smoke) { m.life -= dt; m.y -= 22 * dt; m.r += 10 * dt; }
    s.smoke = s.smoke.filter((m) => m.life > 0);
    for (const g of s.rings) { g.life -= dt; g.r += (g.max - g.r) * Math.min(1, dt * 12); }
    s.rings = s.rings.filter((g) => g.life > 0);
    for (const sc of s.scorch) sc.life -= dt;
    s.scorch = s.scorch.filter((sc) => sc.life > 0);
    for (const tx of s.texts) { tx.life -= dt; tx.y -= 40 * dt; }
    s.texts = s.texts.filter((tx) => tx.life > 0);
    if (s.banner) { s.banner.life -= dt; if (s.banner.life <= 0) s.banner = null; }
    // colpi del carro e bombe del bombardamento (solo scena)
    for (const sh of s.shells) { sh.t -= dt; if (sh.t <= 0) { sh.done = true; explode(sh.x, sh.y, sh.size, true); } }
    s.shells = s.shells.filter((sh) => !sh.done);
  }

  function update(dt) {
    s.t += dt;
    snd.setMode(s.sky ? 'sky' : s.mael ? 'maelstrom' : s.bombard ? 'bombard' : s.multiball ? 'multiball' : s.camY < -SH / 2 ? 'fortress' : 'normal');
    s.show = Math.max(0, s.show - dt);
    for (const k of Object.keys(s.shotFlash)) s.shotFlash[k] = Math.max(0, s.shotFlash[k] - dt);
    // vortice: scintille che vengono risucchiate (anche quando e' solo "pronto", piu' deboli)
    if (s.mael || s.scint >= 3) {
      const n = s.mael ? 3 : 0.6;
      if (Math.random() < dt * 30 * n) {
        const a = Math.random() * TAU; const r = VORTEX.r * (0.7 + Math.random() * 0.4);
        s.vortex.push({ a, r, life: 1.2, c: RAINBOW[Math.floor(Math.random() * 8)] });
      }
    }
    for (const v of s.vortex) { v.a += dt * (4 + 120 / Math.max(10, v.r)); v.r -= dt * 110; v.life -= dt; }
    s.vortex = s.vortex.filter((v) => v.life > 0 && v.r > 4);
    snd.tick(dt);
    s.shake = Math.max(0, s.shake - dt);
    if (s.flash) { s.flash.life -= dt; if (s.flash.life <= 0) s.flash = null; }
    updateEffects(dt);
    if (s.skyFade > 0) s.skyFade = Math.max(0, s.skyFade - dt * 1.6);
    if (s.skyFade < 0) s.skyFade = Math.min(0, s.skyFade + dt * 1.6);

    // ---------------- battaglia aerea: il tavolo resta fermo
    if (s.sky) {
      const kb = input.wasPressed('Space', 'ArrowDown', 'Enter', 'ArrowUp') || s.touchBomb;
      s.touchBomb = false;
      // barra touch: ai lati si vira, al centro la BOMBA con le bombe rimaste
      const bombs = s.sky.state?.bombs ?? 0;
      padState({ mode: 'center', l: 'VIRA', r: 'VIRA', label: 'BOMBA', count: bombs, max: Math.max(4, bombs), off: bombs <= 0, sub: bombs <= 0 ? 'ESAURITE' : '', color: '#ff7a1a' });
      s.sky.update(dt, {
        left: input.isDown('ArrowLeft', 'KeyZ', 'KeyA', 'ShiftLeft') || touchFlip[0].size > 0,
        right: input.isDown('ArrowRight', 'KeyM', 'KeyD', 'ShiftRight', 'Slash') || touchFlip[1].size > 0,
        bomb: kb,
      });
      if (s.sky.done) endSky();
      input.endFrame();
      return;
    }

    s.save = Math.max(0, s.save - dt);
    s.laneFlash = Math.max(0, s.laneFlash - dt);
    s.qgFlash = Math.max(0, s.qgFlash - dt);
    s.powderFlash = Math.max(0, s.powderFlash - dt);
    s.tunnelFlash = Math.max(0, s.tunnelFlash - dt * 1.5);
    s.door.flash = Math.max(0, s.door.flash - dt);
    if (s.platoonReset > 0) { s.platoonReset -= dt; if (s.platoonReset <= 0) s.platoon = [true, true, true, true]; }
    if (s.sentryReset > 0) { s.sentryReset -= dt; if (s.sentryReset <= 0) s.sentries = SENTRIES.map(() => true); }
    for (let i = 0; i < 3; i++) { s.bumpFlash[i] = Math.max(0, s.bumpFlash[i] - dt); s.canFlash[i] = Math.max(0, s.canFlash[i] - dt); }
    if (s.ammoReset > 0) { s.ammoReset -= dt; if (s.ammoReset <= 0) s.ammo = [true, true, true]; }
    // maelstrom a tempo
    if (s.mael) { s.mael.t -= dt; if (s.mael.t <= 0) endMael(); }
    // bottino: solo quando la pallina e' nella fortezza
    if (s.balls.some((b) => b.tb === 'up')) {
      if (s.loot) { s.loot.t -= dt; if (s.loot.t <= 0) { s.lootLast = s.loot.shot; s.loot = null; s.lootNext = 2; } }
      else {
        s.lootNext -= dt;
        if (s.lootNext <= 0) {
          const opts = LOOT_SHOTS.filter((k) => k !== s.lootLast && !(k === 'door' && s.door.open));
          s.loot = { shot: opts[Math.floor(Math.random() * opts.length)], t: 12 };
          snd.lootLit();
        }
      }
    }
    // spinner della torre
    if (s.spin2.v > 0.3) {
      s.spin2.a += s.spin2.v * dt * TAU; s.spin2.acc += s.spin2.v * dt;
      s.spin2.v *= Math.exp(-dt * 0.9);
      while (s.spin2.acc >= 1) { s.spin2.acc -= 1; addScore(250); snd.spinner(s.spin2.v); }
    } else s.spin2.v = 0;

    // carro armato: pattuglia, punta la pallina e ogni tanto fa fuoco sul campo
    const tk = s.tank;
    tk.flash = Math.max(0, tk.flash - dt); tk.muzzle = Math.max(0, tk.muzzle - dt);
    if (tk.wreck > 0) {
      tk.wreck -= dt;
      if (Math.random() < dt * 3) s.smoke.push({ x: tk.x + (Math.random() - 0.5) * 30, y: TANK_Y, r: 6, life: 1.4, max: 2 });
      if (tk.wreck <= 0) { tk.hp = tk.max; tk.x = TANK_X0; tk.dir = 1; callout('NUOVO CARRO NEMICO', RED, `CORAZZA ${tk.max}`); }
      tk.speed = 0;
    } else {
      tk.speed = (multi() ? 70 : 42) + s.level * 4;
      tk.x += tk.dir * tk.speed * dt;
      if (tk.x > TANK_X1) { tk.x = TANK_X1; tk.dir = -1; }
      if (tk.x < TANK_X0) { tk.x = TANK_X0; tk.dir = 1; }
      const target = s.balls.find((b) => b.tb === 'low' && b.st === 'play');
      const want = target ? Math.atan2(target.y - TANK_Y, target.x - tk.x) : Math.PI / 2;
      let da = want - tk.aim; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
      tk.aim += Math.max(-dt * 2, Math.min(dt * 2, da));
      tk.fire -= dt;
      if (tk.fire <= 0 && s.camY > -100) {
        tk.fire = 6 + Math.random() * 4; tk.muzzle = 0.15;
        const d = 80 + Math.random() * 200;
        const hx = Math.max(40, Math.min(380, tk.x + Math.cos(tk.aim) * d)); const hy = Math.max(200, Math.min(640, TANK_Y + Math.sin(tk.aim) * d));
        s.shells.push({ x: hx, y: hy, t: 0.25, size: 0.8 });
        snd.cannon(1, tk.x);
      }
    }
    // bombardamento: bombe che cadono ovunque nella valle (solo scena, i jackpot li fanno i tiri)
    if (s.multiball) {
      // il contrattacco dura 45 secondi: poi le palline restano in gioco ma senza jackpot
      s.multiT -= dt;
      if (s.multiT <= 0) { s.multiball = false; s.spent = true; callout('FINE CONTRATTACCO', AMBER, 'PALLINE SUPERSTITI IN GIOCO', 2); snd.multiballEnd(); }
    }
    if (s.bombard) {
      // dopo 40 secondi cessa il bombardamento: le palline rimaste continuano come contrattacco
      s.bombardT -= dt;
      if (s.bombardT <= 0) {
        s.bombard = false; s.multiball = true; s.multiT = 20; s.jackpot = 10000;
        callout('CESSATE IL FUOCO', RED, `${s.bombJackpots} JACKPOT - SI CONTINUA`, 2); snd.multiballEnd();
      }
      s.bombsT -= dt;
      if (s.bombsT <= 0) { s.bombsT = 0.7 + Math.random() * 0.6; s.shells.push({ x: 50 + Math.random() * 330, y: 200 + Math.random() * 420, t: 0.6, size: 1, bomb: true }); }
    }
    // spinner del radar
    if (s.spin.v > 0.3) {
      s.spin.a += s.spin.v * dt * TAU; s.spin.acc += s.spin.v * dt;
      s.spin.v *= Math.exp(-dt * 0.9);
      while (s.spin.acc >= 1) { s.spin.acc -= 1; addScore(200); snd.spinner(s.spin.v); }
    } else s.spin.v = 0;

    if (s.over) { input.endFrame(); return; }
    if (s.drained > 0) {
      s.drained -= dt;
      if (s.drained <= 0) { s.balls = []; s.saveGiven = false; s.comboMedal = false; laneBall(); }
      input.endFrame();
      return;
    }
    if (!s.balls.length) laneBall();

    // palette (premendo si spostano le batterie accese)
    const inFort = s.balls.some((b) => b.tb === 'up');
    if (inFort && s.fortT > 0) {
      s.fortT -= dt;
      if (s.fortT <= 0) { callout('RITIRATA!', RED, 'ARRIVANO I RINFORZI NEMICI', 2); snd.offensive(); }
    }
    const retreat = inFort && s.fortT <= 0;
    FLIPPERS.forEach((f, i) => {
      const st = s.flip[i];
      const held = retreat ? false : i === 0
        ? input.isDown('ArrowLeft', 'KeyZ', 'ShiftLeft') || touchFlip[0].size > 0
        : input.isDown('ArrowRight', 'KeyM', 'ShiftRight', 'Slash') || touchFlip[1].size > 0;
      if (held && !st.held) {
        snd.flipper(i);
        const l = s.lanes;
        s.lanes = i === 0 ? [l[1], l[2], l[0]] : [l[2], l[0], l[1]];
      }
      st.held = held;
    });

    // molla di lancio
    const launchHeld = input.isDown('Space', 'ArrowDown', 'Enter') || touchLaunch.size > 0;
    const laneB = s.balls.find((b) => b.st === 'lane' && b.y >= BALL_HOME.y - 2 && Math.abs(b.vy) < 30);
    if (laneB && launchHeld) { s.charging = true; s.charge = Math.min(1, s.charge + dt * 1.2); snd.charge(s.charge); }
    else if (s.charging) {
      s.charging = false;
      if (laneB) {
        laneB.vy = -(1320 + 360 * s.charge);
        if (!multi() && !s.saveGiven) { s.save = 7; s.saveGiven = true; }
        snd.launch(s.charge); buzz(20);
        sparks(BALL_HOME.x, BALL_HOME.y, GOLD, 10, 160);
      } else snd.chargeStop();
      s.charge = 0;
    }
    padLaunch(laneB);

    // palline ferme nelle buche o lungo i percorsi
    for (const b of s.balls) {
      if (b.st === 'held') {
        b.hold -= dt;
        if (b.hold <= 0) {
          Object.assign(b, { st: 'play' }, b.out);
          if (b.sound === 'vortex') { snd.vortexBall(); sparks(b.x, b.y, MAGENTA, 14, 260); } else snd.eject();
        }
      } else if (b.st === 'ramp') {
        b.rt += dt / RAMP_BACK_TIME;
        const [x, y] = rampBackPoint(Math.min(1, b.rt));
        b.x = x; b.y = y;
        if (b.rt >= 1) { b.st = 'play'; b.vx = 70; b.vy = 260; }
      } else if (b.st === 'rampUp') {
        b.rt += dt / RAMP_UP_TIME;
        const [x, y] = rampUpPoint(Math.min(1, b.rt));
        b.x = x; b.y = y; // coordinate del mondo
        if (b.rt >= 1) arriveFortress(b);
      } else if (b.st === 'pipe') {
        b.rt += dt / PIPE_TIME;
        const [x, y] = pipePoint(Math.min(1, b.rt));
        b.x = x; b.y = y;
        if (b.rt >= 1) Object.assign(b, { st: 'play', tb: 'low', vx: 0, vy: 240 });
      } else if (b.st === 'orbit') {
        b.rt += dt / ORBIT_TIME;
        const f = Math.min(1, b.rt);
        const [x, y] = orbitPoint(b.rev ? 1 - f : f);
        b.x = x; b.y = y;
        if (b.rt >= 1) { b.st = 'play'; if (b.rev) { b.vx = 0; b.vy = 300; } else { b.vx = 20; b.vy = 420; } }
      } else if (b.st === 'ponte' || b.st === 'ronda' || b.st === 'torre') {
        const [pt, time, out] = b.st === 'ponte' ? [pontePoint, PONTE_TIME, PONTE_OUT]
          : b.st === 'ronda' ? [rondaPoint, RONDA_TIME, { vx: -110, vy: 220 }] : [torrePoint, TORRE_TIME, { vx: 110, vy: 220 }];
        b.rt += dt / time;
        const [x, y] = pt(Math.min(1, b.rt));
        b.x = x; b.y = y;
        if (b.rt >= 1) { Object.assign(b, { st: 'play' }, out); snd.railOut(); }
      } else if (b.st === 'tunnel') {
        b.rt += dt / TUNNEL_TIME;
        if (b.rt >= 1) {
          b.st = 'play'; b.x = TUNNEL_OUT.x; b.y = TUNNEL_OUT.y;
          b.vx = (Math.random() - 0.5) * 360; b.vy = 80;
          s.tunnelFlash = 1; sparks(TUNNEL_OUT.x, TUNNEL_OUT.y, STEEL, 14, 200); snd.tunnelOut();
        }
      }
    }

    const sub = dt / SUBSTEPS;
    for (let k = 0; k < SUBSTEPS; k++) {
      FLIPPERS.forEach((f, i) => {
        const st = s.flip[i];
        const target = st.held ? f.up : f.rest;
        const speed = st.held ? 20 : 11;
        const diff = target - st.angle;
        const stepA = Math.sign(diff) * Math.min(Math.abs(diff), speed * sub);
        st.angle += stepA; st.omega = stepA / sub;
      });
      const moving = s.balls.filter((b) => b.st === 'play' || b.st === 'lane');
      for (const b of moving) stepBall(b, sub);
      if (moving.length > 1) collideBalls(moving.filter((b) => b.st === 'play'));
      if (s.over || s.drained > 0 || s.sky) break;
    }
    s.balls = s.balls.filter((b) => b.st !== 'gone');
    for (const b of s.balls) {
      const y = b.tb === 'path' ? b.y : wy(b);
      b.trail.push({ x: b.x, y }); if (b.trail.length > 8) b.trail.shift();
    }

    // telecamera: segue la pallina tra i piani (la fortezza sta sopra la valle)
    const focus = s.balls.find((b) => b.st === 'rampUp' || b.st === 'pipe')
      || s.balls.find((b) => b.tb === 'up' && b.st !== 'gone');
    let camT = 0;
    if (focus) camT = focus.tb === 'path' ? Math.max(-SH, Math.min(0, focus.y - 420)) : -SH;
    s.camY += (camT - s.camY) * Math.min(1, dt * (focus && focus.tb === 'path' ? 7 : 5));
    if (Math.abs(camT - s.camY) < 0.5) s.camY = camT;
    input.endFrame();
  }

  // ------------------------------ rendering ---------------------------------
  function renderValley(blink) {
    ctx.drawImage(valleyImage(), 0, 0);
    for (const sc of s.scorch) {
      if (sc.y < 0) continue;
      ctx.globalAlpha = Math.min(0.6, sc.life / 8); ctx.fillStyle = '#050403';
      ctx.beginPath(); ctx.arc(sc.x, sc.y, sc.r, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    drawSearchlights(ctx, s.t, s.bombard || s.offensive);
    drawFires(ctx, s.t);

    if (s.mael || s.scint >= 3) drawVortex(ctx, s.t, s.mael ? 1 : 0.25, s.vortex);
    // batterie in alto (quella del tiro d'asso lampeggia)
    ROLLOVERS.forEach((r, i) => {
      const on = s.lanes[i] || (s.laneFlash > 0 && blink) || (s.skillLive && i === s.skillLane && blink) || s.show > 0;
      drawInsert(ctx, r.x, r.y, s.show > 0 ? RAINBOW[(i * 3 + Math.floor(s.t * 10)) % 8] : [CYAN, MAGENTA, LIME][i], on, 'dot', 1.4);
    });
    label(ctx, `x${s.mult}`, 226, 66, s.mult > 1 ? OLIVE : '#4a5a32', 9, 'center');

    // QG nemico: il colore dice cosa succede se ci entri
    let hot = null;
    if (s.offensive) hot = ['OFFENSIVA', RED];
    else if (s.bombard) hot = ['JACKPOT', RED];
    else if (s.medals >= 5 && !s.multiball) hot = ['BOMBARDA', RED];
    else if (s.rinforzi && !s.multiball) hot = ['RINFORZI', GOLD];
    else if (s.extraLit) hot = ['EXTRA', OLIVE];
    hole(ctx, QG, hot ? hot[1] : RED, Boolean(hot), blink, s.qgFlash > 0);
    if (hot && blink) label(ctx, hot[0], QG.x, QG.y - 30, hot[1], 7, 'center');

    // radar (spinner) all'ingresso della trincea
    const sh = Math.abs(Math.cos(s.spin.a));
    ctx.save(); if (s.spin.v > 1) glow(ctx, OLIVE, 12);
    ctx.fillStyle = s.spin.v > 1 ? '#e8ffc0' : '#4a6a2a';
    ctx.fillRect(SPINNER.x - 13, SPINNER.y - 1 - sh * 5, 26, 2 + sh * 10);
    noGlow(ctx); ctx.restore();
    ctx.fillStyle = '#9bbf3a'; ctx.fillRect(SPINNER.x - 16, SPINNER.y - 1, 3, 2); ctx.fillRect(SPINNER.x + 13, SPINNER.y - 1, 3, 2);

    // pista / galleria al centro: luci di pista se il decollo e' acceso
    for (let k = 0; k < 4; k++) {
      const on = s.decollo ? (Math.floor(s.t * 8) % 4) === k : s.tunnelFlash > 0;
      ctx.fillStyle = on ? (s.decollo ? '#8fe0ff' : '#ffffff') : '#20303a';
      ctx.fillRect(206, 404 - k * 7, 3, 3); ctx.fillRect(233, 404 - k * 7, 3, 3);
    }
    if (s.decollo && blink) label(ctx, 'DECOLLO', 221, 368, STEEL, 6, 'center');
    if (s.tunnelFlash > 0) {
      ctx.save(); glow(ctx, STEEL, 20); ctx.globalAlpha = s.tunnelFlash; ctx.fillStyle = STEEL;
      ctx.beginPath(); ctx.ellipse(TUNNEL_OUT.x, TUNNEL_OUT.y, 16, 6, 0, 0, TAU); ctx.fill(); ctx.restore();
    }

    // frecce dei tiri
    shotLamps(ctx, 380, 394, AMBER, !s.done[0] || multi(), s.t, s.shotFlash.trench, s.show, 2);
    shotLamps(ctx, 314, 368, multi() ? GOLD : LIME, true, s.t, s.shotFlash.passo, s.show);
    shotLamps(ctx, 124, 368, CYAN, s.scint < 3, s.t, s.shotFlash.ponte, s.show);
    shotLamps(ctx, 220, 368, s.decollo ? BLUE : STEEL, s.decollo || multi(), s.t, s.shotFlash.pista, s.show, 1);

    BUNKERS.forEach((bm, i) => drawBunker(ctx, bm, s.bumpFlash[i], s.t, s.bombard, s.show > 0 ? RAINBOW[(i * 2 + Math.floor(s.t * 8)) % 8] : [CYAN, MAGENTA, LIME][i]));
    PLATOON.forEach((tg, i) => drawSoldier(ctx, tg, s.platoon[i], !s.done[1] && blink && i === Math.floor(s.t * 5) % 4, s.t));
    const tk = s.tank;
    if (tk.wreck > 0) drawWreck(ctx, tk.x, TANK_Y, s.t);
    else {
      drawTank(ctx, tk.x, TANK_Y, tk.aim, tk.flash, tk.hp, tk.max, s.t, true);
      if (tk.muzzle > 0) {
        ctx.save(); glow(ctx, GOLD, 20); ctx.fillStyle = '#fff2b0';
        ctx.beginPath(); ctx.arc(tk.x + Math.cos(tk.aim) * 32, TANK_Y + Math.sin(tk.aim) * 32, 7, 0, TAU); ctx.fill(); noGlow(ctx); ctx.restore();
      }
    }
    ctx.drawImage(railsImage('low'), 0, 0);
    FLIPPERS.forEach((f, i) => drawFlipper(ctx, f, s.flip[i].angle, s.flip[i].held));
    drawScint(ctx, 215, 540, s.scint, s.t, blink);

    // pannello delle operazioni
    OPS.forEach((m, i) => {
      const x = 62 + i * 61; const y = 432;
      const done = s.done[i];
      const oc = [AMBER, LIME, RED, CYAN, MAGENTA, BLUE][i];
      ctx.fillStyle = done ? oc : s.offensive ? (blink ? RED : '#55101c') : 'rgba(255,255,255,0.08)';
      ctx.fillRect(x - 29, y, 58, 16);
      ctx.strokeStyle = done ? oc : `${oc}88`; ctx.lineWidth = 1; ctx.strokeRect(x - 29, y, 58, 16);
      label(ctx, m.name, x, y + 5, done ? '#0c0d08' : '#f0e4c8', m.name.length > 7 ? 4 : 5, 'center');
      const p = Math.min(m.need, s.prog[m.key]);
      if (m.need > 1) for (let k = 0; k < m.need; k++) { ctx.fillStyle = k < p || done ? OLIVE : '#333'; ctx.fillRect(x - m.need * 5 + 2 + k * 10, y + 20, 7, 3); }
    });
    // medaglie (5 = bombardamento) e spia dei rinforzi
    for (let k = 0; k < 5; k++) {
      const on = k < s.medals;
      const cx = 175 + k * 20; const cy = 596;
      ctx.save(); if (on) glow(ctx, GOLD, s.medals >= 5 && blink ? 22 : 10);
      ctx.fillStyle = on ? '#b02020' : '#2a1a10'; ctx.fillRect(cx - 3, cy - 12, 6, 7); // nastrino
      ctx.fillStyle = on ? GOLD : '#3a3010';
      ctx.beginPath();
      for (let j = 0; j < 10; j++) { const a = -Math.PI / 2 + (j / 10) * TAU; const rr = j % 2 ? 3 : 7; ctx.lineTo(cx + Math.cos(a) * rr, cy + 1 + Math.sin(a) * rr); }
      ctx.closePath(); ctx.fill();
      noGlow(ctx); ctx.restore();
    }
    ctx.fillStyle = s.rinforzi ? (blink ? GOLD : '#7a6010') : '#2a2410';
    ctx.fillRect(196, 614, 40, 4);
    if (s.rinforzi) label(ctx, 'RINFORZI', 216, 622, GOLD, 5, 'center');

    // molla
    const springY = BALL_HOME.y + R + 2 + s.charge * 22;
    ctx.fillStyle = s.charge > 0 ? RED : '#5a2018';
    ctx.fillRect(LANE_X + 6, springY, LANE_OUT - LANE_X - 12, 8);
    ctx.strokeStyle = '#5a2018'; ctx.lineWidth = 2; ctx.beginPath();
    for (let y = springY + 8, k = 0; y < 788; y += 5, k++) ctx.lineTo(k % 2 ? LANE_X + 8 : LANE_OUT - 8, y);
    ctx.stroke();
    if (s.save > 0 && s.balls.some((b) => b.st === 'play' && b.tb === 'low')) label(ctx, `PARACADUTE ${Math.ceil(s.save)}`, 215, 762, STEEL, 7, 'center');
    if (s.balls.some((b) => b.st === 'lane') && s.drained <= 0 && !s.over && blink) label(ctx, 'LANCIO', BALL_HOME.x, 620, RED, 7, 'center');
  }

  function renderFortress(blink) {
    ctx.save(); ctx.translate(0, -SH);
    ctx.drawImage(fortressImage(), 0, 0);
    for (const sc of s.scorch) {
      if (sc.y >= 0) continue;
      ctx.globalAlpha = Math.min(0.6, sc.life / 8); ctx.fillStyle = '#050403';
      ctx.beginPath(); ctx.arc(sc.x, sc.y + SH, sc.r, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    drawFires(ctx, s.t, [[60, 200], [370, 210], [215, 600]]);
    // bandiera della Legione dietro al portone
    const wave = Math.sin(s.t * 6);
    ctx.fillStyle = '#c8c0a0'; ctx.fillRect(FLAG.x - 1, 30, 2, 44);
    ctx.save(); if (s.door.open) glow(ctx, GOLD, blink ? 24 : 10);
    ctx.fillStyle = s.door.open ? GOLD : '#8a1a1a';
    ctx.beginPath(); ctx.moveTo(FLAG.x + 1, 32); ctx.quadraticCurveTo(FLAG.x + 14, 30 + wave * 3, FLAG.x + 28, 34); ctx.lineTo(FLAG.x + 28, 50); ctx.quadraticCurveTo(FLAG.x + 14, 46 + wave * 3, FLAG.x + 1, 48); ctx.closePath(); ctx.fill();
    noGlow(ctx); ctx.restore();
    hole(ctx, FLAG, GOLD, s.door.open, blink, false);
    // portone ferrato
    if (!s.door.open) {
      const d = s.door;
      ctx.save(); glow(ctx, d.flash > 0 ? GOLD : RED, d.flash > 0 ? 24 : 8);
      ctx.fillStyle = d.flash > 0 ? '#ffe0a0' : '#4a3422'; ctx.fillRect(DOOR.x1, DOOR.y - 7, DOOR.x2 - DOOR.x1, 12);
      noGlow(ctx);
      ctx.fillStyle = '#2a2a2a';
      for (let x = DOOR.x1 + 8; x < DOOR.x2; x += 18) ctx.fillRect(x, DOOR.y - 7, 4, 12);
      ctx.restore();
      for (let k = 0; k < d.max; k++) { ctx.fillStyle = k < d.hp ? RED : '#3a1a1a'; ctx.fillRect(215 - d.max * 4 + k * 8, DOOR.y + 10, 6, 3); }
      label(ctx, 'PORTONE', 215, DOOR.y + 18, blink ? RED : '#a04040', 6, 'center');
    } else if (blink) label(ctx, 'BANDIERA!', 215, DOOR.y + 10, GOLD, 7, 'center');
    CANNONS.forEach((b, i) => drawCannon(ctx, b, s.canFlash[i], s.t));
    SENTRIES.forEach((tg, i) => drawSoldier(ctx, tg, s.sentries[i], false, s.t, tg.side < 0));
    hole(ctx, POWDER, s.scint >= 3 ? MAGENTA : FIRE, !s.decollo || s.scint >= 3, blink, s.powderFlash > 0);
    if (s.scint >= 3 && blink) label(ctx, 'MAELSTROM', POWDER.x, POWDER.y - 30, MAGENTA, 6, 'center');
    // casse di munizioni
    AMMO.forEach((t, i) => {
      const cx = (t.x1 + t.x2) / 2;
      if (!s.ammo[i]) { ctx.fillStyle = 'rgba(60,50,30,0.6)'; ctx.fillRect(t.x1, t.y - 2, t.x2 - t.x1, 4); return; }
      ctx.save(); glow(ctx, GOLD, 10);
      ctx.fillStyle = '#6a5020'; ctx.fillRect(t.x1, t.y - 6, t.x2 - t.x1, 10);
      noGlow(ctx);
      ctx.strokeStyle = GOLD; ctx.lineWidth = 1.5; ctx.strokeRect(t.x1, t.y - 6, t.x2 - t.x1, 10);
      ctx.beginPath(); ctx.moveTo(t.x1, t.y - 6); ctx.lineTo(t.x2, t.y + 4); ctx.moveTo(t.x2, t.y - 6); ctx.lineTo(t.x1, t.y + 4); ctx.stroke();
      ctx.restore();
      drawInsert(ctx, cx, t.y + 26, [GOLD, LIME, CYAN][i], s.show > 0 || Math.floor(s.t * 6) % 3 === i, 'dot', 0.9);
    });
    // spinner della torre
    const sh2 = Math.abs(Math.cos(s.spin2.a));
    ctx.save(); if (s.spin2.v > 1) glow(ctx, VIOLET, 12);
    ctx.fillStyle = s.spin2.v > 1 ? '#f0d8ff' : '#4a2a6a';
    ctx.fillRect(SPIN2.x - 13, SPIN2.y - 1 - sh2 * 5, 26, 2 + sh2 * 10);
    noGlow(ctx); ctx.restore();
    shotLamps(ctx, 95, 368, MAGENTA, true, s.t, s.shotFlash.ronda, s.show);
    shotLamps(ctx, 325, 352, VIOLET, true, s.t, s.shotFlash.torre, s.show, 2);
    // bottino: il tiro acceso d'oro
    if (s.loot) {
      const pos = { ronda: [95, 360], torre: [325, 350], door: [215, DOOR.y + 34], powder: [POWDER.x, POWDER.y + 34], ammo: [215, 474] }[s.loot.shot];
      const pulse = 0.6 + 0.4 * Math.sin(s.t * 10);
      ctx.save(); glow(ctx, GOLD, 24 * pulse);
      ctx.strokeStyle = GOLD; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(pos[0], pos[1], 16 + pulse * 4, 0, TAU); ctx.stroke();
      noGlow(ctx); ctx.restore();
      label(ctx, `BOTTINO ${Math.ceil(s.loot.t)}`, pos[0], pos[1] + 22, GOLD, 6, 'center');
    }
    ctx.drawImage(railsImage('up'), 0, 0);
    FLIPPERS.forEach((f, i) => drawFlipper(ctx, f, s.flip[i].angle, s.flip[i].held));
    drawScint(ctx, 215, 500, s.scint, s.t, blink);
    const fortBall = s.balls.some((b) => b.tb === 'up');
    if (fortBall && s.fortT > 0) {
      label(ctx, `ASSEDIO ${Math.ceil(s.fortT)}`, 215, 748, s.fortT < 10 && blink ? RED : KHAKI, 8, 'center');
      label(ctx, 'NESSUNA PALLINA PERSA QUASSU', 215, 764, '#7a8a9a', 6, 'center');
    } else if (fortBall && blink) label(ctx, 'RITIRATA NELLA VALLE', 215, 756, RED, 8, 'center');
    ctx.restore();
  }

  function renderWorldFx() {
    for (const sh of s.shells) {
      if (!sh.bomb) continue;
      // ombra che si stringe: la bomba sta arrivando
      ctx.globalAlpha = 0.5; ctx.fillStyle = '#000';
      ctx.beginPath(); ctx.arc(sh.x, sh.y, 4 + sh.t * 20, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const m of s.smoke) {
      ctx.globalAlpha = Math.min(0.5, (m.life / m.max) * 0.6);
      ctx.fillStyle = '#4a4440'; ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const g of s.rings) {
      ctx.globalAlpha = Math.min(1, g.life / 0.3) * 0.6; ctx.strokeStyle = g.color || '#fff2d0'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(g.x, g.y, g.r, 0, TAU); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (const f of s.fx) {
      if (f.kind === 'ball') {
        const k = Math.max(0, f.life / f.t0);
        const grd = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, Math.max(1, f.r));
        grd.addColorStop(0, `rgba(255,255,220,${k})`); grd.addColorStop(0.35, `rgba(255,190,60,${k})`);
        grd.addColorStop(0.7, `rgba(255,80,20,${k * 0.8})`); grd.addColorStop(1, 'rgba(80,20,0,0)');
        ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(f.x, f.y, Math.max(1, f.r), 0, TAU); ctx.fill();
      } else {
        ctx.globalAlpha = Math.min(1, f.life * 3); ctx.fillStyle = f.color; ctx.fillRect(f.x - 1.5, f.y - 1.5, 3, 3);
      }
    }
    ctx.globalAlpha = 1;
  }

  function render() {
    if (s.sky) {
      s.sky.render(ctx);
      if (s.skyFade > 0) { ctx.fillStyle = `rgba(0,0,0,${s.skyFade})`; ctx.fillRect(0, 0, SW, SH); }
      return;
    }
    const blink = Math.floor(s.t * 6) % 2 === 0;
    ctx.save();
    if (s.shake > 0) ctx.translate((Math.random() - 0.5) * 14 * s.shake, (Math.random() - 0.5) * 14 * s.shake);
    ctx.translate(0, -s.camY);
    if (s.camY < SH - 1 && s.camY > -SH - 1) {
      if (s.camY > -SH + 1) renderValley(blink);
      if (s.camY < -1) renderFortress(blink);
    }
    renderWorldFx();
    // palline (sui percorsi sopraelevati sono piu' grandi)
    if (s.drained <= 0) {
      for (const b of s.balls) {
        if (b.st === 'gone' || b.st === 'tunnel' || b.st === 'sky') continue;
        const y = b.tb === 'path' ? b.y : wy(b);
        if (b.st !== 'held') {
          b.trail.forEach((p, i) => {
            ctx.globalAlpha = (i / b.trail.length) * (s.mael ? 0.45 : 0.25); ctx.fillStyle = s.mael ? MAGENTA : s.bombard ? RED : AMBER;
            ctx.beginPath(); ctx.arc(p.x, p.y, R * 0.8, 0, TAU); ctx.fill();
          });
          ctx.globalAlpha = 1;
        }
        if (b.st === 'held') continue;
        const elevated = b.st === 'ramp' || b.st === 'rampUp' || b.st === 'pipe' || b.st === 'ponte' || b.st === 'ronda' || b.st === 'torre';
        drawBall(ctx, b.x, y, elevated ? 1.35 : 1, s.mael ? RAINBOW[(Math.floor(s.t * 6) + s.balls.indexOf(b)) % 8] : s.bombard ? '#c06050' : '#9aa08a');
      }
    }
    for (const tx of s.texts) {
      const ty = tx.y;
      ctx.globalAlpha = Math.min(1, tx.life * 2); label(ctx, tx.text, tx.x, ty, tx.color, tx.text.length > 12 ? 7 : 9, 'center');
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    // intestazione
    ctx.fillStyle = 'rgba(8,8,4,0.55)'; ctx.fillRect(0, 0, SW, 44);
    label(ctx, String(s.score).padStart(8, '0'), 14, 12, '#fff', 11);
    label(ctx, `PALLINE ${s.ballsLeft}`, SW - 14, 12, AMBER, 9, 'right');
    label(ctx, `${RANKS[Math.min(RANKS.length - 1, s.level - 1)]} - LIV ${s.level}`, 14, 28, '#a8b090', 7);
    const where = s.camY < -SH / 2 ? 'FORTEZZA' : 'VALLE';
    if (s.mael) label(ctx, `MAELSTROM ${Math.ceil(s.mael.t)}`, SW - 14, 28, RAINBOW[Math.floor(s.t * 8) % 8], 7, 'right');
    else if (s.bombard) label(ctx, 'BOMBARDAMENTO', SW - 14, 28, RED, 7, 'right');
    else if (s.multiball) label(ctx, 'CONTRATTACCO', SW - 14, 28, GOLD, 7, 'right');
    else label(ctx, where, SW - 14, 28, where === 'VALLE' ? OLIVE : KHAKI, 7, 'right');
    if (s.combo.n >= 2 && s.t - s.combo.t < 4) {
      ctx.fillStyle = 'rgba(255,210,58,0.25)'; ctx.fillRect(14, 46, 80 * (1 - (s.t - s.combo.t) / 4), 3);
      label(ctx, `COMBO x${s.combo.n}`, 14, 52, GOLD, 7);
    }

    // messaggio grande: pannello a matrice di punti che entra zoomando
    if (s.banner) {
      const age = 2.2 - s.banner.life;
      const a = Math.min(1, s.banner.life * 2);
      const sc = Math.min(1, 0.55 + age * 5);
      const by = 494;
      ctx.save(); ctx.translate(215, by); ctx.scale(sc, sc); ctx.translate(-215, -by);
      ctx.globalAlpha = a * 0.88; ctx.fillStyle = '#0a0804'; ctx.fillRect(30, by - 28, 370, 54);
      ctx.fillStyle = dotPattern(ctx); ctx.fillRect(30, by - 28, 370, 54);
      ctx.strokeStyle = s.banner.color; ctx.lineWidth = 1.5; ctx.strokeRect(30, by - 28, 370, 54);
      ctx.globalAlpha = a;
      ctx.save(); glow(ctx, s.banner.color, 14);
      label(ctx, s.banner.text, 215, by - 18, s.banner.color, s.banner.text.length > 18 ? 9 : s.banner.text.length > 14 ? 11 : 13, 'center');
      noGlow(ctx); ctx.restore();
      if (s.banner.sub) label(ctx, s.banner.sub, 215, by + 6, '#ffffff', s.banner.sub.length > 28 ? 6 : 8, 'center');
      ctx.restore();
      ctx.globalAlpha = 1;
    }
    if (s.flash) {
      ctx.globalAlpha = (s.flash.life / s.flash.max) * 0.35; ctx.fillStyle = s.flash.color; ctx.fillRect(0, 0, SW, SH);
      ctx.globalAlpha = 1;
    }
    if (s.skyFade < 0) { ctx.fillStyle = `rgba(0,0,0,${-s.skyFade})`; ctx.fillRect(0, 0, SW, SH); }
  }

  const loop = createLoop(update, render);
  hooks.onLives?.(s.ballsLeft);
  laneBall();
  callout('FRONTE DI FUOCO', AMBER, 'TIENI PREMUTO LANCIO', 1);
  render();
  return {
    start: () => { loop.start(); if (s.t === 0) snd.start(); },
    stop: () => { loop.stop(); snd.stopAll(); touchFlip.forEach((t) => t.clear()); touchLaunch = new Set(); },
    destroy: () => { loop.stop(); snd.close(); input.destroy(); pointers.destroy(); padState({ mode: 'flip' }); },
    // solo per le prove automatiche (simulazioni del limite anti-cheat): nessun effetto sul server
    _sim: { s, update, render, startMael },
  };
}
