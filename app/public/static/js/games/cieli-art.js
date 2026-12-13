// CIELI DI FUOCO - grafica: aerei delle quattro fazioni, nemici, carri, navi, boss e terreni.
// Tutto disegnato con il canvas (nessuna immagine esterna, sagome originali ispirate agli aerei
// della seconda guerra mondiale). Gli sprite che si ripetono vengono disegnati una volta sola in una
// cache, con la loro versione bianca (lampo quando vengono colpiti) e la loro ombra.

export const W = 450;
export const H = 800;
export const TH = 1600; // altezza del terreno che scorre (si ripete senza cuciture)
const TAU = Math.PI * 2;

export const GOLD = '#ffd23a';
export const FIRE = '#ff6a1f';
export const RED = '#ff3340';

export function rng(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

// ------------------------------ sprite in cache -------------------------------
// draw(g) disegna centrato in (0,0) su una tela w x h; si ottiene { c, white, dark, w, h }
const cache = new Map();
function tint(src, color) {
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
  const g = c.getContext('2d');
  g.drawImage(src, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
  return c;
}
export function sprite(key, w, h, draw) {
  let s = cache.get(key);
  if (s) return s;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.translate(w / 2, h / 2); draw(g);
  s = { c, w, h, white: tint(c, '#ffffff'), dark: tint(c, 'rgba(0,0,0,0.33)') };
  cache.set(key, s);
  return s;
}
// disegna lo sprite: angolo, scala, lampo, ombra a terra (alt = quota: ombra piu' lontana)
export function blit(ctx, s, x, y, { rot = 0, sx = 1, sy = 1, flash = false, alt = 0, alpha = 1 } = {}) {
  if (alt > 0) {
    ctx.save(); ctx.translate(x + alt * 0.55, y + alt); ctx.rotate(rot); ctx.scale(sx * 0.8, sy * 0.8);
    ctx.drawImage(s.dark, -s.w / 2, -s.h / 2); ctx.restore();
  }
  ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot); if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
  if (alpha < 1) ctx.globalAlpha = alpha;
  ctx.drawImage(flash ? s.white : s.c, -s.w / 2, -s.h / 2);
  ctx.restore();
}

// ------------------------------ insegne ---------------------------------------
function star5(g, x, y, r, color) {
  g.fillStyle = color; g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5; const rr = i % 2 ? r * 0.42 : r;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath(); g.fill();
}
function roundel(g, x, y, r, rings) {
  rings.forEach((col, i) => { g.fillStyle = col; g.beginPath(); g.arc(x, y, r * (1 - i / rings.length), 0, TAU); g.fill(); });
}
export function insignia(g, faction, x, y, r) {
  if (faction === 'usa') { roundel(g, x, y, r, ['#1d3d8f']); star5(g, x, y, r * 0.95, '#fff'); }
  else if (faction === 'uk') roundel(g, x, y, r, ['#ffd23a', '#1d3d8f', '#ffffff', '#c8102e']);
  else if (faction === 'urss') { star5(g, x, y, r * 1.15, '#fff'); star5(g, x, y, r * 0.95, '#d4101e'); }
  else roundel(g, x, y, r, ['#1e8f3a', '#ffffff', '#d4101e']); // ita: coccarda tricolore (cobelligeranza 1943-45)
}

// ------------------------------ fazioni e aerei -------------------------------
// speed px/s, armor = scudo iniziale a ogni vita, weapon: schema di fuoco, bomb: arma speciale
export const PLANES = Object.freeze([
  Object.freeze({ id: 'usa', faction: 'STATI UNITI', plane: 'P-38 LIGHTNING', color: '#5ab0ff', speed: 300, bombs: 3, armor: 0,
    weapon: 'twin', bomb: 'carpet', bombName: 'BOMBARDAMENTO A TAPPETO', stats: [3, 3, 3],
    desc: 'BIMOTORE BILANCIATO: DOPPIA RAFFICA E RAZZI A RICERCA' }),
  Object.freeze({ id: 'uk', faction: 'REGNO UNITO', plane: 'SPITFIRE', color: '#ffd23a', speed: 360, bombs: 2, armor: 0,
    weapon: 'focus', bomb: 'rockets', bombName: 'SALVA DI RAZZI', stats: [5, 4, 2],
    desc: 'IL PIU\' AGILE: FUOCO CONCENTRATO E RAPIDISSIMO' }),
  Object.freeze({ id: 'urss', faction: 'UNIONE SOVIETICA', plane: 'IL-2 STURMOVIK', color: '#ff4a4a', speed: 250, bombs: 3, armor: 1,
    weapon: 'cannon', bomb: 'katyusha', bombName: 'KATYUSHA', stats: [2, 4, 5],
    desc: 'CARRO VOLANTE: CORAZZA, CANNONI E RAZZI ANTICARRO' }),
  Object.freeze({ id: 'ita', faction: 'ITALIA', plane: 'MC.202 FOLGORE', color: '#3ddc6a', speed: 330, bombs: 2, armor: 0,
    weapon: 'fan', bomb: 'shock', bombName: 'PICCHIATA FOLGORE', stats: [4, 3, 3],
    desc: 'FUOCO A VENTAGLIO LARGHISSIMO, OTTIMO CONTRO GLI STORMI' }),
]);

// aerei del giocatore (muso in alto). Tutti larghi ~70 px.
function drawP38(g) {
  const metal = g.createLinearGradient(-36, 0, 36, 0);
  metal.addColorStop(0, '#7d868f'); metal.addColorStop(0.5, '#e2e7ec'); metal.addColorStop(1, '#7d868f');
  // ala dritta con estremita' arrotondate
  g.fillStyle = metal;
  g.beginPath(); g.moveTo(-34, -2); g.lineTo(34, -2); g.quadraticCurveTo(37, 3, 34, 6); g.lineTo(-34, 6); g.quadraticCurveTo(-37, 3, -34, -2); g.fill();
  // travi di coda con i motori
  for (const s of [-1, 1]) {
    g.fillStyle = '#c9d0d6';
    g.beginPath(); g.moveTo(s * 12 - 4, -16); g.quadraticCurveTo(s * 12, -22, s * 12 + 4, -16); g.lineTo(s * 12 + 3, 24); g.lineTo(s * 12 - 3, 24); g.closePath(); g.fill();
    g.fillStyle = '#4b5a2c'; g.fillRect(s * 12 - 2, -16, 4, 10); // antiriflesso oliva
    g.fillStyle = '#9aa3ab'; g.beginPath(); g.moveTo(s * 12 - 3, 20); g.lineTo(s * 12 + 3, 20); g.lineTo(s * 12 + 2, 30); g.lineTo(s * 12 - 2, 30); g.fill(); // derive
  }
  g.fillStyle = '#b5bcc4'; g.fillRect(-14, 23, 28, 5); // stabilizzatore tra le travi
  // gondola centrale
  g.fillStyle = '#d7dde3';
  g.beginPath(); g.moveTo(0, -20); g.quadraticCurveTo(6, -14, 5, 4); g.lineTo(2, 10); g.lineTo(-2, 10); g.lineTo(-5, 4); g.quadraticCurveTo(-6, -14, 0, -20); g.fill();
  g.fillStyle = '#4b5a2c'; g.beginPath(); g.moveTo(0, -20); g.quadraticCurveTo(4, -17, 4, -12); g.lineTo(-4, -12); g.quadraticCurveTo(-4, -17, 0, -20); g.fill();
  g.fillStyle = '#8fdcff'; g.beginPath(); g.ellipse(0, -6, 3, 5, 0, 0, TAU); g.fill();
  insignia(g, 'usa', -25, 2, 4.2); insignia(g, 'usa', 25, 2, 4.2);
}
function drawSpitfire(g) {
  // ala ellittica mimetica verde/terra
  g.save();
  g.beginPath(); g.ellipse(0, 2, 34, 8, 0, 0, TAU); g.clip();
  g.fillStyle = '#5a6b3a'; g.fillRect(-36, -8, 72, 20);
  g.fillStyle = '#7d6a48';
  for (const [x, y, rx] of [[-26, 0, 7], [-10, 6, 6], [8, -2, 7], [24, 5, 6]]) { g.beginPath(); g.ellipse(x, y, rx, 5, 0.4, 0, TAU); g.fill(); }
  g.restore();
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1; g.beginPath(); g.ellipse(0, 2, 34, 8, 0, 0, TAU); g.stroke();
  // coda ellittica
  g.fillStyle = '#5a6b3a'; g.beginPath(); g.ellipse(0, 24, 12, 3.6, 0, 0, TAU); g.fill();
  // fusoliera sottile
  g.fillStyle = '#617444';
  g.beginPath(); g.moveTo(0, -24); g.quadraticCurveTo(6, -16, 5, 2); g.lineTo(2, 27); g.lineTo(-2, 27); g.lineTo(-5, 2); g.quadraticCurveTo(-6, -16, 0, -24); g.fill();
  g.fillStyle = '#7d6a48'; g.beginPath(); g.ellipse(-1, -14, 2, 6, 0.2, 0, TAU); g.fill();
  g.fillStyle = '#c9d4b0'; g.fillRect(-4, 17, 8, 3); // banda di coda chiara
  g.fillStyle = '#8fdcff'; g.beginPath(); g.ellipse(0, -5, 2.8, 5, 0, 0, TAU); g.fill();
  insignia(g, 'uk', -22, 1, 4.6); insignia(g, 'uk', 22, 1, 4.6);
}
function drawIl2(g) {
  const green = '#4f6b34';
  // ala dritta e robusta, bordo d'attacco leggermente a freccia
  g.fillStyle = green;
  g.beginPath(); g.moveTo(-35, 0); g.lineTo(-8, -6); g.lineTo(8, -6); g.lineTo(35, 0); g.lineTo(34, 7); g.lineTo(-34, 7); g.closePath(); g.fill();
  g.fillStyle = '#2b3a1c';
  for (const [x, y] of [[-24, 1], [-12, 3], [14, 0], [27, 3]]) { g.beginPath(); g.ellipse(x, y, 5, 3, 0.5, 0, TAU); g.fill(); }
  // razzi sotto le ali
  g.fillStyle = '#9a9a8a'; for (const x of [-22, -17, 17, 22]) g.fillRect(x - 1, -8, 2, 9);
  g.fillStyle = green; g.beginPath(); g.moveTo(-13, 20); g.lineTo(13, 20); g.lineTo(11, 26); g.lineTo(-11, 26); g.closePath(); g.fill();
  // fusoliera larga (vasca corazzata)
  g.fillStyle = '#5d7a3e';
  g.beginPath(); g.moveTo(0, -25); g.quadraticCurveTo(8, -18, 7, 4); g.lineTo(3, 26); g.lineTo(-3, 26); g.lineTo(-7, 4); g.quadraticCurveTo(-8, -18, 0, -25); g.fill();
  g.fillStyle = '#2b3a1c'; g.fillRect(-6, -20, 12, 4);
  g.fillStyle = '#8fdcff'; g.beginPath(); g.ellipse(0, -4, 3.4, 6.5, 0, 0, TAU); g.fill();
  g.fillStyle = '#5d7a3e'; g.fillRect(-3.4, -4, 6.8, 1.5);
  insignia(g, 'urss', -25, 3, 4.4); insignia(g, 'urss', 25, 3, 4.4);
  star5(g, 0, 21, 3.2, '#d4101e');
}
function drawMC202(g) {
  // ala rastremata color nocciola con macchie verdi
  g.save();
  g.beginPath(); g.moveTo(-32, 2); g.lineTo(-6, -5); g.lineTo(6, -5); g.lineTo(32, 2); g.quadraticCurveTo(33, 5, 30, 6); g.lineTo(-30, 6); g.quadraticCurveTo(-33, 5, -32, 2); g.closePath();
  g.fillStyle = '#c9a86a'; g.fill(); g.clip();
  g.fillStyle = '#6b7a3a';
  const r = rng(9);
  for (let i = 0; i < 22; i++) { g.beginPath(); g.arc(-32 + r() * 64, -5 + r() * 12, 1.2 + r() * 1.6, 0, TAU); g.fill(); }
  g.restore();
  g.fillStyle = '#c9a86a'; g.beginPath(); g.moveTo(-11, 21); g.lineTo(11, 21); g.lineTo(9, 26); g.lineTo(-9, 26); g.closePath(); g.fill();
  g.fillStyle = '#d4b376';
  g.beginPath(); g.moveTo(0, -25); g.quadraticCurveTo(6, -18, 5, 2); g.lineTo(2, 27); g.lineTo(-2, 27); g.lineTo(-5, 2); g.quadraticCurveTo(-6, -18, 0, -25); g.fill();
  g.fillStyle = '#ffffff'; g.fillRect(-4, 12, 8, 3); // banda bianca di fusoliera
  g.fillStyle = '#6b7a3a'; g.beginPath(); g.arc(-2, -14, 1.6, 0, TAU); g.arc(2, 4, 1.4, 0, TAU); g.fill();
  g.fillStyle = '#8fdcff'; g.beginPath(); g.ellipse(0, -5, 2.8, 5, 0, 0, TAU); g.fill();
  insignia(g, 'ita', -21, 1, 4.4); insignia(g, 'ita', 21, 1, 4.4);
  // timone tricolore
  g.fillStyle = '#1e8f3a'; g.fillRect(-1.5, 23, 3, 1.4); g.fillStyle = '#fff'; g.fillRect(-1.5, 24.4, 3, 1.4); g.fillStyle = '#d4101e'; g.fillRect(-1.5, 25.8, 3, 1.4);
}
const PLAYER_DRAW = { usa: drawP38, uk: drawSpitfire, urss: drawIl2, ita: drawMC202 };
export function playerSprite(id, small = false) {
  return sprite(`pl:${id}:${small}`, 80, 64, (g) => { if (small) g.scale(0.55, 0.55); PLAYER_DRAW[id](g); });
}
// eliche che girano (disegnate al volo sopra lo sprite)
export function drawProps(ctx, id, x, y, t, sc = 1, sx = 1) {
  const props = id === 'usa' ? [[-12, -22], [12, -22]] : [[0, -26]];
  ctx.strokeStyle = `rgba(235,235,235,${0.35 + 0.25 * Math.sin(t * 70)})`; ctx.lineWidth = 1.6 * sc;
  for (const [px, py] of props) {
    const a = t * 55 + px;
    ctx.beginPath();
    ctx.moveTo(x + (px + Math.cos(a) * 8) * sc * sx, y + (py + Math.sin(a) * 1.2) * sc);
    ctx.lineTo(x + (px - Math.cos(a) * 8) * sc * sx, y + (py - Math.sin(a) * 1.2) * sc);
    ctx.stroke();
  }
}

// ------------------------------ nemici in volo (muso in basso) -----------------
// colori della "Legione dell'Asse": grigio-verde, muso giallo di riconoscimento, nessun simbolo politico
function enemyPlane(g, { span = 26, len = 22, body = '#6e7560', dark = '#454a3a', nose = '#f2c230', tips = '#f2c230', engines = null, glass = '#a8d8ef', swept = 0 }) {
  g.rotate(Math.PI); // disegnato col muso in alto, poi girato
  g.fillStyle = body;
  g.beginPath(); g.moveTo(-span, 2 + swept); g.lineTo(-5, -4); g.lineTo(5, -4); g.lineTo(span, 2 + swept); g.lineTo(span - 2, 6 + swept); g.lineTo(-span + 2, 6 + swept); g.closePath(); g.fill();
  g.fillStyle = dark;
  for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * span * 0.55, 2 + swept * 0.5, span * 0.18, 2.6, 0, 0, TAU); g.fill(); }
  g.fillStyle = tips; g.fillRect(-span, 2 + swept, 4, 4); g.fillRect(span - 4, 2 + swept, 4, 4);
  if (engines) {
    for (const ex of engines) {
      g.fillStyle = dark; g.beginPath(); g.ellipse(ex, -4, 3.6, 9, 0, 0, TAU); g.fill();
      g.fillStyle = nose; g.beginPath(); g.arc(ex, -12, 3, 0, TAU); g.fill();
    }
  }
  g.fillStyle = body; g.beginPath(); g.moveTo(-len * 0.45, len * 0.9); g.lineTo(len * 0.45, len * 0.9); g.lineTo(len * 0.38, len * 1.1); g.lineTo(-len * 0.38, len * 1.1); g.closePath(); g.fill();
  g.fillStyle = '#8a917c';
  g.beginPath(); g.moveTo(0, -len); g.quadraticCurveTo(5, -len * 0.6, 4, len * 0.3); g.lineTo(2, len * 1.1); g.lineTo(-2, len * 1.1); g.lineTo(-4, len * 0.3); g.quadraticCurveTo(-5, -len * 0.6, 0, -len); g.fill();
  if (!engines) { g.fillStyle = nose; g.beginPath(); g.moveTo(-3.6, -len * 0.7); g.quadraticCurveTo(0, -len * 1.06, 3.6, -len * 0.7); g.closePath(); g.fill(); }
  g.fillStyle = '#ffffff'; g.fillRect(-3.5, len * 0.62, 7, 2.4); // banda bianca
  g.fillStyle = glass; g.beginPath(); g.ellipse(0, -len * 0.25, 2.4, 4, 0, 0, TAU); g.fill();
}
export const ENEMY_SPRITES = {
  fighter: () => sprite('e:fighter', 64, 56, (g) => enemyPlane(g, {})),
  ace: () => sprite('e:ace', 70, 60, (g) => { g.scale(1.1, 1.1); enemyPlane(g, { body: '#2a2a30', dark: '#16161a', nose: '#ff3340', tips: '#ff3340' }); }),
  heavy: () => sprite('e:heavy', 100, 70, (g) => enemyPlane(g, { span: 40, len: 26, body: '#76808a', dark: '#4c545c', engines: [-13, 13] })),
  bomber: () => sprite('e:bomber', 170, 110, (g) => { g.scale(1.6, 1.6); enemyPlane(g, { span: 48, len: 30, body: '#4e5a3a', dark: '#323b24', nose: '#a8d8ef', tips: '#f2c230', engines: [-16, 16] }); }),
  transport: () => sprite('e:transport', 150, 100, (g) => {
    g.scale(1.4, 1.4); enemyPlane(g, { span: 46, len: 28, body: '#b8aa6a', dark: '#8a7d44', nose: '#3a3a3a', engines: [-15, 0, 15] });
    g.rotate(Math.PI); g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 1; // lamiera ondulata
    for (let x = -40; x <= 40; x += 4) { g.beginPath(); g.moveTo(x, -2); g.lineTo(x, 6); g.stroke(); }
  }),
  jet: () => sprite('e:jet', 76, 70, (g) => enemyPlane(g, { span: 30, len: 26, body: '#7d8a96', dark: '#55606a', nose: '#7d8a96', tips: '#ff3340', engines: [-12, 12], swept: 8 })),
  seaplane: () => sprite('e:seaplane', 72, 64, (g) => {
    enemyPlane(g, { span: 30, len: 22, body: '#c8cdb8', dark: '#8d9480', nose: '#ff3340' });
    g.rotate(Math.PI); g.fillStyle = '#5a5f50'; g.fillRect(-10, -14, 4, 22); g.fillRect(6, -14, 4, 22); // galleggianti
  }),
};

