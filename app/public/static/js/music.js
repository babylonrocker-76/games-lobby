// ===========================================================================
// NEON NIGHT ARCADE - musica di sottofondo ORIGINALE (nessun brano esistente).
// I brani sono file generati offline (vedi TrackPlayer in fondo);
// il motore qui sotto, sintetizzato in tempo reale, resta come riserva. Pad synth detunati, basso, batteria drum-machine,
// arpeggio con delay, wow & flutter da nastro e crepitio di vinile.
// ===========================================================================

const BPM = 84;
const STEPS_PER_BAR = 16;
const SWING = 0.14;               // swing sui sedicesimi dispari
const LOOKAHEAD_MS = 25;
const SCHEDULE_AHEAD = 0.12;
const PREF_KEY = 'nna-music';

// Accordi (note MIDI). Sezione A e B si alternano ogni 4 battute.
const SECTION_A = [
  [53, 57, 60, 64],   // Fmaj7
  [52, 55, 59, 62],   // Em7
  [50, 53, 57, 60],   // Dm7
  [48, 52, 55, 59],   // Cmaj7
];
const SECTION_B = [
  [46, 50, 53, 57],   // Bbmaj7
  [45, 48, 52, 55],   // Am7
  [43, 46, 50, 53],   // Gm7
  [48, 53, 55, 58],   // C7sus4
];
const LEAD_SCALE = [69, 72, 74, 76, 79, 81, 84]; // pentatonica di La minore / Do maggiore

const KICK =  [1,0,0,0, 0,0,0,1, 0,0,1,0, 0,0,0,0];
const SNARE = [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0];
const HAT =   [1,0,1,0, 1,0,1,1, 1,0,1,0, 1,0,1,0];
const BASS =  [1,0,0,0, 0,0,1,0, 0,0,1,0, 0,0,0,1];

const midiToHz = (m) => 440 * 2 ** ((m - 69) / 12);

