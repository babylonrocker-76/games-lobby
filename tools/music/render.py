#!/usr/bin/env python3
"""
NEON NIGHT ARCADE - "Midnight Coin" (v2)
Brano lo-fi / synthwave anni 80 ORIGINALE, composto e sintetizzato da zero
in questo file (nessun campione, nessun brano esistente).

Rende un loop stereo di 64 battute (~3 minuti e 15) senza stacchi e lo salva in WAV;
lo script build.sh lo converte in OGG (Opus) e MP3 per il browser.

  python3 tools/music/render.py out.wav

Atmosfera: jazz notturno e sognante, lo-fi. Struttura (78 BPM, swing, Fa minore):
  intro 4 | strofa 16 | ritornello 8 | break 8 | strofa 8 | ritornello 8 | ritornello finale 8 | outro 4
Strumenti: cassa morbida, spazzole e ride in terzina, contrabbasso (in due e walking),
pad analogici, piano elettrico FM con tremolo, vibrafono, fiato sintetico soffuso
(tipo sax/flicorno), campanelle FM. Armonie jazz: maj9(#11), m11, 13, ii-V con b9.
Carattere lo-fi: sidechain, wow & flutter da nastro, saturazione, vinile e fruscio.
"""
import sys
import numpy as np
from scipy import signal
from scipy.ndimage import maximum_filter1d

SR = 44100
BPM = 78
BEAT = 60 / BPM
STEP = BEAT / 4
BAR = BEAT * 4
SWING = 0.24 * STEP          # ritardo dei sedicesimi "in levare"
SWING8 = BEAT / 6            # crome swing (terzina): il levare cade a 2/3 del beat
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
    if abs((beat % 1) - 0.5) < 1e-6:
        sw = SWING8                       # crome "in levare" con lo swing del jazz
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
C = {  # basso, voicing (voicing jazz: 9e, 11e, 13e, #11, b9)
    'Fm11':     (41, [56, 63, 67, 70]),
    'Dbmaj9':   (37, [53, 60, 63, 67]),     # Dbmaj9(#11)
    'Eb13':     (39, [55, 61, 65, 72]),
    'Cm11':     (36, [55, 58, 63, 65]),
    'Ebsus':    (39, [56, 58, 61, 65]),
    'Bbm11':    (34, [56, 61, 63, 65]),
    'Abmaj9':   (36, [55, 56, 60, 63]),
    'Gm7b5':    (43, [55, 58, 61, 65]),
    'C7b9':     (36, [58, 61, 64, 67]),
}
VERSE = [['Fm11'], ['Dbmaj9'], ['Eb13'], ['Cm11']]
CHORUS = [['Dbmaj9'], ['Ebsus', 'Eb13'], ['Cm11'], ['Fm11']]
CHORUS_END = [['Dbmaj9'], ['Ebsus', 'Eb13'], ['Cm11'], ['Gm7b5', 'C7b9']]
BREAK = [['Bbm11'], ['Abmaj9'], ['Dbmaj9'], ['Gm7b5', 'C7b9']]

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

def brush(v=1.0):
    """spazzola sul rullante: fruscio morbido + piccolo colpo"""
    t = tt(0.45)
    sw = bp(rng.standard_normal(len(t)), 1800, 9000) * (np.minimum(t / 0.025, 1) * np.exp(-t * 9))
    tap = bp(rng.standard_normal(len(t)), 300, 2500) * np.exp(-t * 45) * 0.6
    body = np.sin(2 * np.pi * 205 * t) * np.exp(-t * 30) * 0.25
    return (sw * 0.55 + tap + body) * 0.55 * v

def ride(v=1.0):
    """piatto ride sintetico: parziali inarmoniche + rumore, coda lunga"""
    t = tt(1.4)
    x = np.zeros(len(t))
    for fr, a in ((3110, 1), (4205, .8), (5370, .6), (6820, .5), (8130, .4), (9650, .3)):
        x += np.sign(np.sin(2 * np.pi * fr * t + rng.random() * 6)) * a
    x = hp(x, 3500, 2) * 0.12 + hp(rng.standard_normal(len(t)), 6000, 2) * 0.35
    ping = np.sin(2 * np.pi * 3110 * t) * np.exp(-t * 25) * 0.15
    return (x * np.exp(-t * 3.2) + ping) * 0.16 * v

def upright(m, dur, v=1.0):
    """contrabbasso pizzicato: attacco percussivo, corpo caldo, leggero calo d'intonazione"""
    t = tt(dur + 0.3)
    f = hz(m) * (1 + 0.012 * np.exp(-t * 30))
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) + 0.35 * np.sin(2 * ph) + 0.12 * np.sin(3 * ph)
    thump = lp(rng.standard_normal(len(t)), 600, 2) * np.exp(-t * 60) * 0.5
    e = np.exp(-t * 2.2) * env_ar(len(t), 0.004, 0.09, int(dur * SR))
    return np.tanh(1.4 * lp(x + thump, 900, 2) * e) * 0.6 * v

