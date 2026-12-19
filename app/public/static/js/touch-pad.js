// Pulsantiera touch sotto lo schermo di gioco, uguale per tutti i giochi della lobby.
// Ogni gioco dichiara TOUCH_PAD: [{ code, icon | label, color, wide, side: 'l' | 'r' }]; ogni pulsante simula
// il tasto `code` (keydown finche' resta premuto, poi keyup), quindi i giochi non cambiano logica.
// Un elemento { slider: true, label, color } e' invece una barra orizzontale: il dito sulla barra indica la
// posizione (0..1) e la barra la manda al gioco con l'evento window 'pad-slider' ({ value, active }); il gioco
// puo' rimettere a posto il cursore con l'evento 'pad-slider-set' ({ value }).
// Un elemento { flipbar: true, l, r, c } e' la barra dei flipper: tutta la larghezza, meta' sinistra e meta' destra
// (un pollice per parte), con una zona centrale che compare solo quando serve. Il gioco la cambia con l'evento
// window 'pad-flipbar' (vedi flipbar()).
const SVG_NS = 'http://www.w3.org/2000/svg';
const ICONS = {
  left: 'M6 12 L18 3 L18 21 Z',
  right: 'M18 12 L6 3 L6 21 Z',
  up: 'M12 4 L21 17 L3 17 Z',
  down: 'M12 20 L3 7 L21 7 Z',
  drop: 'M12 15 L3 3 L21 3 Z M3 18 H21 V22 H3 Z',
  rotate: 'M12 4 A8 8 0 1 0 20 12 H17 A5 5 0 1 1 12 7 V10 L17 5.5 L12 1 Z',
};
const KEY_NAMES = { Space: ' ', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight', ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown' };

function icon(name) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', ICONS[name] || ICONS.left);
  svg.append(path);
  return svg;
}

// telefono o tablet: dito come puntatore principale (o ?pad nell'indirizzo per provarla da desktop)
export function wantsTouchPad() {
  return window.matchMedia('(pointer: coarse)').matches || new URLSearchParams(window.location.search).has('pad');
}

export function mountTouchPad(container, buttons) {
  container.replaceChildren();
  if (!Array.isArray(buttons) || !buttons.length) return false;
  // due gruppi: a sinistra le direzioni, a destra le azioni (col telefono in orizzontale vanno ai lati)
  const arrows = new Set(['left', 'right', 'up', 'down']);
  const hasActions = buttons.some((b) => !arrows.has(b.icon));
  const leftCount = Math.floor(buttons.length / 2);
  const groups = { l: document.createElement('div'), r: document.createElement('div') };
  groups.l.className = 'pad-group pad-l'; groups.r.className = 'pad-group pad-r';
  container.append(groups.l, groups.r);
  const send = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, key: KEY_NAMES[code] || code, bubbles: true }));
  buttons.forEach((b, i) => {
    if (b.slider) { (b.side === 'r' ? groups.r : groups.l).append(slider(b)); return; }
    if (b.flipbar) { container.classList.add('has-flipbar'); groups.l.append(flipbar(b, send)); return; }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = b.wide ? 'pad-btn wide' : 'pad-btn';
    btn.style.setProperty('--c', b.color || '#00f0ff');
    btn.setAttribute('aria-label', b.label || b.icon || b.code);
    if (b.icon) btn.append(icon(b.icon)); else btn.textContent = b.label;
    const fingers = new Set();
    const press = (e) => {
      e.preventDefault();
      try { btn.setPointerCapture(e.pointerId); } catch { /* ignorato */ }
      if (!fingers.size) { send('keydown', b.code); btn.classList.add('on'); navigator.vibrate?.(8); }
      fingers.add(e.pointerId);
    };
    const release = (e) => {
      if (!fingers.delete(e.pointerId) || fingers.size) return;
      send('keyup', b.code); btn.classList.remove('on');
    };
    btn.addEventListener('pointerdown', press);
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('lostpointercapture', release);
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
    const left = b.side ? b.side === 'l' : (hasActions ? arrows.has(b.icon) : i < leftCount);
    (left ? groups.l : groups.r).append(btn);
  });
  return true;
}