// PRNG deterministico (mulberry32): la melodia varia ma resta "composta"
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class LofiEngine {
  constructor() {
    this.ctx = null;
    this.playing = false;
    this.timer = null;
    this.step = 0;
    this.bar = 0;
    this.nextTime = 0;
    this.rand = rng(1984);
    this.listeners = new Set();
  }

  _build() {
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC();
    this.ctx = ctx;

    // catena master: saturazione morbida -> lowpass "nastro" -> compressore -> volume
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.25;
    this.tone = ctx.createBiquadFilter();
    this.tone.type = 'lowpass'; this.tone.frequency.value = 4200; this.tone.Q.value = 0.4;
    const sat = ctx.createWaveShaper();
    sat.curve = this._satCurve(1.6);
    sat.oversample = '2x';
    this.bus = ctx.createGain();
    this.bus.gain.value = 0.8;
    this.bus.connect(sat).connect(this.tone).connect(comp).connect(this.master).connect(ctx.destination);
    // analizzatore per i visualizzatori grafici
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 64;
    this.analyser.smoothingTimeConstant = 0.75;
    this.master.connect(this.analyser);

    // riverbero (impulso generato) e delay per arpeggio
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this._impulse(2.4, 2.8);
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 0.35;
    this.reverbSend.connect(this.reverb).connect(this.bus);

    const stepDur = 60 / BPM / 4;
    this.delay = ctx.createDelay(1.0);
    this.delay.delayTime.value = stepDur * 3;
    const fb = ctx.createGain(); fb.gain.value = 0.38;
    const dl = ctx.createBiquadFilter(); dl.type = 'lowpass'; dl.frequency.value = 1800;
    this.delay.connect(dl).connect(fb).connect(this.delay);
    this.delaySend = ctx.createGain(); this.delaySend.gain.value = 0.4;
    this.delaySend.connect(this.delay);
    dl.connect(this.bus);

    // wow & flutter: LFO lento collegato al detune degli oscillatori melodici
    this.wow = ctx.createOscillator();
    this.wow.frequency.value = 0.45;
    this.wowDepth = ctx.createGain();
    this.wowDepth.gain.value = 9; // cents
    this.wow.connect(this.wowDepth);
    this.wow.start();

    this.noise = this._noiseBuffer(2);
    this._vinyl();
  }

  _satCurve(k) {
    const n = 1024; const c = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(k * x) / Math.tanh(k); }
    return c;
  }

  _impulse(seconds, decay) {
    const { ctx } = this; const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** decay;
    }
    return buf;
  }

  _noiseBuffer(seconds) {
    const { ctx } = this; const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  // crepitio di vinile: fruscio leggero + click casuali, in loop
  _vinyl() {
    const { ctx } = this; const len = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      let v = (Math.random() * 2 - 1) * 0.015;
      if (Math.random() < 0.0006) v += (Math.random() * 2 - 1) * 0.6;
      d[i] = v;
    }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1200;
    const g = ctx.createGain(); g.gain.value = 0.35;
    src.connect(hp).connect(g).connect(this.bus);
    src.start();
  }

  // --------------------------- strumenti -----------------------------------
  _kick(t) {
    const { ctx } = this; const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.13);
    g.gain.setValueAtTime(0.95, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
    o.connect(g).connect(this.bus);
    o.start(t); o.stop(t + 0.4);
  }

  _snare(t) {
    const { ctx } = this;
    const n = ctx.createBufferSource(); n.buffer = this.noise;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1700; bp.Q.value = 0.7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.42, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    n.connect(bp).connect(g);
    g.connect(this.bus); g.connect(this.reverbSend);
    n.start(t, Math.random()); n.stop(t + 0.25);
    const o = ctx.createOscillator(); const og = ctx.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(190, t);
    og.gain.setValueAtTime(0.25, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    o.connect(og).connect(this.bus); o.start(t); o.stop(t + 0.1);
  }

  _hat(t, vel, open) {
    const { ctx } = this;
    const n = ctx.createBufferSource(); n.buffer = this.noise;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7200;
    const g = ctx.createGain(); const dur = open ? 0.22 : 0.045;
    g.gain.setValueAtTime(0.11 * vel, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    n.connect(hp).connect(g).connect(this.bus);
    n.start(t, Math.random()); n.stop(t + dur + 0.02);
  }

  _bass(t, midi, dur) {
    const { ctx } = this;
    const o = ctx.createOscillator(); const o2 = ctx.createOscillator();
    o.type = 'triangle'; o2.type = 'sine';
    o.frequency.value = midiToHz(midi); o2.frequency.value = midiToHz(midi - 12);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.38, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.18, t + dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(lp); o2.connect(lp); lp.connect(g).connect(this.bus);
    o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  }

  _pad(t, chord, dur) {
    const { ctx } = this;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2;
    lp.frequency.setValueAtTime(500, t);
    lp.frequency.linearRampToValueAtTime(1500, t + dur * 0.45);
    lp.frequency.linearRampToValueAtTime(700, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.085, t + 0.5);
    g.gain.setValueAtTime(0.085, t + dur - 0.3);
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.6);
    lp.connect(g); g.connect(this.bus); g.connect(this.reverbSend);
    for (const m of chord) {
      for (const det of [-8, 7]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = midiToHz(m);
        o.detune.value = det;
        this.wowDepth.connect(o.detune);
        o.connect(lp);
        o.start(t); o.stop(t + dur + 0.7);
        o.onended = () => { try { this.wowDepth.disconnect(o.detune); } catch { /* gia' scollegato */ } };
      }
    }
  }

  // piano elettrico morbido (FM semplice) per gli accenti di accordo
  _keys(t, chord) {
    const { ctx } = this;
    chord.forEach((m, i) => {
      const tt = t + i * 0.018; // leggero "strum"
      const car = ctx.createOscillator(); const mod = ctx.createOscillator(); const mg = ctx.createGain();
      car.frequency.value = midiToHz(m + 12); mod.frequency.value = midiToHz(m + 12) * 2;
      mg.gain.setValueAtTime(midiToHz(m) * 0.9, tt); mg.gain.exponentialRampToValueAtTime(1, tt + 0.6);
      mod.connect(mg).connect(car.frequency);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, tt);
      g.gain.exponentialRampToValueAtTime(0.05, tt + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, tt + 1.1);
      car.connect(g); g.connect(this.bus); g.connect(this.reverbSend);
      car.start(tt); mod.start(tt); car.stop(tt + 1.2); mod.stop(tt + 1.2);
    });
  }

  _lead(t, midi, dur) {
    const { ctx } = this;
    const o = ctx.createOscillator(); o.type = 'square';
    o.frequency.value = midiToHz(midi);
    this.wowDepth.connect(o.detune);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.045, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(lp).connect(g);
    g.connect(this.bus); g.connect(this.delaySend);
    o.start(t); o.stop(t + dur + 0.02);
    o.onended = () => { try { this.wowDepth.disconnect(o.detune); } catch { /* ok */ } };
  }

  // --------------------------- sequencer -----------------------------------
  _scheduleStep(s, t) {
    const section = Math.floor(this.bar / 4) % 2 === 0 ? SECTION_A : SECTION_B;
    const chord = section[this.bar % 4];
    const barDur = (60 / BPM) * 4;
    const stepDur = barDur / STEPS_PER_BAR;
    const fill = this.bar % 8 === 7;

    if (s === 0) {
      this._pad(t, chord, barDur);
      this._keys(t, chord);
    }
    if (s === 8 && this.rand() < 0.5) this._keys(t, chord);

    // la batteria entra dopo 2 battute di intro
    if (this.bar >= 2) {
      if (KICK[s] || (fill && s === 14)) this._kick(t);
      if (SNARE[s] || (fill && s === 15)) this._snare(t);
      if (HAT[s]) this._hat(t, s % 4 === 0 ? 1 : 0.55 + this.rand() * 0.3, s === 14 && this.bar % 2 === 1);
    }
    if (this.bar >= 1 && BASS[s]) {
      const root = chord[0] - 12;
      this._bass(t, s === 15 ? root + 12 : root, stepDur * (s === 0 ? 5 : 2.5));
    }
    // arpeggio/melodia: solo nelle sezioni B e nelle battute dispari della A
    const leadOn = this.bar >= 4 && (section === SECTION_B || this.bar % 2 === 1);
    if (leadOn && s % 2 === 0 && this.rand() < 0.32) {
      const note = LEAD_SCALE[Math.floor(this.rand() * LEAD_SCALE.length)];
      this._lead(t, note, stepDur * (this.rand() < 0.3 ? 3 : 1.5));
    }
  }

  _tick() {
    const stepDur = 60 / BPM / 4;
    while (this.nextTime < this.ctx.currentTime + SCHEDULE_AHEAD) {
      const swing = this.step % 2 === 1 ? stepDur * SWING : 0;
      this._scheduleStep(this.step, this.nextTime + swing);
      this.nextTime += stepDur;
      this.step += 1;
      if (this.step === STEPS_PER_BAR) { this.step = 0; this.bar += 1; }
    }
  }

  async start() {
    if (this.playing) return;
    if (!this.ctx) this._build();
    await this.ctx.resume();
    this.playing = true;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(0.42, now + 1.5);
    this.nextTime = now + 0.05;
    this.step = 0;
    this.timer = setInterval(() => this._tick(), LOOKAHEAD_MS);
    this._emit();
  }

  async stop() {
    if (!this.playing) return;
    this.playing = false;
    clearInterval(this.timer);
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(0, now + 0.4);
    setTimeout(() => { if (!this.playing) this.ctx.suspend(); }, 500);
    this._emit();
  }

  // riempie `out` (Uint8Array) con lo spettro corrente; false se la musica e' spenta
  levels(out) {
    if (!this.playing || !this.analyser) return false;
    this.analyser.getByteFrequencyData(out);
    return true;
  }

  onChange(fn) { this.listeners.add(fn); }
  _emit() { for (const fn of this.listeners) fn(this.playing); }
}

