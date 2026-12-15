// ASSO DEI CIELI - effetti sonori e colonna sonora, tutti sintetizzati al volo con Web Audio
// (nessun file audio). Catena: voci -> compressore -> uscita, con riverbero ed eco come mandate.
// Ogni livello ha il suo brano (marcia, mare, deserto, Pacifico, assalto finale) e i boss il loro.
// Ogni suono ha un limite di ripetizione: le raffiche non diventano mai un muro di rumore.

const NOTE = (n) => 440 * 2 ** ((n - 69) / 12);
const MAX_VOICES = 60;

const mel = (str) => str.split('|').map((bar) => bar.trim().split(/\s+/).map((tk) => (tk === '.' ? null : Number(tk))));
const SONGS = {
  menu: { bpm: 96, key: 62, energy: 0, lead: 'bugle', chords: [[0, 'M'], [5, 'M'], [7, 'M'], [0, 'M']],
    mels: [mel('0 . . 0 4 . 7 . 12 . . 11 9 . 7 . | 5 . . 5 9 . 12 . 14 . 12 . 9 . . . | 7 . . 7 11 . 14 . 11 . 9 . 7 . 5 . | 4 . 2 . 4 . 7 . 12 . . . . . . .')] },
  march: { bpm: 122, key: 62, energy: 2, lead: 'saw', chords: [[0, 'M'], [5, 'M'], [7, 'M'], [0, 'M']],
    mels: [mel('0 . . 0 4 . 7 . 12 . . 11 9 . 7 . | 5 . . 5 9 . 12 . 14 . 12 . 9 . . . | 7 . . 7 11 . 14 . 11 . 9 . 7 . 5 . | 4 . 2 . 4 . 7 . 12 . . . . . . .'),
      mel('12 . 11 . 12 . 16 . 14 . 12 . 11 . 9 . | 9 . . 12 9 . 5 . 9 . . . 12 . . . | 11 . . 14 11 . 7 . 11 . 14 . 19 . . . | 16 . . 14 12 . . . . . . . . . . .')] },
  sea: { bpm: 116, key: 57, energy: 2, lead: 'saw', chords: [[0, 'm'], [-4, 'M'], [3, 'M'], [-2, 'M']],
    mels: [mel('0 . . . 3 . 7 . 5 . 3 . 2 . 0 . | -4 . . . 0 . 3 . 8 . 7 . 3 . . . | 3 . . 7 10 . 7 . 12 . 10 . 7 . . . | 5 . . 2 -2 . 2 . 5 . . . 2 . . .'),
      mel('12 . 10 . 7 . 10 . 12 . 15 . 14 . 12 . | 8 . . 7 8 . 12 . 15 . . . 12 . . . | 10 . . 7 10 . 15 . 19 . 17 . 15 . . . | 14 . 12 . 10 . . . 14 . . . . . . .')] },
  desert: { bpm: 128, key: 64, energy: 2, lead: 'reed', chords: [[0, 'm'], [1, 'M'], [0, 'm'], [-2, 'M']],
    mels: [mel('0 . 1 . 4 . 3 . 1 . 0 . . . 7 . | 8 . 7 . 5 . 1 . 5 . . . 8 . . . | 7 . 8 . 7 . 3 . 0 . 3 . 7 . . . | 5 . 3 . 2 . -2 . 2 . . . . . . .'),
      mel('12 . . 13 12 . 8 . 7 . . . 3 . 7 . | 13 . . 12 8 . 5 . 1 . . . 5 . 8 . | 12 . 15 . 12 . 7 . 3 . 7 . 12 . . . | 10 . 7 . 5 . 2 . -2 . . . . . . .')] },
  pacific: { bpm: 132, key: 65, energy: 2, lead: 'saw', chords: [[0, 'M'], [-3, 'm'], [5, 'M'], [7, 'M']],
    mels: [mel('0 . 4 . 7 . 12 . 11 . 12 . 7 . 4 . | 9 . . 7 9 . 12 . 9 . 7 . 4 . . . | 5 . 9 . 12 . 9 . 17 . 16 . 12 . . . | 14 . . 11 7 . 11 . 14 . . . 11 . . .'),
      mel('16 . . 14 12 . 7 . 12 . 16 . 19 . . . | 16 . . 12 9 . 12 . 16 . . . 9 . . . | 17 . 16 . 14 . 12 . 9 . 12 . 17 . . . | 19 . 17 . 14 . 11 . 14 . . . . . . .')] },
  final: { bpm: 144, key: 60, energy: 3, lead: 'saw', chords: [[0, 'm'], [-4, 'M'], [-2, 'M'], [7, 'M']],
    mels: [mel('0 . 0 3 7 . 3 . 12 . 10 . 7 . 3 . | 0 . 0 3 8 . 7 . 3 . 0 . -4 . . . | 2 . 2 5 10 . 5 . 14 . 12 . 10 . . . | 11 . 7 . 11 . 14 . 11 . 7 . 2 . -1 .'),
      mel('12 . . 15 14 . 12 . 15 . . 19 17 . 15 . | 12 . . 8 15 . 12 . 20 . . . 19 . 15 . | 14 . . 10 17 . 14 . 22 . . . 19 . 17 . | 19 . 18 . 17 . 14 . 11 . . . 7 . . .')] },
  boss: { bpm: 152, key: 57, energy: 3, lead: 'arp', chords: [[0, 'm'], [1, 'M'], [-2, 'M'], [-1, 'M']],
    mels: [mel('0 3 7 12 0 3 7 12 0 3 7 12 15 12 7 3 | 1 5 8 13 1 5 8 13 1 5 8 13 17 13 8 5 | -2 2 5 10 -2 2 5 10 -2 2 5 10 14 10 5 2 | -1 3 6 11 -1 3 6 11 -1 3 6 11 15 11 6 3')] },
};