// ------------------------------ mezzi a terra ----------------------------------
export function tankHull(color) {
  return sprite(`t:hull:${color}`, 40, 46, (g) => {
    g.fillStyle = '#2a2a24'; g.fillRect(-15, -20, 7, 40); g.fillRect(8, -20, 7, 40); // cingoli
    g.fillStyle = 'rgba(255,255,255,0.12)'; for (let y = -18; y < 20; y += 4) { g.fillRect(-15, y, 7, 1.4); g.fillRect(8, y, 7, 1.4); }
    g.fillStyle = color; g.fillRect(-10, -18, 20, 36);
    g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(-10, 10, 20, 8);
    g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(-10, -18, 20, 3);
  });
}
export function tankTurret(color) {
  return sprite(`t:tur:${color}`, 50, 50, (g) => {
    g.fillStyle = '#2b2b26'; g.fillRect(-2, 4, 4, 20); // cannone verso +y (ruotato dal gioco)
    g.fillStyle = color; g.beginPath(); g.ellipse(0, 0, 9, 10, 0, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1.5; g.stroke();
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.arc(-3, -3, 2.6, 0, TAU); g.fill();
  });
}
export const GROUND_SPRITES = {
  flak: () => sprite('g:flak', 46, 46, (g) => {
    g.fillStyle = '#6b5a38'; g.beginPath(); g.arc(0, 0, 18, 0, TAU); g.fill();
    g.strokeStyle = '#8a7650'; g.lineWidth = 3; for (let a = 0; a < TAU; a += 0.5) { g.beginPath(); g.arc(Math.cos(a) * 15, Math.sin(a) * 15, 3, 0, TAU); g.stroke(); }
    g.fillStyle = '#3a3a30'; g.beginPath(); g.arc(0, 0, 10, 0, TAU); g.fill();
  }),
  flakGun: () => sprite('g:flakgun', 50, 50, (g) => {
    g.fillStyle = '#55594a'; g.beginPath(); g.arc(0, 0, 7, 0, TAU); g.fill();
    g.fillStyle = '#22241e'; g.fillRect(-4, 2, 2.6, 18); g.fillRect(1.4, 2, 2.6, 18);
  }),
  truck: () => sprite('g:truck', 26, 44, (g) => {
    g.fillStyle = '#222'; for (const [x, y] of [[-9, -12], [7, -12], [-9, 10], [7, 10]]) g.fillRect(x, y, 3, 7);
    g.fillStyle = '#6e6a3e'; g.fillRect(-8, -18, 16, 10); // cabina (muso in alto: viaggia verso l'alto)
    g.fillStyle = '#a8d8ef'; g.fillRect(-6, -17, 12, 3);
    g.fillStyle = '#8c8456'; g.fillRect(-9, -7, 18, 26); // telone
    g.strokeStyle = 'rgba(0,0,0,0.25)'; for (let y = -4; y < 19; y += 5) { g.beginPath(); g.moveTo(-9, y); g.lineTo(9, y); g.stroke(); }
  }),
  rocket: () => sprite('g:rocket', 50, 50, (g) => {
    g.fillStyle = '#5a5e48'; g.fillRect(-16, -14, 32, 28);
    g.fillStyle = '#2b2d22'; for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { g.beginPath(); g.arc(-9 + i * 6, -4 + j * 9, 2.4, 0, TAU); g.fill(); }
    g.fillStyle = '#222'; g.fillRect(-18, -16, 4, 32); g.fillRect(14, -16, 4, 32);
  }),
  bunker: () => sprite('g:bunker', 60, 60, (g) => {
    g.fillStyle = '#8d8a80'; g.beginPath();
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + Math.PI / 8; g.lineTo(Math.cos(a) * 24, Math.sin(a) * 24); }
    g.closePath(); g.fill();
    g.fillStyle = '#a9a69b'; g.beginPath(); g.arc(0, 0, 15, 0, TAU); g.fill();
    g.fillStyle = '#1a1a1a'; g.fillRect(-10, 12, 20, 4); // feritoia verso il basso
    g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 15, 0, TAU); g.stroke();
  }),
};