// ---------------------------------------------------------------------------
// Scaletta: due brani originali composti e sintetizzati offline e serviti come
// file audio dallo stesso sito, suonati uno dopo l'altro (A, B, A, B...) con la
// Web Audio API. Ogni brano e' un loop senza stacchi, quindi il passaggio
// dall'uno all'altro e' pulito. Il brano in corso viene ricordato tra una visita
// e l'altra. Se un file non si carica, si ripiega sul motore in tempo reale qui sopra.
//   - "Midnight Coin" v3   (tools/music/render.py)      lo-fi jazz notturno
//   - "Midnight Groove" v1 (tools/music/render_funk.py) stesso suono, piu' funky
// ---------------------------------------------------------------------------
const TRACKS = [
  { file: 'midnight-coin', title: 'MIDNIGHT COIN', version: 3 },
  { file: 'midnight-groove', title: 'MIDNIGHT GROOVE', version: 1 },
];
const TRACK_KEY = 'nna-music-track';
const VOLUME = 0.6;

function savedTrack() {
  try {
    const i = Number(localStorage.getItem(TRACK_KEY));
    return Number.isInteger(i) && i >= 0 && i < TRACKS.length ? i : 0;
  } catch { return 0; }
}

class TrackPlayer {
  constructor() {
    this.ctx = null;
    this.buffers = new Map();   // indice brano -> AudioBuffer
    this.loading = new Map();   // indice brano -> Promise
    this.index = savedTrack();
    this.source = null;
    this.offset = 0;        // posizione (s) da cui riprendere il brano corrente
    this.startedAt = 0;
    this.playing = false;
    this.fallback = null;
    this.gen = 0;
    this.listeners = new Set();
    this.trackListeners = new Set();
  }

