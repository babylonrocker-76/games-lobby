// ORBIT GUARD - gioco originale: ruota lo scudo orbitale per proteggere il nucleo.
// Le particelle viola vanno bloccate; quelle verdi sono energia: lasciale passare per ricaricare il nucleo.
import { W, H, createLoop, Input, glow, noGlow, sfx } from './engine.js';

// pulsantiera touch sotto lo schermo (play.js): ogni tasto simula un tasto della tastiera
export const TOUCH_PAD = Object.freeze([
  { code: 'ArrowLeft', icon: 'left', color: '#00f0ff' },
  { code: 'ArrowRight', icon: 'right', color: '#00f0ff' },
]);

const CX = W / 2;
const CY = H / 2;
const SHIELD_R = 92;
const CORE_R = 30;
const ARC = Math.PI / 2.6;
const TAU = Math.PI * 2;

const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };

function backdrop(ctx, t) {
  ctx.fillStyle = '#05000f'; ctx.fillRect(0, 0, W, H);
  for (let r = 60; r < 520; r += 46) {
    ctx.strokeStyle = `rgba(255,225,0,${0.05 + 0.04 * Math.sin(t * 2 - r / 40)})`;
    ctx.beginPath(); ctx.arc(CX, CY, r, 0, TAU); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(0,240,255,0.08)';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU + t * 0.05;
    ctx.beginPath(); ctx.moveTo(CX, CY); ctx.lineTo(CX + Math.cos(a) * 600, CY + Math.sin(a) * 600); ctx.stroke();
  }
}

function drawCore(ctx, t, hp, max) {
  const pulse = 1 + Math.sin(t * 6) * 0.06;
  const col = hp / max > 0.4 ? '#ffe100' : '#ff3355';
  ctx.save(); glow(ctx, col, 30);
  ctx.fillStyle = col; ctx.beginPath(); ctx.arc(CX, CY, CORE_R * pulse, 0, TAU); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(CX, CY, CORE_R * 0.4 * pulse, 0, TAU); ctx.fill();
  noGlow(ctx);
  ctx.strokeStyle = '#ffe100'; ctx.lineWidth = 2;
  for (let i = 0; i < max; i++) {
    ctx.globalAlpha = i < hp ? 1 : 0.15;
    const a0 = (i / max) * TAU - Math.PI / 2;
    ctx.beginPath(); ctx.arc(CX, CY, CORE_R + 12, a0 + 0.06, a0 + TAU / max - 0.06); ctx.stroke();
  }
  ctx.globalAlpha = 1; ctx.restore();
}

function drawShield(ctx, angle) {
  ctx.save(); glow(ctx, '#00f0ff', 22);
  ctx.strokeStyle = '#00f0ff'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(CX, CY, SHIELD_R, angle - ARC / 2, angle + ARC / 2); ctx.stroke();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(CX, CY, SHIELD_R, angle - ARC / 2, angle + ARC / 2); ctx.stroke();
  noGlow(ctx); ctx.restore();
}

function drawParticle(ctx, p) {
  const col = p.kind === 'energy' ? '#39ff14' : '#c042ff';
  ctx.save(); glow(ctx, col, 16); ctx.fillStyle = col;
  ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill();
  ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.arc(p.x - p.vx * 0.05, p.y - p.vy * 0.05, p.r * 0.8, 0, TAU); ctx.fill();
  noGlow(ctx); ctx.restore();
}

export function drawPreview(ctx, w, h, t) {
  ctx.save(); ctx.scale(w / W, h / H);
  backdrop(ctx, t);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.37 + t * 0.2;
    const d = 380 - ((t * 110 + i * 70) % 290);
    drawParticle(ctx, { x: CX + Math.cos(a) * d, y: CY + Math.sin(a) * d, r: 7, vx: 0, vy: 0, kind: i === 3 ? 'energy' : 'hit' });
  }
  drawShield(ctx, t * 1.4);
  drawCore(ctx, t, 5, 5);
  ctx.restore();
}