def vibes(m, v=1.0):
    """vibrafono: FM morbida con tremolo del motorino"""
    t = tt(2.4)
    f = hz(m)
    x = np.sin(2 * np.pi * f * t + 0.9 * np.exp(-t * 6) * np.sin(2 * np.pi * f * 4 * t))
    trem = 1 - 0.35 * (0.5 + 0.5 * np.sin(2 * np.pi * 5.2 * t))
    return x * np.exp(-t * 1.6) * trem * 0.2 * v

def tom(m, v=1.0):
    t = tt(0.45)
    f = hz(m) * (1 + 0.5 * np.exp(-t * 20))
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 7) * 0.55 * v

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
    idx = 1.1 * v * np.exp(-t * 3) + 0.15
    car = np.sin(2 * np.pi * f * t + idx * np.sin(2 * np.pi * f * t))
    tine = np.sin(2 * np.pi * f * 14 * t) * np.exp(-t * 35) * 0.07 * v
    e = np.exp(-t * 1.1) * env_ar(len(t), 0.003, 0.35, int(dur * SR))
    x = (car + tine) * e * 0.33 * v
    trem = 0.5 + 0.4 * np.sin(2 * np.pi * 3.4 * t)
    return np.stack([x * trem, x * (1 - trem)], axis=1) * 1.25

def lead_note(m, dur, v=1.0, prev=None):
    """fiato sintetico soffuso (sax/flicorno): formanti, soffio, vibrato che arriva tardi"""
    t = tt(dur + 0.45)
    f0 = hz(m)
    glide = 1.0 if prev is None else (hz(prev) / f0) ** np.exp(-t * 30)
    vib = 1 + 0.011 * np.sin(2 * np.pi * 4.8 * t) * np.clip((t - 0.3) * 2.5, 0, 1)
    f = f0 * glide * vib
    ph = np.cumsum(f) / SR
    raw = 2 * (ph % 1) - 1
    body = bp(raw, 350, 1500, 2) * 1.0 + bp(raw, 2100, 3200, 2) * 0.35 + np.sin(2 * np.pi * ph) * 0.45
    breath = bp(rng.standard_normal(len(t)), 900, 4000, 2) * 0.12
    e = env_ar(len(t), 0.06, 0.3, int(dur * SR))
    swell = 0.8 + 0.2 * np.clip(t / 0.4, 0, 1)
    return (body + breath) * e * swell * 0.42 * v

def bell(m, v=1.0):
    t = tt(2.2)
    f = hz(m)
    x = np.sin(2 * np.pi * f * t + 2.2 * np.exp(-t * 4) * np.sin(2 * np.pi * f * 3.5 * t))
    return x * np.exp(-t * 2.6) * 0.16 * v

# ------------------------------------------------------------------ partitura --
drums, bassb, padb, keys, arp, lead, bells, fx = (bus() for _ in range(8))
kick_times = []