export function createSkyAudio() {
  let c = null; let out = null; let verb = null; let echo = null; let mus = null; let musVerb = null; let noiseBuf = null;
  let voices = 0; let musicOn = true;
  const last = new Map();
  let song = null; let beat = 0; let step = 0;
  let engine = null;

  function init() {
    if (c) return c;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    c = new AC();
    const master = c.createGain(); master.gain.value = 0.85;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 5; comp.attack.value = 0.002; comp.release.value = 0.2;
    comp.connect(master).connect(c.destination);
    out = comp;
    const len = Math.floor(c.sampleRate * 1.8);
    const ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch); let lp = 0;
      for (let i = 0; i < len; i++) { lp = lp * 0.55 + (Math.random() * 2 - 1) * 0.45; d[i] = lp * (1 - i / len) ** 2.4; }
    }
    const conv = c.createConvolver(); conv.buffer = ir;
    const wet = c.createGain(); wet.gain.value = 0.4;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 140;
    hp.connect(conv).connect(wet).connect(comp); verb = hp;
    const dl = c.createDelay(1); dl.delayTime.value = 0.27;
    const fb = c.createGain(); fb.gain.value = 0.3;
    const dlp = c.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 2000;
    const ein = c.createGain();
    ein.connect(dl); dl.connect(dlp).connect(fb).connect(dl); dlp.connect(comp); echo = ein;
    mus = c.createGain(); mus.gain.value = musicOn ? 0.75 : 0; mus.connect(comp);
    // mandata di riverbero della musica: rientra nel bus musica (spenta la musica, si spegne anche la coda)
    musVerb = c.createGain();
    const mconv = c.createConvolver(); mconv.buffer = ir; const mwet = c.createGain(); mwet.gain.value = 0.4;
    musVerb.connect(mconv).connect(mwet).connect(mus);
    noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const nd = noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    return c;
  }
  function ready() {
    try {
      if (!init()) return false;
      if (c.state === 'suspended') c.resume().catch(() => {});
      return true;
    } catch { return false; }
  }
  function gate(key, gap) {
    const now = c.currentTime;
    if (now - (last.get(key) ?? -9) < gap) return false;
    last.set(key, now);
    return voices < MAX_VOICES;
  }
  function bus(node, { pan = 0, wet = 0.2, ech = 0, music = false, end }) {
    let n = node;
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); n.connect(p); n = p; }
    if (music) {
      // la musica passa tutta dal suo bus (riverbero compreso): spegnendola si spegne anche la coda
      n.connect(mus);
      if (wet > 0) { const g = c.createGain(); g.gain.value = wet; n.connect(g).connect(musVerb); }
    } else {
      n.connect(out);
      if (wet > 0) { const g = c.createGain(); g.gain.value = wet; n.connect(g).connect(verb); }
    }
    if (ech > 0 && !music) { const g = c.createGain(); g.gain.value = ech; n.connect(g).connect(echo); }
    voices += 1;
    setTimeout(() => { voices -= 1; }, Math.max(0, (end - c.currentTime) * 1000) + 60);
  }
  function tone({ type = 'sine', f0, f1 = f0, at = 0, dur = 0.2, a = 0.004, vol = 0.2, pan = 0, wet = 0.2, ech = 0, detune = 0,
    lp = 0, lpEnd = lp, q = 1, vib = 0, vibRate = 6, music = false }) {
    const t = c.currentTime + at; const end = t + dur;
    const o = c.createOscillator(); o.type = type; o.detune.value = detune;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), end);
    if (vib) { const l = c.createOscillator(); l.frequency.value = vibRate; const lg = c.createGain(); lg.gain.value = vib; l.connect(lg).connect(o.frequency); l.start(t); l.stop(end + 0.05); }
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(0.0001, end);
    let n = o;
    if (lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = q; f.frequency.setValueAtTime(lp, t); f.frequency.exponentialRampToValueAtTime(Math.max(40, lpEnd), end); o.connect(f); n = f; }
    n.connect(g);
    bus(g, { pan, wet, ech, music, end });
    o.start(t); o.stop(end + 0.05);
  }
  function noise({ at = 0, dur = 0.2, a = 0.002, vol = 0.2, type = 'bandpass', f0 = 1200, f1 = f0, q = 1, pan = 0, wet = 0.2, ech = 0, music = false }) {
    const t = c.currentTime + at; const end = t + dur;
    const src = c.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), end);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(0.0001, end);
    src.connect(f).connect(g);
    bus(g, { pan, wet, ech, music, end });
    src.start(t, Math.random() * 1.5); src.stop(end + 0.05);
  }
  const xPan = (x) => Math.max(-0.85, Math.min(0.85, (x / 450) * 1.7 - 0.85));

  function explosion({ at = 0, size = 1, pan = 0, vol = 0.35 }) {
    noise({ at, dur: 0.05, vol: vol * 0.6, type: 'highpass', f0: 1800, pan, wet: 0.1 });
    tone({ type: 'sine', f0: 120, f1: 28, at, dur: 0.35 + size * 0.45, a: 0.003, vol: vol * 1.1, pan, wet: 0.15 });
    noise({ at, dur: 0.4 + size * 0.8, a: 0.005, vol: vol * 0.9, type: 'lowpass', f0: 1400 + size * 800, f1: 80, q: 0.7, pan, wet: 0.35, ech: size > 1.2 ? 0.25 : 0 });
    if (size > 1) for (let i = 0; i < 3; i++) noise({ at: at + 0.08 + Math.random() * 0.4, dur: 0.08, vol: vol * 0.25, type: 'bandpass', f0: 2500 + Math.random() * 2500, q: 3, pan: pan + (Math.random() - 0.5) * 0.6, wet: 0.2 });
  }
  function bugle(seq, { at = 0, vol = 0.06, root = 62, step: st = 0.14 } = {}) {
    let t = at;
    for (const [n, len] of seq) {
      if (n !== null) {
        const f = NOTE(root + n);
        tone({ type: 'sawtooth', f0: f * 0.98, f1: f, at: t, dur: st * len * 0.95, a: 0.02, vol, wet: 0.45, ech: 0.15, lp: 1100, lpEnd: 2800, q: 1.2, vib: 4, vibRate: 5.5 });
        tone({ type: 'triangle', f0: f * 2, at: t, dur: st * len * 0.9, a: 0.02, vol: vol * 0.3, wet: 0.4 });
      }
      t += st * len;
    }
  }

  // ------------------------------ colonna sonora ------------------------------
  function chordNotes(bar) {
    const [off, q] = song.chords[bar % 4];
    const r = song.key + off;
    return [r, r + (q === 'm' ? 3 : 4), r + 7];
  }
  function kick(at, vol) { tone({ type: 'sine', f0: 130, f1: 42, at, dur: 0.26, a: 0.002, vol, wet: 0.05, music: true }); }
  function snare(at, vol) {
    noise({ at, dur: 0.12, vol, type: 'highpass', f0: 1700, wet: 0.25, music: true });
    tone({ type: 'triangle', f0: 220, f1: 160, at, dur: 0.07, vol: vol * 0.8, wet: 0.05, music: true });
  }
  function playStep(at, st) {
    const sx = 60 / song.bpm / 4;
    const k = st % 16; const bar = Math.floor(st / 16); const e = song.energy;
    const ch = chordNotes(bar);
    // batteria: rullante militare sui tempi pari, cassa che sale con l'energia
    if (k === 0 || k === 8 || (e >= 2 && k === 10) || (e >= 3 && (k === 6 || k === 14))) kick(at, 0.15 + e * 0.025);
    if (k === 4 || k === 12) snare(at, 0.05 + e * 0.012);
    if (e === 0 && (k === 13 || k === 14 || k === 15)) snare(at, 0.018);
    if (e >= 1 && k % 2 === 1 && Math.random() < 0.25) snare(at, 0.016);
    if (e >= 1) noise({ at, dur: k % 4 === 2 ? 0.07 : 0.03, vol: k % 4 === 2 ? 0.026 : 0.014, type: 'highpass', f0: 7000, wet: 0.05, music: true });
    if (bar % 4 === 3 && k >= 12 && e >= 1) snare(at, 0.025 + (k - 12) * 0.01);
    if (bar % 8 === 0 && k === 0 && e >= 1) noise({ at, dur: 1.3, vol: 0.04, type: 'highpass', f0: 5000, f1: 9000, wet: 0.5, music: true });
    // basso
    if (k % 2 === 0) {
      const bn = ch[0] - 24 + (k % 4 === 2 && e >= 1 ? 12 : 0) + (k === 14 ? 7 : 0);
      tone({ type: 'sawtooth', f0: NOTE(bn), dur: sx * 1.8, vol: 0.06, lp: 300, lpEnd: 900 + e * 250, q: 5, wet: 0.05, music: true });
      tone({ type: 'sine', f0: NOTE(bn), dur: sx * 1.8, vol: 0.08, wet: 0, music: true });
    }
    // ottoni tenuti a inizio battuta
    if (k === 0) {
      for (const n of [ch[0] - 12, ch[1] - 12, ch[2] - 12, ch[0]]) {
        for (const d of [-7, 7]) tone({ type: 'sawtooth', f0: NOTE(n), dur: sx * 16, a: 0.12, vol: 0.011 + e * 0.002, detune: d, lp: 700, lpEnd: 1700, q: 2, wet: 0.45, music: true });
      }
    }
    // arpeggio quando l'azione sale
    if (e >= 2 && song.lead !== 'arp') {
      const n = [ch[0] + 12, ch[1] + 12, ch[2] + 12, ch[1] + 24][k % 4];
      tone({ type: 'triangle', f0: NOTE(n), dur: sx * 0.9, vol: 0.02, wet: 0.3, ech: 0.1, music: true });
    }
    // melodia
    const m = song.mels[Math.floor(bar / 4) % song.mels.length];
    const note = m[bar % 4][k];
    if (note === null || note === undefined) return;
    let len = 1; while (len < 4 && m[bar % 4][k + len] === null) len += 1;
    const f = NOTE(song.key + note + (song.lead === 'arp' ? 12 : 0));
    const d = sx * (song.lead === 'arp' ? 0.8 : len * 0.92);
    if (song.lead === 'bugle') {
      tone({ type: 'sawtooth', f0: f * 0.985, f1: f, dur: d, a: 0.02, vol: 0.04, wet: 0.45, ech: 0.15, lp: 900, lpEnd: 2600, q: 1.2, vib: 4, vibRate: 5.5, music: true });
      tone({ type: 'triangle', f0: f * 2, dur: d, a: 0.03, vol: 0.014, wet: 0.45, music: true });
    } else if (song.lead === 'arp') {
      tone({ type: 'square', f0: f, dur: d, vol: 0.022, lp: 3200, lpEnd: 1200, wet: 0.35, ech: 0.25, pan: Math.sin(st * 0.7) * 0.6, music: true });
      if (k % 4 === 0) tone({ type: 'sawtooth', f0: f / 2, dur: sx * 3.5, a: 0.01, vol: 0.02, lp: 1800, lpEnd: 600, wet: 0.3, music: true });
    } else if (song.lead === 'reed') {
      // ancia nasale per il deserto
      tone({ type: 'square', f0: f * 1.01, f1: f, dur: d, a: 0.015, vol: 0.026, lp: 1800, lpEnd: 1300, q: 4, wet: 0.4, ech: 0.25, vib: 7, vibRate: 6.5, music: true });
    } else {
      tone({ type: 'square', f0: f, dur: d, a: 0.01, vol: 0.024, lp: 2800, lpEnd: 1600, wet: 0.35, ech: 0.2, vib: 5, vibRate: 5.5, pan: -0.2, music: true });
      tone({ type: 'sawtooth', f0: f, dur: d, a: 0.01, vol: 0.018, detune: 9, lp: 2200, wet: 0.35, ech: 0.2, vib: 5, vibRate: 5.5, pan: 0.2, music: true });
    }
  }

  // ------------------------------ motore --------------------------------------
  function startEngine(planeId) {
    stopEngine(0.1);
    const t = c.currentTime;
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 1);
    const base = { usa: 64, uk: 78, urss: 52, ita: 72 }[planeId] || 64;
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = base;
    const o2 = c.createOscillator(); o2.type = 'square'; o2.frequency.value = base * 1.5; o2.detune.value = planeId === 'usa' ? 14 : 6;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 480; f.Q.value = 3;
    const am = c.createGain(); am.gain.value = 0.014;
    const l = c.createOscillator(); l.type = 'triangle'; l.frequency.value = base / 2;
    const lg = c.createGain(); lg.gain.value = 0.008; l.connect(lg).connect(am.gain);
    o.connect(f); o2.connect(f); f.connect(am).connect(g);
    const src = c.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const nf = c.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 900; nf.Q.value = 0.7;
    const ng = c.createGain(); ng.gain.value = 0.012; src.connect(nf).connect(ng).connect(g);
    g.connect(out);
    [o, o2, l, src].forEach((n) => n.start(t));
    engine = { g, nodes: [o, o2, l, src], o, o2, base };
  }
  function stopEngine(fade = 0.6) {
    if (!engine || !c) return;
    const t = c.currentTime; const e = engine; engine = null;
    e.g.gain.cancelScheduledValues(t); e.g.gain.setValueAtTime(e.g.gain.value, t); e.g.gain.linearRampToValueAtTime(0, t + fade);
    e.nodes.forEach((n) => { try { n.stop(t + fade + 0.1); } catch { /* gia' fermo */ } });
  }

  return {
    unlock() { ready(); },
    music(name) {
      if (!ready()) return;
      const next = SONGS[name] || null;
      if (next === song) return;
      song = next; beat = c.currentTime + 0.15; step = 0;
    },
    toggleMusic() {
      musicOn = !musicOn;
      if (mus && c) mus.gain.setTargetAtTime(musicOn ? 0.75 : 0, c.currentTime, 0.1);
      return musicOn;
    },
    tick() {
      if (!c || c.state !== 'running' || !song) return;
      const now = c.currentTime; const sx = 60 / song.bpm / 4;
      if (beat < now - 0.3) beat = now + 0.05;
      while (beat < now + 0.12) { playStep(Math.max(0, beat - now), step); beat += sx; step += 1; }
    },
    engine(planeId) { if (ready()) startEngine(planeId); },
    engineThrottle(v) { if (engine && c) { const f = engine.base * (1 + v * 0.12); engine.o.frequency.setTargetAtTime(f, c.currentTime, 0.15); engine.o2.frequency.setTargetAtTime(f * 1.5, c.currentTime, 0.15); } },
    engineOff() { stopEngine(); },
    stopAll() { song = null; stopEngine(0.3); },
    // ---------------------------------------------------------- armi del giocatore
    gun(kind, x) {
      if (!ready()) return;
      const pan = xPan(x) * 0.5;
      if (kind === 'cannon') {
        if (!gate('gun', 0.12)) return;
        noise({ dur: 0.03, vol: 0.09, type: 'highpass', f0: 2400, pan, wet: 0.05 });
        tone({ type: 'sine', f0: 150, f1: 55, dur: 0.1, vol: 0.12, pan, wet: 0.05 });
      } else {
        if (!gate('gun', 0.075)) return;
        const p = kind === 'focus' ? 1.25 : kind === 'fan' ? 0.9 : 1;
        noise({ dur: 0.025, vol: 0.05, type: 'bandpass', f0: 2600 * p, q: 1.5, pan, wet: 0.04 });
        tone({ type: 'square', f0: 420 * p, f1: 160, dur: 0.04, vol: 0.025, lp: 1800, pan, wet: 0 });
      }
    },
    rocket(x) {
      if (!ready() || !gate('rocket', 0.15)) return;
      noise({ dur: 0.35, a: 0.02, vol: 0.06, type: 'bandpass', f0: 600, f1: 2400, q: 2, pan: xPan(x), wet: 0.15 });
    },
    // ---------------------------------------------------------- nemici
    enemyShot(x, big = false) {
      if (!ready() || !gate(big ? 'eshotB' : 'eshot', big ? 0.12 : 0.09)) return;
      if (big) { tone({ type: 'sine', f0: 110, f1: 40, dur: 0.25, vol: 0.12, pan: xPan(x), wet: 0.25 }); noise({ dur: 0.12, vol: 0.06, type: 'lowpass', f0: 1200, f1: 200, pan: xPan(x), wet: 0.3 }); return; }
      tone({ type: 'square', f0: 900, f1: 500, dur: 0.06, vol: 0.022, lp: 2400, pan: xPan(x), wet: 0.1 });
    },
    hit(x) {
      if (!ready() || !gate('hit', 0.05)) return;
      noise({ dur: 0.04, vol: 0.05, type: 'bandpass', f0: 3800, q: 3, pan: xPan(x), wet: 0.05 });
      tone({ type: 'square', f0: 1400 + Math.random() * 400, f1: 900, dur: 0.03, vol: 0.015, pan: xPan(x), wet: 0 });
    },
    boom(x, size = 1) {
      if (!ready() || !gate(size > 1.5 ? 'boomB' : 'boom', size > 1.5 ? 0.1 : 0.06)) return;
      explosion({ size, pan: xPan(x), vol: Math.min(0.45, 0.18 + size * 0.1) });
    },
    splash(x) {
      if (!ready() || !gate('splash', 0.15)) return;
      noise({ dur: 0.8, a: 0.01, vol: 0.12, type: 'lowpass', f0: 3000, f1: 300, pan: xPan(x), wet: 0.3 });
    },
    warning() {
      if (!ready()) return;
      for (let i = 0; i < 3; i++) {
        tone({ type: 'sawtooth', f0: 380, f1: 760, at: i * 1.1, dur: 0.55, a: 0.1, vol: 0.05, lp: 2000, wet: 0.5 });
        tone({ type: 'sawtooth', f0: 760, f1: 380, at: i * 1.1 + 0.55, dur: 0.55, vol: 0.05, lp: 2000, wet: 0.5 });
      }
    },
    bossDown() {
      if (!ready()) return;
      for (let i = 0; i < 9; i++) explosion({ at: i * 0.22, size: 1.5 + (i % 3) * 0.4, pan: (Math.random() - 0.5) * 1.4, vol: 0.3 });
      explosion({ at: 2.2, size: 3, vol: 0.5 });
    },
    // ---------------------------------------------------------- giocatore
    playerDown(x) {
      if (!ready()) return;
      explosion({ size: 2, pan: xPan(x), vol: 0.45 });
      tone({ type: 'sawtooth', f0: 600, f1: 60, dur: 1.2, vol: 0.06, lp: 1800, lpEnd: 200, wet: 0.4 });
    },
    shieldHit() { if (ready()) { tone({ type: 'sine', f0: 1200, f1: 300, dur: 0.4, vol: 0.12, wet: 0.4 }); noise({ dur: 0.2, vol: 0.08, type: 'bandpass', f0: 3000, f1: 800, q: 2, wet: 0.3 }); } },
    pickup(kind) {
      if (!ready()) return;
      const seqs = { P: [0, 4, 7, 12, 16], B: [0, 3, 7, 10], S: [0, 7, 12, 19], G: [0, 5, 9, 12, 17], U: [0, 4, 7, 12, 16, 19, 24] };
      (seqs[kind] || seqs.P).forEach((n, i) => tone({ type: 'square', f0: NOTE(72 + n), at: i * 0.05, dur: 0.12, vol: 0.05, lp: 4000, wet: 0.25 }));
    },
    medal(chain) {
      if (!ready() || !gate('medal', 0.05)) return;
      const n = 76 + Math.min(14, chain);
      tone({ type: 'triangle', f0: NOTE(n), dur: 0.25, vol: 0.09, wet: 0.35 });
      tone({ type: 'sine', f0: NOTE(n + 12), at: 0.05, dur: 0.3, vol: 0.06, wet: 0.35 });
    },
    bomb(type) {
      if (!ready()) return;
      if (type === 'carpet') {
        // stormo di bombardieri che passa + fischi + tappeto di esplosioni
        tone({ type: 'sawtooth', f0: 70, f1: 60, dur: 2.2, a: 0.4, vol: 0.06, lp: 500, wet: 0.4 });
        for (let i = 0; i < 6; i++) {
          tone({ type: 'sine', f0: 2200, f1: 600, at: 0.2 + i * 0.08, dur: 0.6, a: 0.05, vol: 0.025, wet: 0.3 });
          explosion({ at: 0.75 + i * 0.12, size: 1.6, pan: (i / 5) * 1.4 - 0.7, vol: 0.3 });
        }
      } else if (type === 'shock') {
        tone({ type: 'sawtooth', f0: 300, f1: 1400, dur: 0.6, a: 0.05, vol: 0.06, lp: 3000, wet: 0.3 });
        explosion({ at: 0.6, size: 3, vol: 0.55 });
        noise({ at: 0.6, dur: 1.4, vol: 0.12, type: 'bandpass', f0: 4000, f1: 200, q: 1, wet: 0.5, ech: 0.3 });
      } else {
        for (let i = 0; i < 12; i++) noise({ at: i * 0.04, dur: 0.4, a: 0.02, vol: 0.05, type: 'bandpass', f0: 700, f1: 3000, q: 2, pan: (i % 2 ? 0.6 : -0.6), wet: 0.2 });
        for (let i = 0; i < 6; i++) explosion({ at: 0.45 + i * 0.09, size: 1.4, pan: (Math.random() - 0.5) * 1.4, vol: 0.28 });
      }
    },
    // ---------------------------------------------------------- menu e fasi
    select() { if (ready()) tone({ type: 'square', f0: 660, f1: 880, dur: 0.06, vol: 0.05, lp: 3000, wet: 0.1 }); },
    confirm() { if (ready()) bugle([[0, 1], [4, 1], [7, 1], [12, 3]], { vol: 0.07, step: 0.1 }); },
    takeoff() { if (ready()) noise({ dur: 2, a: 0.6, vol: 0.06, type: 'bandpass', f0: 300, f1: 1600, q: 1, wet: 0.3 }); },
    levelStart() { if (ready()) bugle([[0, 1], [0, 1], [0, 1], [5, 3], [null, 1], [0, 1], [5, 1], [9, 4]], { vol: 0.06, root: 62, step: 0.13 }); },
    clear() { if (ready()) bugle([[0, 1], [4, 1], [7, 1], [12, 2], [7, 1], [12, 4], [null, 1], [16, 2], [19, 5]], { vol: 0.07, root: 60, step: 0.13 }); },
    oneUp() { if (ready()) [0, 4, 7, 12, 7, 12, 16, 24].forEach((n, i) => tone({ type: 'square', f0: NOTE(76 + n), at: i * 0.07, dur: 0.12, vol: 0.05, wet: 0.3 })); },
    gameOver() { if (ready()) bugle([[7, 2], [5, 2], [3, 2], [0, 6]], { vol: 0.06, root: 57, step: 0.2 }); },
  };
}
