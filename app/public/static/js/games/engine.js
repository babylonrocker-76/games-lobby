// Mini engine condiviso dai giochi demo: loop, input tastiera/puntatore, helper grafici.
export const W = 800;
export const H = 450;

export function createLoop(update, render) {
  let raf = 0; let last = 0; let running = false;
  const frame = (ts) => {
    if (!running) return;
    const dt = Math.min(0.05, (ts - last) / 1000 || 0); // clamp: niente salti dopo tab in background
    last = ts;
    update(dt);
    render();
    raf = requestAnimationFrame(frame);
  };
  return {
    start() { if (running) return; running = true; last = performance.now(); raf = requestAnimationFrame(frame); },
    stop() { running = false; cancelAnimationFrame(raf); },
  };
}

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set();
    this.pointer = { x: W / 2, y: H / 2, down: false, active: false };
    this.handlers = [];
    const on = (target, type, fn, opts) => { target.addEventListener(type, fn, opts); this.handlers.push([target, type, fn, opts]); };
    const GAME_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ', 'Space']);
    on(window, 'keydown', (e) => {
      if (GAME_KEYS.has(e.key) || GAME_KEYS.has(e.code)) e.preventDefault();
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      if (GAME_KEYS.has(e.key) || GAME_KEYS.has(e.code) || /^Key[AD]$/.test(e.code)) this.pointer.active = false; // tasti (o pulsantiera) vincono sul puntatore
      this.keys.add(e.code);
    });
    on(window, 'keyup', (e) => this.keys.delete(e.code));
    on(window, 'blur', () => this.keys.clear());
    const pos = (e) => {
      const r = canvas.getBoundingClientRect();
      this.pointer.x = ((e.clientX - r.left) / r.width) * W;
      this.pointer.y = ((e.clientY - r.top) / r.height) * H;
      this.pointer.active = true;
    };
    on(canvas, 'pointermove', pos);
    on(canvas, 'pointerdown', (e) => { pos(e); this.pointer.down = true; this.pressed.add('Pointer'); });
    on(window, 'pointerup', () => { this.pointer.down = false; });
  }
  isDown(...codes) { return codes.some((c) => this.keys.has(c)); }
  wasPressed(...codes) { return codes.some((c) => this.pressed.has(c)); }
  endFrame() { this.pressed.clear(); }
  destroy() { for (const [t, type, fn, opts] of this.handlers) t.removeEventListener(type, fn, opts); }
}

export function glow(ctx, color, blur = 14) {
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
}

export function noGlow(ctx) { ctx.shadowBlur = 0; }

export function synthBackground(ctx, w, h, t, horizon = 0.62, speed = 60) {
  const sky = ctx.createLinearGradient(0, 0, 0, h * horizon);
  sky.addColorStop(0, '#0b0221'); sky.addColorStop(1, '#5a0f7a');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h * horizon);
  ctx.fillStyle = '#0b0221'; ctx.fillRect(0, h * horizon, w, h * (1 - horizon));
  const hy = h * horizon;
  ctx.strokeStyle = 'rgba(255,43,214,0.55)'; ctx.lineWidth = 1;
  for (let i = -10; i <= 10; i++) {
    ctx.beginPath(); ctx.moveTo(w / 2 + i * 8, hy); ctx.lineTo(w / 2 + i * w * 0.14, h); ctx.stroke();
  }
  const off = (t * speed) % 40;
  for (let y = 0; y < 14; y++) {
    const p = ((y * 40 + off) / (14 * 40)) ** 2;
    const yy = hy + p * (h - hy);
    ctx.strokeStyle = `rgba(0,240,255,${0.15 + p * 0.6})`;
    ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(w, yy); ctx.stroke();
  }
}

// piccoli effetti sonori sintetizzati (indipendenti dalla musica)
let sfxCtx = null;
// contesto audio condiviso per gli effetti (i giochi lo usano per suoni piu' elaborati)
export function audioCtx() {
  sfxCtx ||= new (window.AudioContext || window.webkitAudioContext)();
  return sfxCtx;
}
export function sfx(type) {
  try {
    const c = audioCtx(); const t = c.currentTime;
    const o = c.createOscillator(); const g = c.createGain();
    const presets = {
      pickup: ['square', 660, 1320, 0.09, 0.06],
      bonus: ['square', 880, 1760, 0.18, 0.07],
      hit: ['sawtooth', 220, 55, 0.25, 0.09],
      jump: ['triangle', 300, 600, 0.12, 0.08],
      block: ['square', 520, 780, 0.06, 0.05],
      over: ['sawtooth', 330, 40, 0.8, 0.1],
      move: ['square', 300, 300, 0.03, 0.025],
      rotate: ['triangle', 520, 700, 0.05, 0.05],
      drop: ['square', 160, 60, 0.1, 0.08],
      line: ['square', 440, 1320, 0.22, 0.07],
      quad: ['sawtooth', 330, 1980, 0.45, 0.08],
      level: ['triangle', 520, 2080, 0.5, 0.08],
      shoot: ['square', 1200, 300, 0.07, 0.035],
      boom: ['sawtooth', 160, 40, 0.22, 0.08],
      ufo: ['triangle', 900, 1400, 0.3, 0.05],
    };
    const [wave, f0, f1, dur, vol] = presets[type] || presets.pickup;
    o.type = wave; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
  } catch { /* audio non disponibile */ }
}

// Puntatori multipli (dita) in coordinate logiche del gioco, per i giochi pensati per smartphone.
// handlers: down(p), move(p), up(p) con p = { id, x, y, x0, y0, t0 }.
export function bindPointers(canvas, w, h, handlers) {
  const active = new Map();
  const toLogic = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * w, y: ((e.clientY - r.top) / r.height) * h };
  };
  const down = (e) => {
    e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch { /* ignorato */ }
    const { x, y } = toLogic(e);
    const p = { id: e.pointerId, x, y, x0: x, y0: y, t0: performance.now() };
    active.set(e.pointerId, p);
    handlers.down?.(p);
  };
  const move = (e) => {
    const p = active.get(e.pointerId);
    if (!p) return;
    e.preventDefault();
    Object.assign(p, toLogic(e));
    handlers.move?.(p);
  };
  const up = (e) => {
    const p = active.get(e.pointerId);
    if (!p) return;
    active.delete(e.pointerId);
    Object.assign(p, toLogic(e));
    handlers.up?.(p, e.type === 'pointercancel');
  };
  const noMenu = (e) => e.preventDefault();
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('contextmenu', noMenu);
  return {
    active,
    destroy() {
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      canvas.removeEventListener('contextmenu', noMenu);
    },
  };
}

// Vibrazione breve sui telefoni che la supportano (Android); ignorata altrove.
export function buzz(ms = 15) {
  try { navigator.vibrate?.(ms); } catch { /* ignorato */ }
}