// barra di controllo orizzontale: posizione assoluta del dito sulla barra, con cursore luminoso
function slider(b) {
  const el = document.createElement('div');
  el.className = 'pad-slider';
  el.style.setProperty('--c', b.color || '#00f0ff');
  el.style.setProperty('--x', '0.5');
  el.setAttribute('role', 'slider');
  el.setAttribute('aria-label', b.label || 'posizione');
  el.innerHTML = '<span class="ps-arrow l"></span><span class="ps-track"></span><span class="ps-label"></span><span class="ps-thumb"></span><span class="ps-arrow r"></span>';
  el.querySelector('.ps-label').textContent = b.label || '';
  const PAD = 26; // margine interno: i bordi della barra corrispondono ai bordi del campo
  const fingers = new Map();
  let value = 0.5;
  const set = (v) => { value = Math.max(0, Math.min(1, v)); el.style.setProperty('--x', value.toFixed(4)); };
  const send = (active) => window.dispatchEvent(new CustomEvent('pad-slider', { detail: { value, active } }));
  const at = (e) => { const rc = el.getBoundingClientRect(); return (e.clientX - rc.left - PAD) / Math.max(1, rc.width - PAD * 2); };
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    try { el.setPointerCapture(e.pointerId); } catch { /* ignorato */ }
    if (!fingers.size) navigator.vibrate?.(8);
    fingers.set(e.pointerId, true); el.classList.add('on');
    set(at(e)); send(true);
  });
  el.addEventListener('pointermove', (e) => { if (!fingers.has(e.pointerId)) return; e.preventDefault(); set(at(e)); send(true); });
  const release = (e) => {
    if (!fingers.delete(e.pointerId) || fingers.size) return;
    el.classList.remove('on'); send(false);
  };
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);
  el.addEventListener('lostpointercapture', release);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  // il gioco riallinea il cursore (per esempio quando l'eroe si muove con le frecce o toccando lo schermo)
  window.addEventListener('pad-slider-set', (e) => { if (!fingers.size && Number.isFinite(e.detail?.value)) set(e.detail.value); });
  return el;
}