  get track() { return TRACKS[this.index]; }

  _url(i) {
    const a = document.createElement('audio');
    const opus = a.canPlayType('audio/ogg; codecs="opus"');
    const ext = opus === 'probably' || opus === 'maybe' ? 'ogg' : 'mp3';
    return `/static/audio/${TRACKS[i].file}.${ext}?v=${TRACKS[i].version}`;
  }

  _build() {
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0;
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 64;
    this.analyser.smoothingTimeConstant = 0.75;
    this.master.connect(this.analyser);
    this.master.connect(this.ctx.destination);
  }

  _load(i) {
    if (this.buffers.has(i)) return Promise.resolve(this.buffers.get(i));
    if (!this.loading.has(i)) {
      const p = (async () => {
        const res = await fetch(this._url(i), { credentials: 'same-origin' });
        if (!res.ok) throw new Error(`audio ${res.status}`);
        const data = await res.arrayBuffer();
        // forma a callback per i Safari piu' vecchi
        const buf = await new Promise((ok, ko) => this.ctx.decodeAudioData(data, ok, ko));
        this.buffers.set(i, buf);
        return buf;
      })();
      p.catch(() => this.loading.delete(i));   // un errore non resta in cache: si puo' riprovare
      this.loading.set(i, p);
    }
    return this.loading.get(i);
  }

  _setTrack(i) {
    this.index = i;
    this.offset = 0;
    try { localStorage.setItem(TRACK_KEY, String(i)); } catch { /* storage non disponibile */ }
    for (const fn of this.trackListeners) fn(this.track);
  }

  // suona il brano corrente da this.offset; alla fine passa al successivo
  _play(buf) {
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.connect(this.master);
    const now = this.ctx.currentTime;
    const off = this.offset % buf.duration;
    src.start(now, off);
    this.startedAt = now - off;
    this.source = src;
    // intanto prepara il brano successivo, cosi' il cambio e' immediato
    this._load((this.index + 1) % TRACKS.length).catch(() => {});
    src.onended = () => {
      if (this.source !== src || !this.playing) return;   // fermato a mano
      this.source = null;
      this._next();
    };
  }

  async _next() {
    const gen = this.gen;
    const nextIndex = (this.index + 1) % TRACKS.length;
    let buf;
    try {
      buf = await this._load(nextIndex);
    } catch {
      buf = this.buffers.get(this.index);    // il successivo non c'e': ripete il brano corrente
      if (!buf) return;
      this.offset = 0;
      if (this.playing && gen === this.gen) this._play(buf);
      return;
    }
    if (!this.playing || gen !== this.gen) return;
    this._setTrack(nextIndex);
    this._play(buf);
  }

  async start() {
    if (this.playing) return;
    if (this.fallback) { await this.fallback.start(); return; }
    if (!this.ctx) this._build();
    this.playing = true;
    const gen = ++this.gen;                  // evita due sorgenti se si preme on/off durante il caricamento
    this._emit();
    let buf;
    try {
      await this.ctx.resume();
      buf = await this._load(this.index).catch(() => {
        // brano corrente non disponibile: prova l'altro
        this._setTrack((this.index + 1) % TRACKS.length);
        return this._load(this.index);
      });
    } catch {
      // nessun file disponibile: motore sintetizzato in tempo reale
      this.playing = false;
      this.fallback = new LofiEngine();
      this.fallback.onChange(() => this._emit());
      await this.fallback.start();
      return;
    }
    if (!this.playing || gen !== this.gen) return;   // spento (o riavviato) mentre caricava
    this._play(buf);
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(VOLUME, now + 1.8);
  }