for bar, (sec, k, chords) in enumerate(TIMELINE):
    full = sec in ('verse', 'verse2', 'chorus', 'chorus2', 'chorus3')
    chorusy = sec.startswith('chorus')
    fill = (k % 8 == 7) and full
    # ---- batteria: cassa morbida, spazzole, ride con swing in terzina
    def jt(beat, up=False):
        return bar * BAR + (beat + (2 / 3 if up else 0)) * BEAT + rng.normal(0, 0.004)
    drums_on = not (sec == 'intro' and k < 2) and not (sec == 'break' and k < 4) and not (sec == 'outro' and k >= 2)
    if drums_on:
        half = sec in ('break', 'intro', 'outro')
        kp = [0, 2.5] if half or not chorusy else [0, 1.75, 2.5]
        for b in kp:
            t0 = t_of(bar, b)
            add(drums, kick(0.75 if b == 0 else 0.6), t0)
            kick_times.append(t0)
        if sec != 'intro':
            for b in ([2] if half else [1, 3]):
                add(drums, brush(0.95 + rng.normal(0, 0.05)), jt(b), 0.1)
            if not half and rng.random() < 0.5:
                add(drums, brush(0.3), jt(rng.choice([0, 2]), True), 0.1)
        # ride: 1, 2, 2+, 3, 4, 4+ (il classico "ding, ding-da-ding")
        for b, up in ((0, False), (1, False), (1, True), (2, False), (3, False), (3, True)):
            if half and up:
                continue
            vel = (1.0 if not up else 0.6) * (0.85 + 0.3 * rng.random()) * (1.0 if b in (1, 3) and not up else 0.85)
            add(drums, ride(vel), jt(b, up), 0.4)
        # charleston col piede su 2 e 4
        for b in (1, 3):
            add(drums, hat(0.45), jt(b), -0.2)
        if fill:
            for b, up, m in ((3, False, 50), (3, True, 45)):
                add(drums, tom(m, 0.6), jt(b, up), -0.2)
    # ---- contrabbasso: "in due" nelle strofe, walking nei ritornelli e nella seconda strofa
    if sec != 'intro' and not (sec == 'break' and k < 4) and not (sec == 'outro' and k >= 3):
        walking = sec in ('verse2', 'chorus', 'chorus2', 'chorus3') or (sec == 'verse' and k >= 8)
        nxt = TIMELINE[(bar + 1) % BARS][2][0][1]
        for i, (beat, name) in enumerate(chords):
            root = C[name][0]
            end = chords[i + 1][0] if i + 1 < len(chords) else 4
            nroot = C[chords[i + 1][1]][0] if i + 1 < len(chords) else C[nxt][0]
            if walking:
                third = 3 if name in ('Fm11', 'Cm11', 'Bbm11', 'Gm7b5') else 4
                line = [root, root + 7, root + 12 - (5 - third), nroot + (1 if rng.random() < 0.5 else -1)]
                line = line[: int(end - beat)] if end - beat < 4 else line
                if end - beat == 2:
                    line = [root, nroot + (1 if rng.random() < 0.5 else -1)]
                for j, m in enumerate(line):
                    add(bassb, upright(m, BEAT * 0.9, 0.95 if j == 0 else 0.8), t_of(bar, beat + j))
            else:
                add(bassb, upright(root, BEAT * 1.8, 0.95), t_of(bar, beat))
                if end - beat >= 4:
                    add(bassb, upright(root + 7, BEAT * 1.4, 0.8), t_of(bar, beat + 2))
                    add(bassb, upright(root + 7, BEAT * 0.3, 0.45), t_of(bar, beat + 3.5))
    # ---- pad
    cut = {'intro': 800, 'break': 650, 'outro': 800}.get(sec, 1700 if chorusy else 1200)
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
    # ---- vibrafono: crome sognanti sugli accordi (ritornelli, seconda strofa, break)
    if sec in ('verse2', 'chorus', 'chorus2', 'chorus3') or (sec == 'break' and k >= 4) or (sec == 'verse' and k >= 12):
        order = [0, 2, 3, 1, 4, 3, 2, 3] if k % 2 == 0 else [1, 3, 4, 2, 5, 4, 3, 2]
        for e8 in range(8):
            if rng.random() < 0.18:
                continue                          # respiro: qualche nota saltata
            b = e8 / 2
            name = chord_at(bar, b)
            v4 = C[name][1]
            pool = v4 + [v4[0] + 12, v4[1] + 12]
            m = pool[order[e8] % len(pool)] + 12
            add(arp, vibes(m, 0.9 if e8 % 2 == 0 else 0.6), t_of(bar, b), -0.5 if e8 % 2 else 0.5)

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
arp_d = simple_delay(arp_f, beat * 0.75, 0.38, 6, 2600)
lead_d = simple_delay(lead_f, beat * 0.75, 0.33, 5, 2800)
keys_d = simple_delay(keys_f, beat * 0.5, 0.2, 3, 2200)

ir_hall = reverb_ir(3.4, 4.2, 4800, 0.04)
ir_room = reverb_ir(0.9, 1.2, 7000, 0.008)
rev_send = (pad_f * 0.35 + keys_f * 0.35 + arp_f * 0.45 + arp_d * 0.3 + lead_f * 0.55 + lead_d * 0.4
            + bells_f * 0.8 + drums_f * 0.06 + fx * 0.6)
hall = convolve(rev_send, ir_hall) * 0.36
room = convolve(drums_f, ir_room) * 0.14

mixdown = (drums_f * 1.05 + bass_f * 0.62 + pad_f * 0.95 + keys_f * 0.6 + keys_d * 0.25
           + arp_f * 0.9 + arp_d * 0.5 + lead_f * 1.35 + lead_d * 0.45 + bells_f * 2.2
           + fx * 0.5 + hall + room)

if '--debug' in sys.argv:
    for nm, b in (('drums', drums_f * 1.05), ('bass', bass_f * 0.62), ('pad', pad_f * 0.95), ('keys', keys_f * 0.6), ('arp', arp_f * 0.9 + arp_d * 0.5),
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
wow = 0.0032 * np.sin(2 * np.pi * per(0.45) * t) + 0.0004 * np.sin(2 * np.pi * per(6.1) * t + 1.0)
# lettura circolare (anche il wow e' periodico)
src = (np.arange(song_n) - (0.004 + wow) * SR) % song_n
x = np.stack([np.interp(src, np.arange(song_n), x[:, c], period=song_n) for c in range(2)], axis=1)

# nastro: saturazione morbida e alti un po' smussati
x = x + 0.45 * hp(x, 3200, 1)          # presenza: leggero shelf sugli alti
x = np.tanh(x * 1.15) / 1.15
x = lp(x, 9500, 2)
x = hp(x, 28, 2)

# vinile: fruscio e crepitii
hiss = lp(rng.standard_normal((song_n, 2)), 6000, 1) * 0.0045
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
