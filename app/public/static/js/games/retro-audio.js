// Audio di STAR CATCHER e SYNTH RUNNER: effetti e colonna sonora synthwave sintetizzati al volo con Web Audio
// (nessun file). La musica ha quattro livelli di energia (0 = pad e arpeggio, 1 = + basso e cassa,
// 2 = + rullante e hi-hat, 3 = + melodia) e si ferma quando la partita va in pausa. Tasto M: musica on/off.

const NOTE = (n) => 440 * 2 ** ((n - 69) / 12);
const PENTA = [0, 2, 4, 7, 9];
const MUSIC_KEY = 'retro-arcade-music';

function musicPref() {
  try { return localStorage.getItem(MUSIC_KEY) !== 'off'; } catch { return true; }
}

// song = { bpm, root (nota MIDI del basso), prog: [[semitoni, 'm' | 'M'], ...] (una battuta per accordo),
//          arp: indici 0..3 nell'accordo (16 passi), lead: 32 passi in semitoni sopra root+24 (null = pausa) }
export function createRetroAudio(song) {
  let c = null; let out = null; let mus = null; let echo = null; let noiseBuf = null;
  let timer = 0; let nextT = 0; let step = 0; let energy = 1; let tempo = 1;
  let musicOn = musicPref();
  const last = new Map();

  function init() {
    if (c) return c;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    c = new AC();
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 8; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.2;
    const master = c.createGain(); master.gain.value = 0.8;
    comp.connect(master).connect(c.destination);
    out = comp;
    mus = c.createGain(); mus.gain.value = musicOn ? 0.5 : 0; mus.connect(comp);
    // eco a tempo (croma puntata) per arpeggio, melodia ed effetti "magici"
    echo = c.createGain();
    const dl = c.createDelay(1.5); dl.delayTime.value = (60 / song.bpm) * 0.75;
    const fb = c.createGain(); fb.gain.value = 0.32;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
    echo.connect(dl); dl.connect(lp).connect(fb).connect(dl); lp.connect(comp);
    noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return c;
  }
  function ok() {
    try {
      if (!init()) return false;
      if (c.state === 'suspended') c.resume().catch(() => {});
      return true;
    } catch { return false; }
  }

  function voice(dest, type, freq, t, dur, vol, o = {}) {
    const osc = c.createOscillator(); osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + (o.glide || dur));
    if (o.detune) osc.detune.value = o.detune;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + (o.attack || 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = osc;
    if (o.cutoff) {
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = o.q || 1;
      f.frequency.setValueAtTime(o.cutoff, t);
      if (o.cutoffTo) f.frequency.exponentialRampToValueAtTime(o.cutoffTo, t + dur);
      node.connect(f); node = f;
    }
    node.connect(g); g.connect(dest);
    if (o.send) { const s = c.createGain(); s.gain.value = o.send; g.connect(s).connect(echo); }
    osc.start(t); osc.stop(t + dur + 0.05);
  }
  function noise(dest, t, dur, vol, freq, type = 'highpass', to = 0) {
    const src = c.createBufferSource(); src.buffer = noiseBuf;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t);
    if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(dest);
    src.start(t, Math.random() * 1.2); src.stop(t + dur + 0.02);
  }

  // ------------------------------- musica -------------------------------------
  function playStep(i, t) {
    const six = 60 / (song.bpm * tempo) / 4;
    const bar = Math.floor(i / 16) % song.prog.length; const s = i % 16;
    const [deg, q] = song.prog[bar];
    const root = song.root + deg; const third = q === 'm' ? 3 : 4;
    const chord = [0, third, 7, 12];
    if (s === 0) { // pad: tre voci, due oscillatori stonati ciascuna
      for (const n of [0, third, 7]) {
        for (const dt of [-9, 9]) voice(mus, 'sawtooth', NOTE(root + 24 + n), t, six * 16, 0.018, { attack: 0.35, cutoff: 700 + energy * 350, detune: dt });
      }
    }
    if (energy >= 1 ? s % 2 === 0 : s % 4 === 0) {
      voice(mus, 'sawtooth', NOTE(root + (s % 4 === 2 ? 12 : 0)), t, six * 1.7, 0.1, { cutoff: 420 + energy * 260, cutoffTo: 160, q: 7 });
    }
    if (energy >= 1 && s % 4 === 0) voice(mus, 'sine', 150, t, 0.26, 0.55, { to: 42, glide: 0.18, attack: 0.002 });
    if (energy >= 2 && (s === 4 || s === 12)) { noise(mus, t, 0.17, 0.22, 1400); voice(mus, 'triangle', 220, t, 0.08, 0.12, { to: 120 }); }
    if (energy >= 2 && s % 2 === 1) noise(mus, t, 0.035, 0.06, 8000);
    const arp = song.arp || [0, 1, 2, 3, 2, 1, 2, 3];
    voice(mus, 'square', NOTE(root + 36 + chord[arp[s % arp.length]]), t, six * 0.85, 0.026, { cutoff: 1800 + energy * 500, send: 0.4 });
    if (energy >= 3 && song.lead) {
      const n = song.lead[i % song.lead.length];
      if (n !== null && n !== undefined) voice(mus, 'sawtooth', NOTE(song.root + 36 + n), t, six * 2.6, 0.04, { attack: 0.01, cutoff: 2600, send: 0.5, detune: 6 });
    }
  }
  function tick() {
    if (!c) return;
    while (nextT < c.currentTime + 0.15) {
      if (musicOn) playStep(step, nextT);
      nextT += 60 / (song.bpm * tempo) / 4;
      step++;
    }
  }

  // ------------------------------- effetti ------------------------------------
  function throttle(name, gap) {
    const now = c.currentTime;
    if (now - (last.get(name) || -1) < gap) return false;
    last.set(name, now); return true;
  }
  const FX = {
    // nota sulla scala pentatonica che sale con la catena di prese
    pickup(t, k) {
      const n = 72 + PENTA[k % 5] + 12 * (Math.floor(k / 5) % 3);
      voice(out, 'square', NOTE(n), t, 0.12, 0.05, { cutoff: 3500, send: 0.25 });
      voice(out, 'triangle', NOTE(n + 12), t, 0.09, 0.04);
    },
    coin(t, k) {
      const n = 79 + PENTA[k % 5];
      voice(out, 'square', NOTE(n), t, 0.06, 0.035, { cutoff: 4000 });
      voice(out, 'square', NOTE(n + 7), t + 0.05, 0.08, 0.035, { cutoff: 4000, send: 0.2 });
    },
    gold(t) { [0, 4, 7, 12].forEach((n, i) => voice(out, 'triangle', NOTE(84 + n), t + i * 0.05, 0.22, 0.06, { send: 0.4 })); },
    hit(t) { voice(out, 'sawtooth', 240, t, 0.35, 0.14, { to: 50, cutoff: 1800 }); noise(out, t, 0.3, 0.22, 2000, 'lowpass', 200); },
    boom(t) { voice(out, 'sine', 120, t, 0.35, 0.3, { to: 35 }); noise(out, t, 0.28, 0.18, 3000, 'lowpass', 150); },
    zap(t) { voice(out, 'square', 1500, t, 0.07, 0.025, { to: 500 }); },
    power(t) { [0, 5, 9, 12, 17].forEach((n, i) => voice(out, 'square', NOTE(76 + n), t + i * 0.045, 0.12, 0.04, { cutoff: 3000, send: 0.35 })); },
    letter(t) { voice(out, 'sine', NOTE(88), t, 0.5, 0.08, { send: 0.5 }); voice(out, 'triangle', NOTE(95), t + 0.06, 0.4, 0.05, { send: 0.5 }); },
    nova(t) {
      voice(out, 'sawtooth', 110, t, 1.4, 0.09, { to: 1760, cutoff: 600, cutoffTo: 6000 });
      noise(out, t, 1.2, 0.15, 400, 'bandpass', 6000);
      [0, 4, 7, 11, 14, 19].forEach((n, i) => voice(out, 'triangle', NOTE(72 + n), t + 0.15 + i * 0.07, 0.6, 0.05, { send: 0.5 }));
    },
    fanfare(t) { [[0, 0], [4, 0.1], [7, 0.2], [12, 0.3], [16, 0.42]].forEach(([n, d]) => voice(out, 'square', NOTE(72 + n), t + d, d > 0.4 ? 0.6 : 0.14, 0.05, { cutoff: 3200, send: 0.4 })); },
    multi(t, k) { [0, 7, 12].forEach((n, i) => voice(out, 'square', NOTE(74 + k * 2 + n), t + i * 0.06, 0.12, 0.045, { cutoff: 3000, send: 0.3 })); },
    lost(t) { voice(out, 'triangle', NOTE(67), t, 0.18, 0.06, { to: NOTE(55) }); },
    warn(t) { voice(out, 'square', 880, t, 0.1, 0.04); voice(out, 'square', 660, t + 0.12, 0.1, 0.04); },
    jump(t) { voice(out, 'triangle', 280, t, 0.14, 0.08, { to: 620 }); },
    djump(t) { voice(out, 'triangle', 420, t, 0.16, 0.07, { to: 1100 }); noise(out, t, 0.12, 0.05, 3000); },
    slide(t) { noise(out, t, 0.25, 0.08, 900, 'bandpass', 300); },
    dash(t) { noise(out, t, 0.18, 0.1, 1200, 'bandpass', 4000); voice(out, 'sawtooth', 300, t, 0.12, 0.03, { to: 900, cutoff: 2000 }); },
    near(t) { voice(out, 'square', NOTE(91), t, 0.07, 0.03); voice(out, 'square', NOTE(96), t + 0.06, 0.1, 0.03, { send: 0.3 }); },
    turbo(t) { voice(out, 'sawtooth', 80, t, 1.0, 0.1, { to: 640, cutoff: 400, cutoffTo: 5000 }); noise(out, t, 0.9, 0.1, 300, 'bandpass', 5000); },
    smash(t) { noise(out, t, 0.2, 0.18, 2500, 'lowpass', 200); voice(out, 'square', 200, t, 0.12, 0.05, { to: 60 }); },
    shield(t) { voice(out, 'sine', 600, t, 0.3, 0.08, { to: 1200, send: 0.4 }); },
    life(t) { [0, 4, 7, 12, 7, 12].forEach((n, i) => voice(out, 'triangle', NOTE(79 + n), t + i * 0.07, 0.15, 0.06)); },
    over(t) { [0, -2, -5, -9].forEach((n, i) => voice(out, 'sawtooth', NOTE(60 + n), t + i * 0.16, 0.3, 0.07, { cutoff: 1500 })); },
  };

  return {
    start() {
      if (!ok()) return;
      clearInterval(timer);
      nextT = c.currentTime + 0.06;
      timer = setInterval(tick, 30);
    },
    stop() { clearInterval(timer); timer = 0; },
    destroy() { clearInterval(timer); timer = 0; try { c?.close(); } catch { /* ignorato */ } c = null; },
    setEnergy(e) { energy = Math.max(0, Math.min(3, e)); },
    setTempo(m) { tempo = m; },
    toggleMusic() {
      musicOn = !musicOn;
      try { localStorage.setItem(MUSIC_KEY, musicOn ? 'on' : 'off'); } catch { /* ignorato */ }
      if (c && mus) mus.gain.setTargetAtTime(musicOn ? 0.5 : 0, c.currentTime, 0.05);
      return musicOn;
    },
    play(name, k = 0) {
      if (!c || !FX[name]) return;
      try { if (throttle(name, 0.035)) FX[name](c.currentTime + 0.005, k); } catch { /* audio non disponibile */ }
    },
  };
}
