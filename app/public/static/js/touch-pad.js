// Pulsantiera touch sotto lo schermo di gioco, uguale per tutti i giochi della lobby.
// Ogni gioco dichiara TOUCH_PAD: [{ code, icon | label, color, wide, side: 'l' | 'r' }]; ogni pulsante simula
// il tasto `code` (keydown finche' resta premuto, poi keyup), quindi i giochi non cambiano logica.
// Un elemento { slider: true, label, color } e' invece una barra orizzontale: il dito sulla barra indica la
// posizione (0..1) e la barra la manda al gioco con l'evento window 'pad-slider' ({ value, active }); il gioco
// puo' rimettere a posto il cursore con l'evento 'pad-slider-set' ({ value }).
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
