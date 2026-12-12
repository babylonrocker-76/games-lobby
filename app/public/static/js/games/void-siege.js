// VOID SIEGE - sparatutto originale a ondate, pensato prima di tutto per lo smartphone.
// Uno stormo alieno scende verso la base: abbattilo prima che atterri. Ogni 5 ondate arriva una corazzata.
// Comandi touch: trascina il dito ovunque per spostare la nave, finche' tieni il dito giu' la nave spara.
import { createLoop, Input, glow, noGlow, sfx, bindPointers, buzz } from './engine.js';

export const SIZE = Object.freeze({ w: 450, h: 800 });
// pulsantiera touch sotto lo schermo (play.js): ogni tasto simula un tasto della tastiera
export const TOUCH_PAD = Object.freeze([
  { code: 'ArrowLeft', icon: 'left', color: '#00f0ff' },
  { code: 'ArrowRight', icon: 'right', color: '#00f0ff' },
  { code: 'Space', label: 'FUOCO', color: '#ff2bd6', wide: true },
]);
const SW = SIZE.w;
const SH = SIZE.h;
const TAU = Math.PI * 2;

const PLAYER_Y = 712;
const GROUND_Y = 752;
const COLS = 8;
const ROWS = 5;
const DX = 46;
const DY = 40;
const PIX = 3; // lato di un "pixel" degli sprite
const SHIELD_Y = 620;
const SHIELD_CELL = 6;

// Sprite alieni originali, due fotogrammi ciascuno (X = pixel acceso)
const SPRITES = {
  drone: {
    color: '#ff2bd6', points: 30, hp: 1,
    frames: [
      ['....XX....', '...XXXX...', '..XX..XX..', '.XX.XX.XX.', 'XXX.XX.XXX', '.XX....XX.', '..XXXXXX..', '...X..X...'],
      ['....XX....', '...XXXX...', '..XX..XX..', '.XXX..XXX.', 'XXXX..XXXX', '.XX....XX.', '..XXXXXX..', '..X....X..'],
    ],
  },
  beetle: {
    color: '#00f0ff', points: 20, hp: 1,
    frames: [
      ['...XXXX...', '..XXXXXX..', '.XXX..XXX.', 'XX.XXXX.XX', 'XXXXXXXXXX', '.X.X..X.X.', 'X..X..X..X', '..........'],
      ['...XXXX...', '..XXXXXX..', '.XXX..XXX.', 'XX.XXXX.XX', 'XXXXXXXXXX', '.X.X..X.X.', '.X..XX..X.', '..........'],
    ],
  },
  jelly: {
    color: '#39ff14', points: 10, hp: 1,
    frames: [
      ['..XXXXXX..', '.XXXXXXXX.', 'XX.XXXX.XX', 'XXXXXXXXXX', '.XXXXXXXX.', '.X.X..X.X.', 'X.X....X.X', '..........'],
      ['..XXXXXX..', '.XXXXXXXX.', 'XXX.XX.XXX', 'XXXXXXXXXX', '.XXXXXXXX.', '.X.X..X.X.', '..X.XX.X..', '..........'],
    ],
  },
  tank: {
    color: '#ff8a00', points: 40, hp: 2,
    frames: [
      ['XX......XX', 'XXXXXXXXXX', 'X.XXXXXX.X', 'XXX.XX.XXX', 'XXXXXXXXXX', '.XXX..XXX.', '..X....X..', '..........'],
      ['XX......XX', 'XXXXXXXXXX', 'X.XXXXXX.X', 'XXXX..XXXX', 'XXXXXXXXXX', '.XXX..XXX.', '.X......X.', '..........'],
    ],
  },
};
const AW = 10 * PIX;
const AH = 8 * PIX;

const POWERS = {
  triple: { color: '#c042ff', letter: 'T', label: 'TRIPLO' },
  rapid: { color: '#ffe100', letter: 'R', label: 'RAFFICA' },
  shield: { color: '#00f0ff', letter: 'S', label: 'SCUDO' },
  life: { color: '#ff2bd6', letter: '+', label: 'VITA' },
};

