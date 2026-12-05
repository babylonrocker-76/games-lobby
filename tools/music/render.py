#!/usr/bin/env python3
"""
NEON NIGHT ARCADE - "Midnight Coin" (v2)
Brano lo-fi / synthwave anni 80 ORIGINALE, composto e sintetizzato da zero
in questo file (nessun campione, nessun brano esistente).

Rende un loop stereo di 64 battute (~3 minuti) senza stacchi e lo salva in WAV;
lo script build.sh lo converte in OGG (Opus) e MP3 per il browser.

  python3 tools/music/render.py out.wav

Struttura (86 BPM, Fa minore):
  intro 4 | strofa 16 | ritornello 8 | break 8 | strofa 8 | ritornello 8 | ritornello finale 8 | outro 4
Strumenti: drum machine con swing, basso caldo, pad analogici, piano elettrico FM,
arpeggiatore con ping-pong delay, lead con vibrato, campanelle FM.
Carattere lo-fi: sidechain, wow & flutter da nastro, saturazione, vinile e fruscio.
"""
import sys
import numpy as np
from scipy import signal
from scipy.ndimage import maximum_filter1d

SR = 44100
BPM = 86
BEAT = 60 / BPM
STEP = BEAT / 4
BAR = BEAT * 4
SWING = 0.17 * STEP          # ritardo dei sedicesimi "in levare"
BARS = 64
SONG = BARS * BAR
TAIL = 5.0
N = int((SONG + TAIL) * SR)
rng = np.random.default_rng(1984)

def hz(m):
    return 440.0 * 2 ** ((np.asarray(m, dtype=float) - 69) / 12)

def t_of(bar, beat):
    """istante (s) di una posizione bar/beat, con swing sui sedicesimi dispari"""
    sixteenth = round(beat * 4, 3)
    sw = SWING if (abs(sixteenth - round(sixteenth)) < 1e-6 and int(round(sixteenth)) % 2 == 1) else 0.0
    return bar * BAR + beat * BEAT + sw

def bus():
    return np.zeros((N, 2), dtype=np.float32)

def add(buf, x, t, pan=0.0, gain=1.0):
    """somma un segnale mono o stereo nel bus all'istante t (pan -1..1, equal power)"""
    i = int(round(t * SR))
    if i >= N:
        return
    if x.ndim == 1:
        a = (pan + 1) * np.pi / 4
        x = np.stack([x * np.cos(a), x * np.sin(a)], axis=1)
    nf = min(len(x), int(0.006 * SR))       # micro dissolvenza finale: niente click
    x = x.copy()
    x[-nf:] *= np.linspace(1, 0, nf)[:, None]
    j = min(N, i + len(x))
    buf[i:j] += (x[: j - i] * gain).astype(np.float32)

def lp(x, fc, order=2):
    sos = signal.butter(order, min(fc, SR * 0.45), 'low', fs=SR, output='sos')
    return signal.sosfilt(sos, x, axis=0)

def hp(x, fc, order=2):
    sos = signal.butter(order, fc, 'high', fs=SR, output='sos')
    return signal.sosfilt(sos, x, axis=0)

def bp(x, lo, hi, order=2):
    sos = signal.butter(order, [lo, hi], 'band', fs=SR, output='sos')
    return signal.sosfilt(sos, x, axis=0)

def tt(dur):
    return np.arange(int(dur * SR)) / SR

def saw(f, t, ph=0.0):
    # dente di sega con bordo leggermente arrotondato (meno aliasing)
    x = (f * t + ph) % 1.0
    return 2 * x - 1

def env_ar(n, a, r, hold=None):
    """attacco lineare, sustain, rilascio esponenziale; hold = campioni di sustain"""
    e = np.ones(n)
    na = max(1, int(a * SR))
    e[:na] = np.linspace(0, 1, na)
    if hold is not None and hold < n:
        rel = np.exp(-np.arange(n - hold) / (r * SR / 4.6))
        e[hold:] *= rel
    return e

