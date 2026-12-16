// ULTIMO BASTIONE - effetti sonori e colonna sonora sintetizzati al volo con Web Audio (nessun file audio).
// Catena: voci -> compressore -> uscita, con riverbero come mandata. Ogni suono ha un limite di ripetizione,
// cosi' con sei torri che sparano insieme non diventa mai un muro di rumore.

const NOTE = (n) => 440 * 2 ** ((n - 69) / 12);
const MAX_VOICES = 56;

const mel = (str) => str.split('|').map((bar) => bar.trim().split(/\s+/).map((tk) => (tk === '.' ? null : Number(tk))));
const SONGS = {
  // tra un'ondata e l'altra: armeria, tamburi lontani
  shop: { bpm: 84, key: 57, energy: 0, chords: [[0, 'm'], [-4, 'M'], [-2, 'M'], [-5, 'm']],
    mels: [mel('12 . . . 10 . 8 . 7 . . . . . . . | 8 . . . 7 . 5 . 3 . . . . . . . | 5 . . . 7 . 8 . 10 . . . 7 . . . | 7 . . . . . . . . . . . . . . .')] },
  battle: { bpm: 132, key: 52, energy: 2, chords: [[0, 'm'], [0, 'm'], [-4, 'M'], [-2, 'M']],
    mels: [mel('0 . 0 3 7 . 3 . 0 . 0 3 8 . 7 . | 0 . 0 3 7 . 10 . 12 . 10 . 7 . . . | 8 . 8 7 8 . 12 . 15 . 12 . 8 . 7 . | 10 . 10 8 10 . 14 . 10 . 7 . 5 . 2 .'),
      mel('12 . . 15 14 . 12 . 10 . 12 . 7 . . . | 12 . . 15 17 . 15 . 14 . 12 . 15 . . . | 20 . . 19 17 . 15 . 12 . 15 . 20 . . . | 19 . 17 . 15 . 14 . 12 . 10 . 7 . . .')] },
  boss: { bpm: 150, key: 50, energy: 3, chords: [[0, 'm'], [1, 'M'], [-2, 'M'], [-1, 'M']],
    mels: [mel('0 3 7 12 0 3 7 12 0 3 7 12 15 12 7 3 | 1 5 8 13 1 5 8 13 1 5 8 13 17 13 8 5 | -2 2 5 10 -2 2 5 10 -2 2 5 10 14 10 5 2 | -1 3 6 11 -1 3 6 11 -1 3 6 11 15 11 6 3')], lead: 'arp' },
};