// pre-rendering degli sprite con alone, una volta sola (il glow per frame costa troppo sui telefoni)
const spriteCache = new Map();
function sprite(kind, frame, color) {
  const key = `${kind}:${frame}:${color}`;
  let c = spriteCache.get(key);
  if (c) return c;
  const pad = 8;
  c = document.createElement('canvas');
  c.width = AW + pad * 2; c.height = AH + pad * 2;
  const g = c.getContext('2d');
  g.shadowColor = color; g.shadowBlur = 8; g.fillStyle = color;
  SPRITES[kind].frames[frame].forEach((row, y) => {
    for (let x = 0; x < row.length; x++) if (row[x] === 'X') g.fillRect(pad + x * PIX, pad + y * PIX, PIX, PIX);
  });
  spriteCache.set(key, c);
  return c;
}

function drawAlien(ctx, kind, x, y, frame, color) {
  ctx.drawImage(sprite(kind, frame, color || SPRITES[kind].color), x - 8, y - 8);
}

function drawShip(ctx, x, y, t, alpha = 1) {
  ctx.save(); ctx.globalAlpha = alpha;
  glow(ctx, '#00f0ff', 16);
  ctx.fillStyle = '#00f0ff';
  ctx.beginPath();
  ctx.moveTo(x, y - 22); ctx.lineTo(x + 7, y - 8); ctx.lineTo(x + 22, y + 6); ctx.lineTo(x + 22, y + 12);
  ctx.lineTo(x - 22, y + 12); ctx.lineTo(x - 22, y + 6); ctx.lineTo(x - 7, y - 8); ctx.closePath(); ctx.fill();
  noGlow(ctx);
  ctx.fillStyle = '#fff'; ctx.fillRect(x - 2, y - 14, 4, 10);
  ctx.fillStyle = `rgba(255,43,214,${0.6 + 0.4 * Math.sin(t * 30)})`;
  ctx.fillRect(x - 12, y + 12, 6, 4 + Math.random() * 4); ctx.fillRect(x + 6, y + 12, 6, 4 + Math.random() * 4);
  ctx.restore();
}

function drawMothership(ctx, x, y, t) {
  ctx.save(); glow(ctx, '#ff3355', 18);
  ctx.fillStyle = '#ff3355';
  ctx.beginPath(); ctx.ellipse(x, y, 28, 9, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffb3c1';
  ctx.beginPath(); ctx.ellipse(x, y - 7, 12, 8, 0, Math.PI, TAU); ctx.fill();
  noGlow(ctx);
  for (let i = -2; i <= 2; i++) {
    ctx.fillStyle = (Math.floor(t * 8) + i) % 2 ? '#ffe100' : '#fff';
    ctx.fillRect(x + i * 10 - 2, y - 1, 4, 3);
  }
  ctx.restore();
}

function drawBoss(ctx, b, t) {
  const { x, y } = b;
  ctx.save(); glow(ctx, b.hitFlash > 0 ? '#fff' : '#c042ff', 24);
  ctx.fillStyle = b.hitFlash > 0 ? '#fff' : '#7a1fd1';
  ctx.beginPath();
  ctx.moveTo(x - 80, y - 10); ctx.lineTo(x - 50, y - 34); ctx.lineTo(x + 50, y - 34); ctx.lineTo(x + 80, y - 10);
  ctx.lineTo(x + 66, y + 22); ctx.lineTo(x + 30, y + 12); ctx.lineTo(x, y + 34); ctx.lineTo(x - 30, y + 12); ctx.lineTo(x - 66, y + 22);
  ctx.closePath(); ctx.fill();
  noGlow(ctx);
  ctx.fillStyle = '#c042ff';
  ctx.fillRect(x - 60, y - 14, 120, 6);
  const eye = 0.5 + 0.5 * Math.sin(t * 5);
  ctx.fillStyle = `rgb(255,${Math.round(40 + eye * 180)},80)`;
  ctx.beginPath(); ctx.arc(x, y + 2, 12, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffe100';
  ctx.fillRect(x - 70, y + 14, 8, 10); ctx.fillRect(x + 62, y + 14, 8, 10);
  ctx.restore();
}

function stars(ctx, w, h, t) {
  ctx.fillStyle = '#05000f'; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 70; i++) {
    const layer = (i % 3) + 1;
    const x = (i * 97.3) % w;
    const y = ((i * 53.7) + t * 14 * layer) % h;
    ctx.fillStyle = layer === 3 ? '#ffffff' : layer === 2 ? '#8fdfff' : '#5a3a8a';
    ctx.fillRect(x, y, layer === 3 ? 2 : 1, layer === 3 ? 2 : 1);
  }
}

function label(ctx, text, x, y, color, size = 12, align = 'left') {
  ctx.font = `${size}px "Press Start 2P", monospace`;
  ctx.textAlign = align; ctx.textBaseline = 'top';
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}

export function drawPreview(ctx, w, h, t) {
  stars(ctx, w, h, t);
  const scale = Math.min(1, h / 260);
  ctx.save(); ctx.scale(scale, scale);
  const vw = w / scale; const vh = h / scale;
  const kinds = ['drone', 'beetle', 'jelly'];
  const off = Math.sin(t * 0.9) * 30;
  const cols = Math.min(8, Math.floor((vw - 40) / DX));
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < cols; c++) {
      const x = vw / 2 - ((cols - 1) * DX) / 2 + c * DX + off - AW / 2;
      drawAlien(ctx, kinds[r], x, 30 + r * 36, Math.floor(t * 2) % 2);
    }
  }
  const sx = vw / 2 + Math.sin(t * 1.3) * vw * 0.3;
  const by = vh - 50 - ((t * 260) % (vh - 150));
  ctx.fillStyle = '#fff'; ctx.fillRect(sx - 2, by, 4, 12);
  drawShip(ctx, sx, vh - 30, t);
  ctx.restore();
}

