// FRONTE DI FUOCO - effetti sonori del flipper di guerra, tutti sintetizzati al volo con Web Audio
// (nessun file audio, nessun suono preso da altri giochi).
// Catena: voci -> compressore -> uscita, con tre mandate: riverbero (valle), eco (colpi che rimbalzano
// sulle montagne) e una saturazione per dare "sporco" alle esplosioni.
// Ogni suono ha la sua posizione stereo (punto del tavolo) e un limite di ripetizione: le raffiche di
// bunker, mitragliatrici e bombe non diventano mai un muro di rumore.
// Sottofondo: artiglieria lontana durante il gioco, tamburo militare in multiball, sirena antiaerea nel
// bombardamento, motore dell'aereo nella battaglia aerea.

const NOTE = (n) => 440 * 2 ** ((n - 69) / 12); // numero MIDI -> Hz
const MAX_VOICES = 56;

export function createWarAudio() {
  let c = null;
  let out = null; // ingresso del compressore
  let verb = null; // mandata al riverbero
  let echo = null; // mandata all'eco
  let grit = null; // mandata alla saturazione
  let noiseBuf = null;
  let voices = 0;
  let muted = false;
  const last = new Map();
  let charge = null; // voce continua della molla
  let bed = null; // sottofondo continuo (drone, sirena o motore)
  let mode = 'normal';
  let beat = 0; // prossimo colpo del tamburo (secondi di contesto)
  let step = 0;
  let distant = 3; // prossimo colpo d'artiglieria lontano
  let mus = null; // bus della colonna sonora (sotto agli effetti)
  let chordTones = [62, 65, 69]; // accordo che sta suonando: i bunker "cantano" in tono

  function init() {
    if (c) return c;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    c = new AC();
    const master = c.createGain(); master.gain.value = 0.9;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -18; comp.knee.value = 10; comp.ratio.value = 6;
    comp.attack.value = 0.002; comp.release.value = 0.2;
    comp.connect(master).connect(c.destination);
    out = comp;
    // riverbero: risposta all'impulso sintetica, lunga e scura (valle aperta)
    const len = Math.floor(c.sampleRate * 2.4);
    const ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) { lp = lp * 0.6 + (Math.random() * 2 - 1) * 0.4; d[i] = lp * (1 - i / len) ** 2.6; }
    }
    const conv = c.createConvolver(); conv.buffer = ir;
    const wet = c.createGain(); wet.gain.value = 0.45;
    const tone = c.createBiquadFilter(); tone.type = 'highpass'; tone.frequency.value = 120;
    tone.connect(conv).connect(wet).connect(comp);
    verb = tone;
    // eco: ritardo con ritorno, sempre piu' scuro (i colpi rimbalzano sulle montagne)
    const dl = c.createDelay(1); dl.delayTime.value = 0.31;
    const fb = c.createGain(); fb.gain.value = 0.34;
    const dlp = c.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 1800;
    const ein = c.createGain(); ein.gain.value = 1;
    const eout = c.createGain(); eout.gain.value = 0.5;
    ein.connect(dl); dl.connect(dlp).connect(fb).connect(dl); dlp.connect(eout).connect(comp);
    echo = ein;
    // saturazione: curva morbida, il "ruggito" delle esplosioni
    const ws = c.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < curve.length; i++) { const x = (i / (curve.length - 1)) * 2 - 1; curve[i] = Math.tanh(x * 3.2) / Math.tanh(3.2); }
    ws.curve = curve; ws.oversample = '2x';
    const gpre = c.createGain(); gpre.gain.value = 1.6;
    const gpost = c.createGain(); gpost.gain.value = 0.55;
    gpre.connect(ws).connect(gpost).connect(comp);
    grit = gpre;
    const mg = c.createGain(); mg.gain.value = 0.62;
    const mhp = c.createBiquadFilter(); mhp.type = 'highpass'; mhp.frequency.value = 45;
    mhp.connect(mg).connect(comp);
    mus = mhp;
    noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const nd = noiseBuf.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    beat = c.currentTime;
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

  // uscita di una voce: panning + parte asciutta + mandate
  function bus(node, { pan = 0, wet = 0.2, ech = 0, drive = 0, music = false, t, end }) {
    let n = node;
    if (pan && c.createStereoPanner) {
      const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan));
      n.connect(p); n = p;
    }
    if (drive) { const dg = c.createGain(); dg.gain.value = drive; n.connect(dg).connect(grit); } else n.connect(music ? mus : out);
    if (wet > 0) { const sg = c.createGain(); sg.gain.value = wet; n.connect(sg).connect(verb); }
    if (ech > 0) { const eg = c.createGain(); eg.gain.value = ech; n.connect(eg).connect(echo); }
    voices += 1;
    setTimeout(() => { voices -= 1; }, Math.max(0, (end - c.currentTime) * 1000) + 60);
    return t;
  }

  // oscillatore con inviluppo: f0 -> f1 (esponenziale), attacco, decadimento
  function tone({ type = 'sine', f0, f1 = f0, at = 0, dur = 0.2, a = 0.004, vol = 0.2, pan = 0, wet = 0.2, ech = 0, drive = 0,
    detune = 0, glide = dur, lp = 0, lpEnd = lp, q = 1, vib = 0, vibRate = 6, am = 0, amRate = 30, music = false }) {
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
    if (am) {
      // modulazione d'ampiezza: pale dell'elica, cingoli, sirene pulsanti
      const ag = c.createGain(); ag.gain.value = 1 - am;
      const l = c.createOscillator(); l.type = 'square'; l.frequency.value = amRate;
      const lg = c.createGain(); lg.gain.value = am;
      l.connect(lg).connect(ag.gain); l.start(t); l.stop(end + 0.05);
      n.connect(ag); n = ag;
    }
    n.connect(g);
    o.start(t); o.stop(end + 0.03);
    return bus(g, { pan, wet, ech, drive, music, t, end });
  }

  // rumore filtrato: colpi, esplosioni, fruscii
  function noise({ at = 0, dur = 0.2, a = 0.002, vol = 0.2, type = 'bandpass', f0 = 1200, f1 = f0, q = 1, pan = 0, pan1 = null,
    wet = 0.15, ech = 0, drive = 0, music = false }) {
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
      const p = c.createStereoPanner(); p.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), t);
      if (pan1 !== null) p.pan.linearRampToValueAtTime(Math.max(-1, Math.min(1, pan1)), end);
      g.connect(p); n = p;
    }
    src.start(t, Math.random() * 1.5); src.stop(end + 0.03);
    return bus(n, { wet, ech, drive, music, t, end });
  }

  // ------------------------------ strumenti ---------------------------------
  // esplosione a strati: schiocco, botta nel sub, corpo saturato, detriti che ricadono
  function explosion({ at = 0, size = 1, pan = 0, vol = 0.4, debris = true, far = false }) {
    const lp = far ? 700 : 4200;
    noise({ at, dur: 0.05, vol: vol * (far ? 0.15 : 0.7), type: 'highpass', f0: 1800, pan, wet: 0.1 });
    tone({ type: 'sine', f0: 110 * (far ? 0.7 : 1), f1: 26, at, dur: 0.5 + size * 0.5, a: 0.003, vol: vol * 1.1, pan, wet: 0.15 });
    noise({ at, dur: 0.6 + size * 0.9, a: 0.006, vol: vol * 0.9, type: 'lowpass', f0: lp, f1: 70, q: 0.6, pan, wet: far ? 0.6 : 0.35, ech: far ? 0 : 0.35, drive: far ? 0 : 1 });
    if (debris && !far) {
      for (let i = 0; i < 4 + size * 4; i++) {
        noise({ at: at + 0.18 + Math.random() * (0.4 + size * 0.5), dur: 0.03 + Math.random() * 0.05, vol: vol * 0.12, type: 'bandpass', f0: 2500 + Math.random() * 4000, q: 3, pan: pan + (Math.random() - 0.5) * 0.6, wet: 0.2 });
      }
    }
  }
  // colpo d'arma da fuoco singolo
  function shot({ at = 0, pan = 0, vol = 0.22, pitch = 1, ech = 0.3, body = 1 }) {
    noise({ at, dur: 0.025, vol: vol * 1.2, type: 'highpass', f0: 2600 * pitch, pan, wet: 0.05 });
    noise({ at, dur: 0.12 + body * 0.1, vol: vol, type: 'lowpass', f0: 2200 * pitch, f1: 180, pan, wet: 0.3, ech, drive: 0.7 });
    tone({ type: 'sine', f0: 170 * pitch, f1: 50, at, dur: 0.09 * body + 0.03, vol: vol * 0.9, pan, wet: 0 });
  }
  // raffica di mitragliatrice
  function burst(n, { at = 0, gap = 0.075, pan = 0, pan1 = pan, vol = 0.16, pitch = 1 }) {
    for (let i = 0; i < n; i++) shot({ at: at + i * gap * (0.9 + Math.random() * 0.2), pan: pan + ((pan1 - pan) * i) / Math.max(1, n - 1), vol, pitch: pitch * (0.95 + Math.random() * 0.1), ech: i === n - 1 ? 0.4 : 0.08, body: 0.5 });
  }
  // fischio di una bomba o di un colpo di mortaio che cade
  function whistle({ at = 0, dur = 0.9, pan = 0, vol = 0.07, hi = 2200, lo = 700 }) {
    tone({ type: 'sine', f0: hi, f1: lo, at, dur, a: 0.08, vol, pan, wet: 0.35, vib: 8, vibRate: 11 });
  }
  // colpo metallico (cingoli, corazze, portone ferrato)
  function clang({ at = 0, pan = 0, vol = 0.14, f = 320, dur = 0.45 }) {
    [[1, 1], [2.32, 0.6], [3.66, 0.4], [5.1, 0.25]].forEach(([r, v]) =>
      tone({ type: 'sine', f0: f * r, f1: f * r * 0.985, at, dur: dur / (1 + r * 0.15), a: 0.001, vol: vol * v, pan, wet: 0.3 }));
    noise({ at, dur: 0.04, vol: vol * 1.3, type: 'bandpass', f0: 3500, q: 1.5, pan, wet: 0.1 });
  }
  // tromba militare: una voce sola, note della serie armonica
  function bugle(seq, { at = 0, vol = 0.075, pan = 0, root = 60 } = {}) {
    let tt = at;
    for (const [st, d] of seq) {
      if (st !== null) {
        const f = NOTE(root + st);
        tone({ type: 'sawtooth', f0: f * 0.985, f1: f, glide: 0.04, at: tt, dur: d * 0.95, a: 0.02, vol, pan, wet: 0.45, ech: 0.15, lp: 900, lpEnd: 2600, q: 1.2, vib: 4, vibRate: 5.5 });
        tone({ type: 'triangle', f0: f * 2, at: tt, dur: d * 0.9, a: 0.03, vol: vol * 0.35, pan, wet: 0.45 });
      }
      tt += d;
    }
  }
  // sezione di ottoni (accordo)
  function brass(notes, { at = 0, dur = 0.5, vol = 0.08, wet = 0.4, pan = 0, bright = 3000 } = {}) {
    for (const n of notes) {
      const f = NOTE(n);
      for (const d of [-8, 8]) tone({ type: 'sawtooth', f0: f, at, dur, a: 0.02, vol, wet, pan: pan + d / 60, detune: d, lp: 450, lpEnd: bright, q: 2 });
    }
  }
  function snare({ at = 0, vol = 0.12, pan = 0 }) {
    noise({ at, dur: 0.13, vol, type: 'highpass', f0: 1600, pan, wet: 0.25 });
    noise({ at, dur: 0.07, vol: vol * 0.8, type: 'bandpass', f0: 4200, q: 1.2, pan, wet: 0.1 });
    tone({ type: 'triangle', f0: 210, f1: 160, at, dur: 0.07, vol: vol * 0.9, pan, wet: 0.05 });
  }
  function kick({ at = 0, vol = 0.3 }) {
    tone({ type: 'sine', f0: 130, f1: 42, at, dur: 0.28, a: 0.002, vol, wet: 0.08 });
  }
  function roll({ at = 0, dur = 1, vol = 0.07 }) {
    for (let k = 0; k < dur / 0.045; k++) snare({ at: at + k * 0.045, vol: vol * (0.5 + (0.5 * k * 0.045) / dur) });
  }
  // sirena antiaerea (sale, tiene, scende)
  function siren({ at = 0, vol = 0.06, dur = 3.2 }) {
    for (const d of [0, 7]) {
      tone({ type: 'sawtooth', f0: 180, f1: 620, at, dur: dur * 0.55, a: 0.3, glide: dur * 0.5, vol, wet: 0.6, ech: 0.2, lp: 1600, detune: d * 2, vib: 6, vibRate: 5 });
      tone({ type: 'sawtooth', f0: 620, f1: 160, at: at + dur * 0.5, dur: dur * 0.5, a: 0.05, glide: dur * 0.5, vol, wet: 0.6, ech: 0.2, lp: 1600, detune: d * 2, vib: 6, vibRate: 5 });
    }
  }
  function radio({ at = 0, pan = 0, vol = 0.05, code = '-.-.' } = {}) {
    let tt = at;
    noise({ at, dur: 0.12, vol: vol * 0.6, type: 'bandpass', f0: 2400, q: 2, pan, wet: 0.05 });
    tt += 0.12;
    for (const ch of code) {
      const d = ch === '-' ? 0.15 : 0.06;
      tone({ type: 'sine', f0: 880, at: tt, dur: d, a: 0.004, vol, pan, wet: 0.1 });
      tt += d + 0.05;
    }
  }
  function arp(notes, { at = 0, step = 0.07, type = 'square', dur = 0.16, vol = 0.06, wet = 0.3, pan = 0, lp = 3500 } = {}) {
    notes.forEach((n, i) => tone({ type, f0: NOTE(n), at: at + i * step, dur, vol, wet, pan, lp, lpEnd: lp * 0.5 }));
  }

  // campanella (parziali non armoniche): premi, bottino, scintille
  function bell(n, { at = 0, dur = 1.1, vol = 0.1, wet = 0.5, pan = 0 } = {}) {
    const f = NOTE(n);
    [[1, 1], [2.76, 0.45], [5.4, 0.25], [8.93, 0.12]].forEach(([r, v], i) =>
      tone({ type: 'sine', f0: f * r, at, dur: dur / (1 + i * 0.6), a: 0.002, vol: vol * v, wet, pan }));
  }
  // vortice: rumore che gira da un orecchio all'altro alzandosi
  function swirl({ at = 0, dur = 1.5, vol = 0.14, f0 = 200, f1 = 4000, turns = 4 }) {
    const step = dur / (turns * 2);
    for (let k = 0; k < turns * 2; k++) {
      noise({ at: at + k * step, dur: step * 1.6, a: step * 0.5, vol, type: 'bandpass', q: 4,
        f0: f0 * (f1 / f0) ** (k / (turns * 2)), f1: f0 * (f1 / f0) ** ((k + 1) / (turns * 2)), pan: k % 2 ? 0.8 : -0.8, pan1: k % 2 ? -0.8 : 0.8, wet: 0.4 });
    }
  }

  // ------------------------------ colonna sonora ------------------------------
  // Sequencer dal vivo: batteria, basso, accordi, melodia e arpeggio. Ogni modo ha il suo brano:
  // valle (marcia rock in re minore), fortezza (sol minore, tromba), multiball/bombardamento (piu' veloce),
  // maelstrom (mi minore, arpeggi vorticosi), cielo (re maggiore, eroico).
  const mel = (str) => str.split('|').map((bar) => bar.trim().split(/\s+/).map((tk) => (tk === '.' ? null : Number(tk))));
  const MEL_A = mel('0 . . 0 3 . 5 . 7 . . 5 3 . 2 . | 5 . . 5 3 . 2 . -2 . . . 0 . 2 . | 3 . . 3 5 . 7 . 10 . . 7 5 . 3 . | 7 . . 7 11 . 9 . 7 . . . . . . .');
  const MEL_B = mel('12 . 10 . 12 . 15 . 14 . 12 . 10 . 7 . | 10 . . . 7 . 5 . 2 . . . 5 . 7 . | 7 . 10 . 12 . 15 . 17 . 15 . 12 . 10 . | 7 . 9 . 11 . 12 . 14 . . . . . . .');
  const MEL_SKY = mel('0 . 4 . 7 . . . 12 . 11 . 7 . . . | 5 . . 7 9 . 7 . 5 . 4 . 2 . . . | 4 . . 4 7 . 9 . 11 . . 9 7 . 4 . | 7 . . . 9 . 11 . 12 . . . . . . .');
  const MEL_SKY2 = mel('12 . . 11 12 . 14 . 16 . . . 14 . 12 . | 11 . . 9 7 . . . 9 . 11 . 12 . . . | 9 . . 7 9 . 11 . 13 . . . 16 . . . | 14 . . . 12 . . . . . . . . . . .');
  const MEL_MAEL = mel('0 3 7 12 7 3 0 3 7 12 15 12 7 3 0 3 | -2 2 5 10 5 2 -2 2 5 10 14 10 5 2 -2 2 | -4 0 3 8 3 0 -4 0 3 8 12 8 3 0 -4 0 | -5 -1 2 7 2 -1 -5 -1 2 7 11 7 2 -1 -5 -1');
  const MINOR = [[0, 'm'], [-4, 'M'], [-2, 'M'], [-5, 'M']];
  const SONGS = {
    normal: { bpm: 112, key: 62, chords: MINOR, mels: [MEL_A, null, MEL_B, MEL_A], energy: 1, lead: 'saw' },
    fortress: { bpm: 100, key: 67, chords: MINOR, mels: [MEL_A, MEL_B, null, MEL_A], energy: 1, lead: 'bugle' },
    multiball: { bpm: 134, key: 62, chords: MINOR, mels: [MEL_A, MEL_B], energy: 2, lead: 'saw' },
    bombard: { bpm: 140, key: 62, chords: [[0, 'm'], [1, 'M'], [0, 'm'], [-2, 'M']], mels: [MEL_B, MEL_A], energy: 3, lead: 'saw' },
    maelstrom: { bpm: 146, key: 64, chords: [[0, 'm'], [-2, 'M'], [-4, 'M'], [-5, 'M']], mels: [MEL_MAEL], energy: 3, lead: 'arp' },
    sky: { bpm: 126, key: 62, chords: [[0, 'M'], [5, 'M'], [7, 'M'], [7, 'M']], mels: [MEL_SKY, MEL_SKY2], energy: 2, lead: 'saw' },
  };
  let song = SONGS.normal;
  function chordNotes(bar) {
    const [off, q] = song.chords[bar % 4];
    const r = song.key + off;
    return [r, r + (q === 'm' ? 3 : 4), r + 7];
  }
  function playStep(at, st) {
    const sx = 60 / song.bpm / 4;
    const k = st % 16; const bar = Math.floor(st / 16); const e = song.energy;
    const ch = chordNotes(bar);
    if (k === 0) chordTones = ch;
    // batteria
    if (k === 0 || k === 8 || (e >= 2 && k === 10) || (e >= 3 && (k === 6 || k === 14))) kick({ at, vol: 0.17 + e * 0.02 });
    if (k === 4 || k === 12) snare({ at, vol: 0.06 + e * 0.012 });
    if (e >= 1 && (k === 7 || k === 15) && Math.random() < 0.35) snare({ at, vol: 0.025 });
    if (e >= 1 ? true : k % 2 === 0) noise({ at, dur: k % 4 === 2 ? 0.07 : 0.03, vol: (k % 4 === 2 ? 0.03 : 0.018) * (e >= 2 ? 1.2 : 1), type: 'highpass', f0: 7000, wet: 0.05, music: true });
    if (bar % 4 === 3 && k >= 12) snare({ at, vol: 0.03 + (k - 12) * 0.012 });
    if (bar % 8 === 0 && k === 0) noise({ at, dur: 1.4, vol: 0.05, type: 'highpass', f0: 5000, f1: 9000, wet: 0.5, music: true }); // piatto
    // basso: ottavi con l'ottava sui controtempi
    if (k % 2 === 0) {
      const bn = ch[0] - 24 + (k % 4 === 2 && e >= 1 ? 12 : 0) + (k === 14 ? 7 : 0);
      tone({ type: 'sawtooth', f0: NOTE(bn), dur: sx * 1.8, a: 0.004, vol: 0.075, lp: 280, lpEnd: 900 + e * 300, q: 5, wet: 0.05, music: true });
      tone({ type: 'sine', f0: NOTE(bn), dur: sx * 1.8, a: 0.004, vol: 0.09, wet: 0, music: true });
    }
    // accordo tenuto all'inizio della battuta (ottoni scuri)
    if (k === 0) {
      for (const n of [ch[0] - 12, ch[1] - 12, ch[2] - 12, ch[0]]) {
        for (const d of [-7, 7]) tone({ type: 'sawtooth', f0: NOTE(n), dur: sx * 16, a: 0.12, vol: 0.012 + e * 0.002, detune: d, lp: song === SONGS.maelstrom ? 500 : 700, lpEnd: song === SONGS.maelstrom ? 3000 : 1600, q: 2, wet: 0.45, music: true });
      }
    }
    // arpeggio quando l'azione sale
    if (e >= 2 && song.lead !== 'arp') {
      const arpN = [ch[0] + 12, ch[1] + 12, ch[2] + 12, ch[1] + 24][k % 4];
      tone({ type: 'triangle', f0: NOTE(arpN), dur: sx * 0.9, a: 0.003, vol: 0.022, wet: 0.3, ech: 0.1, music: true });
    }
    // melodia
    const phrase = Math.floor(bar / 4) % song.mels.length;
    const m = song.mels[phrase];
    const note = m && m[bar % 4][k];
    if (note !== null && note !== undefined) {
      let len = 1; while (len < 4 && m[bar % 4][k + len] === null) len += 1;
      const f = NOTE(song.key + note + (song.lead === 'arp' ? 12 : 0));
      const d = sx * (song.lead === 'arp' ? 0.8 : len * 0.92);
      if (song.lead === 'bugle') {
        tone({ type: 'sawtooth', f0: f * 0.985, f1: f, glide: 0.04, dur: d, a: 0.02, vol: 0.045, wet: 0.45, ech: 0.15, lp: 900, lpEnd: 2600, q: 1.2, vib: 4, vibRate: 5.5, music: true });
        tone({ type: 'triangle', f0: f * 2, dur: d, a: 0.03, vol: 0.016, wet: 0.45, music: true });
      } else if (song.lead === 'arp') {
        tone({ type: 'square', f0: f, dur: d, a: 0.003, vol: 0.026, lp: 3200, lpEnd: 1200, wet: 0.35, ech: 0.25, pan: Math.sin(st * 0.7) * 0.6, music: true });
      } else {
        tone({ type: 'square', f0: f, dur: d, a: 0.01, vol: 0.026, lp: 2800, lpEnd: 1600, wet: 0.35, ech: 0.2, vib: 5, vibRate: 5.5, pan: -0.2, music: true });
        tone({ type: 'sawtooth', f0: f, dur: d, a: 0.01, vol: 0.02, detune: 9, lp: 2200, wet: 0.35, ech: 0.2, vib: 5, vibRate: 5.5, pan: 0.2, music: true });
      }
    }
  }

  const xPan = (x) => Math.max(-0.85, Math.min(0.85, (x / 450) * 1.6 - 0.8));

  // ------------------------------ sottofondo --------------------------------
  function stopBed(fade = 0.6) {
    if (!bed || !c) return;
    const t = c.currentTime; const b = bed; bed = null;
    b.g.gain.cancelScheduledValues(t); b.g.gain.setValueAtTime(b.g.gain.value, t);
    b.g.gain.linearRampToValueAtTime(0, t + fade);
    b.nodes.forEach((n) => { try { n.stop(t + fade + 0.1); } catch { /* gia' fermo */ } });
  }
  function startBed(kind) {
    const t = c.currentTime;
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 1.2);
    const nodes = [];
    if (kind === 'sky') {
      // motore a pistoni: sega grave pulsata dalle pale dell'elica + soffio del vento
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 58;
      const o2 = c.createOscillator(); o2.type = 'square'; o2.frequency.value = 87; o2.detune.value = 9;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 520; f.Q.value = 3;
      const am = c.createGain(); am.gain.value = 0.02;
      const l = c.createOscillator(); l.type = 'triangle'; l.frequency.value = 29;
      const lg = c.createGain(); lg.gain.value = 0.012; l.connect(lg).connect(am.gain);
      o.connect(f); o2.connect(f); f.connect(am).connect(g);
      const src = c.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
      const nf = c.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 900; nf.Q.value = 0.7;
      const ng = c.createGain(); ng.gain.value = 0.018;
      src.connect(nf).connect(ng).connect(g);
      nodes.push(o, o2, l, src);
    } else {
      // tappeto di battaglia: corde gravi in quinta che respirano, piu' teso nel bombardamento
      const hot = kind === 'bombard';
      const amp = c.createGain(); amp.gain.value = hot ? 0.022 : 0.016;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = hot ? 650 : 420; f.Q.value = 3;
      const root = NOTE(hot ? 33 : 31);
      for (const [r, d] of [[1, 0], [1.5, 7], [2, -6]]) {
        const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = root * r; o.detune.value = d;
        o.connect(f); nodes.push(o);
      }
      const fl = c.createOscillator(); fl.frequency.value = 0.18; const flg = c.createGain(); flg.gain.value = hot ? 300 : 140;
      fl.connect(flg).connect(f.frequency); nodes.push(fl);
      f.connect(amp).connect(g);
    }
    g.connect(out);
    const sg = c.createGain(); sg.gain.value = 0.35; g.connect(sg).connect(verb);
    nodes.forEach((n) => n.start(t));
    bed = { g, nodes };
  }

  const api = {
    // ---------------------------------------------------------- sottofondo
    // modo: normal | multiball | bombard | sky
    setMode(m) {
      if (m === mode) return;
      const prev = mode;
      mode = m;
      if (!c) return;
      song = SONGS[m] || SONGS.normal;
      // si riparte dall'inizio della battuta; la valle e la fortezza si passano il testimone senza stacco
      if (!((prev === 'normal' && m === 'fortress') || (prev === 'fortress' && m === 'normal'))) { beat = c.currentTime + 0.25; step = 0; }
      stopBed();
      if (m === 'sky' && !muted) startBed('sky');
    },
    // chiamato a ogni fotogramma: tamburo militare e artiglieria lontana
    tick(dt) {
      if (!c || muted || c.state !== 'running') return;
      const now = c.currentTime;
      if (mode === 'normal' || mode === 'fortress') {
        distant -= dt;
        if (distant <= 0) {
          distant = 6 + Math.random() * 9;
          explosion({ size: 0.6, pan: (Math.random() - 0.5) * 1.4, vol: 0.05 + Math.random() * 0.04, far: true });
        }
      }
      const sx = 60 / song.bpm / 4;
      if (beat < now - 0.3) beat = now + 0.05; // dopo una pausa non si recupera tutto in un colpo
      while (beat < now + 0.12) {
        const at = Math.max(0, beat - now);
        playStep(at, step);
        if (mode === 'bombard' && step % 64 === 0) siren({ at, vol: 0.03, dur: 4 });
        if (mode === 'bombard' && step % 16 === 8 && Math.random() < 0.5) {
          const p = (Math.random() - 0.5) * 1.4;
          whistle({ at, pan: p, vol: 0.03 }); explosion({ at: at + 0.9, size: 0.7, pan: p, vol: 0.1 });
        }
        beat += sx; step += 1;
      }
    },
    // ---------------------------------------------------------- meccanica
    flipper(side) {
      if (!ready() || !gate(`flip${side}`, 0.04)) return;
      const pan = side ? 0.55 : -0.55;
      noise({ dur: 0.05, vol: 0.24, type: 'bandpass', f0: 2200, f1: 700, q: 1.4, pan, wet: 0.05 });
      tone({ type: 'sine', f0: 150, f1: 45, dur: 0.1, a: 0.002, vol: 0.34, pan, wet: 0.02 });
      clang({ pan, vol: 0.025, f: 640, dur: 0.15 });
    },
    launch(power) {
      if (!ready()) return;
      api.chargeStop();
      // colpo di cannone che spara la pallina
      shot({ pan: 0.75, vol: 0.3, pitch: 0.6, ech: 0.4, body: 1.5 });
      tone({ type: 'sine', f0: 95, f1: 30, dur: 0.35, vol: 0.4, pan: 0.75, wet: 0.1 });
      noise({ at: 0.03, dur: 0.5, a: 0.05, vol: 0.07, type: 'bandpass', f0: 500, f1: 2500 + power * 2500, q: 3, pan: 0.75, pan1: 0.3, wet: 0.3 });
    },
    // molla: un motore che sale di giri mentre si carica (chiamato a ogni fotogramma)
    charge(level) {
      if (!ready()) return;
      const t = c.currentTime;
      if (!charge) {
        const o = c.createOscillator(); o.type = 'sawtooth';
        const o2 = c.createOscillator(); o2.type = 'square'; o2.detune.value = 9;
        const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 5; f.frequency.value = 300;
        const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.08);
        const p = c.createStereoPanner ? c.createStereoPanner() : null;
        o.connect(f); o2.connect(f); f.connect(g);
        if (p) { p.pan.value = 0.75; g.connect(p).connect(out); } else g.connect(out);
        o.start(t); o2.start(t);
        charge = { o, o2, f, g };
      }
      const fr = 40 + level * 70;
      charge.o.frequency.setTargetAtTime(fr, t, 0.03);
      charge.o2.frequency.setTargetAtTime(fr * 1.5, t, 0.03);
      charge.f.frequency.setTargetAtTime(250 + level * 1800, t, 0.03);
      if (level >= 1 && gate('chargeFull', 0.3)) radio({ pan: 0.75, vol: 0.035, code: '.' });
    },
    chargeStop() {
      if (!charge || !c) return;
      const t = c.currentTime; const ch = charge; charge = null;
      ch.g.gain.cancelScheduledValues(t); ch.g.gain.setValueAtTime(ch.g.gain.value, t);
      ch.g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
      ch.o.stop(t + 0.08); ch.o2.stop(t + 0.08);
    },
    // bunker (bumper): colpo di fucile + rimbalzo metallico, accordato diverso per ognuno
    bunker(i, x, hot) {
      if (!ready() || !gate(`bunk${i}`, 0.05) || !gate('bunkAny', 0.025)) return;
      const pan = xPan(x);
      shot({ pan, vol: 0.17, pitch: [1, 0.85, 1.15][i] ?? 1, ech: 0.18, body: 0.6 });
      const n = chordTones[i % 3] + 24;
      tone({ type: 'sine', f0: NOTE(n) * 1.8, f1: NOTE(n), dur: 0.22, glide: 0.04, vol: 0.075, pan, wet: 0.35 });
      tone({ type: 'triangle', f0: NOTE(n + 12), dur: 0.12, vol: 0.03, pan, wet: 0.3 });
      if (hot) explosion({ at: 0.02, size: 0.3, pan, vol: 0.14, debris: false });
    },
    // sacchi di sabbia (slingshot): tonfo sordo
    sling(x) {
      if (!ready() || !gate('sling', 0.05)) return;
      const pan = xPan(x);
      noise({ dur: 0.09, vol: 0.3, type: 'lowpass', f0: 900, f1: 200, pan, wet: 0.05 });
      tone({ type: 'sine', f0: 140, f1: 55, dur: 0.12, vol: 0.32, pan, wet: 0 });
      noise({ dur: 0.18, vol: 0.06, type: 'bandpass', f0: 3000, q: 0.8, pan, wet: 0.1, at: 0.02 });
    },
    // soldato del plotone colpito: colpo secco con eco
    soldier(i, x) {
      if (!ready() || !gate('soldier', 0.04)) return;
      shot({ pan: xPan(x), vol: 0.2, pitch: 1.2 - i * 0.07, ech: 0.5 });
    },
    squadDown(x) {
      if (!ready()) return;
      burst(9, { pan: xPan(x), pan1: 0, vol: 0.13 });
      explosion({ at: 0.75, size: 0.8, pan: xPan(x), vol: 0.25 });
      bugle([[7, 0.12], [12, 0.12], [16, 0.35]], { at: 1.0, vol: 0.06 });
    },
    // carro nemico: colpo sulla corazza, poi esplosione
    tankHit(x) {
      if (!ready() || !gate('tank', 0.08)) return;
      const pan = xPan(x);
      clang({ pan, vol: 0.16, f: 210 + Math.random() * 40 });
      tone({ type: 'sine', f0: 90, f1: 40, dur: 0.2, vol: 0.3, pan, wet: 0.1 });
    },
    tankDestroyed(x) {
      if (!ready()) return;
      const pan = xPan(x);
      clang({ pan, vol: 0.18, f: 180 });
      explosion({ at: 0.05, size: 1.6, pan, vol: 0.45 });
      explosion({ at: 0.45, size: 0.8, pan: pan * 0.5, vol: 0.25 }); // le munizioni a bordo
      for (let i = 0; i < 6; i++) shot({ at: 0.6 + Math.random() * 0.8, pan: pan + (Math.random() - 0.5) * 0.4, vol: 0.05, pitch: 1.4, ech: 0, body: 0.3 });
    },
    // radar (spinner): bip che sale con la velocita'
    spinner(speed) {
      if (!ready() || !gate('spin', 0.035)) return;
      const f = 1200 + Math.min(1, speed / 26) * 1400;
      tone({ type: 'sine', f0: f, f1: f * 0.92, dur: 0.05, a: 0.002, vol: 0.06, pan: 0.65, wet: 0.15 });
    },
    rollover(i) {
      if (!ready() || !gate('roll', 0.05)) return;
      radio({ pan: [-0.35, 0, 0.35][i] ?? 0, vol: 0.045, code: ['.-', '-...', '-.-.'][i] ?? '.' });
    },
    lanesComplete(mult) {
      if (!ready()) return;
      roll({ dur: 0.35, vol: 0.06 });
      bugle([[0, 0.1], [4, 0.1], [7, 0.1], [12, 0.3]], { at: 0.35, root: 60 + (mult - 2) * 2, vol: 0.06 });
    },
    // ---------------------------------------------------------- percorsi
    // trincea (orbita): una jeep che sfreccia da un lato all'altro
    orbit(rev) {
      if (!ready()) return;
      const [p0, p1] = rev ? [-0.8, 0.8] : [0.8, -0.8];
      tone({ type: 'sawtooth', f0: 70, f1: 140, dur: 1.0, a: 0.05, glide: 0.5, vol: 0.07, pan: p0, wet: 0.2, lp: 700, lpEnd: 1400, am: 0.35, amRate: 34 });
      noise({ dur: 0.9, a: 0.1, vol: 0.12, type: 'bandpass', f0: 400, f1: 1800, q: 2, pan: p0, pan1: p1, wet: 0.3 });
      burst(4, { at: 0.5, gap: 0.07, pan: p1 * 0.7, vol: 0.09, pitch: 1.2 });
    },
    // strada del passo: il camion sale ai piani alti, marcia dopo marcia
    rampUp() {
      if (!ready()) return;
      for (let k = 0; k < 3; k++) {
        tone({ type: 'sawtooth', f0: 60 + k * 15, f1: 160 + k * 30, at: k * 0.32, dur: 0.34, a: 0.02, glide: 0.3, vol: 0.08, pan: 0.4 - k * 0.2, wet: 0.25, lp: 500, lpEnd: 2200, q: 3, am: 0.3, amRate: 28 + k * 6 });
      }
      noise({ dur: 1.0, a: 0.1, vol: 0.08, type: 'highpass', f0: 600, f1: 4000, pan: 0.4, pan1: -0.2, wet: 0.3 });
    },
    rampJackpotPath() {
      if (!ready()) return;
      tone({ type: 'sawtooth', f0: 80, f1: 240, dur: 0.7, a: 0.03, vol: 0.07, pan: 0.3, wet: 0.25, lp: 600, lpEnd: 2400, q: 3, am: 0.3, amRate: 32 });
    },
    // arrivo alla fortezza: tromba d'allarme dei difensori
    fortress() {
      if (!ready()) return;
      bugle([[7, 0.14], [7, 0.14], [12, 0.14], [16, 0.42]], { at: 0.05, root: 57, vol: 0.06, pan: -0.2 });
      snare({ at: 0.05, vol: 0.08 }); snare({ at: 0.19, vol: 0.08 });
    },
    // ritorno alla valle: la pallina cade nel tubo
    fortressDown() {
      if (!ready()) return;
      whistle({ dur: 0.55, vol: 0.06, hi: 1600, lo: 300, pan: -0.6 });
      tone({ type: 'sine', f0: 120, f1: 50, at: 0.5, dur: 0.2, vol: 0.25, pan: -0.6, wet: 0.1 });
    },
    // cannone della fortezza (bumper): colpo grave con rinculo
    cannon(i, x) {
      if (!ready() || !gate(`can${i}`, 0.05) || !gate('canAny', 0.03)) return;
      const pan = xPan(x);
      noise({ dur: 0.03, vol: 0.3, type: 'highpass', f0: 1500, pan, wet: 0.05 });
      tone({ type: 'sine', f0: [95, 80, 110][i] ?? 90, f1: 32, dur: 0.38, a: 0.002, vol: 0.42, pan, wet: 0.15 });
      noise({ dur: 0.4, vol: 0.18, type: 'lowpass', f0: 2400, f1: 90, pan, wet: 0.3, ech: 0.25, drive: 0.8 });
    },
    doorHit(hp) {
      if (!ready() || !gate('door', 0.08)) return;
      clang({ vol: 0.16, f: 140 + hp * 8, dur: 0.6 });
      tone({ type: 'sine', f0: 75, f1: 35, dur: 0.3, vol: 0.4, wet: 0.2, ech: 0.2 });
    },
    doorBreach() {
      if (!ready()) return;
      explosion({ size: 2, vol: 0.5 });
      explosion({ at: 0.3, size: 1, pan: -0.5, vol: 0.28 });
      explosion({ at: 0.5, size: 1, pan: 0.5, vol: 0.28 });
      roll({ at: 0.6, dur: 0.8, vol: 0.08 });
      brass([57, 64, 69], { at: 1.4, dur: 0.25, vol: 0.06 });
      brass([60, 67, 72, 76], { at: 1.65, dur: 1.2, vol: 0.06, bright: 4500 });
    },
    flag() {
      if (!ready()) return;
      roll({ dur: 0.6, vol: 0.08 });
      bugle([[0, 0.16], [4, 0.16], [7, 0.16], [12, 0.32], [7, 0.16], [12, 0.6]], { at: 0.6, vol: 0.075 });
      brass([48, 55, 60, 64], { at: 1.6, dur: 1.4, vol: 0.05, bright: 4000 });
      kick({ at: 0.6, vol: 0.3 }); kick({ at: 1.6, vol: 0.35 });
    },
    sentry(i, x) {
      if (!ready() || !gate('sentry', 0.04)) return;
      shot({ pan: xPan(x), vol: 0.18, pitch: 1.3 - i * 0.05, ech: 0.45 });
      clang({ at: 0.02, pan: xPan(x), vol: 0.04, f: 900 });
    },
    // polveriera: catena di esplosioni
    powder() {
      if (!ready()) return;
      explosion({ size: 1.2, pan: 0.6, vol: 0.38 });
      for (let i = 0; i < 4; i++) explosion({ at: 0.25 + i * 0.22 + Math.random() * 0.08, size: 0.7, pan: 0.6 - i * 0.3, vol: 0.2 });
      radio({ at: 1.4, vol: 0.05, code: '-..' });
    },
    // galleria al centro (o pista dell'aeroporto se il decollo e' acceso)
    tunnel() {
      if (!ready()) return;
      noise({ dur: 0.7, vol: 0.12, type: 'bandpass', f0: 300, f1: 1400, q: 4, wet: 0.5, pan: -0.3, pan1: 0.3 });
      tone({ type: 'sine', f0: 60, f1: 120, dur: 0.6, vol: 0.2, wet: 0.4 });
    },
    tunnelOut() {
      if (!ready()) return;
      noise({ dur: 0.1, vol: 0.2, type: 'bandpass', f0: 1200, f1: 500, wet: 0.1 });
      tone({ type: 'sine', f0: 90, f1: 220, dur: 0.12, vol: 0.22, wet: 0.1 });
    },
    decolloLit() {
      if (!ready()) return;
      radio({ vol: 0.06, code: '-..-.-.' });
    },
    // decollo: motore che prende i giri, l'aereo passa da sinistra a destra
    takeoff() {
      if (!ready()) return;
      tone({ type: 'sawtooth', f0: 40, f1: 120, dur: 2.2, a: 0.3, glide: 1.8, vol: 0.1, pan: -0.5, wet: 0.3, lp: 400, lpEnd: 1800, q: 3, am: 0.5, amRate: 22 });
      tone({ type: 'square', f0: 61, f1: 181, dur: 2.2, a: 0.3, glide: 1.8, vol: 0.04, pan: 0.2, wet: 0.3, lp: 400, lpEnd: 1500, am: 0.5, amRate: 22 });
      noise({ dur: 2.2, a: 0.6, vol: 0.12, type: 'bandpass', f0: 300, f1: 2500, q: 1.2, pan: -0.8, pan1: 0.8, wet: 0.4 });
      bugle([[0, 0.12], [7, 0.12], [12, 0.12], [16, 0.12], [19, 0.5]], { at: 1.7, vol: 0.06 });
    },
    // quartier generale nemico (buca): la pallina sparisce in un bunker
    qg() {
      if (!ready()) return;
      tone({ type: 'sine', f0: 100, f1: 36, dur: 0.35, vol: 0.4, pan: 0.5, wet: 0.15 });
      noise({ dur: 0.25, vol: 0.18, type: 'lowpass', f0: 1400, f1: 150, pan: 0.5, wet: 0.25 });
      clang({ at: 0.06, pan: 0.5, vol: 0.06, f: 260 });
    },
    eject() {
      if (!ready() || !gate('eject', 0.1)) return;
      shot({ pan: 0.5, vol: 0.2, pitch: 0.7, ech: 0.2, body: 1 });
    },
    lock(n) {
      if (!ready()) return;
      radio({ vol: 0.06, code: n >= 2 ? '..---' : '.----' });
    },
    // ---------------------------------------------------------- premi
    combo(n) {
      if (!ready()) return;
      burst(Math.min(n, 6), { gap: 0.06, vol: 0.08, pitch: 1.3, pan: -0.4, pan1: 0.4 });
      if (n >= 4) bugle([[12, 0.1], [16, 0.1], [19, 0.3]], { at: 0.4, vol: 0.05 });
    },
    medal() {
      if (!ready()) return;
      clang({ vol: 0.07, f: 1180, dur: 1.2 });
      clang({ at: 0.12, vol: 0.06, f: 1580, dur: 1.2 });
      snare({ vol: 0.08 });
    },
    skillShot() {
      if (!ready()) return;
      shot({ vol: 0.25, pitch: 1.3, ech: 0.6 });
      bugle([[7, 0.1], [12, 0.1], [16, 0.1], [19, 0.35]], { at: 0.35, vol: 0.06 });
    },
    jackpot() {
      if (!ready() || !gate('jackpot', 0.25)) return;
      explosion({ size: 0.8, vol: 0.25 });
      brass([60, 64, 67], { at: 0.15, dur: 0.14, vol: 0.06 });
      brass([60, 64, 67], { at: 0.31, dur: 0.12, vol: 0.06 });
      brass([65, 69, 72], { at: 0.46, dur: 0.14, vol: 0.06 });
      brass([67, 72, 76, 79], { at: 0.64, dur: 0.9, vol: 0.06, bright: 5000 });
    },
    superJackpot() {
      if (!ready()) return;
      for (let i = 0; i < 5; i++) explosion({ at: i * 0.18, size: 1.4, pan: (i - 2) * 0.35, vol: 0.4 });
      roll({ at: 0.6, dur: 1.0, vol: 0.09 });
      bugle([[0, 0.14], [4, 0.14], [7, 0.14], [12, 0.28], [7, 0.14], [12, 0.14], [16, 0.7]], { at: 1.6, vol: 0.08 });
      brass([48, 55, 60, 64, 67], { at: 2.4, dur: 1.8, vol: 0.055, bright: 6000 });
    },
    mission() {
      if (!ready()) return;
      snare({ vol: 0.09 }); snare({ at: 0.1, vol: 0.09 });
      bugle([[7, 0.12], [12, 0.12], [16, 0.12], [19, 0.24], [16, 0.12], [19, 0.5]], { at: 0.2, vol: 0.07 });
      tone({ type: 'sine', f0: NOTE(43), at: 0.8, dur: 0.6, vol: 0.2, wet: 0.2 });
    },
    // tutte le operazioni: offensiva finale (allarme + tamburi)
    offensive() {
      if (!ready()) return;
      siren({ at: 1.1, vol: 0.05, dur: 2.6 });
      roll({ at: 1.1, dur: 1.4, vol: 0.08 });
      brass([45, 52, 57], { at: 2.6, dur: 0.8, vol: 0.06 });
    },
    rankUp() {
      if (!ready()) return;
      roll({ at: 2.6, dur: 0.6, vol: 0.08 });
      bugle([[0, 0.12], [4, 0.12], [7, 0.12], [12, 0.12], [7, 0.12], [12, 0.6]], { at: 3.2, vol: 0.07, root: 62 });
    },
    medalsReady() {
      if (!ready()) return;
      siren({ vol: 0.045, dur: 2.2 });
      radio({ at: 0.2, vol: 0.06, code: '...---' });
    },
    // BOMBARDAMENTO: sirena, bombe che fischiano, poi il fronte che salta
    bombard() {
      if (!ready()) return;
      siren({ vol: 0.06, dur: 3 });
      for (let i = 0; i < 5; i++) {
        const at = 0.5 + i * 0.3; const p = Math.random() * 1.4 - 0.7;
        whistle({ at, pan: p, vol: 0.05, dur: 0.8 });
        explosion({ at: at + 0.8, size: 1, pan: p, vol: 0.3 });
      }
      brass([50, 57, 62], { at: 2.4, dur: 0.5, vol: 0.06 });
      brass([50, 57, 62, 66], { at: 2.9, dur: 1.4, vol: 0.06, bright: 5000 });
    },
    multiball() {
      if (!ready()) return;
      roll({ dur: 0.5, vol: 0.09 });
      bugle([[0, 0.1], [0, 0.1], [7, 0.1], [12, 0.4]], { at: 0.5, vol: 0.07 });
      brass([50, 57, 62, 65], { at: 0.9, dur: 1.1, vol: 0.055, bright: 4500 });
    },
    multiballEnd() {
      if (!ready()) return;
      bugle([[12, 0.15], [7, 0.15], [4, 0.15], [0, 0.4]], { vol: 0.05 });
    },
    extraBall() {
      if (!ready()) return;
      kick({ vol: 0.4 });
      bugle([[0, 0.1], [4, 0.1], [7, 0.1], [12, 0.1], [16, 0.1], [19, 0.1], [24, 0.6]], { at: 0.1, vol: 0.07 });
    },
    // scudo (paracadute): la pallina torna in gioco
    save() {
      if (!ready()) return;
      noise({ dur: 0.6, a: 0.05, vol: 0.12, type: 'bandpass', f0: 400, f1: 1800, q: 1, wet: 0.3 });
      radio({ at: 0.1, vol: 0.05, code: '.-.' });
    },
    // ---------------------------------------------------------- perdita
    drain() {
      if (!ready()) return;
      whistle({ dur: 0.8, vol: 0.07, hi: 1400, lo: 260 });
      explosion({ at: 0.75, size: 1, vol: 0.32 });
      bugle([[7, 0.3], [4, 0.3], [0, 0.7]], { at: 1.2, vol: 0.05, root: 55 });
    },
    gameOver() {
      if (!ready()) return;
      api.setMode('normal');
      explosion({ at: 0.6, size: 2, vol: 0.4 });
      // il silenzio: tromba lenta e sola
      bugle([[0, 0.45], [0, 0.15], [5, 0.9], [0, 0.45], [5, 0.15], [9, 0.9], [0, 0.3], [5, 0.3], [9, 0.6], [5, 0.3], [9, 0.3], [12, 1.2]], { at: 1.6, vol: 0.06, root: 55 });
    },
    start() {
      if (!ready()) return;
      roll({ dur: 0.6, vol: 0.08 });
      bugle([[0, 0.12], [4, 0.12], [7, 0.24], [4, 0.12], [7, 0.12], [12, 0.5]], { at: 0.6, vol: 0.07 });
      distant = 2;
    },
    // ---------------------------------------------------------- battaglia aerea
    gun(x) {
      if (!ready() || !gate('gun', 0.06)) return;
      shot({ pan: xPan(x) * 0.7, vol: 0.07, pitch: 1.5, ech: 0, body: 0.25 });
    },
    enemyHit(x) {
      if (!ready() || !gate('ehit', 0.04)) return;
      clang({ pan: xPan(x), vol: 0.035, f: 700 + Math.random() * 300, dur: 0.15 });
    },
    enemyDown(x, big) {
      if (!ready() || !gate(big ? 'edownB' : 'edown', big ? 0.05 : 0.04)) return;
      explosion({ size: big ? 1.3 : 0.45, pan: xPan(x), vol: big ? 0.38 : 0.2, debris: big });
    },
    enemyShot(x) {
      if (!ready() || !gate('eshot', 0.09)) return;
      tone({ type: 'square', f0: 900, f1: 300, dur: 0.08, vol: 0.025, pan: xPan(x), wet: 0.1, lp: 3000 });
    },
    bomb() {
      if (!ready()) return;
      whistle({ dur: 0.7, vol: 0.08 });
      explosion({ at: 0.65, size: 2.2, vol: 0.5 });
      explosion({ at: 0.85, size: 1.2, pan: -0.6, vol: 0.3 });
      explosion({ at: 0.95, size: 1.2, pan: 0.6, vol: 0.3 });
    },
    playerHit() {
      if (!ready()) return;
      clang({ vol: 0.18, f: 200 });
      explosion({ size: 0.7, vol: 0.3 });
      tone({ type: 'square', f0: 880, f1: 440, at: 0.15, dur: 0.15, vol: 0.04, wet: 0.1, lp: 2000 });
      tone({ type: 'square', f0: 880, f1: 440, at: 0.35, dur: 0.15, vol: 0.04, wet: 0.1, lp: 2000 });
    },
    powerup() {
      if (!ready()) return;
      arp([72, 76, 79, 84], { step: 0.05, type: 'triangle', vol: 0.06 });
    },
    bossWarn() {
      if (!ready()) return;
      siren({ vol: 0.06, dur: 2.4 });
      brass([38, 45, 50], { at: 0.3, dur: 1.6, vol: 0.05, bright: 1600 });
    },
    bossDown() {
      if (!ready()) return;
      for (let i = 0; i < 7; i++) explosion({ at: i * 0.2, size: 1.2 + (i === 6 ? 1.5 : 0), pan: Math.sin(i * 2.1) * 0.7, vol: i === 6 ? 0.5 : 0.3 });
      bugle([[0, 0.14], [4, 0.14], [7, 0.14], [12, 0.42], [7, 0.14], [12, 0.8]], { at: 1.7, vol: 0.08 });
    },
    landing(win) {
      if (!ready()) return;
      tone({ type: 'sawtooth', f0: 120, f1: 45, dur: 1.4, a: 0.05, vol: 0.08, wet: 0.3, lp: 1500, lpEnd: 300, am: 0.5, amRate: 24 });
      if (win) brass([60, 64, 67, 72], { at: 0.6, dur: 1, vol: 0.05, bright: 4000 });
    },
    // ---------------------------------------------------------- circuiti e maelstrom
    // circuito sopraelevato: la pallina corre sui binari, giro della morte, scampanellata del suo colore
    circuit(i) {
      if (!ready()) return;
      const root = [74, 79, 77][i] ?? 74;
      noise({ dur: 1.6, a: 0.1, vol: 0.09, type: 'bandpass', f0: 600, f1: 2600, q: 3, pan: -0.6, pan1: 0.6, wet: 0.3 });
      tone({ type: 'sawtooth', f0: 90, f1: 260, dur: 0.9, a: 0.05, vol: 0.05, lp: 500, lpEnd: 2400, q: 4, am: 0.3, amRate: 36, wet: 0.3 });
      arp([root, root + 4, root + 7, root + 12, root + 16, root + 19], { at: 0.15, step: 0.07, type: 'square', vol: 0.045, lp: 5000 });
      bell(root + 24, { at: 0.6, vol: 0.08 });
    },
    railOut() {
      if (!ready() || !gate('rail', 0.2)) return;
      clang({ vol: 0.06, f: 520, dur: 0.25 });
      noise({ dur: 0.08, vol: 0.12, type: 'bandpass', f0: 1800, f1: 600, wet: 0.1 });
    },
    ammo(i) {
      if (!ready() || !gate('ammo', 0.04)) return;
      noise({ dur: 0.06, vol: 0.25, type: 'bandpass', f0: 900 + i * 200, q: 2, wet: 0.1 });
      tone({ type: 'sine', f0: 260 - i * 30, f1: 120, dur: 0.12, vol: 0.2, wet: 0.05 });
      tone({ type: 'square', f0: NOTE(79 + i * 4), dur: 0.1, vol: 0.04, wet: 0.3, lp: 4000 });
    },
    ammoDone() {
      if (!ready()) return;
      for (let i = 0; i < 6; i++) shot({ at: i * 0.07, pan: (Math.random() - 0.5) * 0.8, vol: 0.06, pitch: 1.6, ech: 0, body: 0.3 });
      arp([72, 76, 79, 84, 88], { at: 0.45, step: 0.06, type: 'square', vol: 0.05 });
      bell(96, { at: 0.75, vol: 0.09 });
    },
    lootLit() {
      if (!ready()) return;
      bell(96, { vol: 0.05 }); bell(103, { at: 0.08, vol: 0.04 });
    },
    // bottino: cascata di monete d'oro + ottoni
    loot() {
      if (!ready()) return;
      for (let i = 0; i < 10; i++) bell(88 + ((i * 5) % 17), { at: i * 0.045, vol: 0.05, dur: 0.6, pan: (Math.random() - 0.5) * 1.2 });
      brass([60, 64, 67], { at: 0.1, dur: 0.12, vol: 0.06 });
      brass([65, 69, 72, 77], { at: 0.25, dur: 0.8, vol: 0.06, bright: 5500 });
    },
    scint(n) {
      if (!ready()) return;
      [0, 0.07, 0.14].slice(0, n + 1).forEach((at, k) => bell(91 + n * 3 + k * 5, { at, vol: 0.08 }));
      swirl({ dur: 0.5, vol: 0.05, f0: 800, f1: 5000, turns: 1 });
    },
    maelReady() {
      if (!ready()) return;
      swirl({ dur: 1.6, vol: 0.1, f0: 200, f1: 3500, turns: 3 });
      [88, 91, 95, 100].forEach((n, k) => bell(n, { at: 0.3 + k * 0.12, vol: 0.08 }));
      tone({ type: 'sine', f0: NOTE(40), f1: NOTE(52), dur: 1.4, a: 0.2, vol: 0.16, wet: 0.4, vib: 3, vibRate: 5 });
    },
    // MAELSTROM: risucchio che gira nello stereo, botta nel sub e accordo gigante
    maelstrom() {
      if (!ready()) return;
      swirl({ dur: 2.2, vol: 0.18, f0: 120, f1: 6000, turns: 6 });
      tone({ type: 'sawtooth', f0: 40, f1: 400, dur: 2, a: 0.3, glide: 1.8, vol: 0.07, lp: 300, lpEnd: 5000, q: 6, wet: 0.4 });
      explosion({ at: 1.9, size: 2.4, vol: 0.5 });
      brass([52, 59, 64, 67, 71], { at: 2.0, dur: 1.8, vol: 0.06, bright: 6500 });
      arp([76, 79, 83, 88, 91, 95, 100], { at: 2.0, step: 0.05, type: 'triangle', vol: 0.06, wet: 0.5 });
      bell(100, { at: 2.0, vol: 0.12, dur: 2 });
    },
    maelJackpot(m) {
      if (!ready() || !gate('mjp', 0.2)) return;
      const k = 64 + m * 2;
      explosion({ size: 0.6, vol: 0.18, debris: false });
      arp([k, k + 3, k + 7, k + 12, k + 15], { step: 0.04, type: 'square', vol: 0.05, lp: 6000 });
      bell(k + 24, { at: 0.2, vol: 0.09 });
      swirl({ dur: 0.4, vol: 0.06, f0: 1500, f1: 7000, turns: 1 });
    },
    maelEnd() {
      if (!ready()) return;
      swirl({ dur: 1.4, vol: 0.12, f0: 5000, f1: 150, turns: 3 });
      explosion({ at: 1.0, size: 1.6, vol: 0.35 });
      brass([52, 59, 64, 68], { at: 1.1, dur: 1.2, vol: 0.05, bright: 4000 });
    },
    vortexBall() {
      if (!ready() || !gate('vball', 0.1)) return;
      tone({ type: 'sine', f0: 300, f1: 1800, dur: 0.25, vol: 0.08, wet: 0.4, vib: 40, vibRate: 20 });
      noise({ dur: 0.15, vol: 0.1, type: 'bandpass', f0: 3000, q: 2, wet: 0.2 });
    },
    // ---------------------------------------------------------- servizio
    stopAll() {
      api.chargeStop();
      api.setMode('normal');
    },
    close() { api.stopAll(); if (c) { const cc = c; setTimeout(() => cc.close().catch(() => {}), 800); } c = null; },
    setMuted(m) { muted = Boolean(m); if (muted) api.stopAll(); },
  };
  return api;
}