# ------------------------------------------------------------------ armonia --
C = {  # basso, voicing
    'Fm9':    (41, [56, 60, 63, 67]),
    'Dbmaj9': (37, [53, 56, 60, 63]),
    'Eb6':    (39, [55, 58, 60, 65]),
    'Cm9':    (36, [58, 62, 63, 67]),
    'Ebsus':  (39, [56, 58, 63, 65]),
    'Eb':     (39, [55, 58, 63, 67]),
    'Bbm9':   (34, [56, 60, 61, 65]),
    'AbC':    (36, [55, 56, 60, 63]),
    'C7sus':  (36, [58, 60, 65, 67]),
    'C7b9':   (36, [58, 61, 64, 67]),
}
VERSE = [['Fm9'], ['Dbmaj9'], ['Eb6'], ['Cm9']]
CHORUS = [['Dbmaj9'], ['Ebsus', 'Eb'], ['Cm9'], ['Fm9']]
CHORUS_END = [['Dbmaj9'], ['Ebsus', 'Eb'], ['Cm9'], ['C7sus', 'C7b9']]
BREAK = [['Bbm9'], ['AbC'], ['Dbmaj9'], ['C7sus', 'C7b9']]

SECTIONS = [  # (nome, battute, progressione)
    ('intro', 4, VERSE), ('verse', 16, VERSE), ('chorus', 8, CHORUS),
    ('break', 8, BREAK), ('verse2', 8, VERSE), ('chorus2', 8, CHORUS),
    ('chorus3', 8, CHORUS_END), ('outro', 4, VERSE),
]
TIMELINE = []   # per battuta: (sezione, indice nella sezione, [(beat, accordo)])
for name, nb, prog in SECTIONS:
    for k in range(nb):
        p = prog[k % 4]
        if name in ('chorus', 'chorus2') and k >= 4:
            p = (CHORUS_END if name == 'chorus2' and k == 7 else CHORUS)[k % 4]
        TIMELINE.append((name, k, [(0, p[0])] if len(p) == 1 else [(0, p[0]), (2, p[1])]))
assert len(TIMELINE) == BARS

def chord_at(bar, beat):
    cur = TIMELINE[bar][2][0][1]
    for b, c in TIMELINE[bar][2]:
        if beat >= b:
            cur = c
    return cur

# ---------------------------------------------------------------- strumenti --
def kick(v=1.0):
    t = tt(0.55)
    f = 46 + 70 * np.exp(-t * 28)
    ph = 2 * np.pi * np.cumsum(f) / SR
    body = np.sin(ph) * np.exp(-t * 6.5)
    click = lp(rng.standard_normal(len(t)), 3000) * np.exp(-t * 300) * 0.25
    return np.tanh(1.6 * (body + click)) * 0.78 * v

def snare(v=1.0):
    t = tt(0.4)
    tone = np.sin(2 * np.pi * 188 * t) * np.exp(-t * 22) * 0.45
    nz = bp(rng.standard_normal(len(t)), 1200, 7500) * np.exp(-t * 15) * 0.8
    clap = np.zeros(len(t))
    for d in (0.0, 0.011, 0.022):
        i = int(d * SR)
        clap[i:] += bp(rng.standard_normal(len(t) - i), 900, 2600) * np.exp(-np.arange(len(t) - i) / SR * 40)
    x = tone + nz + 0.35 * clap
    return np.round(x * 48) / 48 * 0.7 * v            # un filo di bitcrush da drum machine

def hat(v=1.0, open_=False):
    d = 0.32 if open_ else 0.06
    t = tt(d + 0.02)
    x = hp(rng.standard_normal(len(t)), 7000, 4) * np.exp(-t * (9 if open_ else 70))
    return x * 0.32 * v

def tom(m, v=1.0):
    t = tt(0.45)
    f = hz(m) * (1 + 0.5 * np.exp(-t * 20))
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 7) * 0.55 * v

def bass_note(m, dur, v=1.0, bright=1.0):
    t = tt(dur + 0.25)
    f = hz(m)
    x = 0.6 * saw(f, t) + 0.55 * np.sin(2 * np.pi * f * t)
    x = lp(x, 320 + 700 * bright, 2) * 0.6 + lp(x, 200, 2) * 0.4
    e = env_ar(len(t), 0.006, 0.12, int(dur * SR))
    return np.tanh(1.8 * x * e) * 0.55 * v

def pad_chord(notes, dur, cutoff=1500, v=1.0):
    t = tt(dur + 1.6)
    out = np.zeros((len(t), 2))
    for m in notes:
        f = hz(m)
        for ch, dets in ((0, (-9, 2, 11)), (1, (-12, -1, 8))):
            for c in dets:
                out[:, ch] += saw(f * 2 ** (c / 1200), t, rng.random())
    out /= 3 * len(notes)
    lfo = 1 + 0.25 * np.sin(2 * np.pi * 0.11 * t + rng.random() * 6)
    out = lp(out, cutoff, 2) * (0.85 + 0.15 * lfo)[:, None]
    e = env_ar(len(t), 0.7, 1.4, int(dur * SR))
    return out * e[:, None] * 0.55 * v