// ------------------------------ gioco --------------------------------------
export function createGame(canvas, hooks) {
  const ctx = canvas.getContext('2d');
  const input = new Input(canvas);
  const s = {
    t: 0, score: 0, lives: 3, wave: 0, nextLife: 5000,
    px: SW / 2, cool: 0, inv: 0, dead: 0, over: false,
    aliens: [], form: { x: 0, y: 0, dir: 1 }, boss: null,
    shots: [], bombs: [], caps: [], fx: [], texts: [], shields: [],
    enemyFire: 1.5, diveTimer: 6, ufo: null, ufoTimer: 18,
    power: { triple: 0, rapid: 0 }, bubble: false,
    banner: 0, shake: 0, frameT: 0, frame: 0, finished: false, total: 1,
  };

  // ------------------------------ ondate -----------------------------------
  function buildShields() {
    s.shields = [];
    const shape = [
      '..XXXXXX..', '.XXXXXXXX.', 'XXXXXXXXXX', 'XXXXXXXXXX', 'XXX....XXX', 'XX......XX',
    ];
    for (const cx of [SW * 0.2, SW * 0.5, SW * 0.8]) {
      shape.forEach((row, r) => {
        for (let c = 0; c < row.length; c++) {
          if (row[c] === 'X') s.shields.push({ x: cx - 30 + c * SHIELD_CELL, y: SHIELD_Y + r * SHIELD_CELL, hp: 2 });
        }
      });
    }
  }

  function nextWave() {
    s.wave += 1;
    s.aliens = []; s.bombs = []; s.boss = null;
    s.banner = 2;
    if (s.wave > 1) buildShields();
    if (s.wave % 5 === 0) {
      const hp = 30 + s.wave * 4;
      s.boss = { x: SW / 2, y: -60, ty: 170, hp, max: hp, t: 0, fire: 2.5, hitFlash: 0 };
      popText(`CORAZZATA IN ARRIVO`, '#c042ff', 14, 380);
      return;
    }
    const kinds = ['drone', 'beetle', 'beetle', 'jelly', 'jelly'];
    if (s.wave >= 3) kinds[0] = 'tank';
    if (s.wave >= 6) kinds[1] = 'drone';
    if (s.wave >= 8) kinds[2] = 'tank';
    s.form = { x: (SW - ((COLS - 1) * DX + AW)) / 2, y: 110 + Math.min(s.wave - 1, 6) * 14, dir: 1 };
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const k = kinds[r];
        s.aliens.push({ kind: k, r, c, hp: SPRITES[k].hp, x: 0, y: 0, dive: null, flash: 0 });
      }
    }
    placeFormation();
    s.total = s.aliens.length;
    s.diveTimer = Math.max(2.2, 7 - s.wave * 0.5);
    s.enemyFire = 2;
  }

  function placeFormation() {
    for (const a of s.aliens) {
      if (a.dive) continue;
      a.x = s.form.x + a.c * DX; a.y = s.form.y + a.r * DY;
    }
  }

  // ------------------------------ eventi -----------------------------------
  function addScore(n) {
    s.score += n;
    hooks.onScore?.(s.score);
    if (s.score >= s.nextLife) {
      s.nextLife += 10000;
      s.lives = Math.min(9, s.lives + 1); hooks.onLives?.(s.lives);
      popText('VITA EXTRA!', '#ff2bd6', 16); sfx('bonus');
    }
  }

  function burst(x, y, color, n = 14, speed = 200) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU; const v = 30 + Math.random() * speed;
      s.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.35 + Math.random() * 0.35, color });
    }
  }

  function popText(text, color, size = 14, y = 360) {
    s.texts.push({ text, color, size, x: SW / 2, y: y + s.texts.length * 30, life: 1.6 });
  }

  function floatPoints(x, y, n, color) {
    s.texts.push({ text: String(n), color, size: 10, x, y, life: 0.8, small: true });
  }

  function dropPower(x, y, forced) {
    const roll = Math.random();
    if (!forced && roll > 0.07) return;
    const kinds = ['triple', 'rapid', 'shield'];
    const kind = Math.random() < (forced ? 0.15 : 0.06) && s.lives < 5 ? 'life' : kinds[Math.floor(Math.random() * kinds.length)];
    s.caps.push({ kind, x, y, vy: 110 });
  }

  function killAlien(a) {
    a.dead = true;
    const pts = SPRITES[a.kind].points * (a.dive ? 2 : 1);
    addScore(pts);
    floatPoints(a.x + AW / 2, a.y, pts, SPRITES[a.kind].color);
    burst(a.x + AW / 2, a.y + AH / 2, SPRITES[a.kind].color);
    sfx('boom');
    dropPower(a.x + AW / 2, a.y + AH / 2, false);
  }

  function hitPlayer() {
    if (s.inv > 0 || s.dead > 0 || s.over) return;
    if (s.bubble) {
      s.bubble = false; s.inv = 1; sfx('block'); burst(s.px, PLAYER_Y, '#00f0ff', 18);
      return;
    }
    s.lives -= 1; hooks.onLives?.(s.lives);
    burst(s.px, PLAYER_Y, '#00f0ff', 40, 300); burst(s.px, PLAYER_Y, '#ff2bd6', 20, 200);
    s.shake = 0.5; sfx('hit'); buzz(90);
    s.bombs = [];
    s.power.triple = 0; s.power.rapid = 0;
    if (s.lives <= 0) { s.dead = 1.4; s.over = true; return; }
    s.dead = 1.1;
  }

  function fire() {
    const rapid = s.power.rapid > 0;
    const maxShots = rapid ? 8 : 3;
    if (s.cool > 0 || s.shots.length >= maxShots) return;
    s.cool = rapid ? 0.12 : 0.3;
    const vy = -620;
    s.shots.push({ x: s.px, y: PLAYER_Y - 22, vx: 0, vy });
    if (s.power.triple > 0) {
      s.shots.push({ x: s.px - 8, y: PLAYER_Y - 16, vx: -130, vy });
      s.shots.push({ x: s.px + 8, y: PLAYER_Y - 16, vx: 130, vy });
    }
    sfx('shoot');
  }

  function enemyShoot(x, y, aimed, speed) {
    let vx = 0;
    if (aimed) vx = Math.max(-140, Math.min(140, ((s.px - x) / (PLAYER_Y - y)) * speed));
    s.bombs.push({ x, y, vx, vy: speed, wob: Math.random() * TAU });
  }

  function hitShield(x, y, r = 4) {
    for (const c of s.shields) {
      if (c.hp > 0 && x + r > c.x && x - r < c.x + SHIELD_CELL && y + r > c.y && y - r < c.y + SHIELD_CELL) {
        c.hp -= 1;
        for (const n of s.shields) if (n.hp > 0 && Math.abs(n.x - c.x) <= SHIELD_CELL && Math.abs(n.y - c.y) <= SHIELD_CELL && Math.random() < 0.3) n.hp -= 1;
        return true;
      }
    }
    return false;
  }

  // ------------------------------ comandi touch ------------------------------
  let mover = null;
  const pointers = bindPointers(canvas, SW, SH, {
    down(p) { p.lx = p.x; if (mover === null) mover = p.id; },
    move(p) {
      if (p.id !== mover) return;
      s.px += (p.x - p.lx) * 1.15; // un filo piu' reattivo del dito
      p.lx = p.x;
    },
    up(p) {
      if (p.id === mover) {
        mover = null;
        const other = [...pointers.active.values()][0];
        if (other) { mover = other.id; other.lx = other.x; }
      }
    },
  });

  // ------------------------------ ciclo --------------------------------------
  function update(dt) {
    s.t += dt;
    s.shake = Math.max(0, s.shake - dt);
    s.banner = Math.max(0, s.banner - dt);
    s.frameT += dt;
    for (const f of s.fx) { f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 0.97; f.vy *= 0.97; f.life -= dt; }
    s.fx = s.fx.filter((f) => f.life > 0);
    for (const tx of s.texts) { tx.life -= dt; tx.y -= (tx.small ? 40 : 20) * dt; }
    s.texts = s.texts.filter((tx) => tx.life > 0);

    if (s.dead > 0) {
      s.dead -= dt;
      if (s.dead <= 0) {
        s.dead = 0;
        if (s.over) { s.finished = true; sfx('over'); hooks.onGameOver?.(s.score); return; }
        s.inv = 2; s.px = SW / 2;
      }
    }
    if (s.finished) return; // partita finita: restano solo gli effetti
    s.inv = Math.max(0, s.inv - dt);
    s.cool = Math.max(0, s.cool - dt);
    s.power.triple = Math.max(0, s.power.triple - dt);
    s.power.rapid = Math.max(0, s.power.rapid - dt);
    const tempo = 1 - (s.aliens.length / (s.total || 1));
    const beat = Math.max(0.12, 0.55 - tempo * 0.4 - s.wave * 0.02);
    if (s.frameT >= beat) { s.frameT = 0; s.frame ^= 1; }

    // giocatore
    const alive = s.dead <= 0;
    if (alive) {
      if (input.isDown('ArrowLeft', 'KeyA')) s.px -= 330 * dt;
      if (input.isDown('ArrowRight', 'KeyD')) s.px += 330 * dt;
      s.px = Math.max(24, Math.min(SW - 24, s.px));
      if (s.banner < 1.6 && (input.isDown('Space', 'ArrowUp', 'KeyW') || pointers.active.size > 0)) fire();
    }

    // colpi del giocatore
    for (const b of s.shots) { b.x += b.vx * dt; b.y += b.vy * dt; }
    for (const b of s.shots) {
      if (b.y < -20 || b.x < -10 || b.x > SW + 10) { b.dead = true; continue; }
      if (hitShield(b.x, b.y, 2)) { b.dead = true; continue; }
      for (const a of s.aliens) {
        if (a.dead) continue;
        if (b.x > a.x - 2 && b.x < a.x + AW + 2 && b.y > a.y && b.y < a.y + AH) {
          b.dead = true; a.hp -= 1; a.flash = 0.1;
          if (a.hp <= 0) killAlien(a); else sfx('block');
          break;
        }
      }
      if (b.dead) continue;
      if (s.ufo && Math.abs(b.x - s.ufo.x) < 30 && Math.abs(b.y - s.ufo.y) < 12) {
        b.dead = true;
        const pts = [50, 100, 150, 300][Math.floor(Math.random() * 4)];
        addScore(pts); floatPoints(s.ufo.x, s.ufo.y, pts, '#ff3355');
        burst(s.ufo.x, s.ufo.y, '#ff3355', 30, 260); sfx('bonus'); buzz(30);
        dropPower(s.ufo.x, s.ufo.y, true);
        s.ufo = null;
        continue;
      }
      const bo = s.boss;
      if (bo && bo.y > 60 && Math.abs(b.x - bo.x) < 76 && b.y > bo.y - 34 && b.y < bo.y + 30) {
        b.dead = true; bo.hp -= 1; bo.hitFlash = 0.06; addScore(5);
        burst(b.x, b.y, '#c042ff', 4, 120);
        if (bo.hp <= 0) {
          const pts = 1500 * (s.wave / 5);
          addScore(pts); floatPoints(bo.x, bo.y, pts, '#ffe100');
          for (let i = 0; i < 6; i++) burst(bo.x + (Math.random() - 0.5) * 140, bo.y + (Math.random() - 0.5) * 50, i % 2 ? '#c042ff' : '#ffe100', 20, 300);
          s.boss = null; s.shake = 0.8; sfx('quad'); buzz(150);
          dropPower(bo.x, bo.y, true);
          popText('CORAZZATA ABBATTUTA!', '#ffe100', 14, 330);
        }
      }
    }
    s.shots = s.shots.filter((b) => !b.dead);
    s.aliens = s.aliens.filter((a) => !a.dead);

    // stormo: marcia laterale, scende quando tocca il bordo, accelera quando si sfoltisce
    if (s.aliens.length && s.banner < 1.4) {
      const speed = (24 + s.wave * 5) * (1 + tempo * 2.4);
      s.form.x += s.form.dir * speed * dt;
      const inForm = s.aliens.filter((a) => !a.dive);
      if (inForm.length) {
        const minC = Math.min(...inForm.map((a) => a.c)); const maxC = Math.max(...inForm.map((a) => a.c));
        const left = s.form.x + minC * DX; const right = s.form.x + maxC * DX + AW;
        if ((s.form.dir > 0 && right > SW - 8) || (s.form.dir < 0 && left < 8)) {
          s.form.dir *= -1; s.form.y += 16;
          s.form.x += s.form.dir * 2;
        }
      }
      placeFormation();
      for (const a of s.aliens) {
        a.flash = Math.max(0, a.flash - dt);
        if (!a.dive) {
          if (a.y + AH >= SHIELD_Y) hitShield(a.x + AW / 2, a.y + AH, 18);
          if (a.y + AH >= PLAYER_Y - 18) { s.lives = 1; s.inv = 0; s.bubble = false; hitPlayer(); popText('INVASIONE!', '#ff3355', 18); }
        }
      }

      // tuffatori: dalla seconda ondata alcuni alieni si lanciano in picchiata
      if (s.wave >= 2) {
        s.diveTimer -= dt;
        if (s.diveTimer <= 0) {
          s.diveTimer = Math.max(1.6, 6 - s.wave * 0.45) * (0.7 + Math.random() * 0.6);
          const cands = s.aliens.filter((a) => !a.dive);
          if (cands.length) {
            const a = cands[Math.floor(Math.random() * cands.length)];
            a.dive = { t: 0, phase: 'down', sx: a.x, shot: false, amp: 60 + Math.random() * 80 };
            sfx('ufo');
          }
        }
      }
      for (const a of s.aliens) {
        const d = a.dive;
        if (!d) continue;
        d.t += dt;
        if (d.phase === 'down') {
          a.y += (190 + s.wave * 10) * dt;
          const target = s.px - AW / 2;
          d.sx += Math.sign(target - d.sx) * Math.min(Math.abs(target - d.sx), 70 * dt);
          a.x = d.sx + Math.sin(d.t * 3) * d.amp;
          if (!d.shot && a.y > 300) { d.shot = true; enemyShoot(a.x + AW / 2, a.y + AH, true, 260 + s.wave * 10); }
          if (alive && s.inv <= 0 && Math.abs(a.x + AW / 2 - s.px) < 24 && Math.abs(a.y + AH / 2 - PLAYER_Y) < 20) { a.dead = true; burst(a.x + AW / 2, a.y, SPRITES[a.kind].color); hitPlayer(); }
          if (a.y > SH + 20) { d.phase = 'back'; a.y = -30; }
        } else {
          const tx = s.form.x + a.c * DX; const ty = s.form.y + a.r * DY;
          const dx = tx - a.x; const dy = ty - a.y; const dist = Math.hypot(dx, dy);
          const v = 260 * dt;
          if (dist <= v) { a.dive = null; } else { a.x += (dx / dist) * v; a.y += (dy / dist) * v; }
        }
      }
      s.aliens = s.aliens.filter((a) => !a.dead);

      // fuoco nemico
      s.enemyFire -= dt;
      if (s.enemyFire <= 0) {
        s.enemyFire = Math.max(0.3, 1.25 - s.wave * 0.08) * (0.6 + Math.random() * 0.8);
        const cols = new Map();
        for (const a of s.aliens) if (!a.dive && (!cols.has(a.c) || cols.get(a.c).r < a.r)) cols.set(a.c, a);
        const shooters = [...cols.values()];
        if (shooters.length && s.bombs.length < 3 + s.wave) {
          const a = shooters[Math.floor(Math.random() * shooters.length)];
          enemyShoot(a.x + AW / 2, a.y + AH, s.wave >= 4 && Math.random() < 0.35, 220 + s.wave * 12);
        }
      }
    }

    // corazzata (ogni 5 ondate)
    const bo = s.boss;
    if (bo) {
      bo.t += dt; bo.hitFlash = Math.max(0, bo.hitFlash - dt);
      if (bo.y < bo.ty) bo.y += 80 * dt;
      else {
        const rage = 1 - bo.hp / bo.max;
        bo.x = SW / 2 + Math.sin(bo.t * (0.7 + rage * 0.8)) * (SW / 2 - 90);
        bo.y = bo.ty + Math.sin(bo.t * 1.7) * 20;
        bo.fire -= dt;
        if (bo.fire <= 0) {
          bo.fire = Math.max(0.7, 1.7 - rage * 0.9);
          const n = rage > 0.5 ? 7 : 5;
          for (let i = 0; i < n; i++) {
            const ang = Math.PI / 2 + (i - (n - 1) / 2) * 0.22;
            s.bombs.push({ x: bo.x, y: bo.y + 30, vx: Math.cos(ang) * 230, vy: Math.sin(ang) * 230, wob: 0, big: true });
          }
          if (rage > 0.3) enemyShoot(bo.x - 66, bo.y + 24, true, 300);
          sfx('ufo');
        }
      }
    }

    // colpi nemici
    for (const b of s.bombs) { b.x += b.vx * dt; b.y += b.vy * dt; b.wob += dt * 12; }
    for (const b of s.bombs) {
      if (b.y > GROUND_Y) { b.dead = true; burst(b.x, GROUND_Y, '#ff3355', 4, 60); continue; }
      if (hitShield(b.x, b.y, 3)) { b.dead = true; continue; }
      if (alive && Math.abs(b.x - s.px) < 16 && b.y > PLAYER_Y - 16 && b.y < PLAYER_Y + 12) { b.dead = true; hitPlayer(); }
    }
    s.bombs = s.bombs.filter((b) => !b.dead);
    s.shields = s.shields.filter((c) => c.hp > 0);

    // potenziamenti
    for (const c of s.caps) {
      c.y += c.vy * dt;
      if (alive && Math.abs(c.x - s.px) < 26 && Math.abs(c.y - PLAYER_Y) < 24) {
        c.dead = true;
        if (c.kind === 'life') { s.lives = Math.min(9, s.lives + 1); hooks.onLives?.(s.lives); }
        else if (c.kind === 'shield') s.bubble = true;
        else s.power[c.kind] = 10;
        popText(POWERS[c.kind].label, POWERS[c.kind].color, 14, 560);
        sfx('bonus'); buzz(20);
      }
      if (c.y > SH) c.dead = true;
    }
    s.caps = s.caps.filter((c) => !c.dead);

    // astronave madre
    s.ufoTimer -= dt;
    if (!s.ufo && s.ufoTimer <= 0 && !s.boss && s.aliens.length > 6) {
      const dir = Math.random() < 0.5 ? 1 : -1;
      s.ufo = { x: dir > 0 ? -40 : SW + 40, y: 78, vx: dir * (110 + s.wave * 6) };
      s.ufoTimer = 16 + Math.random() * 12;
    }
    if (s.ufo) {
      s.ufo.x += s.ufo.vx * dt;
      if (s.ufo.x < -60 || s.ufo.x > SW + 60) s.ufo = null;
    }

    // ondata completata
    if (!s.aliens.length && !s.boss && s.banner <= 0 && !s.over) {
      if (s.wave > 0) { const bonus = 100 * s.wave; addScore(bonus); popText(`BONUS ONDATA +${bonus}`, '#39ff14', 12, 420); sfx('level'); }
      nextWave();
    }
    input.endFrame();
  }

  function render() {
    ctx.save();
    if (s.shake > 0) ctx.translate((Math.random() - 0.5) * 18 * s.shake, (Math.random() - 0.5) * 18 * s.shake);
    stars(ctx, SW, SH, s.t);

    // intestazione
    label(ctx, `ONDATA ${s.wave}`, 14, 16, '#ffe100', 12);
    label(ctx, String(s.score).padStart(6, '0'), SW - 14, 16, '#fff', 12, 'right');

    // scudi
    for (const c of s.shields) {
      ctx.fillStyle = c.hp > 1 ? '#39ff14' : '#1d8a0a';
      ctx.fillRect(c.x, c.y, SHIELD_CELL, SHIELD_CELL);
    }

    // alieni
    for (const a of s.aliens) drawAlien(ctx, a.kind, a.x, a.y, s.frame, a.flash > 0 ? '#ffffff' : (a.kind === 'tank' && a.hp === 1 ? '#ffd28a' : null));
    if (s.ufo) drawMothership(ctx, s.ufo.x, s.ufo.y, s.t);
    if (s.boss) {
      drawBoss(ctx, s.boss, s.t);
      ctx.fillStyle = '#2b1048'; ctx.fillRect(40, 48, SW - 80, 8);
      ctx.fillStyle = '#c042ff'; ctx.fillRect(40, 48, (SW - 80) * (s.boss.hp / s.boss.max), 8);
    }

    // colpi
    ctx.fillStyle = '#ffffff';
    for (const b of s.shots) ctx.fillRect(b.x - 2, b.y - 8, 4, 14);
    for (const b of s.bombs) {
      ctx.fillStyle = b.big ? '#c042ff' : '#ff3355';
      if (b.big) { ctx.beginPath(); ctx.arc(b.x, b.y, 5, 0, TAU); ctx.fill(); } else {
        const w = Math.sin(b.wob) * 3;
        ctx.fillRect(b.x - 2 + w, b.y - 8, 4, 5); ctx.fillRect(b.x - 2 - w, b.y - 3, 4, 5);
      }
    }
    for (const c of s.caps) {
      const pw = POWERS[c.kind];
      ctx.save(); glow(ctx, pw.color, 14);
      ctx.strokeStyle = pw.color; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(c.x - 12, c.y - 12, 24, 24, 6); ctx.stroke();
      noGlow(ctx); ctx.restore();
      label(ctx, pw.letter, c.x + 1, c.y - 6, pw.color, 12, 'center');
    }

    // giocatore
    if (s.dead <= 0 && !s.over) {
      const blink = s.inv > 0 && Math.floor(s.t * 12) % 2 === 0;
      drawShip(ctx, s.px, PLAYER_Y, s.t, blink ? 0.3 : 1);
      if (s.bubble) {
        ctx.strokeStyle = `rgba(0,240,255,${0.5 + 0.3 * Math.sin(s.t * 8)})`; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(s.px, PLAYER_Y - 2, 30, 0, TAU); ctx.stroke();
      }
    }

    // effetti
    for (const f of s.fx) { ctx.globalAlpha = Math.min(1, f.life * 2.5); ctx.fillStyle = f.color; ctx.fillRect(f.x - 2, f.y - 2, 3, 3); }
    ctx.globalAlpha = 1;

    // suolo, vite e potenziamenti attivi
    ctx.save(); glow(ctx, '#ff2bd6', 12);
    ctx.fillStyle = '#ff2bd6'; ctx.fillRect(0, GROUND_Y, SW, 3);
    noGlow(ctx); ctx.restore();
    for (let i = 0; i < Math.min(s.lives - (s.dead > 0 ? 0 : 1), 6); i++) {
      ctx.save(); ctx.translate(22 + i * 30, GROUND_Y + 26); ctx.scale(0.5, 0.5); drawShip(ctx, 0, 0, 0); ctx.restore();
    }
    let px = SW - 14;
    for (const k of ['rapid', 'triple']) {
      if (s.power[k] <= 0) continue;
      label(ctx, `${POWERS[k].letter} ${Math.ceil(s.power[k])}`, px, GROUND_Y + 18, POWERS[k].color, 10, 'right');
      px -= 70;
    }

    for (const tx of s.texts) {
      ctx.globalAlpha = Math.min(1, tx.life * 2);
      if (!tx.small) { ctx.save(); glow(ctx, tx.color, 14); }
      label(ctx, tx.text, tx.x, tx.y, tx.color, tx.size, 'center');
      if (!tx.small) { noGlow(ctx); ctx.restore(); }
    }
    ctx.globalAlpha = 1;
    if (s.banner > 0 && s.wave > 0) {
      ctx.globalAlpha = Math.min(1, s.banner * 1.5);
      ctx.save(); glow(ctx, '#00f0ff', 20);
      label(ctx, `ONDATA ${s.wave}`, SW / 2, 300, '#00f0ff', 26, 'center');
      noGlow(ctx); ctx.restore();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  const loop = createLoop(update, render);
  buildShields();
  nextWave();
  hooks.onLives?.(s.lives);
  render();
  return {
    start: () => loop.start(),
    stop: () => loop.stop(),
    destroy: () => { loop.stop(); input.destroy(); pointers.destroy(); },
  };
}