// ------------------------------ navi (prua in alto) -----------------------------
function hullPath(g, len, beam) {
  g.beginPath(); g.moveTo(0, -len / 2);
  g.quadraticCurveTo(beam / 2, -len * 0.3, beam / 2, -len * 0.1); g.lineTo(beam / 2, len * 0.42);
  g.quadraticCurveTo(beam / 2, len / 2, 0, len / 2); g.quadraticCurveTo(-beam / 2, len / 2, -beam / 2, len * 0.42);
  g.lineTo(-beam / 2, -len * 0.1); g.quadraticCurveTo(-beam / 2, -len * 0.3, 0, -len / 2); g.closePath();
}
export function shipTurret(size = 1, barrels = 2, color = '#6c727a') {
  return sprite(`s:tur:${size}:${barrels}:${color}`, 70 * size, 70 * size, (g) => {
    g.scale(size, size);
    g.fillStyle = '#2b2f34';
    for (let i = 0; i < barrels; i++) g.fillRect(-1.4 + (i - (barrels - 1) / 2) * 4, 4, 2.8, 20);
    g.fillStyle = color; g.beginPath(); g.moveTo(-8, -6); g.lineTo(8, -6); g.lineTo(9, 8); g.lineTo(-9, 8); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(-8, -6, 16, 3);
  });
}
export const SHIP_SPRITES = {
  gunboat: () => sprite('s:gunboat', 30, 60, (g) => {
    g.fillStyle = '#5d6670'; hullPath(g, 46, 14); g.fill();
    g.fillStyle = '#8a929a'; g.fillRect(-4, -4, 8, 12);
    g.fillStyle = '#c8b88a'; g.fillRect(-5, 12, 10, 6);
  }),
  destroyer: () => sprite('s:destroyer', 40, 130, (g) => {
    g.fillStyle = '#58606a'; hullPath(g, 120, 24); g.fill();
    g.strokeStyle = '#3a4048'; g.lineWidth = 1.5; g.stroke();
    g.fillStyle = '#7a838c'; g.fillRect(-7, -22, 14, 26); g.fillRect(-5, 14, 10, 16);
    g.fillStyle = '#30343a'; g.beginPath(); g.ellipse(0, 6, 4, 5, 0, 0, TAU); g.fill(); // fumaiolo
    g.fillStyle = '#9aa2aa'; g.fillRect(-4, -20, 8, 6);
  }),
  sub: () => sprite('s:sub', 26, 90, (g) => {
    g.fillStyle = '#3a4550'; g.beginPath(); g.ellipse(0, 0, 8, 40, 0, 0, TAU); g.fill();
    g.fillStyle = '#56626e'; g.fillRect(-4, -12, 8, 18);
    g.fillStyle = '#20262c'; g.fillRect(-1, -20, 2, 8);
  }),
  cargo: () => sprite('s:cargo', 44, 120, (g) => {
    g.fillStyle = '#6a4a3a'; hullPath(g, 110, 30); g.fill();
    const cols = ['#c8502a', '#2a6ac8', '#d8b02a', '#3a9a4a'];
    for (let i = 0; i < 5; i++) { g.fillStyle = cols[i % 4]; g.fillRect(-11, -36 + i * 13, 22, 10); }
    g.fillStyle = '#e8e0d0'; g.fillRect(-10, 32, 20, 12);
    g.fillStyle = '#2a2a2a'; g.fillRect(-3, 36, 6, 6);
  }),
};
// portaerei (anche il boss): ponte di volo con la strisce, isola a destra
export function drawCarrierHull(g, len, beam, t) {
  g.fillStyle = '#4c535b'; hullPath(g, len, beam); g.fill();
  g.fillStyle = '#7a6a52';
  g.beginPath(); g.moveTo(-beam / 2 + 3, -len * 0.38); g.lineTo(beam / 2 - 3, -len * 0.38); g.lineTo(beam / 2 - 3, len * 0.46); g.lineTo(-beam / 2 + 3, len * 0.46); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 1;
  for (let y = -len * 0.38; y < len * 0.46; y += 8) { g.beginPath(); g.moveTo(-beam / 2 + 3, y); g.lineTo(beam / 2 - 3, y); g.stroke(); }
  g.strokeStyle = '#f0e8d0'; g.lineWidth = 2; g.setLineDash([10, 8]);
  g.beginPath(); g.moveTo(0, -len * 0.36); g.lineTo(0, len * 0.44); g.stroke(); g.setLineDash([]);
  g.fillStyle = '#ffffff'; g.fillRect(-beam / 2 + 6, len * 0.4, beam - 12, 3);
  // ascensori
  g.fillStyle = '#5e5240'; g.fillRect(-beam * 0.22, -len * 0.18, beam * 0.44, beam * 0.44); g.fillRect(-beam * 0.22, len * 0.18, beam * 0.44, beam * 0.44);
  // luci del ponte
  g.fillStyle = Math.sin(t * 6) > 0 ? '#ffd23a' : '#7a6a2a';
  for (let y = -len * 0.36; y < len * 0.44; y += 30) { g.fillRect(-beam / 2 + 5, y, 2, 2); g.fillRect(beam / 2 - 7, y, 2, 2); }
}
export function drawIsland(g, x, y, len, hit) {
  g.fillStyle = hit ? '#fff' : '#6c747c'; g.fillRect(x - 7, y - len / 2, 14, len);
  g.fillStyle = hit ? '#fff' : '#8c949c'; g.fillRect(x - 5, y - len * 0.3, 10, len * 0.35);
  g.fillStyle = '#2a2e33'; g.beginPath(); g.ellipse(x, y + len * 0.2, 5, 7, 0, 0, TAU); g.fill();
  g.strokeStyle = '#ccc'; g.lineWidth = 1; g.beginPath(); g.moveTo(x - 9, y - len * 0.1); g.lineTo(x + 9, y - len * 0.1); g.stroke();
}