// barra dei flipper a tutta larghezza. b = { l, r, c }: ogni zona { code, label, color }.
// Il gioco descrive cosa fa la barra con l'evento window 'pad-flipbar', detail:
//   { mode: 'flip' }                               meta' sinistra e meta' destra (le palette)
//   { mode: 'launch', fill }                       tutta la barra e' il LANCIO (fill = carica della molla 0..1)
//   { mode: 'center', label, sub, fill, count, max, off, l, r }
//                                                  palette ai lati e un pulsante al centro (es. lancio o bomba,
//                                                  count/max = pallini dei colpi rimasti, off = esaurito)
// Ogni dito resta legato alla zona che ha toccato per prima: niente cambi a meta' pressione.
function flipbar(b, send) {
  const el = document.createElement('div');
  el.className = 'pad-flipbar';
  el.setAttribute('role', 'group');
  el.setAttribute('aria-label', 'Comandi del flipper');
  el.innerHTML = '<div class="fb-zone l"><span class="fb-ico"></span><span class="fb-label"></span><span class="fb-sub"></span></div>'
    + '<div class="fb-zone c"><span class="fb-label"></span><span class="fb-dots"></span><span class="fb-sub"></span></div>'
    + '<div class="fb-zone r"><span class="fb-ico"></span><span class="fb-label"></span><span class="fb-sub"></span></div>'
    + '<div class="fb-launch"><span class="fb-label"></span><span class="fb-sub"></span></div>';
  const zones = { l: el.querySelector('.fb-zone.l'), c: el.querySelector('.fb-zone.c'), r: el.querySelector('.fb-zone.r') };
  // paletta disegnata: perno grosso all'esterno, punta verso il centro (la destra e' lo specchio della sinistra)
  for (const k of ['l', 'r']) {
    zones[k].querySelector('.fb-ico').innerHTML = '<svg viewBox="0 0 64 24" aria-hidden="true"><g' + (k === 'r' ? ' transform="translate(64 0) scale(-1 1)"' : '') + '>'
      + '<path d="M11 2 L59 9 A3 3 0 0 1 59 15 L11 22 A10 10 0 0 1 11 2 Z"/><circle cx="11" cy="12" r="3.5"/></g></svg>';
  }
  const launchBox = el.querySelector('.fb-launch');
  for (const k of ['l', 'c', 'r']) zones[k].style.setProperty('--c', b[k]?.color || '#00f0ff');
  launchBox.style.setProperty('--c', b.c?.color || '#00f0ff');
  const txt = (node, sel, t) => { node.querySelector(sel).textContent = t || ''; };
  const held = new Map(); // codice -> numero di dita
  const fingers = new Map(); // pointerId -> { code, zone }
  let mode = 'flip';
  let centerOff = false;
  const lit = () => {
    for (const k of ['l', 'c', 'r']) zones[k].classList.toggle('on', [...fingers.values()].some((f) => f.zone === k));
    el.classList.toggle('on', [...fingers.values()].some((f) => f.launch));
  };
  const press = (code) => { const n = held.get(code) || 0; held.set(code, n + 1); if (!n) send('keydown', code); };
  const release = (code) => { const n = held.get(code) || 0; if (n <= 1) { held.delete(code); if (n) send('keyup', code); } else held.set(code, n - 1); };
  // zona sotto il dito (o la piu' vicina): vale sia per la barra in basso sia per le colonne ai lati in orizzontale
  const zoneAt = (e) => {
    let best = 'l'; let bd = Infinity;
    for (const k of mode === 'center' ? ['c', 'l', 'r'] : ['l', 'r']) {
      const z = zones[k].getBoundingClientRect();
      const dx = Math.max(z.left - e.clientX, 0, e.clientX - z.right);
      const dy = Math.max(z.top - e.clientY, 0, e.clientY - z.bottom);
      if (dx * dx + dy * dy < bd) { bd = dx * dx + dy * dy; best = k; }
    }
    return best;
  };
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    // cattura sulla zona: col telefono in orizzontale la barra non ha un riquadro suo (display: contents)
    const tgt = e.target.closest?.('.fb-zone') || el;
    try { tgt.setPointerCapture(e.pointerId); } catch { /* ignorato */ }
    const zone = zoneAt(e);
    if (zone === 'c' && centerOff) return;
    const launch = mode === 'launch';
    const code = launch ? b.c?.code : b[zone]?.code;
    if (!code) return;
    fingers.set(e.pointerId, { code, zone, launch });
    press(code); lit(); navigator.vibrate?.(8);
  });
  const up = (e) => {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    fingers.delete(e.pointerId);
    release(f.code); lit();
  };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('lostpointercapture', up);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  const apply = (d = {}) => {
    mode = ['launch', 'center'].includes(d.mode) ? d.mode : 'flip';
    el.dataset.mode = mode;
    // in modalita' lancio anche le due meta' dicono LANCIO (col telefono in orizzontale sono separate)
    const launchLabel = d.label || b.c?.label;
    txt(zones.l, '.fb-label', mode === 'launch' ? launchLabel : d.l || b.l?.label);
    txt(zones.r, '.fb-label', mode === 'launch' ? launchLabel : d.r || b.r?.label);
    txt(zones.l, '.fb-sub', mode === 'launch' ? '' : d.lsub ?? b.l?.sub); txt(zones.r, '.fb-sub', mode === 'launch' ? '' : d.rsub ?? b.r?.sub);
    const fill = Math.max(0, Math.min(1, Number(d.fill) || 0));
    el.style.setProperty('--fill', fill.toFixed(3));
    txt(launchBox, '.fb-label', launchLabel); txt(launchBox, '.fb-sub', d.sub ?? 'TIENI PREMUTO, POI RILASCIA');
    txt(zones.c, '.fb-label', d.label || b.c?.label); txt(zones.c, '.fb-sub', d.sub);
    centerOff = mode === 'center' && !!d.off;
    zones.c.classList.toggle('off', centerOff);
    const cc = d.color || b.c?.color || '#00f0ff';
    zones.c.style.setProperty('--c', cc); launchBox.style.setProperty('--c', cc); el.style.setProperty('--lc', cc);
    const dots = zones.c.querySelector('.fb-dots');
    dots.replaceChildren();
    for (let i = 0; i < (d.max | 0); i++) { const s = document.createElement('i'); if (i < (d.count | 0)) s.className = 'full'; dots.append(s); }
  };
  apply({ mode: 'flip' });
  window.addEventListener('pad-flipbar', (e) => apply(e.detail));
  return el;
}
