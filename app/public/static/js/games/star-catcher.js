// STAR CATCHER - gioco originale: raccogli le stelle cadenti con il carrello al neon.
import { W, H, createLoop, Input, glow, noGlow, sfx } from './engine.js';

// pulsantiera touch sotto lo schermo (play.js): ogni tasto simula un tasto della tastiera
export const TOUCH_PAD = Object.freeze([
  { code: 'ArrowLeft', icon: 'left', color: '#00f0ff' },
  { code: 'ArrowRight', icon: 'right', color: '#00f0ff' },
]);

function drawStar(ctx, x, y, r, color, rot = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.45;
    ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath(); ctx.fillStyle = color; glow(ctx, color, 16); ctx.fill(); noGlow(ctx);
  ctx.restore();
}

function drawMeteor(ctx, x, y, r, t) {
  ctx.save(); ctx.translate(x, y);
  const g = ctx.createLinearGradient(0, -r * 4, 0, 0);
  g.addColorStop(0, 'rgba(255,51,85,0)'); g.addColorStop(1, 'rgba(255,123,0,0.7)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-r * 0.7, 0); ctx.lineTo(0, -r * 4); ctx.lineTo(r * 0.7, 0); ctx.fill();
  ctx.rotate(t * 3); ctx.fillStyle = '#ff3355'; glow(ctx, '#ff3355', 18);
  ctx.beginPath();
  for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; const rr = r * (0.8 + ((i * 37) % 5) / 12); ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  ctx.closePath(); ctx.fill(); noGlow(ctx); ctx.restore();
}

function drawCart(ctx, x, y, w) {
  ctx.save(); glow(ctx, '#ff2bd6', 20);
  ctx.strokeStyle = '#ff2bd6'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(x - w / 2, y - 22); ctx.lineTo(x - w / 2 + 10, y); ctx.lineTo(x + w / 2 - 10, y); ctx.lineTo(x + w / 2, y - 22); ctx.stroke();
  ctx.fillStyle = '#00f0ff'; glow(ctx, '#00f0ff', 12);
  ctx.fillRect(x - w / 2 + 6, y + 4, 10, 6); ctx.fillRect(x + w / 2 - 16, y + 4, 10, 6);
  ctx.restore();
}

function sky(ctx, t) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#05000f'); g.addColorStop(0.7, '#2b0a5e'); g.addColorStop(1, '#7a1a8c');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  for (let i = 0; i < 40; i++) { const x = (i * 197) % W; const y = (i * 89 + t * (10 + (i % 3) * 8)) % H; ctx.fillRect(x, y, 2, 2); }
  ctx.fillStyle = '#12032c'; ctx.fillRect(0, H - 24, W, 24);
  ctx.fillStyle = '#ff2bd6'; ctx.fillRect(0, H - 25, W, 2);
}

export function drawPreview(ctx, w, h, t) {
  ctx.save(); ctx.scale(w / W, h / H);
  sky(ctx, t);
  for (let i = 0; i < 6; i++) {
    const y = ((t * 90 + i * 90) % (H + 60)) - 30;
    const x = 80 + ((i * 263) % (W - 160));
    if (i % 3 === 2) drawMeteor(ctx, x, y, 14, t); else drawStar(ctx, x, y, 16, '#ffe100', t * 2 + i);
  }
  drawCart(ctx, W / 2 + Math.sin(t * 1.6) * 220, H - 34, 100);
  ctx.restore();
}

export function createGame(canvas, hooks) {
  const ctx = canvas.getContext('2d');
  const input = new Input(canvas);
  const s = { t: 0, x: W / 2, w: 100, items: [], fx: [], score: 0, lives: 3, combo: 0, spawn: 0, over: false };

  function spawn() {
    const roll = Math.random();
    const kind = roll < 0.05 ? 'gold' : roll < 0.32 + Math.min(0.18, s.t / 400) ? 'meteor' : 'star';
    s.items.push({ kind, x: 30 + Math.random() * (W - 60), y: -20, r: kind === 'gold' ? 20 : 15, vy: 140 + s.t * 3 + Math.random() * 60, rot: Math.random() * 6 });
  }

  function burst(x, y, color) {
    for (let i = 0; i < 14; i++) { const a = Math.random() * Math.PI * 2; const v = 60 + Math.random() * 160; s.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5, color }); }
  }

  function update(dt) {
    if (s.over) return;
    s.t += dt;
    const speed = 560;
    if (input.isDown('ArrowLeft', 'KeyA')) s.x -= speed * dt;
    if (input.isDown('ArrowRight', 'KeyD')) s.x += speed * dt;
    if (input.pointer.active && input.pointer.down) s.x += (input.pointer.x - s.x) * Math.min(1, dt * 14);
    s.x = Math.max(s.w / 2, Math.min(W - s.w / 2, s.x));

    s.spawn -= dt;
    if (s.spawn <= 0) { spawn(); s.spawn = Math.max(0.33, 0.9 - s.t / 90); }

    const cartY = H - 40;
    for (const it of s.items) {
      it.y += it.vy * dt; it.rot += dt * 2;
      if (!it.done && it.y + it.r > cartY - 20 && it.y - it.r < cartY + 4 && Math.abs(it.x - s.x) < s.w / 2 + it.r * 0.4) {
        it.done = true;
        if (it.kind === 'meteor') {
          s.lives -= 1; s.combo = 0; sfx('hit'); burst(it.x, it.y, '#ff3355');
          hooks.onLives?.(s.lives);
          if (s.lives <= 0) { s.over = true; sfx('over'); hooks.onGameOver?.(s.score); }
        } else {
          s.combo = Math.min(s.combo + 1, 10);
          const mult = s.combo >= 10 ? 2 : 1;
          s.score += (it.kind === 'gold' ? 50 : 10) * mult;
          sfx(it.kind === 'gold' ? 'bonus' : 'pickup'); burst(it.x, it.y, it.kind === 'gold' ? '#ffe100' : '#00f0ff');
          hooks.onScore?.(s.score);
        }
      }
      if (!it.done && it.y > H + 30) { it.done = true; if (it.kind !== 'meteor') s.combo = 0; }
    }
    s.items = s.items.filter((i) => !i.done);
    for (const p of s.fx) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
    s.fx = s.fx.filter((p) => p.life > 0);
    input.endFrame();
  }

  function render() {
    sky(ctx, s.t);
    for (const it of s.items) {
      if (it.kind === 'meteor') drawMeteor(ctx, it.x, it.y, it.r, s.t);
      else drawStar(ctx, it.x, it.y, it.r, it.kind === 'gold' ? '#ff7b00' : '#ffe100', it.rot);
    }
    for (const p of s.fx) { ctx.globalAlpha = Math.max(0, p.life * 2); ctx.fillStyle = p.color; ctx.fillRect(p.x, p.y, 3, 3); }
    ctx.globalAlpha = 1;
    drawCart(ctx, s.x, H - 40, s.w);
    if (s.combo >= 3) {
      ctx.fillStyle = '#39ff14'; ctx.font = 'bold 18px monospace'; ctx.textAlign = 'left';
      ctx.fillText(`COMBO x${s.combo}${s.combo >= 10 ? ' DOUBLE!' : ''}`, 16, 30);
    }
  }

  const loop = createLoop(update, render);
  hooks.onLives?.(s.lives);
  render();
  return { start: () => loop.start(), stop: () => loop.stop(), destroy: () => { loop.stop(); input.destroy(); } };
}
