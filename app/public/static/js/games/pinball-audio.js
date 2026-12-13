// ARMATA STELLARE - effetti sonori del flipper, tutti sintetizzati al volo con Web Audio
// (nessun file audio, nessun suono preso da altri giochi).
// Catena: voci -> compressore -> uscita, con un invio a un riverbero generato (sala spaziale).
// Ogni suono ha la sua posizione stereo (sinistra/destra del tavolo) e un limite di ripetizione,
// cosi' le raffiche di bumper e la tempesta a 5 palline non diventano un muro di rumore.

const NOTE = (n) => 440 * 2 ** ((n - 69) / 12); // numero MIDI -> Hz
const MAX_VOICES = 48;

export function createPinballAudio() {
  let c = null;
  let out = null; // ingresso del compressore
  let verb = null; // invio al riverbero
  let noiseBuf = null;
  let voices = 0;
  let muted = false;
  const last = new Map();
  let charge = null; // voce continua della molla
  let drone = null; // pulsazione di fondo durante multiball / tempesta
  let droneMode = 'normal';

  function init() {
    if (c) return c;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    c = new AC();
    const master = c.createGain(); master.gain.value = 0.9;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 5;
    comp.attack.value = 0.003; comp.release.value = 0.18;
    comp.connect(master).connect(c.destination);
    out = comp;
    // riverbero: risposta all'impulso sintetica (rumore che decade, un po' diverso tra i due canali)
    const len = Math.floor(c.sampleRate * 1.9);
    const ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.2;
    }
    const conv = c.createConvolver(); conv.buffer = ir;
    const wet = c.createGain(); wet.gain.value = 0.32;
    const tone = c.createBiquadFilter(); tone.type = 'highpass'; tone.frequency.value = 220;
    tone.connect(conv).connect(wet).connect(comp);
    verb = tone;
    noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const nd = noiseBuf.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    return c;
  }

  // pronto a suonare? (crea il contesto al primo gesto e lo riattiva se il browser l'ha sospeso)
  function ready() {
    if (muted) return false;
    try {
      if (!init()) return false;
      if (c.state === 'suspended') c.resume().catch(() => {});
      return true;
    } catch { return false; }
  }

  // non ripetere lo stesso suono piu' spesso di `gap` secondi
  function gate(key, gap) {
    const now = c.currentTime;
    if (now - (last.get(key) ?? -9) < gap) return false;
    last.set(key, now);
    return voices < MAX_VOICES;
  }

  // uscita di una voce: panning + parte asciutta + invio al riverbero
  function bus(node, { pan = 0, wet = 0.2, t, end }) {
    let n = node;
    if (pan && c.createStereoPanner) {
      const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan));
      n.connect(p); n = p;
    }
    n.connect(out);
    if (wet > 0) {
      const sg = c.createGain(); sg.gain.value = wet;
      n.connect(sg).connect(verb);
    }
    voices += 1;
    setTimeout(() => { voices -= 1; }, Math.max(0, (end - c.currentTime) * 1000) + 60);
    return t;
  }

  // oscillatore con inviluppo: f0 -> f1 (esponenziale), attacco, decadimento
  function tone({ type = 'sine', f0, f1 = f0, at = 0, dur = 0.2, a = 0.004, vol = 0.2, pan = 0, wet = 0.2,
    detune = 0, glide = dur, lp = 0, lpEnd = lp, q = 1, vib = 0, vibRate = 6 }) {
    const t = c.currentTime + at; const end = t + dur;
    const o = c.createOscillator(); o.type = type; o.detune.value = detune;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + glide);
    if (vib) {
      const l = c.createOscillator(); const lg = c.createGain();
      l.frequency.value = vibRate; lg.gain.value = vib; l.connect(lg).connect(o.frequency);
      l.start(t); l.stop(end + 0.05);
    }
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    let n = o;
    if (lp) {
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = q;
      f.frequency.setValueAtTime(lp, t);
      if (lpEnd !== lp) f.frequency.exponentialRampToValueAtTime(lpEnd, end);
      n.connect(f); n = f;
    }
    n.connect(g);
    o.start(t); o.stop(end + 0.03);
    return bus(g, { pan, wet, t, end });
  }

  // rumore filtrato: colpi, esplosioni, fruscii
  function noise({ at = 0, dur = 0.2, a = 0.002, vol = 0.2, type = 'bandpass', f0 = 1200, f1 = f0, q = 1, pan = 0, pan1 = null, wet = 0.15 }) {
    const t = c.currentTime + at; const end = t + dur;
    const src = c.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), end);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    src.connect(f).connect(g);
    let n = g;
    if (c.createStereoPanner && (pan || pan1 !== null)) {
      const p = c.createStereoPanner(); p.pan.setValueAtTime(pan, t);
      if (pan1 !== null) p.pan.linearRampToValueAtTime(pan1, end);
      g.connect(p); n = p;
    }
    src.start(t, Math.random() * 0.5); src.stop(end + 0.03);
    return bus(n, { wet, t, end });
  }

  // accordo "ottoni" (due seghe leggermente scordate in un passa-basso che si apre)
  function brass(notes, { at = 0, dur = 0.5, vol = 0.09, wet = 0.35, pan = 0, bright = 3200 } = {}) {
    for (const n of notes) {
      const f = NOTE(n);
      for (const d of [-9, 9]) tone({ type: 'sawtooth', f0: f, at, dur, a: 0.015, vol, wet, pan: pan + d / 60, detune: d, lp: 500, lpEnd: bright, q: 2 });
    }
  }
  // campanella cristallina (parziali non armoniche)
  function bell(n, { at = 0, dur = 1.2, vol = 0.12, wet = 0.5, pan = 0 } = {}) {
    const f = NOTE(n);
    [[1, 1], [2.76, 0.45], [5.4, 0.25], [8.93, 0.12]].forEach(([r, v], i) =>
      tone({ type: 'sine', f0: f * r, at, dur: dur / (1 + i * 0.6), a: 0.002, vol: vol * v, wet, pan }));
  }
  function arp(notes, { at = 0, step = 0.07, type = 'square', dur = 0.16, vol = 0.07, wet = 0.3, pan = 0, lp = 4000 } = {}) {
    notes.forEach((n, i) => tone({ type, f0: NOTE(n), at: at + i * step, dur, vol, wet, pan, lp, lpEnd: lp * 0.5 }));
  }
  function boom({ at = 0, vol = 0.35, dur = 0.7, pan = 0, f0 = 3000 } = {}) {
    noise({ at, dur, vol, type: 'lowpass', f0, f1: 80, q: 0.7, pan, wet: 0.3 });
    tone({ type: 'sine', f0: 140, f1: 32, at, dur: dur * 0.8, a: 0.003, vol: vol * 0.9, pan, wet: 0.1 });
  }

  const xPan = (x) => (x / 450) * 1.6 - 0.8;

  const api = {
    // ---------------------------------------------------------- meccanica
    flipper(side) {
      if (!ready() || !gate(`flip${side}`, 0.04)) return;
      const pan = side ? 0.55 : -0.55;
      noise({ dur: 0.05, vol: 0.22, type: 'bandpass', f0: 2600, f1: 900, q: 1.4, pan, wet: 0.05 });
      tone({ type: 'sine', f0: 170, f1: 55, dur: 0.09, a: 0.002, vol: 0.32, pan, wet: 0.02 });
      tone({ type: 'square', f0: 95, f1: 60, dur: 0.05, vol: 0.05, pan, wet: 0, lp: 600 });
    },
    launch(power) {
      if (!ready()) return;
      api.chargeStop();
      noise({ dur: 0.12, vol: 0.3, type: 'bandpass', f0: 1800, f1: 600, q: 1, pan: 0.75, wet: 0.1 });
      tone({ type: 'sine', f0: 120, f1: 45, dur: 0.18, vol: 0.35, pan: 0.75, wet: 0.05 });
      // la pallina sale sparata: fischio che sale con la potenza
      tone({ type: 'triangle', f0: 300, f1: 900 + power * 1400, at: 0.02, dur: 0.45, a: 0.02, vol: 0.08, pan: 0.7, wet: 0.35 });
      noise({ at: 0.03, dur: 0.5, a: 0.05, vol: 0.08, type: 'bandpass', f0: 600, f1: 4000, q: 3, pan: 0.75, pan1: 0.3, wet: 0.3 });
    },
    // molla: un ronzio che sale mentre si carica (chiamato a ogni fotogramma)
    charge(level) {
      if (!ready()) return;
      const t = c.currentTime;
      if (!charge) {
        const o = c.createOscillator(); o.type = 'sawtooth';
        const o2 = c.createOscillator(); o2.type = 'square'; o2.detune.value = 7;
        const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 6; f.frequency.value = 400;
        const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.045, t + 0.08);
        const p = c.createStereoPanner ? c.createStereoPanner() : null;
        o.connect(f); o2.connect(f); f.connect(g);
        if (p) { p.pan.value = 0.75; g.connect(p).connect(out); } else g.connect(out);
        o.start(t); o2.start(t);
        charge = { o, o2, f, g };
      }
      const fr = 55 + level * 110;
      charge.o.frequency.setTargetAtTime(fr, t, 0.03);
      charge.o2.frequency.setTargetAtTime(fr * 2, t, 0.03);
      charge.f.frequency.setTargetAtTime(300 + level * 2600, t, 0.03);
      if (level >= 1 && gate('chargeFull', 0.25)) tone({ type: 'sine', f0: 1760, dur: 0.06, vol: 0.05, pan: 0.75, wet: 0.1 });
    },
    chargeStop() {
      if (!charge || !c) return;
      const t = c.currentTime; const ch = charge; charge = null;
      ch.g.gain.cancelScheduledValues(t); ch.g.gain.setValueAtTime(ch.g.gain.value, t);
      ch.g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
      ch.o.stop(t + 0.08); ch.o2.stop(t + 0.08);
    },
    // asteroide (bumper): colpo secco + "ping" accordato diverso per ognuno
    bumper(i, x, meteor) {
      if (!ready() || !gate(`bump${i}`, 0.05) || !gate('bumpAny', 0.025)) return;
      const pan = xPan(x);
      const base = [76, 79, 83][i] - (meteor ? 12 : 0);
      const f = NOTE(base);
      noise({ dur: 0.04, vol: 0.25, type: 'highpass', f0: 2500, pan, wet: 0.05 });
      tone({ type: 'sine', f0: f * 2.2, f1: f, dur: 0.22, glide: 0.03, vol: 0.2, pan, wet: 0.25 });
      tone({ type: 'square', f0: f / 2, f1: f / 4, dur: 0.1, vol: 0.07, pan, wet: 0.1, lp: 2400, lpEnd: 300 });
      tone({ type: 'sine', f0: 150, f1: 50, dur: 0.12, vol: 0.25, pan, wet: 0 });
      if (meteor) noise({ dur: 0.3, vol: 0.12, type: 'lowpass', f0: 1800, f1: 120, pan, wet: 0.25 });
    },
    sling(x) {
      if (!ready() || !gate('sling', 0.05)) return;
      const pan = xPan(x);
      noise({ dur: 0.05, vol: 0.22, type: 'bandpass', f0: 3200, f1: 1200, q: 2, pan, wet: 0.05 });
      tone({ type: 'triangle', f0: 1320, f1: 440, dur: 0.12, vol: 0.12, pan, wet: 0.15 });
      tone({ type: 'sine', f0: 200, f1: 70, dur: 0.08, vol: 0.2, pan, wet: 0 });
    },
    // caccia della squadriglia abbattuto: laser + esplosione
    target(i) {
      if (!ready() || !gate('target', 0.04)) return;
      tone({ type: 'sawtooth', f0: 2200 - i * 150, f1: 180, dur: 0.16, vol: 0.09, pan: -0.7, wet: 0.2, lp: 5000, lpEnd: 800 });
      boom({ at: 0.04, vol: 0.22, dur: 0.45, pan: -0.7, f0: 2400 });
    },
    squadDown() {
      if (!ready()) return;
      boom({ at: 0.05, vol: 0.3, dur: 0.9, pan: -0.6 });
      arp([67, 71, 74, 79], { at: 0.1, step: 0.06, vol: 0.06, pan: -0.3 });
    },
    rollover(i) {
      if (!ready() || !gate('roll', 0.05)) return;
      const pan = [-0.35, 0, 0.35][i] ?? 0;
      tone({ type: 'sine', f0: NOTE(84 + i * 2), dur: 0.18, vol: 0.12, pan, wet: 0.3 });
      tone({ type: 'sine', f0: NOTE(91 + i * 2), at: 0.04, dur: 0.18, vol: 0.07, pan, wet: 0.3 });
    },
    lanesComplete(mult) {
      if (!ready()) return;
      const k = 72 + (mult - 2) * 2;
      arp([k, k + 4, k + 7, k + 12, k + 16], { step: 0.055, type: 'square', vol: 0.06, lp: 5000 });
      bell(k + 24, { at: 0.28, vol: 0.1 });
    },
    // spinner: un tic per giro, piu' acuto quando gira veloce
    spinner(speed) {
      if (!ready() || !gate('spin', 0.03)) return;
      const f = 1800 + Math.min(1, speed / 26) * 1600;
      tone({ type: 'square', f0: f, f1: f * 0.7, dur: 0.03, a: 0.001, vol: 0.09, pan: 0.6, wet: 0.08, lp: 6000 });
    },
    // ---------------------------------------------------------- percorsi
    orbit(rev) {
      if (!ready()) return;
      const [p0, p1] = rev ? [-0.8, 0.8] : [0.8, -0.8];
      noise({ dur: 0.8, a: 0.08, vol: 0.18, type: 'bandpass', f0: 500, f1: 3500, q: 4, pan: p0, pan1: p1, wet: 0.35 });
      tone({ type: 'sine', f0: NOTE(rev ? 74 : 72), f1: NOTE(rev ? 86 : 84), dur: 0.6, a: 0.05, vol: 0.06, pan: p0 * 0.5, wet: 0.4, vib: 18, vibRate: 9 });
      bell(rev ? 91 : 88, { at: 0.35, vol: 0.07, pan: p1 * 0.6 });
    },
    // rampa iperspaziale: motore che sale di giri + scintilla all'uscita
    ramp() {
      if (!ready()) return;
      tone({ type: 'sawtooth', f0: 110, f1: 1400, dur: 0.75, a: 0.03, glide: 0.7, vol: 0.08, pan: 0.4, wet: 0.3, lp: 600, lpEnd: 6000, q: 5 });
      tone({ type: 'sawtooth', f0: 111, f1: 1410, dur: 0.75, a: 0.03, glide: 0.7, vol: 0.06, pan: -0.1, wet: 0.3, lp: 600, lpEnd: 6000, q: 5, detune: 12 });
      noise({ dur: 0.7, a: 0.1, vol: 0.1, type: 'highpass', f0: 800, f1: 7000, pan: 0.4, pan1: -0.2, wet: 0.3 });
      arp([84, 88, 91, 96], { at: 0.55, step: 0.045, type: 'triangle', vol: 0.06, wet: 0.45 });
    },
    // tunnel warp: risucchio che scende con vibrato strano
    warp() {
      if (!ready()) return;
      tone({ type: 'sine', f0: 1600, f1: 90, dur: 0.75, a: 0.01, vol: 0.14, wet: 0.5, vib: 60, vibRate: 13 });
      tone({ type: 'triangle', f0: 1610, f1: 95, dur: 0.75, a: 0.01, vol: 0.08, wet: 0.5, vib: 50, vibRate: 7, detune: 30 });
      noise({ dur: 0.7, vol: 0.12, type: 'bandpass', f0: 5000, f1: 200, q: 6, wet: 0.4, pan: -0.5, pan1: 0.5 });
    },
    warpOut() {
      if (!ready()) return;
      tone({ type: 'sine', f0: 120, f1: 1800, dur: 0.35, a: 0.01, vol: 0.1, wet: 0.5, vib: 40, vibRate: 15 });
      bell(86, { at: 0.2, vol: 0.09 });
    },
    // hangar: la corazzata inghiotte la pallina
    hangar() {
      if (!ready()) return;
      tone({ type: 'sine', f0: 110, f1: 38, dur: 0.35, vol: 0.38, pan: 0.5, wet: 0.15 });
      noise({ dur: 0.25, vol: 0.18, type: 'lowpass', f0: 1600, f1: 150, pan: 0.5, wet: 0.25 });
      tone({ type: 'square', f0: 220, f1: 110, at: 0.05, dur: 0.18, vol: 0.05, pan: 0.5, wet: 0.2, lp: 1200 });
    },
    eject() {
      if (!ready() || !gate('eject', 0.1)) return;
      noise({ dur: 0.08, vol: 0.25, type: 'bandpass', f0: 1500, f1: 500, pan: 0.5, wet: 0.1 });
      tone({ type: 'sine', f0: 90, f1: 260, dur: 0.12, vol: 0.25, pan: 0.5, wet: 0.1 });
    },
    lock(n) {
      if (!ready()) return;
      tone({ type: 'square', f0: NOTE(67), at: 0.15, dur: 0.12, vol: 0.07, wet: 0.3, lp: 3000 });
      tone({ type: 'square', f0: NOTE(n >= 2 ? 79 : 74), at: 0.28, dur: 0.25, vol: 0.07, wet: 0.35, lp: 3000 });
    },
    // ---------------------------------------------------------- premi
    combo(n) {
      if (!ready()) return;
      const k = 72 + Math.min(n - 2, 6) * 2;
      arp([k, k + 7, k + 12], { step: 0.05, type: 'square', vol: 0.055, lp: 4500 });
      if (n >= 4) bell(k + 19, { at: 0.15, vol: 0.08 });
    },
    crystal() {
      if (!ready()) return;
      bell(93, { vol: 0.1 }); bell(100, { at: 0.08, vol: 0.08 }); bell(105, { at: 0.16, vol: 0.06 });
    },
    skillShot() {
      if (!ready()) return;
      tone({ type: 'triangle', f0: 400, f1: 2400, dur: 0.3, vol: 0.08, wet: 0.3 });
      brass([79, 83, 86], { at: 0.25, dur: 0.5, vol: 0.05 });
      bell(98, { at: 0.25, vol: 0.1 });
    },
    jackpot(storm) {
      if (!ready() || !gate('jackpot', 0.25)) return;
      const k = storm ? 64 : 60; // la tempesta suona una terza sopra
      brass([k, k + 4, k + 7], { dur: 0.16, vol: 0.06 });
      brass([k, k + 4, k + 7], { at: 0.17, dur: 0.12, vol: 0.06 });
      brass([k + 5, k + 9, k + 12], { at: 0.32, dur: 0.16, vol: 0.06 });
      brass([k + 7, k + 12, k + 16, k + 19], { at: 0.5, dur: 0.9, vol: 0.065, bright: 5000 });
      bell(k + 31, { at: 0.5, vol: 0.09 });
      if (storm) noise({ at: 0.5, dur: 0.8, vol: 0.08, type: 'highpass', f0: 3000, f1: 9000, wet: 0.5 });
    },
    superJackpot() {
      if (!ready()) return;
      boom({ vol: 0.45, dur: 1.4 });
      boom({ at: 0.25, vol: 0.3, dur: 1.0, pan: -0.5 });
      boom({ at: 0.45, vol: 0.3, dur: 1.0, pan: 0.5 });
      const k = 60;
      arp([k, k + 4, k + 7, k + 12, k + 16, k + 19, k + 24], { at: 0.3, step: 0.06, type: 'sawtooth', vol: 0.05, lp: 5000 });
      brass([k, k + 7, k + 12, k + 16, k + 19], { at: 0.75, dur: 1.8, vol: 0.06, bright: 6000 });
      bell(k + 36, { at: 0.75, vol: 0.12, dur: 2 });
    },
    mission() {
      if (!ready()) return;
      brass([67], { dur: 0.12, vol: 0.07 });
      brass([72], { at: 0.13, dur: 0.12, vol: 0.07 });
      brass([76], { at: 0.26, dur: 0.12, vol: 0.07 });
      brass([72, 76, 79, 84], { at: 0.4, dur: 0.8, vol: 0.06, bright: 4500 });
      tone({ type: 'sine', f0: NOTE(48), at: 0.4, dur: 0.8, vol: 0.2, wet: 0.2 });
    },
    // tutte le missioni: allarme rosso a bordo della corazzata
    assault() {
      if (!ready()) return;
      // parte dopo la fanfara della missione
      for (let i = 0; i < 3; i++) {
        tone({ type: 'sawtooth', f0: 440, f1: 880, at: 1.1 + i * 0.42, dur: 0.38, a: 0.02, glide: 0.36, vol: 0.06, wet: 0.35, lp: 2500 });
      }
      brass([57, 60, 64], { at: 2.35, dur: 0.6, vol: 0.06 });
    },
    rankUp() {
      if (!ready()) return;
      brass([72, 76, 79], { at: 1.6, dur: 0.25, vol: 0.05 });
      brass([74, 77, 81], { at: 1.85, dur: 0.25, vol: 0.05 });
      brass([76, 79, 84, 88], { at: 2.1, dur: 1.0, vol: 0.055, bright: 5000 });
    },
    stormReady() {
      if (!ready()) return;
      [0, 0.18, 0.36].forEach((at, i) => bell(88 + i * 5, { at, vol: 0.09 }));
      tone({ type: 'sine', f0: NOTE(40), f1: NOTE(52), dur: 1.0, a: 0.2, vol: 0.18, wet: 0.4, vib: 3, vibRate: 5 });
    },
    // TEMPESTA STELLARE: tuono, discesa nel grave e accordo enorme
    storm() {
      if (!ready()) return;
      noise({ dur: 1.6, a: 0.01, vol: 0.35, type: 'lowpass', f0: 5000, f1: 60, pan: -0.4, pan1: 0.4, wet: 0.5 });
      tone({ type: 'sawtooth', f0: 1800, f1: 40, dur: 1.2, glide: 1.0, vol: 0.08, wet: 0.4, lp: 4000, lpEnd: 200 });
      tone({ type: 'sine', f0: 80, f1: 30, dur: 1.5, vol: 0.4, wet: 0.1 });
      const k = 62; // re minore che diventa maggiore
      brass([k, k + 3, k + 7], { at: 0.6, dur: 0.5, vol: 0.06 });
      brass([k, k + 4, k + 7, k + 12], { at: 1.1, dur: 1.6, vol: 0.065, bright: 6000 });
      arp([k + 12, k + 16, k + 19, k + 24, k + 28, k + 31], { at: 1.1, step: 0.05, type: 'triangle', vol: 0.06, wet: 0.5 });
      bell(k + 36, { at: 1.1, vol: 0.12, dur: 2.2 });
    },
    multiball() {
      if (!ready()) return;
      for (let i = 0; i < 4; i++) tone({ type: 'square', f0: i % 2 ? NOTE(79) : NOTE(74), at: i * 0.13, dur: 0.12, vol: 0.05, wet: 0.3, lp: 3500 });
      brass([62, 67, 71, 74], { at: 0.55, dur: 1.1, vol: 0.065, bright: 5000 });
      tone({ type: 'sine', f0: NOTE(43), at: 0.55, dur: 1.1, vol: 0.22, wet: 0.2 });
    },
    multiballEnd() {
      if (!ready()) return;
      arp([79, 74, 71, 67], { step: 0.08, type: 'triangle', vol: 0.06 });
    },
    extraBall() {
      if (!ready()) return;
      // colpo secco del "battente" + campane
      tone({ type: 'sine', f0: 140, f1: 60, dur: 0.2, vol: 0.45, wet: 0.2 });
      noise({ dur: 0.06, vol: 0.3, type: 'bandpass', f0: 900, q: 2, wet: 0.3 });
      bell(84, { at: 0.15, vol: 0.1 }); bell(88, { at: 0.3, vol: 0.1 }); bell(91, { at: 0.45, vol: 0.1 }); bell(96, { at: 0.6, vol: 0.12, dur: 1.8 });
    },
    // scudo deflettore: la pallina torna in gioco
    save() {
      if (!ready()) return;
      tone({ type: 'sine', f0: 200, f1: 1600, dur: 0.5, a: 0.02, glide: 0.4, vol: 0.12, wet: 0.45, vib: 30, vibRate: 18 });
      tone({ type: 'triangle', f0: 400, f1: 3200, dur: 0.5, a: 0.02, glide: 0.4, vol: 0.05, wet: 0.45 });
    },
    // anomalia spaziale: sirena aliena (theremin)
    hurry() {
      if (!ready()) return;
      tone({ type: 'sine', f0: NOTE(76), f1: NOTE(88), at: 0, dur: 0.5, a: 0.05, glide: 0.4, vol: 0.09, wet: 0.5, vib: 25, vibRate: 7 });
      tone({ type: 'sine', f0: NOTE(88), f1: NOTE(71), at: 0.5, dur: 0.6, a: 0.02, glide: 0.5, vol: 0.09, wet: 0.5, vib: 25, vibRate: 7 });
    },
    hurryCapture() {
      if (!ready()) return;
      boom({ vol: 0.25, dur: 0.6 });
      brass([69, 73, 76, 81], { at: 0.1, dur: 0.9, vol: 0.06, bright: 5000 });
      bell(93, { at: 0.1, vol: 0.12 }); bell(100, { at: 0.25, vol: 0.1 });
    },
    hurryLost() {
      if (!ready()) return;
      tone({ type: 'sine', f0: NOTE(76), f1: NOTE(52), dur: 0.9, a: 0.02, vol: 0.08, wet: 0.5, vib: 20, vibRate: 5 });
    },
    meteorStart() {
      if (!ready()) return;
      for (let i = 0; i < 5; i++) {
        const at = i * 0.16; const p = Math.random() * 1.4 - 0.7;
        tone({ type: 'sine', f0: 2400 - i * 120, f1: 300, at, dur: 0.5, vol: 0.05, pan: p, wet: 0.3 });
        boom({ at: at + 0.45, vol: 0.14, dur: 0.4, pan: p, f0: 1500 });
      }
    },
    // ---------------------------------------------------------- perdita
    drain() {
      if (!ready()) return;
      tone({ type: 'sawtooth', f0: NOTE(55), f1: NOTE(50), at: 0, dur: 0.35, vol: 0.08, wet: 0.35, lp: 1500, lpEnd: 400, vib: 6, vibRate: 6 });
      tone({ type: 'sawtooth', f0: NOTE(50), f1: NOTE(43), at: 0.38, dur: 0.6, vol: 0.08, wet: 0.4, lp: 1300, lpEnd: 250, vib: 8, vibRate: 5 });
      tone({ type: 'sine', f0: 90, f1: 35, at: 0.38, dur: 0.6, vol: 0.25, wet: 0.1 });
    },
    gameOver() {
      if (!ready()) return;
      api.setMode('normal');
      boom({ at: 0.9, vol: 0.3, dur: 1.4 });
      arp([69, 65, 62, 57], { at: 0.9, step: 0.22, type: 'triangle', dur: 0.4, vol: 0.08, wet: 0.5 });
      brass([45, 48, 52], { at: 1.8, dur: 1.6, vol: 0.06, bright: 1500 });
    },
    start() {
      if (!ready()) return;
      tone({ type: 'sawtooth', f0: 60, f1: 240, dur: 0.6, a: 0.05, vol: 0.06, wet: 0.3, lp: 300, lpEnd: 3000 });
      arp([60, 67, 72, 79, 84], { at: 0.35, step: 0.06, type: 'triangle', vol: 0.07, wet: 0.4 });
    },
    // ---------------------------------------------------------- fondo
    // pulsazione di battaglia durante multiball e tempesta (la musica della lobby e' in pausa)
    setMode(mode) {
      if (mode === droneMode) return;
      droneMode = mode;
      if (!c) { if (mode === 'normal') return; if (!ready()) return; }
      const t = c.currentTime;
      if (drone) {
        const d = drone; drone = null;
        d.g.gain.cancelScheduledValues(t); d.g.gain.setValueAtTime(d.g.gain.value, t);
        d.g.gain.linearRampToValueAtTime(0, t + 0.6);
        d.nodes.forEach((n) => n.stop(t + 0.7));
      }
      if (mode === 'normal' || muted) return;
      const storm = mode === 'storm';
      const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 1.2);
      const amp = c.createGain(); amp.gain.value = 0;
      // battito: un LFO a onda quadra apre e chiude il volume
      const lfo = c.createOscillator(); lfo.type = 'square'; lfo.frequency.value = storm ? 4 : 2.6;
      const lg = c.createGain(); lg.gain.value = storm ? 0.026 : 0.02;
      lfo.connect(lg).connect(amp.gain);
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = storm ? 700 : 420; f.Q.value = 4;
      const o1 = c.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = NOTE(storm ? 38 : 31);
      const o2 = c.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = NOTE(storm ? 38 : 31) * 1.5; o2.detune.value = 8;
      const fl = c.createOscillator(); fl.frequency.value = 0.25; const flg = c.createGain(); flg.gain.value = storm ? 400 : 150;
      fl.connect(flg).connect(f.frequency);
      o1.connect(f); o2.connect(f); f.connect(amp).connect(g).connect(out);
      const sg = c.createGain(); sg.gain.value = 0.3; g.connect(sg).connect(verb);
      const nodes = [lfo, o1, o2, fl];
      nodes.forEach((n) => n.start(t));
      drone = { g, nodes };
    },
    stopAll() {
      api.chargeStop();
      api.setMode('normal');
    },
    suspend() { api.stopAll(); if (c && c.state === 'running') c.suspend().catch(() => {}); },
    close() { api.stopAll(); if (c) { const cc = c; setTimeout(() => cc.close().catch(() => {}), 800); } c = null; },
    setMuted(m) { muted = Boolean(m); if (muted) api.stopAll(); },
  };
  return api;
}