// ------------------------------ proiettili ------------------------------------
// sfere luminose ben leggibili (colori vivaci sopra ogni terreno)
const BULLET_COLORS = { o: ['#ff7a1f', '#ffe7a0'], p: ['#ff2f9a', '#ffd0ea'], c: ['#24d8ff', '#e0fbff'], y: ['#ffe100', '#ffffff'] };
export function bulletSprite(kind, r) {
  return sprite(`b:${kind}:${r}`, r * 4 + 4, r * 4 + 4, (g) => {
    const [c1, c2] = BULLET_COLORS[kind] || BULLET_COLORS.o;
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, r * 2);
    gr.addColorStop(0, c2); gr.addColorStop(0.35, c1); gr.addColorStop(0.6, c1 + '88'); gr.addColorStop(1, c1 + '00');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r * 2, 0, TAU); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, r * 0.55, 0, TAU); g.fill();
  });
}
export function tracerSprite(color) {
  return sprite(`tr:${color}`, 12, 26, (g) => {
    const gr = g.createLinearGradient(0, -11, 0, 11);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.3, color); gr.addColorStop(1, color + '00');
    g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, 3, 11, 0, 0, TAU); g.fill();
  });
}
export function rocketSprite() {
  return sprite('rk', 14, 30, (g) => {
    g.fillStyle = '#dcdcd0'; g.fillRect(-2, -10, 4, 14);
    g.fillStyle = RED; g.beginPath(); g.moveTo(-2, -10); g.lineTo(0, -14); g.lineTo(2, -10); g.fill();
    g.fillStyle = '#888'; g.fillRect(-4, 2, 8, 2);
  });
}

