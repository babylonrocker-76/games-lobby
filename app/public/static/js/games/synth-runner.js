// SYNTH RUNNER - gioco originale: corri sulla griglia synthwave e salta i blocchi di dati.
import { W, H, createLoop, Input, glow, noGlow, synthBackground, sfx } from './engine.js';

// pulsantiera touch sotto lo schermo (play.js): ogni tasto simula un tasto della tastiera
export const TOUCH_PAD = Object.freeze([
  { code: 'Space', label: 'SALTA', color: '#00f0ff', wide: true },
]);

const GROUND = H - 70;

function drawRunner(ctx, x, y, t, onGround) {
  ctx.save(); ctx.translate(x, y);
  glow(ctx, '#00f0ff', 18);
  ctx.fillStyle = '#00f0ff';
  ctx.fillRect(-14, -36, 28, 26);            // corpo
  ctx.fillStyle = '#0b0221'; ctx.fillRect(2, -30, 9, 6); // visore
  ctx.fillStyle = '#ff2bd6'; glow(ctx, '#ff2bd6', 14);
  const leg = onGround ? Math.sin(t * 22) * 6 : 4;
  ctx.fillRect(-10, -10, 6, 10 + leg); ctx.fillRect(4, -10, 6, 10 - leg);
  noGlow(ctx);
  // scia
  ctx.fillStyle = 'rgba(0,240,255,0.25)'; ctx.fillRect(-44, -32, 26, 4); ctx.fillRect(-56, -20, 34, 4);
  ctx.restore();
}

function drawBlock(ctx, o) {
  ctx.save(); glow(ctx, o.color, 16);
  ctx.strokeStyle = o.color; ctx.lineWidth = 3;
  ctx.strokeRect(o.x, o.y, o.w, o.h);
  ctx.fillStyle = 'rgba(255,43,214,0.18)'; ctx.fillRect(o.x, o.y, o.w, o.h);
  ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(o.x + o.w, o.y + o.h); ctx.moveTo(o.x + o.w, o.y); ctx.lineTo(o.x, o.y + o.h); ctx.stroke();
  noGlow(ctx); ctx.restore();
}

function scene(ctx, t, speed) {
  synthBackground(ctx, W, H, t, 0.55, speed / 3);
  // sole
  const cx = W * 0.72; const cy = H * 0.55; const r = 70;
  const g = ctx.createLinearGradient(0, cy - r, 0, cy);
  g.addColorStop(0, '#ffe100'); g.addColorStop(1, '#ff2bd6');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#5a0f7a';
  for (let i = 0; i < 5; i++) ctx.fillRect(cx - r, cy - 8 - i * 12, r * 2, 3 + i * 0.5);
  ctx.fillStyle = '#ff2bd6'; ctx.fillRect(0, GROUND, W, 3);
}

export function drawPreview(ctx, w, h, t) {
  ctx.save(); ctx.scale(w / W, h / H);
  scene(ctx, t, 320);
  const ox = W - ((t * 320) % (W + 200));
  drawBlock(ctx, { x: ox, y: GROUND - 46, w: 40, h: 46, color: '#ff2bd6' });
  drawBlock(ctx, { x: ox + 420, y: GROUND - 30, w: 60, h: 30, color: '#ffe100' });
  const phase = (t * 1.3) % 1;
  const jumpY = phase < 0.45 ? Math.sin((phase / 0.45) * Math.PI) * 90 : 0;
  drawRunner(ctx, 160, GROUND - jumpY, t, jumpY === 0);
  ctx.restore();
}

export function createGame(canvas, hooks) {
  const ctx = canvas.getContext('2d');
  const input = new Input(canvas);
  const s = { t: 0, y: GROUND, vy: 0, onGround: true, speed: 300, dist: 0, obstacles: [], next: 1.2, score: 0, over: false, coyote: 0 };
  const X = 160;

  function addObstacle() {
    const flying = s.t > 20 && Math.random() < 0.25;
    const h = flying ? 26 : 30 + Math.random() * 40;
    const w = 28 + Math.random() * 40;
    s.obstacles.push({
      x: W + 20, w, h,
      y: flying ? GROUND - 100 - Math.random() * 20 : GROUND - h,
      color: flying ? '#ffe100' : '#ff2bd6',
    });
    s.next = Math.max(0.55, 1.5 - s.t / 60) + Math.random() * 0.6;
  }

  function update(dt) {
    if (s.over) return;
    s.t += dt;
    s.speed = Math.min(800, 300 + s.t * 8);
    s.dist += s.speed * dt;
    const newScore = Math.floor(s.dist / 30);
    if (newScore !== s.score) { s.score = newScore; hooks.onScore?.(s.score); }

    const jump = input.wasPressed('Space', 'ArrowUp', 'KeyW', 'Pointer');
    s.coyote = s.onGround ? 0.08 : Math.max(0, s.coyote - dt);
    if (jump && (s.onGround || s.coyote > 0)) { s.vy = -760; s.onGround = false; s.coyote = 0; sfx('jump'); }
    const holding = input.isDown('Space', 'ArrowUp', 'KeyW') || input.pointer.down;
    s.vy += (holding && s.vy < 0 ? 1700 : 2900) * dt; // tenendo premuto si salta piu' in alto
    s.y += s.vy * dt;
    if (s.y >= GROUND) { s.y = GROUND; s.vy = 0; s.onGround = true; }

    s.next -= dt;
    if (s.next <= 0) addObstacle();
    for (const o of s.obstacles) o.x -= s.speed * dt;
    s.obstacles = s.obstacles.filter((o) => o.x + o.w > -20);

    // collisione con hitbox leggermente ridotta (piu' giusta per il giocatore)
    const px = X - 12; const pw = 24; const py = s.y - 34; const ph = 32;
    for (const o of s.obstacles) {
      if (px < o.x + o.w - 4 && px + pw > o.x + 4 && py < o.y + o.h - 2 && py + ph > o.y + 2) {
        s.over = true; sfx('over'); hooks.onLives?.(0); hooks.onGameOver?.(s.score); break;
      }
    }
    input.endFrame();
  }

  function render() {
    scene(ctx, s.t, s.speed);
    for (const o of s.obstacles) drawBlock(ctx, o);
    drawRunner(ctx, X, s.y, s.t, s.onGround);
    ctx.fillStyle = '#39ff14'; ctx.font = 'bold 16px monospace'; ctx.textAlign = 'left';
    ctx.fillText(`SPEED ${Math.round(s.speed / 10)} KM/H`, 16, 28);
  }

  const loop = createLoop(update, render);
  hooks.onLives?.(1);
  render();
  return { start: () => loop.start(), stop: () => loop.stop(), destroy: () => { loop.stop(); input.destroy(); } };
}