def epiano(m, dur, v=1.0):
    t = tt(dur + 0.9)
    f = hz(m)
    idx = 1.8 * v * np.exp(-t * 3) + 0.25
    car = np.sin(2 * np.pi * f * t + idx * np.sin(2 * np.pi * f * t))
    tine = np.sin(2 * np.pi * f * 14 * t) * np.exp(-t * 35) * 0.07 * v
    e = np.exp(-t * 1.1) * env_ar(len(t), 0.003, 0.35, int(dur * SR))
    x = (car + tine) * e * 0.33 * v
    trem = 0.5 + 0.35 * np.sin(2 * np.pi * 4.2 * t)
    return np.stack([x * trem, x * (1 - trem)], axis=1) * 1.25

def pluck(m, v=1.0, bright=2600):
    t = tt(0.32)
    f = hz(m)
    x = np.where((f * t) % 1.0 < 0.3, 1.0, -1.0) * 0.5 + saw(f * 1.004, t) * 0.5
    x = lp(x, bright, 2) * np.exp(-t * 13)
    return x * 0.6 * v

def lead_note(m, dur, v=1.0, prev=None):
    t = tt(dur + 0.35)
    f0 = hz(m)
    glide = 1.0 if prev is None else (hz(prev) / f0) ** np.exp(-t * 45)
    vib = 1 + 0.006 * np.sin(2 * np.pi * 5.3 * t) * np.clip((t - 0.22) * 4, 0, 1)
    f = f0 * glide * vib
    ph = np.cumsum(f) / SR
    x = 0.55 * (2 * (ph % 1) - 1) + 0.45 * (2 * ((ph * 1.006 + 0.3) % 1) - 1) + 0.25 * np.sin(2 * np.pi * ph * 0.5)
    x = lp(x, 2600, 2) * 0.7 + lp(x, 1200, 2) * 0.3
    e = env_ar(len(t), 0.012, 0.22, int(dur * SR))
    return x * e * 0.28 * v

def bell(m, v=1.0):
    t = tt(2.2)
    f = hz(m)
    x = np.sin(2 * np.pi * f * t + 2.2 * np.exp(-t * 4) * np.sin(2 * np.pi * f * 3.5 * t))
    return x * np.exp(-t * 2.6) * 0.16 * v

# ------------------------------------------------------------------ partitura --
drums, bassb, padb, keys, arp, lead, bells, fx = (bus() for _ in range(8))
kick_times = []

KICK_V = [0, 7, 10]
KICK_C = [0, 7, 8, 10]
SNARE_S = [4, 12]
HATS = [0, 2, 4, 6, 7, 8, 10, 12, 14, 15]

def step_t(bar, s):
    return bar * BAR + s * STEP + (SWING if s % 2 else 0) + rng.normal(0, 0.003)