export function createGame(canvas, hooks) {
  const ctx = canvas.getContext('2d');
  const input = new Input(canvas);
  const MAX_HP = 5;
  const s = { t: 0, angle: -Math.PI / 2, hp: MAX_HP, ps: [], fx: [], spawn: 1, score: 0, over: false, shake: 0 };

  function spawn() {
    const a = Math.random() * TAU;
    const dist = 480;
    const speed = 90 + s.t * 2.2 + Math.random() * 40;
    const kind = Math.random() < 0.14 ? 'energy' : 'hit';
    s.ps.push({ kind, x: CX + Math.cos(a) * dist, y: CY + Math.sin(a) * dist, vx: -Math.cos(a) * speed, vy: -Math.sin(a) * speed, r: kind === 'energy' ? 8 : 7, crossed: false });
  }

  function burst(x, y, color, n = 12) {
    for (let i = 0; i < n; i++) { const a = Math.random() * TAU; const v = 50 + Math.random() * 180; s.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.45, color }); }
  }

  function update(dt) {
    if (s.over) return;
    s.t += dt;
    const rot = 4.6;
    if (input.isDown('ArrowLeft', 'KeyA')) s.angle -= rot * dt;
    if (input.isDown('ArrowRight', 'KeyD')) s.angle += rot * dt;
    if (input.pointer.active) {
      const target = Math.atan2(input.pointer.y - CY, input.pointer.x - CX);
      const d = angDiff(target, s.angle);
      s.angle += Math.sign(d) * Math.min(Math.abs(d), 7 * dt);
    }

    s.spawn -= dt;
    if (s.spawn <= 0) { spawn(); s.spawn = Math.max(0.35, 1.2 - s.t / 70); }

    for (const p of s.ps) {
      const prevD = Math.hypot(p.x - CX, p.y - CY);
      p.x += p.vx * dt; p.y += p.vy * dt;
      const d = Math.hypot(p.x - CX, p.y - CY);
      if (!p.crossed && prevD >= SHIELD_R && d < SHIELD_R + p.r) {
        p.crossed = true;
        const a = Math.atan2(p.y - CY, p.x - CX);
        if (Math.abs(angDiff(a, s.angle)) <= ARC / 2 + 0.05) {
          if (p.kind === 'hit') { p.dead = true; s.score += 10; sfx('block'); burst(p.x, p.y, '#c042ff'); hooks.onScore?.(s.score); }
          else { p.dead = true; sfx('hit'); burst(p.x, p.y, '#39ff14', 6); } // energia sprecata
        }
      }
      if (!p.dead && d < CORE_R) {
        p.dead = true;
        if (p.kind === 'energy') {
          s.hp = Math.min(MAX_HP, s.hp + 1); s.score += 25; sfx('bonus'); burst(CX, CY, '#39ff14');
          hooks.onScore?.(s.score);
        } else {
          s.hp -= 1; s.shake = 0.3; sfx('hit'); burst(CX, CY, '#ff3355', 20);
          if (s.hp <= 0) { s.over = true; sfx('over'); hooks.onGameOver?.(s.score); }
        }
        hooks.onLives?.(s.hp);
      }
    }
    s.ps = s.ps.filter((p) => !p.dead);
    for (const f of s.fx) { f.x += f.vx * dt; f.y += f.vy * dt; f.life -= dt; }
    s.fx = s.fx.filter((f) => f.life > 0);
    s.shake = Math.max(0, s.shake - dt);
    input.endFrame();
  }

  function render() {
    ctx.save();
    if (s.shake > 0) ctx.translate((Math.random() - 0.5) * 12 * s.shake, (Math.random() - 0.5) * 12 * s.shake);
    backdrop(ctx, s.t);
    for (const p of s.ps) drawParticle(ctx, p);
    for (const f of s.fx) { ctx.globalAlpha = Math.max(0, f.life * 2.2); ctx.fillStyle = f.color; ctx.fillRect(f.x, f.y, 3, 3); }
    ctx.globalAlpha = 1;
    drawShield(ctx, s.angle);
    drawCore(ctx, s.t, s.hp, MAX_HP);
    ctx.restore();
  }

  const loop = createLoop(update, render);
  hooks.onLives?.(s.hp);
  render();
  return { start: () => loop.start(), stop: () => loop.stop(), destroy: () => { loop.stop(); input.destroy(); } };
}