// ------------------------------ potenziamenti -----------------------------------
export const PICKUPS = {
  P: { color: '#ff3340', label: 'P', name: 'POTENZA' },
  B: { color: '#ff8a1f', label: 'B', name: 'BOMBA' },
  S: { color: '#24d8ff', label: 'S', name: 'SCUDO' },
  G: { color: '#3ddc6a', label: 'G', name: 'GREGARI' },
  U: { color: '#ff2fd0', label: '1UP', name: 'VITA' },
};
export function pickupSprite(kind) {
  return sprite(`pk:${kind}`, 44, 44, (g) => {
    const p = PICKUPS[kind];
    const gr = g.createRadialGradient(0, 0, 4, 0, 0, 20);
    gr.addColorStop(0, p.color + 'cc'); gr.addColorStop(0.7, p.color + '55'); gr.addColorStop(1, p.color + '00');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 20, 0, TAU); g.fill();
    g.fillStyle = '#10141a'; g.beginPath(); g.arc(0, 0, 13, 0, TAU); g.fill();
    g.strokeStyle = p.color; g.lineWidth = 3; g.stroke();
    g.fillStyle = '#fff'; g.font = `${kind === 'U' ? 7 : 11}px "Press Start 2P", monospace`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(p.label, 0.5, 1);
  });
}
export function medalSprite() {
  return sprite('medal', 30, 36, (g) => {
    g.fillStyle = '#c8102e'; g.fillRect(-5, -16, 4, 12); g.fillStyle = '#1d3d8f'; g.fillRect(1, -16, 4, 12);
    const gr = g.createRadialGradient(-3, 2, 1, 0, 4, 11);
    gr.addColorStop(0, '#fff6c0'); gr.addColorStop(0.5, GOLD); gr.addColorStop(1, '#a87a10');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 5, 10, 0, TAU); g.fill();
    star5(g, 0, 5, 6, '#a87a10');
  });
}