for bar, (sec, k, chords) in enumerate(TIMELINE):
    full = sec in ('verse', 'verse2', 'chorus', 'chorus2', 'chorus3')
    chorusy = sec.startswith('chorus')
    fill = (k % 8 == 7) and full
    # ---- batteria
    if sec == 'intro' and k < 2:
        pass
    elif sec == 'break' and k < 4:
        pass
    elif sec == 'outro' and k >= 2:
        pass
    else:
        half = (sec == 'break') or (sec == 'intro') or (sec == 'outro')
        kp = [0, 10] if half else (KICK_C if chorusy else KICK_V)
        for s in kp:
            t0 = step_t(bar, s)
            add(drums, kick(0.95 if s == 0 else 0.8), t0)
            kick_times.append(t0)
        if not (sec == 'intro'):
            for s in ([8] if half else SNARE_S):
                add(drums, snare(0.9 + rng.normal(0, 0.05)), step_t(bar, s), 0.05)
            if not half and rng.random() < 0.35:
                add(drums, snare(0.22), step_t(bar, 15), 0.05)
        for s in HATS:
            if half and s % 4:
                continue
            open_ = chorusy and s == 14
            vel = (1.0 if s % 4 == 0 else 0.6) * (0.85 + 0.3 * rng.random())
            add(drums, hat(vel, open_), step_t(bar, s), 0.35)
        if fill:
            for s, m in ((12, 50), (13, 47), (14, 45), (15, 43)):
                add(drums, tom(m, 0.8), step_t(bar, s), -0.3 + 0.2 * (s - 12))
    # ---- basso
    if sec not in ('intro',) and not (sec == 'break' and k < 4) and not (sec == 'outro' and k >= 3):
        for beat, name in chords:
            root = C[name][0]
            pattern = [(0, 1.5, 0), (1.75, 0.25, 0), (2.5, 1.0, 7 if name != 'C7b9' else 0), (3.5, 0.5, 12)]
            if len(chords) == 2:
                pattern = [(0, 1.5, 0), (1.5, 0.5, 12)]
            for pb, d, iv in pattern:
                bb = beat + pb
                if bb >= 4:
                    continue
                add(bassb, bass_note(root + iv, d * BEAT * 0.95, 0.9, 1.4 if chorusy else 1.0), t_of(bar, bb))
    # ---- pad
    cut = {'intro': 900, 'break': 700, 'outro': 900}.get(sec, 2300 if chorusy else 1500)
    for i, (beat, name) in enumerate(chords):
        dur = ((chords[i + 1][0] if i + 1 < len(chords) else 4) - beat) * BEAT
        notes = C[name][1] + ([C[name][1][0] + 12] if chorusy else [])
        add(padb, pad_chord(notes, dur, cut, 1.0 if sec != 'break' else 1.6), t_of(bar, beat))
    # ---- piano elettrico (comping)
    if sec in ('intro', 'verse', 'verse2', 'break', 'outro', 'chorus', 'chorus2', 'chorus3'):
        comp = [(0, 1.4, 0.85), (1.75, 0.6, 0.5), (2.5, 1.3, 0.7)] if k % 2 == 0 else [(0.5, 1.0, 0.75), (2.0, 0.5, 0.5), (2.75, 1.1, 0.65)]
        if sec == 'break':
            comp = [(0, 3.5, 1.0)]
        for b, d, v in comp:
            name = chord_at(bar, b)
            for j, m in enumerate(C[name][1]):
                add(keys, epiano(m, d * BEAT, v * (0.8 + 0.4 * rng.random())), t_of(bar, b) + j * 0.012)
    # ---- arpeggio
    if (sec == 'verse' and k >= 8) or sec in ('verse2', 'chorus', 'chorus2', 'chorus3') or (sec == 'break' and k >= 4):
        order = [0, 1, 2, 3, 4, 3, 2, 1, 0, 2, 4, 5, 4, 2, 1, 3]
        for s in range(16):
            name = chord_at(bar, s / 4)
            v4 = C[name][1]
            pool = v4 + [v4[0] + 12, v4[1] + 12]
            m = pool[order[s] % len(pool)] + (12 if chorusy else 0)
            add(arp, pluck(m, 0.9 if s % 4 == 0 else 0.65, 3400 if chorusy else 2200), step_t(bar, s), -0.45 if s % 2 else 0.45)

# ---- melodia del ritornello (beat, durata, nota)
HOOK_A = [
    [(0, 0.5, 75), (0.5, 0.5, 77), (1, 0.5, 75), (1.5, 1.5, 72), (3, 1, 68)],
    [(0, 0.5, 70), (0.5, 0.5, 72), (1, 0.5, 70), (1.5, 2.5, 67)],
    [(0, 0.5, 75), (0.5, 0.5, 77), (1, 0.75, 79), (1.75, 0.25, 77), (2, 1, 75), (3, 1, 72)],
    [(0, 1.5, 77), (1.5, 0.5, 75), (2, 2, 72)],
]
HOOK_B = [
    HOOK_A[0], HOOK_A[1],
    [(0, 0.5, 75), (0.5, 0.5, 77), (1, 0.5, 79), (1.5, 2.5, 80)],
    [(0, 1, 79), (1, 0.5, 77), (1.5, 0.5, 76), (2, 1, 79), (3, 1, 82)],
]
BREAK_ECHO = [[(1, 1, 72), (2, 2, 68)], [(1, 1, 72), (2, 2, 67)], [(1, 1, 72), (2, 1, 73), (3, 1, 77)], [(0, 3, 76)]]
COUNTER = [[(0, 2, 84), (2, 2, 80)], [(0, 2, 80), (2, 2, 77)], [(0, 2, 79), (2, 2, 77)], [(0, 3, 74)]]

