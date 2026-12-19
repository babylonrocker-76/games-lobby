// ULTIMO BASTIONE - suoni e colonna sonora futuristici, sintetizzati al volo con Web Audio (nessun file audio).
// Catena: voci -> compressore -> uscita, con riverbero ed eco come mandate e un distorsore per bassi e
// esplosioni. Colonna sonora darksynth: cassa dritta, basso distorto, pad "pompati", arpeggi e lead.
// Ogni suono ha un limite di ripetizione: con sei torri che sparano insieme non diventa mai un muro di rumore.

const NOTE = (n) => 440 * 2 ** ((n - 69) / 12);
const MAX_VOICES = 64;

const mel = (str) => str.split('|').map((bar) => bar.trim().split(/\s+/).map((tk) => (tk === '.' ? null : Number(tk))));
const SONGS = {
  // armeria: pad lenti, arpeggio leggero, nessuna cassa
  shop: { bpm: 96, key: 57, energy: 0, chords: [[0, 'm'], [-4, 'M'], [-2, 'M'], [-5, 'm']],
    mels: [mel('12 . . . . . 10 . 8 . . . 7 . . . | 8 . . . . . 7 . 5 . . . 3 . . . | 5 . . . 7 . . . 8 . . . 10 . . . | 7 . . . . . . . . . . . . . . .')] },
  battle: { bpm: 118, key: 50, energy: 2, chords: [[0, 'm'], [0, 'm'], [-4, 'M'], [-2, 'M'], [0, 'm'], [0, 'm'], [3, 'M'], [-2, 'M']],
    mels: [mel('12 . . 15 . . 14 . 12 . . 10 . . 7 . | . . . . . . . . 10 . 12 . . . 7 . | 8 . . 12 . . 15 . 14 . . 12 . . 10 . | 12 . . . . . . . . . . . . . . .'),
      mel('19 . 17 . 15 . 14 . 15 . . . 12 . . . | 14 . 15 . 17 . 19 . 22 . . . 19 . . . | 20 . . 19 . . 17 . 15 . . 14 . . 12 . | 14 . . . 10 . . . 12 . . . . . . .')] },
  boss: { bpm: 138, key: 49, energy: 3, chords: [[0, 'm'], [1, 'M'], [-2, 'M'], [-1, 'M']], lead: 'arp',
    mels: [mel('0 3 7 12 0 3 7 12 0 3 7 12 15 12 7 3 | 1 5 8 13 1 5 8 13 1 5 8 13 17 13 8 5 | -2 2 5 10 -2 2 5 10 -2 2 5 10 14 10 5 2 | -1 3 6 11 -1 3 6 11 -1 3 6 11 15 11 6 3')] },
};

