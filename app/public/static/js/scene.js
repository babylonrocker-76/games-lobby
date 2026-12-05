// Scena synthwave animata per la home: cielo stellato, sole a bande, montagne al neon,
// palme e griglia infinita in prospettiva. Tutto disegnato su canvas, nessuna immagine.

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function startScene(canvas) {
  const ctx = canvas.getContext('2d');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rand = rng(1984);
  let w = 0; let h = 0; let dpr = 1;
  let stars = [];
  let ridgeBack = [];
  let ridgeFront = [];
  let shooting = null;
  const mouse = { x: 0, tx: 0 };

  function ridge(points, rough, base) {
    const r = rng(points * 97 + rough * 13);
    const out = [];
    for (let i = 0; i <= points; i++) {
      const x = i / points;
      const centre = 1 - Math.min(1, Math.abs(x - 0.5) * 2.4); // valle al centro, dove sorge il sole
      out.push({ x, y: base + (1 - centre * 0.85) * rough * (0.35 + r() * 0.65) });
    }
    return out;
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    w = window.innerWidth; h = window.innerHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    stars = Array.from({ length: Math.round((w * h) / 9000) }, () => ({
      x: rand() * w, y: rand() * h * 0.6, r: rand() < 0.1 ? 1.6 : 0.5 + rand() * 0.9, p: rand() * Math.PI * 2, s: 0.5 + rand() * 2,
    }));
    ridgeBack = ridge(26, 0.16, 0);
    ridgeFront = ridge(18, 0.1, 0);
  }

  function drawSky(hz) {
    const g = ctx.createLinearGradient(0, 0, 0, hz);
    g.addColorStop(0, '#07011a'); g.addColorStop(0.45, '#1b0640'); g.addColorStop(0.8, '#4c0d6e'); g.addColorStop(1, '#a3168f');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, hz);
    const haze = ctx.createRadialGradient(w / 2, hz, 0, w / 2, hz, Math.max(w, h) * 0.6);
    haze.addColorStop(0, 'rgba(255,43,214,0.35)'); haze.addColorStop(1, 'rgba(255,43,214,0)');
    ctx.fillStyle = haze; ctx.fillRect(0, 0, w, hz);
  }

  function drawStars(t) {
    for (const s of stars) {
      const a = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * s.s + s.p));
      ctx.globalAlpha = a; ctx.fillStyle = s.r > 1.2 ? '#cffaff' : '#ffffff';
      ctx.fillRect(s.x, s.y, s.r, s.r);
    }
    ctx.globalAlpha = 1;
    // stella cadente occasionale
    if (!shooting && Math.random() < 0.004) shooting = { x: Math.random() * w * 0.8, y: Math.random() * h * 0.25, life: 1 };
    if (shooting) {
      const len = 120;
      const g = ctx.createLinearGradient(shooting.x, shooting.y, shooting.x - len, shooting.y - len * 0.35);
      g.addColorStop(0, `rgba(255,255,255,${shooting.life})`); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.strokeStyle = g; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(shooting.x, shooting.y); ctx.lineTo(shooting.x - len, shooting.y - len * 0.35); ctx.stroke();
      shooting.x += 9; shooting.y += 3.2; shooting.life -= 0.025;
      if (shooting.life <= 0) shooting = null;
    }
  }

  function drawSun(hz, t) {
    const r = Math.min(w * 0.24, h * 0.3);
    const cx = w / 2 + mouse.x * 10; const cy = hz - r * 0.38;
    const glow = ctx.createRadialGradient(cx, cy, r * 0.6, cx, cy, r * 2.2);
    glow.addColorStop(0, 'rgba(255,123,0,0.45)'); glow.addColorStop(1, 'rgba(255,43,214,0)');
    ctx.fillStyle = glow; ctx.fillRect(cx - r * 2.3, cy - r * 2.3, r * 4.6, r * 4.6);

    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
    const g = ctx.createLinearGradient(0, cy - r, 0, cy + r);
    g.addColorStop(0, '#fff7a8'); g.addColorStop(0.3, '#ffcf3a'); g.addColorStop(0.6, '#ff7b00'); g.addColorStop(1, '#ff2bd6');
    ctx.fillStyle = g; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    // bande orizzontali che scendono
    ctx.globalCompositeOperation = 'destination-out';
    const bands = 9; const shift = reduced ? 0 : (t * 0.12) % 1;
    for (let i = 0; i < bands; i++) {
      const p = (i + shift) / bands;
      const y = cy - r * 0.05 + p * r * 1.05;
      const th = 1 + p * r * 0.07;
      ctx.fillRect(cx - r, y, r * 2, th);
    }
    ctx.restore();
  }

  function drawRidge(points, hz, height, fill, stroke, par) {
    const off = mouse.x * par;
    ctx.beginPath(); ctx.moveTo(-20, hz);
    for (const p of points) ctx.lineTo(p.x * (w + 40) - 20 + off, hz - p.y * h - height);
    ctx.lineTo(w + 20, hz); ctx.closePath();
    ctx.fillStyle = fill; ctx.fill();
    ctx.shadowColor = stroke; ctx.shadowBlur = 12; ctx.strokeStyle = stroke; ctx.lineWidth = 1.5;
    ctx.beginPath();
    points.forEach((p, i) => { const x = p.x * (w + 40) - 20 + off; const y = hz - p.y * h - height; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
    ctx.stroke(); ctx.shadowBlur = 0;
  }

  function drawGrid(hz, t) {
    const floor = ctx.createLinearGradient(0, hz, 0, h);
    floor.addColorStop(0, '#1a0233'); floor.addColorStop(1, '#07011a');
    ctx.fillStyle = floor; ctx.fillRect(0, hz, w, h - hz);
    const vx = w / 2 + mouse.x * 18;
    ctx.save();
    ctx.shadowColor = '#ff2bd6'; ctx.shadowBlur = 8;
    ctx.strokeStyle = 'rgba(255,43,214,0.75)'; ctx.lineWidth = 1.2;
    const cols = 26;
    for (let i = -cols; i <= cols; i++) {
      ctx.beginPath(); ctx.moveTo(vx + i * 6, hz); ctx.lineTo(w / 2 + i * (w / cols) * 1.6, h + 4); ctx.stroke();
    }
    const speed = reduced ? 0 : t * 0.55;
    const rows = 22;
    for (let i = 0; i < rows; i++) {
      const z = ((i + (speed % 1)) / rows);
      const p = z ** 2.6;
      const y = hz + p * (h - hz);
      ctx.strokeStyle = `rgba(0,240,255,${0.12 + p * 0.85})`;
      ctx.shadowColor = '#00f0ff';
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    ctx.restore();
    // linea dell'orizzonte incandescente
    const hl = ctx.createLinearGradient(0, 0, w, 0);
    hl.addColorStop(0, 'rgba(255,43,214,0)'); hl.addColorStop(0.5, 'rgba(255,200,255,1)'); hl.addColorStop(1, 'rgba(255,43,214,0)');
    ctx.fillStyle = hl; ctx.fillRect(0, hz - 1, w, 2);
    const fog = ctx.createLinearGradient(0, hz, 0, hz + 60);
    fog.addColorStop(0, 'rgba(255,43,214,0.35)'); fog.addColorStop(1, 'rgba(255,43,214,0)');
    ctx.fillStyle = fog; ctx.fillRect(0, hz, w, 60);
  }

  function palm(x, base, scale, flip, t) {
    ctx.save();
    ctx.translate(x, base); ctx.scale(flip ? -scale : scale, scale);
    const sway = reduced ? 0 : Math.sin(t * 0.8 + x) * 0.03;
    ctx.fillStyle = '#05000f'; ctx.strokeStyle = 'rgba(255,43,214,0.55)'; ctx.lineWidth = 1.2 / scale;
    // tronco curvo
    ctx.beginPath();
    ctx.moveTo(-9, 0);
    ctx.quadraticCurveTo(-4, -160, 40, -300);
    ctx.lineTo(50, -296);
    ctx.quadraticCurveTo(10, -160, 9, 0);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // foglie
    ctx.translate(45, -298); ctx.rotate(sway);
    const fronds = [[-2.7, 150], [-2.2, 165], [-1.6, 120], [-0.95, 150], [-0.45, 165], [0.15, 140], [3.0, 120]];
    for (const [a, len] of fronds) {
      ctx.save(); ctx.rotate(a);
      ctx.beginPath(); ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(len * 0.5, -28, len, 18);
      ctx.quadraticCurveTo(len * 0.5, -6, 0, 9);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  function frame(ts) {
    const t = ts / 1000;
    mouse.x += (mouse.tx - mouse.x) * 0.05;
    const hz = Math.round(h * 0.64);
    drawSky(hz);
    drawStars(t);
    drawSun(hz, t);
    drawRidge(ridgeBack, hz, 0, '#2a0a55', 'rgba(255,43,214,0.9)', 6);
    drawRidge(ridgeFront, hz, -2, '#14032f', 'rgba(0,240,255,0.75)', 12);
    drawGrid(hz, t);
    if (w > 700) {
      const s = Math.min(1.1, h / 760);
      palm(w * 0.06 + mouse.x * 30, h + 10, s, false, t);
      palm(w * 0.94 + mouse.x * 30, h + 10, s * 0.85, true, t + 2);
    }
    if (!reduced) requestAnimationFrame(frame);
  }

  window.addEventListener('resize', resize);
  window.addEventListener('pointermove', (e) => { mouse.tx = (e.clientX / window.innerWidth - 0.5) * 2; }, { passive: true });
  resize();
  requestAnimationFrame(frame);
}