prev = None
for bar, (sec, k, _) in enumerate(TIMELINE):
    phrase = None
    octave = 0
    if sec in ('chorus', 'chorus2', 'chorus3'):
        phrase = (HOOK_A if k < 4 else HOOK_B)[k % 4] if sec != 'chorus3' else (HOOK_A if k < 4 else HOOK_B)[k % 4]
        if sec == 'chorus3':
            octave = 12 if k >= 4 else 0
    elif sec == 'break' and k >= 4:
        phrase = BREAK_ECHO[k % 4]
    if phrase:
        for b, d, m in phrase:
            x = lead_note(m + octave, d * BEAT * 0.97, 0.95, prev)
            add(lead, x, t_of(bar, b))
            if sec == 'chorus2':   # raddoppio all'ottava sotto, piu' piano
                add(lead, lead_note(m - 12, d * BEAT * 0.97, 0.45), t_of(bar, b))
            prev = m + octave
    if sec == 'verse2' or (sec == 'verse' and k >= 12):
        for b, d, m in COUNTER[k % 4]:
            add(bells, bell(m, 0.9), t_of(bar, b), 0.3 if k % 2 else -0.3)

# riser di rumore prima del secondo ritornello e alla fine del break
for bar in (35, 43):
    t = tt(BAR)
    nz = rng.standard_normal(len(t))
    sweep = np.zeros_like(nz)
    for i in range(16):
        a, b = i * len(t) // 16, (i + 1) * len(t) // 16
        sweep[a:b] = bp(nz[a:b], 400 + i * 400, 1200 + i * 800)
    add(fx, sweep * (t / BAR) ** 2 * 0.18, bar * BAR)

# --------------------------------------------------------------------- mix --
def simple_delay(x, time_s, fb, taps=6, cutoff=3500):
    out = np.zeros_like(x)
    d = int(time_s * SR)
    y = x
    for i in range(1, taps + 1):
        y = lp(y, cutoff, 1) * fb
        if d * i >= len(x):
            break
        shifted = np.zeros_like(x)
        shifted[d * i:] = y[: len(x) - d * i]
        out += shifted[:, ::-1] if i % 2 else shifted
    return out

def reverb_ir(rt60=2.6, length=3.2, bright=6000, predelay=0.02):
    n = int(length * SR)
    t = np.arange(n) / SR
    decay = np.exp(-6.9 * t / rt60)
    ir = rng.standard_normal((n, 2)) * decay[:, None]
    # la coda si scurisce col tempo: miscela di versione chiara e scura
    dark = lp(ir, 1800, 2)
    mix = np.clip(t / (rt60 * 0.6), 0, 1)[:, None]
    ir = lp(ir, bright, 2) * (1 - mix) + dark * mix
    ir = np.concatenate([np.zeros((int(predelay * SR), 2)), ir])
    return ir / np.sqrt(np.sum(ir ** 2) / 2)

def convolve(x, ir):
    y = np.stack([signal.oaconvolve(x[:, c], ir[:, c])[: len(x)] for c in range(2)], axis=1)
    return y

print('mix...', file=sys.stderr)
# sidechain dalle casse
sc = np.ones(N)
for tk in kick_times:
    i = int(tk * SR)
    n = min(N - i, int(0.35 * SR))
    if n > 0:
        sc[i:i + n] = np.minimum(sc[i:i + n], 1 - 0.55 * np.exp(-np.arange(n) / (0.09 * SR)))
sc = sc[:, None]

drums_f = hp(drums, 30)
bass_f = hp(bassb, 35) * sc
pad_f = hp(padb, 120) * sc
keys_f = hp(keys, 90) * (0.4 + 0.6 * sc)
arp_f = hp(arp, 250) * (0.5 + 0.5 * sc)
lead_f = hp(lead, 180)
bells_f = hp(bells, 300)

beat = BEAT
arp_d = simple_delay(arp_f, beat * 0.75, 0.42, 6, 3000)
lead_d = simple_delay(lead_f, beat * 0.75, 0.33, 5, 2800)
keys_d = simple_delay(keys_f, beat * 0.5, 0.2, 3, 2200)

ir_hall = reverb_ir(2.8, 3.4, 5500, 0.03)
ir_room = reverb_ir(0.9, 1.2, 7000, 0.008)
rev_send = (pad_f * 0.35 + keys_f * 0.35 + arp_f * 0.45 + arp_d * 0.3 + lead_f * 0.55 + lead_d * 0.4
            + bells_f * 0.8 + drums_f * 0.06 + fx * 0.6)
hall = convolve(rev_send, ir_hall) * 0.32
room = convolve(drums_f, ir_room) * 0.14