  async stop() {
    if (this.fallback) { await this.fallback.stop(); return; }
    if (!this.playing) return;
    this.playing = false;
    this._emit();
    if (!this.source) return;
    const now = this.ctx.currentTime;
    this.offset = Math.min(now - this.startedAt, this.source.buffer.duration);
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(0, now + 0.5);
    const src = this.source;
    this.source = null;
    src.stop(now + 0.55);
    setTimeout(() => { if (!this.playing) this.ctx.suspend(); }, 650);
  }

  get isPlaying() { return this.fallback ? this.fallback.playing : this.playing; }

  levels(out) {
    if (this.fallback) return this.fallback.levels(out);
    if (!this.playing || !this.source) return false;
    this.analyser.getByteFrequencyData(out);
    return true;
  }

  onChange(fn) { this.listeners.add(fn); }
  onTrack(fn) { this.trackListeners.add(fn); fn(this.track); }
  _emit() { const on = this.isPlaying; for (const fn of this.listeners) fn(on); }
}

const player = new TrackPlayer();
// interfaccia usata dalle pagine: music.playing / start() / stop() / levels() / onChange()
export const music = {
  get playing() { return player.isPlaying; },
  start: () => player.start(),
  stop: () => player.stop(),
  levels: (out) => player.levels(out),
  onChange: (fn) => player.onChange(fn),
  // titolo del brano in corso: fn({ title }) subito e a ogni cambio brano
  onTrack: (fn) => player.onTrack(fn),
};

// ---------------------------------------------------------------------------
// Pausa per il gioco: quando parte un gioco la musica della lobby sfuma a zero
// per lasciare spazio all'audio del gioco. La preferenza on/off non cambia e,
// finche' la pausa e' attiva, la musica non riparte da sola (primo gesto ecc.).
// ---------------------------------------------------------------------------
let gamePause = null;   // null = nessuna pausa, altrimenti { resume: bool }

export function pauseForGame({ untilReturn = false } = {}) {
  // se c'era gia' una pausa, ricorda comunque che la musica andava ripresa
  const resume = player.isPlaying || Boolean(gamePause?.resume);
  gamePause = { resume, untilReturn, left: false };
  if (player.isPlaying) player.stop();
}

export function resumeAfterGame() {
  if (!gamePause) return;
  const { resume } = gamePause;
  gamePause = null;
  if (resume && wantsMusic() && !player.isPlaying) player.start();
}

// giochi che si aprono in un'altra scheda: la musica riprende quando si torna sulla lobby
document.addEventListener('visibilitychange', () => {
  if (!gamePause?.untilReturn) return;
  if (document.hidden) gamePause.left = true;
  else if (gamePause.left) resumeAfterGame();
});
// ritorno con "indietro" da una pagina di gioco (pagina ripresa dalla cache del browser)
window.addEventListener('pageshow', (e) => { if (e.persisted) resumeAfterGame(); });

export function wantsMusic() {
  if (gamePause) return false;
  try { return localStorage.getItem(PREF_KEY) !== 'off'; } catch { return true; }
}

function savePref(on) {
  try { localStorage.setItem(PREF_KEY, on ? 'on' : 'off'); } catch { /* storage non disponibile */ }
}

// Collega un pulsante on/off. I browser permettono l'audio solo dopo un gesto
// dell'utente: se la preferenza e' "on", la musica parte al primo click/tasto.
export function bindMusicToggle(button) {
  const label = button.querySelector('[data-music-label]');
  const title = button.querySelector('[data-music-track]');
  if (title) music.onTrack((t) => { title.textContent = t.title; });
  const render = (on) => {
    button.setAttribute('aria-pressed', String(on));
    if (label) label.textContent = on ? 'MUSICA: ON' : 'MUSICA: OFF';
    else button.textContent = on ? '♫ MUSICA: ON' : '♫ MUSICA: OFF';
  };
  music.onChange(render);
  render(false);
  button.addEventListener('click', (e) => {
    e.stopPropagation();
    if (music.playing) { music.stop(); savePref(false); return; }
    gamePause = null; // accenderla a mano annulla la pausa per il gioco
    music.start(); savePref(true);
  });
  const firstGesture = (e) => {
    window.removeEventListener('pointerdown', firstGesture, true);
    window.removeEventListener('keydown', firstGesture, true);
    if (button.contains(e.target)) return; // ci pensa il click sul pulsante
    if (wantsMusic() && !music.playing) music.start();
  };
  window.addEventListener('pointerdown', firstGesture, true);
  window.addEventListener('keydown', firstGesture, true);
}