export function createBastioneAudio() {
  let c = null; let out = null; let verb = null; let mus = null; let musVerb = null; let noiseBuf = null;
  let voices = 0; let musicOn = true;
  const last = new Map();
  let song = null; let beat = 0; let step = 0;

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
    const len = Math.floor(c.sampleRate * 1.6);
    const ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch); let lp = 0;
      for (let i = 0; i < len; i++) { lp = lp * 0.55 + (Math.random() * 2 - 1) * 0.45; d[i] = lp * (1 - i / len) ** 2.4; }
    }
    const conv = c.createConvolver(); conv.buffer = ir;
    const wet = c.createGain(); wet.gain.value = 0.4;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 140;
    hp.connect(conv).connect(wet).connect(comp); verb = hp;
    mus = c.createGain(); mus.gain.value = musicOn ? 0.7 : 0; mus.connect(comp);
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
  function bus(node, { pan = 0, wet = 0.2, music = false, end }) {
    let n = node;
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); n.connect(p); n = p; }
    if (music) {
      n.connect(mus);
      if (wet > 0) { const g = c.createGain(); g.gain.value = wet; n.connect(g).connect(musVerb); }
    } else {
      n.connect(out);
      if (wet > 0) { const g = c.createGain(); g.gain.value = wet; n.connect(g).connect(verb); }
    }
    voices += 1;
    setTimeout(() => { voices -= 1; }, Math.max(0, (end - c.currentTime) * 1000) + 60);
  }
  function tone({ type = 'sine', f0, f1 = f0, at = 0, dur = 0.2, a = 0.004, vol = 0.2, pan = 0, wet = 0.2, detune = 0,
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
    bus(g, { pan, wet, music, end });
    o.start(t); o.stop(end + 0.05);
  }
  function noise({ at = 0, dur = 0.2, a = 0.002, vol = 0.2, type = 'bandpass', f0 = 1200, f1 = f0, q = 1, pan = 0, wet = 0.2, music = false }) {
    const t = c.currentTime + at; const end = t + dur;
    const src = c.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), end);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(0.0001, end);
    src.connect(f).connect(g);
    bus(g, { pan, wet, music, end });
    src.start(t, Math.random() * 1.5); src.stop(end + 0.05);
  }
  const xPan = (x) => Math.max(-0.85, Math.min(0.85, (x / 450) * 1.7 - 0.85));
  function explosion({ at = 0, size = 1, pan = 0, vol = 0.35 }) {
    noise({ at, dur: 0.05, vol: vol * 0.6, type: 'highpass', f0: 1800, pan, wet: 0.1 });
    tone({ type: 'sine', f0: 120, f1: 28, at, dur: 0.3 + size * 0.4, a: 0.003, vol: vol * 1.1, pan, wet: 0.15 });
    noise({ at, dur: 0.35 + size * 0.7, a: 0.005, vol: vol * 0.9, type: 'lowpass', f0: 1400 + size * 800, f1: 80, q: 0.7, pan, wet: 0.35 });
  }
  function horn(seq, { at = 0, vol = 0.06, root = 52, st = 0.16 } = {}) {
    let t = at;
    for (const [n, len] of seq) {
      if (n !== null) {
        const f = NOTE(root + n);
        tone({ type: 'sawtooth', f0: f * 0.97, f1: f, at: t, dur: st * len * 0.95, a: 0.03, vol, wet: 0.5, lp: 700, lpEnd: 2000, q: 1.5, vib: 3, vibRate: 5 });
        tone({ type: 'sawtooth', f0: f / 2, at: t, dur: st * len * 0.95, a: 0.03, vol: vol * 0.6, wet: 0.4, lp: 500, detune: 8 });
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
  function kick(at, vol) { tone({ type: 'sine', f0: 120, f1: 38, at, dur: 0.3, a: 0.002, vol, wet: 0.05, music: true }); }
  function snare(at, vol) {
    noise({ at, dur: 0.14, vol, type: 'highpass', f0: 1500, wet: 0.3, music: true });
    tone({ type: 'triangle', f0: 200, f1: 140, at, dur: 0.08, vol: vol * 0.8, wet: 0.05, music: true });
  }
  function tom(at, vol, f) { tone({ type: 'sine', f0: f, f1: f * 0.55, at, dur: 0.35, a: 0.003, vol, wet: 0.35, music: true }); }
  function playStep(at, st) {
    const sx = 60 / song.bpm / 4;
    const k = st % 16; const bar = Math.floor(st / 16); const e = song.energy;
    const ch = chordNotes(bar);
    if (e === 0) {
      // tamburi di guerra lontani
      if (k === 0 || k === 6 || k === 10) tom(at, 0.12, 90);
      if (k === 12 && bar % 2) tom(at, 0.08, 130);
    } else {
      if (k === 0 || k === 8 || (k === 10) || (e >= 3 && (k === 3 || k === 14))) kick(at, 0.15 + e * 0.025);
      if (k === 4 || k === 12) snare(at, 0.05 + e * 0.012);
      if (k % 2 === 0) noise({ at, dur: 0.03, vol: 0.014, type: 'highpass', f0: 7500, wet: 0.05, music: true });
      if (bar % 4 === 3 && k >= 12) tom(at, 0.08, 160 - (k - 12) * 22);
    }
    // basso
    if (e > 0 ? k % 2 === 0 : k === 0) {
      const bn = ch[0] - 24 + (e > 0 && k % 8 === 6 ? 12 : 0);
      tone({ type: 'sawtooth', f0: NOTE(bn), dur: e > 0 ? sx * 1.8 : sx * 14, a: e > 0 ? 0.004 : 0.2, vol: e > 0 ? 0.06 : 0.04, lp: 260, lpEnd: 700 + e * 250, q: 5, wet: 0.05, music: true });
      tone({ type: 'sine', f0: NOTE(bn), dur: e > 0 ? sx * 1.8 : sx * 14, vol: 0.07, wet: 0, music: true });
    }
    // archi cupi tenuti
    if (k === 0) {
      for (const n of [ch[0] - 12, ch[1] - 12, ch[2] - 12, ch[0]]) {
        for (const d of [-8, 8]) tone({ type: 'sawtooth', f0: NOTE(n), dur: sx * 16, a: 0.25, vol: 0.01 + e * 0.002, detune: d, lp: 600, lpEnd: 1400, q: 2, wet: 0.5, music: true });
      }
    }
    // coro (vocali sintetiche) nelle battaglie
    if (e >= 2 && k === 8 && bar % 2 === 0) {
      for (const n of [ch[0], ch[2]]) tone({ type: 'triangle', f0: NOTE(n), dur: sx * 8, a: 0.2, vol: 0.02, wet: 0.6, vib: 3, vibRate: 5, music: true });
    }
    // melodia
    const m = song.mels[Math.floor(bar / 4) % song.mels.length];
    const note = m[bar % 4][k];
    if (note === null || note === undefined) return;
    let len = 1; while (len < 4 && m[bar % 4][k + len] === null) len += 1;
    const f = NOTE(song.key + note + 12);
    const d = sx * (song.lead === 'arp' ? 0.8 : len * 0.92);
    if (song.lead === 'arp') {
      tone({ type: 'square', f0: f, dur: d, vol: 0.02, lp: 3000, lpEnd: 1100, wet: 0.35, pan: Math.sin(st * 0.7) * 0.6, music: true });
      if (k % 4 === 0) tone({ type: 'sawtooth', f0: f / 2, dur: sx * 3.5, a: 0.01, vol: 0.02, lp: 1600, lpEnd: 500, wet: 0.3, music: true });
    } else if (e === 0) {
      tone({ type: 'triangle', f0: f, dur: d * 1.4, a: 0.05, vol: 0.03, wet: 0.6, vib: 4, vibRate: 5, music: true });
    } else {
      tone({ type: 'sawtooth', f0: f, dur: d, a: 0.01, vol: 0.02, lp: 2400, lpEnd: 1300, wet: 0.35, vib: 5, vibRate: 5.5, pan: -0.2, music: true });
      tone({ type: 'square', f0: f, dur: d, a: 0.01, vol: 0.016, detune: 9, lp: 2000, wet: 0.35, pan: 0.2, music: true });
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
    // ---------------------------------------------------------- eroe
    shot(level, x) {
      if (!ready() || !gate('shot', 0.07)) return;
      const pan = xPan(x) * 0.5; const p = 1 + level * 0.08;
      tone({ type: 'square', f0: 1300 * p, f1: 300, dur: 0.06, vol: 0.022, lp: 3500, pan, wet: 0.03 });
      if (level >= 5) tone({ type: 'sawtooth', f0: 220, f1: 80, dur: 0.08, vol: 0.03, lp: 900, pan, wet: 0.05 });
      noise({ dur: 0.02, vol: 0.025, type: 'bandpass', f0: 3200, q: 1.5, pan, wet: 0 });
    },
    // ---------------------------------------------------------- torri
    turret(kind, x) {
      if (!ready()) return;
      const pan = xPan(x);
      if (kind === 'minigun') {
        if (!gate('minigun', 0.06)) return;
        noise({ dur: 0.03, vol: 0.05, type: 'bandpass', f0: 2200, q: 1.3, pan, wet: 0.04 });
        tone({ type: 'square', f0: 300, f1: 120, dur: 0.035, vol: 0.02, lp: 1500, pan, wet: 0 });
      } else if (kind === 'shotgun') {
        if (!gate('shotgun', 0.12)) return;
        noise({ dur: 0.22, vol: 0.12, type: 'lowpass', f0: 3500, f1: 300, pan, wet: 0.25 });
        tone({ type: 'sine', f0: 140, f1: 50, dur: 0.15, vol: 0.12, pan, wet: 0.1 });
      } else if (kind === 'fiamme') {
        if (!gate('fiamme', 0.11)) return;
        noise({ dur: 0.18, a: 0.03, vol: 0.05, type: 'bandpass', f0: 700, f1: 1100, q: 0.8, pan, wet: 0.15 });
        noise({ dur: 0.16, a: 0.02, vol: 0.025, type: 'highpass', f0: 4000, pan, wet: 0.05 });
      } else if (kind === 'missili') {
        if (!gate('missili', 0.12)) return;
        noise({ dur: 0.45, a: 0.02, vol: 0.06, type: 'bandpass', f0: 500, f1: 2600, q: 2, pan, wet: 0.2 });
      } else if (kind === 'laser') {
        if (!gate('laser', 0.16)) return;
        tone({ type: 'sawtooth', f0: 880, f1: 860, dur: 0.18, a: 0.02, vol: 0.016, lp: 2600, pan, wet: 0.2, vib: 30, vibRate: 22 });
      } else if (kind === 'tesla') {
        if (!gate('tesla', 0.1)) return;
        noise({ dur: 0.14, vol: 0.07, type: 'highpass', f0: 2500, pan, wet: 0.2 });
        tone({ type: 'square', f0: 120, f1: 90, dur: 0.14, vol: 0.03, lp: 3000, pan, wet: 0.1, vib: 60, vibRate: 50 });
      }
    },
    // ---------------------------------------------------------- mostri
    hit(x) {
      if (!ready() || !gate('hit', 0.045)) return;
      tone({ type: 'square', f0: 260 + Math.random() * 80, f1: 120, dur: 0.04, vol: 0.02, lp: 1200, pan: xPan(x), wet: 0 });
    },
    armor(x) {
      if (!ready() || !gate('armor', 0.08)) return;
      tone({ type: 'triangle', f0: 2400 + Math.random() * 600, f1: 1800, dur: 0.06, vol: 0.025, pan: xPan(x), wet: 0.15 });
    },
    die(x, size = 1) {
      if (!ready() || !gate(size > 1.5 ? 'dieB' : 'die', size > 1.5 ? 0.08 : 0.04)) return;
      const pan = xPan(x);
      noise({ dur: 0.12 + size * 0.1, vol: 0.06 + size * 0.02, type: 'lowpass', f0: 900, f1: 150, q: 2, pan, wet: 0.15 });
      tone({ type: 'sawtooth', f0: 220 / size + Math.random() * 60, f1: 60, dur: 0.15 + size * 0.12, vol: 0.035, lp: 900, pan, wet: 0.15 });
    },
    boom(x, size = 1) {
      if (!ready() || !gate(size > 1.5 ? 'boomB' : 'boom', size > 1.5 ? 0.1 : 0.06)) return;
      explosion({ size, pan: xPan(x), vol: Math.min(0.42, 0.16 + size * 0.1) });
    },
    zap(x) { if (ready() && gate('zap', 0.08)) noise({ dur: 0.08, vol: 0.05, type: 'bandpass', f0: 5000, q: 2, pan: xPan(x), wet: 0.1 }); },
    wallHit(x, big = false) {
      if (!ready() || !gate(big ? 'wallB' : 'wall', big ? 0.2 : 0.16)) return;
      tone({ type: 'sine', f0: big ? 90 : 140, f1: 40, dur: big ? 0.4 : 0.15, vol: big ? 0.2 : 0.06, pan: xPan(x), wet: 0.2 });
      noise({ dur: big ? 0.5 : 0.12, vol: big ? 0.12 : 0.03, type: 'lowpass', f0: 800, f1: 100, pan: xPan(x), wet: 0.3 });
    },
    spit(x) {
      if (!ready() || !gate('spit', 0.12)) return;
      noise({ dur: 0.18, a: 0.01, vol: 0.05, type: 'bandpass', f0: 600, f1: 1800, q: 3, pan: xPan(x), wet: 0.1 });
    },
    screech(x) {
      if (!ready() || !gate('screech', 0.5)) return;
      tone({ type: 'sawtooth', f0: 1600, f1: 900, dur: 0.3, a: 0.02, vol: 0.03, lp: 3000, pan: xPan(x), wet: 0.3, vib: 80, vibRate: 30 });
    },
    roar() {
      if (!ready()) return;
      tone({ type: 'sawtooth', f0: 90, f1: 55, dur: 1.6, a: 0.1, vol: 0.12, lp: 700, lpEnd: 200, wet: 0.5, vib: 6, vibRate: 9 });
      tone({ type: 'sawtooth', f0: 135, f1: 70, dur: 1.4, a: 0.1, vol: 0.06, lp: 900, lpEnd: 300, wet: 0.5, vib: 8, vibRate: 11 });
      noise({ dur: 1.5, a: 0.1, vol: 0.1, type: 'bandpass', f0: 400, f1: 200, q: 1, wet: 0.5 });
    },
    bossDown() {
      if (!ready()) return;
      for (let i = 0; i < 8; i++) explosion({ at: i * 0.2, size: 1.4 + (i % 3) * 0.4, pan: (Math.random() - 0.5) * 1.4, vol: 0.28 });
      explosion({ at: 1.8, size: 3, vol: 0.5 });
    },
    // ---------------------------------------------------------- eroe colpito, oro, armeria
    hurt() {
      if (!ready()) return;
      tone({ type: 'square', f0: 500, f1: 120, dur: 0.35, vol: 0.08, lp: 2000, wet: 0.2 });
      noise({ dur: 0.2, vol: 0.08, type: 'bandpass', f0: 1500, f1: 400, q: 2, wet: 0.2 });
    },
    coin() { if (ready() && gate('coin', 0.05)) { tone({ type: 'square', f0: NOTE(88), dur: 0.05, vol: 0.02, lp: 5000, wet: 0.1 }); tone({ type: 'square', f0: NOTE(93), at: 0.05, dur: 0.08, vol: 0.02, lp: 5000, wet: 0.1 }); } },
    select() { if (ready()) tone({ type: 'square', f0: 660, f1: 880, dur: 0.06, vol: 0.04, lp: 3000, wet: 0.1 }); },
    error() { if (ready()) tone({ type: 'square', f0: 180, f1: 140, dur: 0.18, vol: 0.05, lp: 1200, wet: 0.05 }); },
    build() {
      if (!ready()) return;
      for (let i = 0; i < 4; i++) { tone({ type: 'triangle', f0: 900, f1: 500, at: i * 0.09, dur: 0.06, vol: 0.06, wet: 0.2 }); noise({ at: i * 0.09, dur: 0.05, vol: 0.05, type: 'bandpass', f0: 3000, q: 3, wet: 0.1 }); }
      [0, 4, 7, 12].forEach((n, i) => tone({ type: 'square', f0: NOTE(67 + n), at: 0.4 + i * 0.06, dur: 0.12, vol: 0.035, lp: 3000, wet: 0.3 }));
    },
    upgrade() { if (ready()) [0, 4, 7, 12, 16, 19].forEach((n, i) => tone({ type: 'square', f0: NOTE(67 + n), at: i * 0.05, dur: 0.12, vol: 0.035, lp: 3500, wet: 0.3 })); },
    sell() { if (ready()) [12, 7, 4, 0].forEach((n, i) => tone({ type: 'triangle', f0: NOTE(72 + n), at: i * 0.06, dur: 0.1, vol: 0.05, wet: 0.2 })); },
    repair() { if (ready()) for (let i = 0; i < 5; i++) tone({ type: 'triangle', f0: 700 + i * 80, f1: 400, at: i * 0.08, dur: 0.06, vol: 0.06, wet: 0.25 }); },
    special() {
      if (!ready()) return;
      for (let i = 0; i < 8; i++) tone({ type: 'sine', f0: 2400, f1: 500, at: i * 0.06, dur: 0.55, a: 0.04, vol: 0.02, wet: 0.3 });
      for (let i = 0; i < 8; i++) explosion({ at: 0.55 + i * 0.08, size: 1.5, pan: (i / 7) * 1.4 - 0.7, vol: 0.26 });
    },
    waveStart(boss) { if (ready()) horn(boss ? [[0, 2], [1, 2], [0, 2], [-1, 6]] : [[0, 2], [null, 1], [0, 1], [7, 4], [5, 2], [3, 4]], { vol: 0.07, root: boss ? 45 : 52 }); },
    waveClear() { if (ready()) horn([[0, 1], [4, 1], [7, 1], [12, 3], [7, 1], [12, 5]], { vol: 0.06, root: 57, st: 0.13 }); },
    oneUp() { if (ready()) [0, 4, 7, 12, 7, 12, 16, 24].forEach((n, i) => tone({ type: 'square', f0: NOTE(76 + n), at: i * 0.07, dur: 0.12, vol: 0.04, wet: 0.3 })); },
    gameOver() { if (ready()) horn([[7, 3], [5, 3], [3, 3], [0, 8]], { vol: 0.07, root: 45, st: 0.2 }); },
  };
}