mixdown = (drums_f * 0.85 + bass_f * 1.0 + pad_f * 0.95 + keys_f * 0.6 + keys_d * 0.25
           + arp_f * 0.9 + arp_d * 0.5 + lead_f * 1.35 + lead_d * 0.45 + bells_f * 2.2
           + fx * 0.5 + hall + room)

if '--debug' in sys.argv:
    for nm, b in (('drums', drums_f), ('bass', bass_f * 1.0), ('pad', pad_f * 0.95), ('keys', keys_f * 0.6), ('arp', arp_f * 0.9 + arp_d * 0.5),
                  ('lead', lead_f * 1.35 + lead_d * 0.45), ('bells', bells_f * 2.2), ('hall', hall), ('room', room)):
        print('%-6s rms %6.1f dB' % (nm, 10 * np.log10(np.mean(b.astype(np.float64) ** 2) + 1e-20)), file=sys.stderr)

# loop senza stacchi: la coda dopo la fine del brano si somma all'inizio
song_n = int(round(SONG * SR))
x = mixdown[:song_n].copy()
tail = mixdown[song_n:]
x[: len(tail)] += tail

# ------------------------------------------------------------- lo-fi + master --
print('master...', file=sys.stderr)
t = np.arange(song_n) / SR
def per(f):  # frequenza aggiustata per fare cicli interi nel loop
    return max(1, round(f * SONG)) / SONG
wow = 0.0022 * np.sin(2 * np.pi * per(0.45) * t) + 0.0004 * np.sin(2 * np.pi * per(6.1) * t + 1.0)
# lettura circolare (anche il wow e' periodico)
src = (np.arange(song_n) - (0.004 + wow) * SR) % song_n
x = np.stack([np.interp(src, np.arange(song_n), x[:, c], period=song_n) for c in range(2)], axis=1)

# nastro: saturazione morbida e alti un po' smussati
x = x + 0.45 * hp(x, 3200, 1)          # presenza: leggero shelf sugli alti
x = np.tanh(x * 1.15) / 1.15
x = lp(x, 11500, 2)
x = hp(x, 28, 2)

# vinile: fruscio e crepitii
hiss = lp(rng.standard_normal((song_n, 2)), 6000, 1) * 0.0035
crackle = np.zeros((song_n, 2))
pos = rng.integers(0, song_n - 200, size=int(SONG * 7))
amp = rng.exponential(0.05, size=len(pos)) * rng.choice([-1, 1], size=len(pos))
for c in range(2):
    crackle[pos, c] += amp * (0.6 + 0.4 * rng.random(len(pos)))
crackle = hp(crackle, 1500, 2) + lp(crackle, 400, 1) * 0.3
x = x + hiss + crackle * 0.5

# compressore "glue" lento
rms = np.sqrt(signal.oaconvolve(np.mean(x ** 2, axis=1), np.ones(int(0.06 * SR)) / int(0.06 * SR), mode='same') + 1e-12)
db = 20 * np.log10(rms)
thr, ratio = -18.0, 1.8
gr = np.where(db > thr, (db - thr) * (1 - 1 / ratio), 0.0)
gr = signal.sosfilt(signal.butter(1, 3, 'low', fs=SR, output='sos'), gr)
x = x * (10 ** (-gr / 20))[:, None]

# normalizzazione di loudness (RMS) e limiter con lookahead
target_rms_db = -16.5
cur = 20 * np.log10(np.sqrt(np.mean(x ** 2)))
x *= 10 ** ((target_rms_db - cur) / 20)
ceiling = 10 ** (-1.2 / 20)
peak = maximum_filter1d(np.max(np.abs(x), axis=1), size=int(0.006 * SR))
g = np.minimum(1.0, ceiling / np.maximum(peak, 1e-9))
g = maximum_filter1d(-g, size=int(0.006 * SR)) * -1
g = signal.sosfiltfilt(signal.butter(1, 40, 'low', fs=SR, output='sos'), g)
x = x * np.minimum(g, 1.0)[:, None]
x = np.clip(x, -ceiling, ceiling)

print('peak dBFS %.2f  rms dBFS %.2f  durata %.1fs' % (
    20 * np.log10(np.max(np.abs(x))), 20 * np.log10(np.sqrt(np.mean(x ** 2))), song_n / SR), file=sys.stderr)

out = next((a for a in sys.argv[1:] if not a.startswith('--')), 'midnight-coin.wav')
pcm = (x * 32767).astype('<i2')
import wave
with wave.open(out, 'wb') as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print('scritto', out, file=sys.stderr)