// ------------------------------ nuvole ----------------------------------------
export function cloudSprite(seed) {
  return sprite(`cl:${seed}`, 220, 120, (g) => {
    const r = rng(seed + 1);
    for (let i = 0; i < 9; i++) {
      const x = (r() - 0.5) * 120; const y = (r() - 0.5) * 36; const rr = 22 + r() * 26;
      const gr = g.createRadialGradient(x, y - rr * 0.3, rr * 0.2, x, y, rr);
      gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.7, 'rgba(225,232,240,0.7)'); gr.addColorStop(1, 'rgba(210,220,232,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, rr, 0, TAU); g.fill();
    }
  });
}

// ------------------------------ terreni -----------------------------------------
// ogni elemento viene disegnato anche spostato di +-TH: il terreno si ripete senza scalini
function wrapDraw(y, fn) { fn(y); fn(y - TH); fn(y + TH); }

function fieldsTerrain(g, r) {
  g.fillStyle = '#4c7a2a'; g.fillRect(0, 0, W, TH);
  const cols = ['#5d8c30', '#7aa23a', '#c8b24a', '#a8a03a', '#4f8030', '#8fae48', '#b89a3e'];
  // campi a toppe con siepi scure (il bocage della Normandia)
  for (let y = 0; y < TH; y += 90) {
    let x = -20;
    while (x < W) {
      const w = 60 + r() * 90; const h = 80 + r() * 30; const col = cols[Math.floor(r() * cols.length)];
      const sy = y + (r() - 0.5) * 10;
      wrapDraw(sy, (yy) => {
        g.fillStyle = col; g.fillRect(x, yy, w, h);
        g.strokeStyle = 'rgba(0,0,0,0.08)'; g.lineWidth = 1;
        for (let k = 4; k < h; k += 6) { g.beginPath(); g.moveTo(x, yy + k); g.lineTo(x + w, yy + k); g.stroke(); }
        g.strokeStyle = '#2a4a18'; g.lineWidth = 4; g.strokeRect(x, yy, w, h);
      });
      x += w;
    }
  }
  // strade bianche
  for (const x0 of [90, 330]) {
    g.strokeStyle = '#d8cfa8'; g.lineWidth = 9; g.beginPath();
    for (let y = 0; y <= TH; y += 20) { const x = x0 + Math.sin((y / TH) * TAU * 2 + x0) * 30; if (!y) g.moveTo(x, y); else g.lineTo(x, y); }
    g.stroke();
  }
  // villaggi con tetti rossi
  for (let i = 0; i < 6; i++) {
    const vx = 40 + r() * (W - 80); const vy = r() * TH;
    for (let k = 0; k < 6; k++) {
      const hx = vx + (r() - 0.5) * 70; const hy = vy + (r() - 0.5) * 60; const hw = 10 + r() * 10; const hh = 8 + r() * 8;
      wrapDraw(hy, (yy) => {
        g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(hx + 3, yy + 3, hw, hh);
        g.fillStyle = r() < 0.75 ? '#b8452a' : '#8a3a2a'; g.fillRect(hx, yy, hw, hh);
        g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(hx, yy, hw, hh / 2);
      });
    }
  }
  // boschetti
  for (let i = 0; i < 140; i++) {
    const x = r() * W; const y = r() * TH; const rr = 5 + r() * 8;
    wrapDraw(y, (yy) => {
      g.fillStyle = 'rgba(0,0,0,0.28)'; g.beginPath(); g.arc(x + 3, yy + 3, rr, 0, TAU); g.fill();
      g.fillStyle = r() < 0.5 ? '#2a5a1a' : '#36701f'; g.beginPath(); g.arc(x, yy, rr, 0, TAU); g.fill();
    });
  }
  craters(g, r, 26, 'rgba(50,40,20,0.75)');
}
function craters(g, r, n, col) {
  for (let i = 0; i < n; i++) {
    const x = r() * W; const y = r() * TH; const rr = 4 + r() * 9;
    wrapDraw(y, (yy) => {
      g.fillStyle = col; g.beginPath(); g.arc(x, yy, rr, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(160,140,100,0.45)'; g.lineWidth = 2; g.beginPath(); g.arc(x, yy, rr + 1.5, 0, TAU); g.stroke();
    });
  }
}
function seaTerrain(g, r, deep, light) {
  g.fillStyle = deep; g.fillRect(0, 0, W, TH);
  for (let i = 0; i < 60; i++) {
    const x = r() * W; const y = r() * TH; const rr = 40 + r() * 90;
    wrapDraw(y, (yy) => {
      const gr = g.createRadialGradient(x, yy, 0, x, yy, rr);
      gr.addColorStop(0, light + '55'); gr.addColorStop(1, light + '00');
      g.fillStyle = gr; g.beginPath(); g.arc(x, yy, rr, 0, TAU); g.fill();
    });
  }
  // onde fisse
  g.strokeStyle = 'rgba(255,255,255,0.10)'; g.lineWidth = 1.2;
  for (let i = 0; i < 260; i++) {
    const x = r() * W; const y = r() * TH; const w = 6 + r() * 12;
    wrapDraw(y, (yy) => { g.beginPath(); g.moveTo(x, yy); g.quadraticCurveTo(x + w / 2, yy - 3, x + w, yy); g.stroke(); });
  }
}
function islandAt(g, r, x, y, rad, atoll) {
  wrapDraw(y, (yy) => {
    const gr = g.createRadialGradient(x, yy, rad * 0.6, x, yy, rad * 1.7);
    gr.addColorStop(0, 'rgba(120,240,230,0.7)'); gr.addColorStop(1, 'rgba(120,240,230,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, yy, rad * 1.7, 0, TAU); g.fill();
    g.fillStyle = '#f0dc9a'; g.beginPath(); g.ellipse(x, yy, rad, rad * 0.8, 0.3, 0, TAU); g.fill();
    if (atoll) {
      g.fillStyle = '#4fd8d0'; g.beginPath(); g.ellipse(x, yy, rad * 0.65, rad * 0.48, 0.3, 0, TAU); g.fill();
    } else {
      g.fillStyle = '#3f8a2a'; g.beginPath(); g.ellipse(x, yy, rad * 0.78, rad * 0.6, 0.3, 0, TAU); g.fill();
    }
  });
  // palme
  const n = atoll ? 10 : 7;
  for (let i = 0; i < n; i++) {
    const a = r() * TAU; const d = atoll ? rad * 0.82 : r() * rad * 0.5;
    const px = x + Math.cos(a) * d; const py = y + Math.sin(a) * d * 0.8;
    wrapDraw(py, (yy) => { g.fillStyle = '#2f7a20'; star5(g, px, yy, 5, '#2f7a20'); g.fillStyle = '#5aa83a'; g.beginPath(); g.arc(px, yy, 1.6, 0, TAU); g.fill(); });
  }
}
function desertTerrain(g, r) {
  const gr = g.createLinearGradient(0, 0, W, 0);
  gr.addColorStop(0, '#d9b56a'); gr.addColorStop(0.5, '#e6c47c'); gr.addColorStop(1, '#d2a95e');
  g.fillStyle = gr; g.fillRect(0, 0, W, TH);
  // dune: increspature curve
  for (let i = 0; i < 70; i++) {
    const x = r() * W; const y = r() * TH; const w = 50 + r() * 90;
    wrapDraw(y, (yy) => {
      g.strokeStyle = 'rgba(150,100,40,0.35)'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(x - w / 2, yy); g.quadraticCurveTo(x, yy - 14, x + w / 2, yy); g.stroke();
      g.strokeStyle = 'rgba(255,240,200,0.35)'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(x - w / 2, yy - 3); g.quadraticCurveTo(x, yy - 17, x + w / 2, yy - 3); g.stroke();
    });
  }
  // piste dei carri
  g.strokeStyle = 'rgba(120,85,40,0.35)'; g.lineWidth = 2;
  for (const x0 of [120, 300]) for (const d of [-5, 5]) {
    g.beginPath(); for (let y = 0; y <= TH; y += 20) { const x = x0 + d + Math.sin((y / TH) * TAU * 3 + x0) * 40; if (!y) g.moveTo(x, y); else g.lineTo(x, y); } g.stroke();
  }
  // rocce e oasi
  for (let i = 0; i < 40; i++) {
    const x = r() * W; const y = r() * TH; const rr = 4 + r() * 10;
    wrapDraw(y, (yy) => {
      g.fillStyle = 'rgba(80,50,20,0.3)'; g.beginPath(); g.arc(x + 3, yy + 3, rr, 0, TAU); g.fill();
      g.fillStyle = '#9a7448'; g.beginPath(); g.arc(x, yy, rr, 0, TAU); g.fill();
    });
  }
  for (let i = 0; i < 3; i++) {
    const x = 60 + r() * (W - 120); const y = r() * TH;
    wrapDraw(y, (yy) => {
      g.fillStyle = '#3aa0b0'; g.beginPath(); g.ellipse(x, yy, 26, 14, 0, 0, TAU); g.fill();
      g.fillStyle = '#5a9a3a'; g.beginPath(); g.ellipse(x, yy, 40, 24, 0, 0, TAU); g.globalCompositeOperation = 'destination-over'; g.fill(); g.globalCompositeOperation = 'source-over';
      for (let k = 0; k < 7; k++) star5(g, x + Math.cos(k) * 34, yy + Math.sin(k * 1.7) * 18, 6, '#2f7a20');
    });
  }
  craters(g, r, 20, 'rgba(110,70,30,0.6)');
}
function cityTerrain(g, r) {
  g.fillStyle = '#3a3a40'; g.fillRect(0, 0, W, TH);
  // isolati e fabbriche
  for (let y = 0; y < TH; y += 70) {
    for (let x = 0; x < W; x += 75) {
      const w = 55 + r() * 10; const h = 52 + r() * 8; const ruin = r() < 0.35;
      wrapDraw(y, (yy) => {
        g.fillStyle = '#2a2a30'; g.fillRect(x + 8, yy + 8, w, h);
        g.fillStyle = ruin ? '#6a5a52' : ['#7a6e66', '#6a6a72', '#8a6a5a'][(x / 75) % 3 | 0]; g.fillRect(x + 4, yy + 4, w, h);
        if (!ruin) {
          g.fillStyle = 'rgba(0,0,0,0.25)'; for (let k = 0; k < 3; k++) g.fillRect(x + 8 + k * 17, yy + 10, 12, h - 12);
          g.fillStyle = 'rgba(255,255,255,0.1)'; g.fillRect(x + 4, yy + 4, w, 4);
        } else {
          g.fillStyle = '#4a3e38'; for (let k = 0; k < 6; k++) g.fillRect(x + 6 + r() * (w - 10), yy + 6 + r() * (h - 10), 6, 5);
        }
      });
    }
  }
  // ferrovia
  g.strokeStyle = '#5a4a3a'; g.lineWidth = 14; g.beginPath(); g.moveTo(225, 0); g.lineTo(225, TH); g.stroke();
  g.strokeStyle = '#8a8a8a'; g.lineWidth = 2; for (const d of [-4, 4]) { g.beginPath(); g.moveTo(225 + d, 0); g.lineTo(225 + d, TH); g.stroke(); }
  g.strokeStyle = '#3a2a1a'; g.lineWidth = 2; for (let y = 0; y < TH; y += 7) { g.beginPath(); g.moveTo(218, y); g.lineTo(232, y); g.stroke(); }
  craters(g, r, 40, 'rgba(20,18,16,0.85)');
}
function harborStrip(g, r) {
  // costa con moli per il mare di Sicilia
  for (let i = 0; i < 4; i++) {
    const y = r() * TH; const x = r() < 0.5 ? 0 : W; const rad = 50 + r() * 40;
    wrapDraw(y, (yy) => {
      g.fillStyle = '#e8d8a0'; g.beginPath(); g.ellipse(x, yy, rad + 10, rad * 1.6 + 10, 0, 0, TAU); g.fill();
      g.fillStyle = '#9a8a5a'; g.beginPath(); g.ellipse(x, yy, rad, rad * 1.6, 0, 0, TAU); g.fill();
      g.fillStyle = '#6a7a3a'; g.beginPath(); g.ellipse(x, yy, rad * 0.7, rad * 1.2, 0, 0, TAU); g.fill();
      for (let k = 0; k < 8; k++) { g.fillStyle = '#e8e0c8'; g.fillRect(x + (x ? -1 : 1) * (10 + k * 5) - 4, yy - 40 + k * 9, 8, 6); }
    });
  }
}

const terrainCache = new Map();
export function terrain(kind) {
  let c = terrainCache.get(kind);
  if (c) return c;
  c = document.createElement('canvas'); c.width = W; c.height = TH;
  const g = c.getContext('2d');
  const r = rng(kind.length * 977 + 13);
  if (kind === 'fields') fieldsTerrain(g, r);
  else if (kind === 'sea') { seaTerrain(g, r, '#1a5a8a', '#3aa0d8'); harborStrip(g, r); }
  else if (kind === 'atoll') {
    seaTerrain(g, r, '#0f6aa0', '#38d0e8');
    for (let i = 0; i < 6; i++) islandAt(g, r, 40 + r() * (W - 80), r() * TH, 26 + r() * 30, r() < 0.5);
  } else if (kind === 'desert') desertTerrain(g, r);
  else cityTerrain(g, r);
  terrainCache.set(kind, c);
  return c;
}

// ------------------------------ testo -----------------------------------------
export function text(ctx, str, x, y, color, size = 12, align = 'left', shadow = true) {
  ctx.font = `${size}px "Press Start 2P", monospace`;
  ctx.textAlign = align; ctx.textBaseline = 'top';
  if (shadow) { ctx.fillStyle = 'rgba(0,0,0,0.75)'; ctx.fillText(str, x + 2, y + 2); }
  ctx.fillStyle = color; ctx.fillText(str, x, y);
}