export function createBastioneAudio() {
  let c = null; let out = null; let verb = null; let echo = null; let mus = null; let musVerb = null; let musEcho = null; let noiseBuf = null; let drive = null;
  let voices = 0; let musicOn = true;
  const last = new Map();
  let song = null; let beat = 0; let step = 0;
  let duck = null; // pompaggio dei pad a tempo con la cassa

  function curve(k) { const n = 1024; const a = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / n) * 2 - 1; a[i] = ((1 + k) * x) / (1 + k * Math.abs(x)); } return a; }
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
    const len = Math.floor(c.sampleRate * 2.2);
    const ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch); let lp = 0;
      for (let i = 0; i < len; i++) { lp = lp * 0.4 + (Math.random() * 2 - 1) * 0.6; d[i] = lp * (1 - i / len) ** 2.8; }
    }
    const mkVerb = (dest, amount) => { const conv = c.createConvolver(); conv.buffer = ir; const wet = c.createGain(); wet.gain.value = amount; const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 180; hp.connect(conv).connect(wet).connect(dest); return hp; };
    const mkEcho = (dest, time, fbk) => { const ein = c.createGain(); const dl = c.createDelay(1.5); dl.delayTime.value = time; const fb = c.createGain(); fb.gain.value = fbk; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2600; ein.connect(dl); dl.connect(f).connect(fb).connect(dl); f.connect(dest); return ein; };
    verb = mkVerb(comp, 0.45);
    echo = mkEcho(comp, 0.22, 0.32);
    mus = c.createGain(); mus.gain.value = musicOn ? 0.7 : 0; mus.connect(comp);
    musVerb = mkVerb(mus, 0.45);
    musEcho = mkEcho(mus, (60 / 118) * 0.75, 0.35);
    duck = c.createGain(); duck.gain.value = 1; duck.connect(mus);
    drive = c.createWaveShaper(); drive.curve = curve(6); drive.connect(comp);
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
  function bus(node, { pan = 0, wet = 0.2, ech = 0, music = false, ducked = false, dist = false, end }) {
    let n = node;
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); n.connect(p); n = p; }
    if (music) {
      n.connect(ducked ? duck : mus);
      if (wet > 0) { const g = c.createGain(); g.gain.value = wet; n.connect(g).connect(musVerb); }
      if (ech > 0) { const g = c.createGain(); g.gain.value = ech; n.connect(g).connect(musEcho); }
    } else {
      n.connect(dist ? drive : out);
      if (wet > 0) { const g = c.createGain(); g.gain.value = wet; n.connect(g).connect(verb); }
      if (ech > 0) { const g = c.createGain(); g.gain.value = ech; n.connect(g).connect(echo); }
    }
    voices += 1;
    setTimeout(() => { voices -= 1; }, Math.max(0, (end - c.currentTime) * 1000) + 60);
  }
  function tone({ type = 'sine', f0, f1 = f0, at = 0, dur = 0.2, a = 0.004, vol = 0.2, pan = 0, wet = 0.2, ech = 0, detune = 0,
    lp = 0, lpEnd = lp, q = 1, vib = 0, vibRate = 6, fm = 0, fmRatio = 2, music = false, ducked = false, dist = false, hold = 0 }) {
    const t = c.currentTime + at; const end = t + dur;
    const o = c.createOscillator(); o.type = type; o.detune.value = detune;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), end);
    const extra = [];
    if (vib) { const l = c.createOscillator(); l.frequency.value = vibRate; const lg = c.createGain(); lg.gain.value = vib; l.connect(lg).connect(o.frequency); extra.push(l); }
    if (fm) { const m = c.createOscillator(); m.frequency.setValueAtTime(f0 * fmRatio, t); if (f1 !== f0) m.frequency.exponentialRampToValueAtTime(Math.max(1, f1 * fmRatio), end); const mg = c.createGain(); mg.gain.setValueAtTime(fm, t); mg.gain.exponentialRampToValueAtTime(Math.max(1, fm * 0.05), end); m.connect(mg).connect(o.frequency); extra.push(m); }
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + a);
    if (hold) g.gain.setValueAtTime(vol, t + a + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    let n = o;
    if (lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = q; f.frequency.setValueAtTime(lp, t); f.frequency.exponentialRampToValueAtTime(Math.max(40, lpEnd), end); o.connect(f); n = f; }
    n.connect(g);
    bus(g, { pan, wet, ech, music, ducked, dist, end });
    o.start(t); o.stop(end + 0.05);
    for (const x of extra) { x.start(t); x.stop(end + 0.05); }
  }
  function noise({ at = 0, dur = 0.2, a = 0.002, vol = 0.2, type = 'bandpass', f0 = 1200, f1 = f0, q = 1, pan = 0, wet = 0.2, ech = 0, music = false, dist = false }) {
    const t = c.currentTime + at; const end = t + dur;
    const src = c.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), end);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(0.0001, end);
    src.connect(f).connect(g);
    bus(g, { pan, wet, ech, music, dist, end });
    src.start(t, Math.random() * 1.5); src.stop(end + 0.05);
  }
  const xPan = (x) => Math.max(-0.85, Math.min(0.85, (x / 450) * 1.7 - 0.85));
  // esplosione al plasma: schiocco, sub che precipita, rombo filtrato e coda elettrica
  function explosion({ at = 0, size = 1, pan = 0, vol = 0.35 }) {
    noise({ at, dur: 0.06, vol: vol * 0.7, type: 'highpass', f0: 2500, pan, wet: 0.1 });
    tone({ type: 'sine', f0: 160, f1: 26, at, dur: 0.35 + size * 0.45, a: 0.002, vol: vol * 1.2, pan, wet: 0.1 });
    noise({ at, dur: 0.4 + size * 0.7, a: 0.004, vol: vol * 0.8, type: 'lowpass', f0: 1800 + size * 900, f1: 70, q: 0.8, pan, wet: 0.4, dist: true });
    tone({ type: 'sawtooth', f0: 1600, f1: 90, at, dur: 0.25 + size * 0.15, vol: vol * 0.12, lp: 4000, lpEnd: 300, pan, wet: 0.3, ech: size > 1.2 ? 0.25 : 0 });
  }
  // sintetizzatore "ottoni" futuristico per i segnali di battaglia
  function brass(seq, { at = 0, vol = 0.06, root = 50, st = 0.16 } = {}) {
    let t = at;
    for (const [n, len] of seq) {
      if (n !== null) {
        const f = NOTE(root + n);
        for (const d of [-10, 0, 10]) tone({ type: 'sawtooth', f0: f, at: t, dur: st * len * 0.95, a: 0.02, vol: vol * 0.5, detune: d, wet: 0.5, ech: 0.2, lp: 600, lpEnd: 3200, q: 3 });
        tone({ type: 'square', f0: f / 2, at: t, dur: st * len * 0.95, a: 0.02, vol: vol * 0.4, wet: 0.3, lp: 700 });
      }
      t += st * len;
    }
  }

  // ------------------------------ colonna sonora ------------------------------
  function chordNotes(bar) {
    const [off, q] = song.chords[bar % song.chords.length];
    const r = song.key + off;
    return [r, r + (q === 'm' ? 3 : 4), r + 7];
  }
  function kick(at, vol) {
    tone({ type: 'sine', f0: 150, f1: 40, at, dur: 0.32, a: 0.001, vol, wet: 0.03, music: true });
    noise({ at, dur: 0.015, vol: vol * 0.25, type: 'highpass', f0: 3000, wet: 0, music: true });
    // i pad si abbassano a ogni colpo di cassa (sidechain)
    const t = c.currentTime + at;
    duck.gain.setValueAtTime(0.25, t); duck.gain.linearRampToValueAtTime(1, t + (60 / song.bpm) * 0.45);
  }
  function snare(at, vol) {
    noise({ at, dur: 0.18, vol, type: 'bandpass', f0: 1800, q: 0.6, wet: 0.55, music: true });
    tone({ type: 'triangle', f0: 240, f1: 160, at, dur: 0.08, vol: vol * 0.7, wet: 0.2, music: true });
  }
  function playStep(at, st) {
    const sx = 60 / song.bpm / 4;
    const k = st % 16; const bar = Math.floor(st / 16); const e = song.energy;
    const ch = chordNotes(bar);
    if (e > 0) {
      if (k % 4 === 0) kick(at, 0.2 + e * 0.02);
      if (k === 4 || k === 12) snare(at, 0.07 + e * 0.01);
      if (e >= 3 && (k === 14 || k === 15)) snare(at, 0.035);
      noise({ at, dur: k % 4 === 2 ? 0.08 : 0.025, vol: k % 4 === 2 ? 0.03 : 0.013, type: 'highpass', f0: 8000, wet: 0.05, music: true });
      // basso distorto in sedicesimi (ottava sul controtempo)
      const bn = ch[0] - 24 + (k % 4 === 2 ? 12 : 0);
      if (k % 2 === 0 || e >= 3) tone({ type: 'sawtooth', f0: NOTE(bn), dur: sx * 0.9, vol: 0.055, lp: 220, lpEnd: 900 + e * 300, q: 8, wet: 0.02, music: true });
      if (k % 4 === 0) tone({ type: 'sine', f0: NOTE(ch[0] - 24), dur: sx * 3.5, vol: 0.07, wet: 0, music: true });
    } else if (k === 0) {
      tone({ type: 'sine', f0: NOTE(ch[0] - 24), dur: sx * 15, a: 0.4, vol: 0.06, wet: 0.2, music: true });
    }
    // pad pompati
    if (k === 0) {
      for (const n of [ch[0] - 12, ch[1] - 12, ch[2] - 12, ch[0], ch[2]]) {
        for (const d of [-12, 12]) tone({ type: 'sawtooth', f0: NOTE(n), dur: sx * 16, a: e > 0 ? 0.05 : 0.6, vol: 0.009 + e * 0.001, detune: d, lp: 500, lpEnd: e > 0 ? 2400 : 1200, q: 2, wet: 0.5, music: true, ducked: true });
      }
    }
    // arpeggio
    if (e >= 1 || k % 2 === 0) {
      const seq = [ch[0], ch[1], ch[2], ch[0] + 12, ch[2], ch[1]];
      const n = seq[st % seq.length] + 12;
      tone({ type: 'square', f0: NOTE(n), dur: sx * 0.7, vol: e > 0 ? 0.016 : 0.012, lp: 3200, lpEnd: 900, q: 4, wet: 0.35, ech: 0.3, pan: Math.sin(st * 0.5) * 0.5, music: true });
    }
    // melodia
    const m = song.mels[Math.floor(bar / 4) % song.mels.length];
    const note = m[bar % 4][k];
    if (note === null || note === undefined) return;
    let len = 1; while (len < 6 && m[bar % 4][k + len] === null) len += 1;
    const f = NOTE(song.key + note + 12);
    if (song.lead === 'arp') {
      tone({ type: 'sawtooth', f0: f, dur: sx * 0.8, vol: 0.02, lp: 3500, lpEnd: 1200, q: 3, wet: 0.35, ech: 0.2, pan: Math.sin(st * 0.7) * 0.6, music: true });
    } else if (e === 0) {
      tone({ type: 'sine', f0: f, dur: sx * len * 1.3, a: 0.08, vol: 0.035, wet: 0.7, ech: 0.4, vib: 4, vibRate: 5, fm: f * 0.5, fmRatio: 2, music: true });
    } else {
      const d = sx * len * 0.95;
      tone({ type: 'sawtooth', f0: f, dur: d, a: 0.01, vol: 0.022, lp: 2800, lpEnd: 1500, q: 2, wet: 0.4, ech: 0.3, vib: 6, vibRate: 5.5, pan: -0.25, music: true });
      tone({ type: 'sawtooth', f0: f, dur: d, a: 0.01, vol: 0.018, detune: 14, lp: 2400, wet: 0.4, ech: 0.3, pan: 0.25, music: true });
    }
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
      if (mus && c) mus.gain.setTargetAtTime(musicOn ? 0.7 : 0, c.currentTime, 0.1);
      return musicOn;
    },
    tick() {
      if (!c || c.state !== 'running' || !song) return;
      const now = c.currentTime; const sx = 60 / song.bpm / 4;
      if (beat < now - 0.3) beat = now + 0.05;
      while (beat < now + 0.12) { playStep(Math.max(0, beat - now), step); beat += sx; step += 1; }
    },
    stopAll() { song = null; },
    // ---------------------------------------------------------- eroe: blaster
    shot(level, x) {
      if (!ready() || !gate('shot', 0.07)) return;
      const pan = xPan(x) * 0.5; const p = 1 + level * 0.1;
      tone({ type: 'sine', f0: 1800 * p, f1: 220, dur: 0.09, vol: 0.05, fm: 900, fmRatio: 1.5, pan, wet: 0.08 });
      tone({ type: 'square', f0: 700 * p, f1: 120, dur: 0.05, vol: 0.012, lp: 3000, pan, wet: 0 });
      if (level >= 5) tone({ type: 'sawtooth', f0: 180, f1: 60, dur: 0.1, vol: 0.04, lp: 1200, pan, wet: 0.05, dist: true });
    },
    // ---------------------------------------------------------- torri
    turret(kind, x) {
      if (!ready()) return;
      const pan = xPan(x);
      if (kind === 'minigun') {
        if (!gate('minigun', 0.055)) return;
        tone({ type: 'square', f0: 1400, f1: 300, dur: 0.035, vol: 0.022, lp: 3500, pan, wet: 0.04 });
        noise({ dur: 0.025, vol: 0.035, type: 'bandpass', f0: 3200, q: 2, pan, wet: 0 });
      } else if (kind === 'shotgun') {
        if (!gate('shotgun', 0.12)) return;
        noise({ dur: 0.25, vol: 0.12, type: 'lowpass', f0: 5000, f1: 300, pan, wet: 0.3, dist: true });
        tone({ type: 'sine', f0: 180, f1: 45, dur: 0.2, vol: 0.14, pan, wet: 0.1 });
        tone({ type: 'sawtooth', f0: 2400, f1: 400, dur: 0.12, vol: 0.02, lp: 5000, pan, wet: 0.2 });
      } else if (kind === 'fiamme') {
        if (!gate('fiamme', 0.11)) return;
        noise({ dur: 0.2, a: 0.03, vol: 0.06, type: 'bandpass', f0: 900, f1: 1400, q: 0.7, pan, wet: 0.2 });
        noise({ dur: 0.18, a: 0.02, vol: 0.025, type: 'highpass', f0: 5000, pan, wet: 0.05 });
        tone({ type: 'sawtooth', f0: 70, dur: 0.18, a: 0.03, vol: 0.02, lp: 300, pan, wet: 0 });
      } else if (kind === 'missili') {
        if (!gate('missili', 0.14)) return;
        tone({ type: 'square', f0: NOTE(96), dur: 0.05, vol: 0.02, wet: 0.1, pan });
        tone({ type: 'square', f0: NOTE(96), at: 0.07, dur: 0.05, vol: 0.02, wet: 0.1, pan });
        noise({ at: 0.05, dur: 0.5, a: 0.03, vol: 0.07, type: 'bandpass', f0: 400, f1: 3000, q: 1.5, pan, wet: 0.25 });
      } else if (kind === 'laser') {
        if (!gate('laser', 0.15)) return;
        tone({ type: 'sawtooth', f0: 440, dur: 0.17, a: 0.02, vol: 0.014, lp: 2400, pan, wet: 0.2, vib: 25, vibRate: 30 });
        tone({ type: 'sine', f0: 1760, dur: 0.17, a: 0.02, vol: 0.012, pan, wet: 0.2, fm: 200, fmRatio: 0.5 });
      } else if (kind === 'tesla') {
        if (!gate('tesla', 0.1)) return;
        noise({ dur: 0.16, vol: 0.08, type: 'highpass', f0: 3000, pan, wet: 0.25 });
        tone({ type: 'square', f0: 90, f1: 60, dur: 0.16, vol: 0.035, lp: 3500, pan, wet: 0.1, vib: 80, vibRate: 60 });
      } else if (kind === 'criogeno') {
        if (!gate('criogeno', 0.15)) return;
        noise({ dur: 0.35, a: 0.02, vol: 0.07, type: 'highpass', f0: 2500, f1: 6000, pan, wet: 0.3 });
        tone({ type: 'sine', f0: 2200, f1: 3200, dur: 0.25, vol: 0.02, fm: 900, fmRatio: 2.5, pan, wet: 0.4 });
      } else if (kind === 'rotaia') {
        if (!gate('rotaia', 0.2)) return;
        tone({ type: 'sawtooth', f0: 300, f1: 2400, dur: 0.12, vol: 0.025, lp: 4000, pan, wet: 0.1 });
        noise({ at: 0.1, dur: 0.3, vol: 0.13, type: 'lowpass', f0: 7000, f1: 400, pan, wet: 0.35, dist: true });
        tone({ type: 'sine', at: 0.1, f0: 140, f1: 40, dur: 0.3, vol: 0.12, pan, wet: 0.2 });
      } else if (kind === 'orbitale') {
        if (!gate('orbitale', 0.25)) return;
        tone({ type: 'sine', f0: 600, f1: 1800, dur: 0.5, vol: 0.03, fm: 30, fmRatio: 0.05, pan, wet: 0.4 });
        tone({ type: 'square', f0: NOTE(84), dur: 0.06, vol: 0.015, wet: 0.2, pan });
        tone({ type: 'square', f0: NOTE(88), at: 0.1, dur: 0.06, vol: 0.015, wet: 0.2, pan });
      }
    },
    // ---------------------------------------------------------- alieni
    hit(x) {
      if (!ready() || !gate('hit', 0.045)) return;
      tone({ type: 'square', f0: 900 + Math.random() * 300, f1: 300, dur: 0.035, vol: 0.016, lp: 2500, pan: xPan(x), wet: 0 });
    },
    armor(x) {
      if (!ready() || !gate('armor', 0.08)) return;
      tone({ type: 'sine', f0: 2600 + Math.random() * 600, f1: 2000, dur: 0.12, vol: 0.03, fm: 600, fmRatio: 1.41, pan: xPan(x), wet: 0.3 });
    },
    die(x, size = 1) {
      if (!ready() || !gate(size > 1.5 ? 'dieB' : 'die', size > 1.5 ? 0.08 : 0.04)) return;
      const pan = xPan(x); const f = 500 / size + Math.random() * 150;
      tone({ type: 'sawtooth', f0: f, f1: f * 0.25, dur: 0.18 + size * 0.1, vol: 0.04, lp: 2000, lpEnd: 300, fm: f * 2, fmRatio: 1.7, pan, wet: 0.2 });
      noise({ dur: 0.12 + size * 0.08, vol: 0.05 + size * 0.02, type: 'bandpass', f0: 1200, f1: 300, q: 3, pan, wet: 0.15 });
    },
    boom(x, size = 1) {
      if (!ready() || !gate(size > 1.5 ? 'boomB' : 'boom', size > 1.5 ? 0.1 : 0.06)) return;
      explosion({ size, pan: xPan(x), vol: Math.min(0.42, 0.16 + size * 0.1) });
    },
    zap(x) { if (ready() && gate('zap', 0.08)) noise({ dur: 0.09, vol: 0.06, type: 'bandpass', f0: 6000, q: 2, pan: xPan(x), wet: 0.15 }); },
    // colpo sullo scudo delle mura
    wallHit(x, big = false) {
      if (!ready() || !gate(big ? 'wallB' : 'wall', big ? 0.2 : 0.15)) return;
      const pan = xPan(x);
      tone({ type: 'sine', f0: big ? 300 : 520, f1: big ? 60 : 180, dur: big ? 0.5 : 0.18, vol: big ? 0.16 : 0.05, fm: big ? 400 : 200, fmRatio: 1.5, pan, wet: 0.35 });
      noise({ dur: big ? 0.5 : 0.12, vol: big ? 0.12 : 0.03, type: 'bandpass', f0: big ? 900 : 2500, f1: 300, q: 2, pan, wet: 0.35, dist: big });
    },
    spit(x) {
      if (!ready() || !gate('spit', 0.12)) return;
      tone({ type: 'sine', f0: 200, f1: 900, dur: 0.15, vol: 0.05, fm: 300, fmRatio: 0.5, pan: xPan(x), wet: 0.2 });
      noise({ dur: 0.15, vol: 0.03, type: 'bandpass', f0: 800, f1: 2200, q: 4, pan: xPan(x), wet: 0.1 });
    },
    // cecchino che carica il raggio: un fischio che sale
    charge(x) {
      if (!ready() || !gate('charge', 0.25)) return;
      tone({ type: 'sine', f0: 600, f1: 2400, dur: 0.9, a: 0.05, vol: 0.022, fm: 40, fmRatio: 0.25, pan: xPan(x), wet: 0.25 });
    },
    // colpo del cecchino
    snipe(x) {
      if (!ready() || !gate('snipe', 0.1)) return;
      tone({ type: 'sawtooth', f0: 3200, f1: 300, dur: 0.22, vol: 0.04, lp: 5000, lpEnd: 800, pan: xPan(x), wet: 0.3, ech: 0.15 });
    },
    // partenza della bomba del mortaio
    thump(x) {
      if (!ready() || !gate('thump', 0.15)) return;
      tone({ type: 'sine', f0: 140, f1: 50, dur: 0.25, vol: 0.12, pan: xPan(x), wet: 0.25 });
      noise({ dur: 0.18, vol: 0.05, type: 'lowpass', f0: 900, f1: 200, q: 1, pan: xPan(x), wet: 0.2 });
    },
    // il kamikaze inizia la corsa: bip d'allarme
    beep(x) {
      if (!ready() || !gate('beep', 0.2)) return;
      for (let i = 0; i < 3; i++) tone({ type: 'square', f0: 1800, at: i * 0.09, dur: 0.05, vol: 0.018, lp: 4000, pan: xPan(x), wet: 0.1 });
    },
    screech(x) {
      if (!ready() || !gate('screech', 0.5)) return;
      tone({ type: 'sawtooth', f0: 2200, f1: 700, dur: 0.35, a: 0.02, vol: 0.03, lp: 4000, fm: 1500, fmRatio: 1.33, pan: xPan(x), wet: 0.35, ech: 0.2 });
    },
    roar() {
      if (!ready()) return;
      tone({ type: 'sawtooth', f0: 75, f1: 45, dur: 1.8, a: 0.1, vol: 0.12, lp: 900, lpEnd: 200, fm: 60, fmRatio: 0.51, wet: 0.5, dist: true });
      tone({ type: 'sawtooth', f0: 150, f1: 70, dur: 1.5, a: 0.1, vol: 0.05, lp: 1200, lpEnd: 300, vib: 10, vibRate: 13, wet: 0.5, ech: 0.3 });
      noise({ dur: 1.6, a: 0.1, vol: 0.1, type: 'bandpass', f0: 500, f1: 150, q: 1, wet: 0.5 });
    },
    bossDown() {
      if (!ready()) return;
      for (let i = 0; i < 8; i++) explosion({ at: i * 0.2, size: 1.4 + (i % 3) * 0.4, pan: (Math.random() - 0.5) * 1.4, vol: 0.28 });
      explosion({ at: 1.8, size: 3, vol: 0.5 });
      tone({ type: 'sawtooth', f0: 1200, f1: 40, at: 1.8, dur: 2.5, vol: 0.05, lp: 3000, lpEnd: 100, wet: 0.6, ech: 0.3 });
    },
    // ---------------------------------------------------------- eroe colpito, crediti, armeria
    hurt() {
      if (!ready()) return;
      for (let i = 0; i < 3; i++) tone({ type: 'square', f0: 880, f1: 660, at: i * 0.12, dur: 0.1, vol: 0.045, lp: 3000, wet: 0.2 });
      noise({ dur: 0.25, vol: 0.09, type: 'bandpass', f0: 1500, f1: 300, q: 2, wet: 0.2, dist: true });
    },
    coin() { if (ready() && gate('coin', 0.05)) { tone({ type: 'sine', f0: NOTE(91), dur: 0.06, vol: 0.025, fm: 800, fmRatio: 2, wet: 0.15 }); tone({ type: 'sine', f0: NOTE(98), at: 0.05, dur: 0.1, vol: 0.022, wet: 0.2, ech: 0.15 }); } },
    select() { if (ready()) tone({ type: 'sine', f0: 1200, f1: 1800, dur: 0.06, vol: 0.04, fm: 300, fmRatio: 2, wet: 0.15 }); },
    error() { if (ready()) { tone({ type: 'square', f0: 220, dur: 0.09, vol: 0.04, lp: 1200, wet: 0.05 }); tone({ type: 'square', f0: 165, at: 0.1, dur: 0.14, vol: 0.04, lp: 1200, wet: 0.05 }); } },
    build() {
      if (!ready()) return;
      // servomotori e bloccaggi, poi accensione
      tone({ type: 'sawtooth', f0: 120, f1: 380, dur: 0.4, vol: 0.04, lp: 1500, wet: 0.2, vib: 8, vibRate: 20 });
      for (let i = 0; i < 3; i++) noise({ at: 0.1 + i * 0.12, dur: 0.05, vol: 0.06, type: 'bandpass', f0: 2500, q: 3, wet: 0.15 });
      [0, 7, 12, 19].forEach((n, i) => tone({ type: 'sine', f0: NOTE(72 + n), at: 0.45 + i * 0.06, dur: 0.18, vol: 0.035, fm: 300, fmRatio: 2, wet: 0.35, ech: 0.2 }));
    },
    upgrade() { if (ready()) [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => tone({ type: 'sine', f0: NOTE(67 + n), at: i * 0.045, dur: 0.15, vol: 0.035, fm: 400, fmRatio: 2, wet: 0.35, ech: 0.2 })); },
    sell() { if (ready()) [12, 7, 4, 0].forEach((n, i) => tone({ type: 'triangle', f0: NOTE(72 + n), at: i * 0.06, dur: 0.1, vol: 0.05, wet: 0.2 })); },
    repair() { if (ready()) { tone({ type: 'sine', f0: 200, f1: 1200, dur: 0.6, vol: 0.05, fm: 200, fmRatio: 3, wet: 0.4, ech: 0.2 }); noise({ dur: 0.6, a: 0.2, vol: 0.03, type: 'bandpass', f0: 1000, f1: 5000, q: 3, wet: 0.3 }); } },
    special() {
      if (!ready()) return;
      // segnale radio, fischio dei proiettili in arrivo, poi il tappeto d'esplosioni
      tone({ type: 'square', f0: NOTE(84), dur: 0.08, vol: 0.03, wet: 0.2 }); tone({ type: 'square', f0: NOTE(88), at: 0.1, dur: 0.08, vol: 0.03, wet: 0.2 });
      for (let i = 0; i < 6; i++) tone({ type: 'sine', f0: 3000, f1: 600, at: 0.1 + i * 0.05, dur: 0.45, a: 0.04, vol: 0.018, wet: 0.3 });
      for (let i = 0; i < 8; i++) explosion({ at: 0.55 + i * 0.08, size: 1.5, pan: (i / 7) * 1.4 - 0.7, vol: 0.26 });
    },
    // sirena d'allarme e squillo di battaglia
    waveStart(boss) {
      if (!ready()) return;
      for (let i = 0; i < 2; i++) tone({ type: 'sawtooth', f0: 400, f1: 800, at: i * 0.7, dur: 0.65, a: 0.1, vol: 0.035, lp: 2200, wet: 0.5 });
      brass(boss ? [[0, 2], [1, 2], [0, 2], [-1, 6]] : [[0, 2], [null, 1], [0, 1], [7, 4], [5, 2], [3, 4]], { at: 1.3, vol: 0.06, root: boss ? 45 : 50 });
    },
    waveClear() { if (ready()) brass([[0, 1], [4, 1], [7, 1], [12, 3], [7, 1], [12, 5]], { vol: 0.055, root: 57, st: 0.13 }); },
    oneUp() { if (ready()) [0, 4, 7, 12, 7, 12, 16, 24].forEach((n, i) => tone({ type: 'sine', f0: NOTE(76 + n), at: i * 0.07, dur: 0.14, vol: 0.04, fm: 500, fmRatio: 2, wet: 0.3 })); },
    gameOver() {
      if (!ready()) return;
      tone({ type: 'sawtooth', f0: 440, f1: 30, dur: 2.2, vol: 0.06, lp: 2500, lpEnd: 80, wet: 0.5, ech: 0.3 });
      brass([[7, 3], [5, 3], [3, 3], [0, 8]], { at: 0.3, vol: 0.06, root: 45, st: 0.2 });
    },
  };
}
