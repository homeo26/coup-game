"""
Coup sound effects, synthesised from scratch (no samples) so they share one palette with the
soundtrack: qanun-like plucked strings tuned to D Hijaz (D Eb F# G A Bb C), darbuka hits, coins,
cards and a little shared room.

    python synth.py out_dir        # writes <name>.wav (48 kHz mono) for every cue below

Levels are set per family so a tap never drowns a coup: interface cues peak around -15 dBFS,
table events around -8, the big moments around -3.
"""
import os
import sys

import numpy as np
from scipy import signal

SR = 48000
RNG = np.random.default_rng(7)
OUT = sys.argv[1] if len(sys.argv) > 1 else 'sfx'

# D Hijaz, by name (octave 4 = middle)
NOTE = {'D': 2, 'Eb': 3, 'F#': 6, 'G': 7, 'A': 9, 'Bb': 10, 'C': 0}


def hz(name):
    n, octave = name[:-1], int(name[-1])
    return 440.0 * 2 ** ((12 * (octave + 1) + NOTE[n] - 69) / 12)


def silence(sec):
    return np.zeros(int(SR * sec))


def place(buf, x, at):
    i = int(SR * at)
    if i + len(x) > len(buf):
        buf = np.concatenate([buf, np.zeros(i + len(x) - len(buf))])
    buf[i:i + len(x)] += x
    return buf


def bandpass(x, lo, hi, order=2):
    sos = signal.butter(order, [lo, hi], btype='band', fs=SR, output='sos')
    return signal.sosfilt(sos, x)


def lowpass(x, f, order=2):
    return signal.sosfilt(signal.butter(order, f, btype='low', fs=SR, output='sos'), x)


def highpass(x, f, order=2):
    return signal.sosfilt(signal.butter(order, f, btype='high', fs=SR, output='sos'), x)


def envelope(n, attack, decay):
    t = np.arange(n) / SR
    a = np.clip(t / max(attack, 1e-4), 0, 1)
    return a * np.exp(-np.maximum(t - attack, 0) / decay)


def _body():
    t = np.arange(int(SR * 0.08)) / SR
    modes = [(185, 0.9, 0.03), (310, 0.7, 0.025), (520, 0.5, 0.02), (880, 0.35, 0.015), (1450, 0.2, 0.01)]
    ir = sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t / d) for f, a, d in modes)
    ir[0] = 1.0
    return ir / np.sqrt(np.sum(ir ** 2))


BODY = _body()


def pluck(freq, dur=0.6, bright=0.5, level=1.0):
    """Karplus-Strong string, doubled a few cents apart like a qanun course."""
    out = np.zeros(int(SR * dur))
    for detune in (-3.0, 3.0):
        f = freq * 2 ** (detune / 1200)
        period = int(round(SR / f))
        buf = RNG.uniform(-1, 1, period)
        buf = lowpass(buf, 1500 + 9000 * bright)  # softer pick = darker burst
        y = np.zeros(len(out))
        damp = 0.996 - 0.004 * (1 - bright)
        for i in range(len(y)):
            j = i % period
            y[i] = buf[j]
            buf[j] = damp * 0.5 * (buf[j] + buf[(j + 1) % period])
        out += y
    out *= envelope(len(out), 0.002, dur * 0.45)
    # the plectrum's click, then a small wooden body (the qanun's soundboard) under the string
    click = bandpass(RNG.normal(0, 1, int(SR * 0.003)), 2500, 7000) * 0.5 * bright
    out[:len(click)] += click
    out = signal.fftconvolve(out, BODY)[: len(out)] * 0.6 + out * 0.4
    out = highpass(out, 80)
    return level * out / (np.max(np.abs(out)) + 1e-9)


def partials(freqs, amps, decays, dur):
    """Inharmonic struck metal: coins, the blade's ring, a gong."""
    t = np.arange(int(SR * dur)) / SR
    y = sum(a * np.sin(2 * np.pi * f * t + RNG.uniform(0, 6.28)) * np.exp(-t / d)
            for f, a, d in zip(freqs, amps, decays))
    return y * envelope(len(t), 0.0008, dur)


def coin(pitch=1.0, level=1.0):
    base = 2350 * pitch
    y = partials([base, base * 1.63, base * 2.37, base * 3.11, base * 4.05],
                 [1.0, 0.7, 0.5, 0.35, 0.2], [0.09, 0.07, 0.05, 0.035, 0.025], 0.25)
    click = bandpass(RNG.normal(0, 1, int(SR * 0.004)), 3000, 12000) * 0.6
    y[:len(click)] += click
    return level * y / np.max(np.abs(y))


def doum(level=1.0, f0=120, f1=58, dur=0.45):
    """Darbuka bass stroke: a falling sine with a soft skin slap."""
    t = np.arange(int(SR * dur)) / SR
    freq = f1 + (f0 - f1) * np.exp(-t / 0.045)
    y = np.sin(2 * np.pi * np.cumsum(freq) / SR) * np.exp(-t / 0.16)
    slap = lowpass(RNG.normal(0, 1, len(t)), 1800) * np.exp(-t / 0.012) * 0.35
    y = y + slap
    return level * y / np.max(np.abs(y))


def tek(level=1.0, dur=0.09, tone=900):
    """Darbuka rim stroke: bright, dry, short."""
    t = np.arange(int(SR * dur)) / SR
    n = bandpass(RNG.normal(0, 1, len(t)), 2200, 9000) * np.exp(-t / 0.011)
    ping = np.sin(2 * np.pi * tone * t) * np.exp(-t / 0.018) * 0.5
    y = n + ping
    return level * y / np.max(np.abs(y))


def swish(dur, f_from, f_to, level=1.0, q=3.0):
    """Air moving: noise through a band that sweeps from f_from to f_to."""
    n = int(SR * dur)
    x = RNG.normal(0, 1, n)
    y = np.zeros(n)
    hop = 256
    for i in range(0, n, hop):
        k = i / max(n - 1, 1)
        fc = f_from * (f_to / f_from) ** k
        lo, hi = fc / (1 + 1 / q), min(fc * (1 + 1 / q), SR / 2 - 100)
        seg = bandpass(x[max(0, i - 2048):i + hop], lo, hi)[-min(hop, n - i):]
        y[i:i + len(seg)] = seg
    shape = np.sin(np.pi * np.linspace(0, 1, n)) ** 1.5
    y *= shape
    return level * y / (np.max(np.abs(y)) + 1e-9)


def room(x, wet=0.18, length=0.5):
    """A small shared room so every cue sits in the same space."""
    n = int(SR * length)
    t = np.arange(n) / SR
    ir = RNG.normal(0, 1, n) * np.exp(-t / (length / 5))
    ir = lowpass(ir, 6000)
    ir[0] = 0
    ir /= np.sqrt(np.sum(ir ** 2))
    tail = signal.fftconvolve(x, ir)
    dry = np.concatenate([x, np.zeros(len(tail) - len(x))])
    return dry + wet * tail


def finish(x, peak_db, fade=0.01):
    x = x - np.mean(x)
    # trim trailing near-silence
    thr = np.max(np.abs(x)) * 10 ** (-60 / 20)
    idx = np.nonzero(np.abs(x) > thr)[0]
    x = x[: idx[-1] + 1] if len(idx) else x
    f = min(int(SR * fade), len(x) // 4)
    if f:
        x[-f:] *= np.linspace(1, 0, f)
    return x / (np.max(np.abs(x)) + 1e-9) * 10 ** (peak_db / 20)


UI, EVENT, BIG = -15.0, -8.0, -3.0
CUES = {}


def cue(name, peak):
    def wrap(fn):
        CUES[name] = (fn, peak)
        return fn
    return wrap


@cue('tap', UI)        # confirm press
def _():
    return tek(1.0, 0.05, 1400) * 0.7 + place(silence(0.05), pluck(hz('D6'), 0.05, 0.3) * 0.25, 0)


@cue('select', UI)     # an action row picked
def _():
    return room(pluck(hz('A4'), 0.45, 0.55), 0.12)


@cue('cancel', UI)     # selection dropped
def _():
    y = silence(0.35)
    y = place(y, pluck(hz('F#4'), 0.25, 0.35) * 0.8, 0)
    y = place(y, pluck(hz('D4'), 0.3, 0.3) * 0.7, 0.07)
    return room(y, 0.1)


@cue('sheet', UI)      # a response sheet rises
def _():
    y = swish(0.28, 500, 3200, 0.55)
    return room(place(y, pluck(hz('D5'), 0.4, 0.4) * 0.5, 0.16), 0.12)


@cue('turn', EVENT)    # it's your move: the claim's fifth, D up to A
def _():
    y = silence(0.8)
    y = place(y, pluck(hz('D4'), 0.6, 0.55), 0)
    y = place(y, pluck(hz('A4'), 0.7, 0.6), 0.11)
    bell = partials([hz('D6'), hz('D6') * 2.76, hz('D6') * 5.4], [0.25, 0.1, 0.05], [0.35, 0.2, 0.1], 0.6)
    return room(place(y, bell, 0.11), 0.2)


@cue('coins', EVENT)   # income, tax, a steal gained
def _():
    y = silence(0.5)
    for i, (at, p, lv) in enumerate([(0, 1.08, 1.0), (0.055, 0.94, 0.8), (0.12, 1.15, 0.7), (0.17, 1.0, 0.45)]):
        y = place(y, coin(p, lv), at)
    return room(y, 0.15)


@cue('coinLoss', EVENT)  # coins taken from me: they slide away and fall
def _():
    y = silence(0.6)
    y = place(y, swish(0.25, 2500, 900, 0.3), 0)
    for at, p, lv in [(0.04, 1.2, 0.9), (0.11, 1.0, 0.7), (0.19, 0.86, 0.5), (0.28, 0.75, 0.3)]:
        y = place(y, coin(p, lv), at)
    return room(y, 0.12)


@cue('pay', EVENT)     # a fee paid: coins dropped on the felt
def _():
    y = silence(0.6)
    y = place(y, doum(0.35, 160, 90, 0.2), 0.0)
    for at, p, lv in [(0.0, 1.0, 0.9), (0.03, 1.12, 0.8), (0.07, 0.9, 0.7), (0.1, 1.05, 0.6), (0.16, 0.95, 0.4)]:
        y = place(y, coin(p, lv), at)
    return room(y, 0.15)


@cue('card', EVENT)    # a card dealt or kept: it slides across the felt
def _():
    y = swish(0.11, 6000, 2200, 0.7, q=1.5)
    return room(place(y, tek(0.35, 0.03, 2600), 0.09), 0.08)


@cue('flip', EVENT)    # an exchange: cards flipped over
def _():
    y = silence(0.3)
    y = place(y, swish(0.08, 3500, 7000, 0.5, q=1.5), 0)
    y = place(y, tek(0.5, 0.03, 2200), 0.05)
    y = place(y, tek(0.35, 0.03, 1800), 0.12)
    return room(y, 0.08)


@cue('shuffle', EVENT)  # the Court reshuffled: a riffle, then the bridge
def _():
    y = silence(1.2)
    t, gap = 0.0, 0.034
    while t < 0.75:
        y = place(y, tek(RNG.uniform(0.25, 0.45), 0.02, RNG.uniform(1800, 3200)), t)
        t += gap
        gap = max(0.014, gap * 0.955)
    y = place(y, swish(0.3, 1200, 5000, 0.5, q=1.2), 0.72)
    return room(y, 0.1)


@cue('claim', EVENT)   # an action declared: a doum under the open fifth
def _():
    y = silence(0.9)
    y = place(y, doum(0.9), 0)
    y = place(y, pluck(hz('D3'), 0.8, 0.5) * 0.75, 0.0)
    y = place(y, pluck(hz('A3'), 0.8, 0.55) * 0.6, 0.015)
    return room(y, 0.2)


@cue('challenge', EVENT)  # "I doubt it": two sharp teks and a rubbing second
def _():
    y = silence(0.7)
    y = place(y, tek(1.0, 0.08, 1100), 0)
    y = place(y, tek(0.8, 0.08, 1300), 0.09)
    y = place(y, pluck(hz('D5'), 0.55, 0.7) * 0.6, 0.1)
    y = place(y, pluck(hz('Eb5'), 0.55, 0.7) * 0.6, 0.1)
    return room(y, 0.2)


@cue('block', EVENT)   # a shield raised: a muffled clang over a thump
def _():
    y = silence(0.6)
    y = place(y, doum(0.7, 140, 70, 0.3), 0)
    clang = partials([310, 310 * 2.1, 310 * 3.3, 310 * 4.7], [1, 0.6, 0.35, 0.2], [0.12, 0.08, 0.05, 0.03], 0.5)
    y = place(y, lowpass(clang, 3500) * 0.8, 0.005)
    return room(y, 0.15)


@cue('fail', EVENT)    # a bluff caught: the Hijaz tetrachord falling, quick
def _():
    y = silence(0.75)
    for i, n in enumerate(['G4', 'F#4', 'Eb4', 'D4']):
        y = place(y, pluck(hz(n), 0.4, 0.45) * (0.9 - i * 0.1), i * 0.075)
    return room(y, 0.18)


@cue('kill', BIG)      # an assassination lands: a blade's swish, its ring, the fall
def _():
    y = silence(0.9)
    y = place(y, swish(0.13, 9000, 1800, 0.9, q=2.5), 0)
    ring = partials([5200, 6900, 8400, 11000], [1, 0.6, 0.4, 0.25], [0.12, 0.09, 0.06, 0.04], 0.5)
    y = place(y, ring * 0.35, 0.09)
    y = place(y, doum(0.8, 110, 50, 0.45), 0.12)
    y = place(y, pluck(hz('Eb3'), 0.6, 0.35) * 0.4, 0.13)
    return room(y, 0.22)


@cue('coupHit', BIG)   # a coup lands: a low boom, a gong, debris
def _():
    y = silence(1.4)
    t = np.arange(int(SR * 1.0)) / SR
    boom = np.sin(2 * np.pi * np.cumsum(35 + 60 * np.exp(-t / 0.08)) / SR) * np.exp(-t / 0.35)
    y = place(y, boom, 0)
    y = place(y, lowpass(RNG.normal(0, 1, int(SR * 0.3)), 900) * np.exp(-np.arange(int(SR * 0.3)) / SR / 0.05) * 0.5, 0)
    gong = partials([hz('D2') * r for r in (1, 2.02, 2.76, 3.55, 5.1)], [0.6, 0.5, 0.4, 0.25, 0.15],
                    [0.9, 0.6, 0.45, 0.3, 0.2], 1.2)
    y = place(y, gong * 0.45, 0.01)
    for _ in range(7):  # debris
        y = place(y, tek(RNG.uniform(0.08, 0.18), 0.03, RNG.uniform(1500, 3000)), RNG.uniform(0.12, 0.5))
    return room(y, 0.25, 0.8)


@cue('reveal', EVENT)  # a card turned face up: flip, then a low sting
def _():
    y = silence(0.8)
    y = place(y, swish(0.08, 3000, 6500, 0.45, q=1.5), 0)
    y = place(y, tek(0.45, 0.03, 2000), 0.05)
    y = place(y, doum(0.45, 130, 70, 0.3), 0.06)
    y = place(y, pluck(hz('D4'), 0.7, 0.45) * 0.8, 0.07)
    y = place(y, pluck(hz('Eb4'), 0.6, 0.45) * 0.4, 0.09)
    return room(y, 0.2)


@cue('lose', BIG)      # eliminated: the tetrachord slowly down, into a low drone
def _():
    y = silence(1.6)
    for i, n in enumerate(['A3', 'G3', 'F#3', 'Eb3', 'D3']):
        y = place(y, pluck(hz(n), 0.8, 0.35) * (0.9 - i * 0.08), i * 0.16)
    t = np.arange(int(SR * 1.0)) / SR
    drone = (np.sin(2 * np.pi * hz('D2') * t) + 0.4 * np.sin(2 * np.pi * hz('A2') * t)) * envelope(len(t), 0.25, 0.45)
    y = place(y, drone * 0.35, 0.55)
    return room(y, 0.25, 0.8)


@cue('win', BIG)       # victory: the theme's fifth climbing to the octave, with bells
def _():
    y = silence(1.6)
    for i, n in enumerate(['D4', 'A4', 'D5', 'F#5', 'A5']):
        y = place(y, pluck(hz(n), 0.9, 0.7) * (0.75 + i * 0.05), i * 0.085)
    bell = partials([hz('D6') * r for r in (1, 2.76, 5.4)], [0.35, 0.15, 0.07], [0.6, 0.35, 0.18], 1.0)
    y = place(y, bell, 0.34)
    y = place(y, doum(0.5), 0.34)
    return room(y, 0.25, 0.8)


@cue('join', UI)       # a player joined the lobby
def _():
    y = silence(0.5)
    y = place(y, pluck(hz('A4'), 0.35, 0.55) * 0.8, 0)
    y = place(y, pluck(hz('D5'), 0.45, 0.6), 0.08)
    return room(y, 0.15)


@cue('error', UI)      # the rules rejected the move: two dull knocks
def _():
    y = silence(0.3)
    knock = lowpass(tek(1.0, 0.06, 260), 1800)
    y = place(y, knock, 0)
    y = place(y, knock * 0.8, 0.1)
    return room(y, 0.08)


@cue('chat', UI)       # a chat message arrived: a small bright drop
def _():
    t = np.arange(int(SR * 0.14)) / SR
    f = 1400 + 900 * (1 - np.exp(-t / 0.02))
    blip = np.sin(2 * np.pi * np.cumsum(f) / SR) * envelope(len(t), 0.002, 0.035)
    return room(place(silence(0.2), blip, 0) + place(silence(0.2), pluck(hz('D6'), 0.15, 0.6) * 0.3, 0.02), 0.1)


@cue('emote', UI)      # an emote or taunt: a playful upward flick
def _():
    y = silence(0.35)
    y = place(y, pluck(hz('Bb5'), 0.2, 0.7) * 0.8, 0)
    y = place(y, pluck(hz('D6'), 0.25, 0.7), 0.05)
    return room(y, 0.1)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    import soundfile as sf
    for name, (fn, peak) in CUES.items():
        x = finish(fn(), peak)
        sf.write(os.path.join(OUT, f'{name}.wav'), x.astype(np.float32), SR, subtype='PCM_16')
        print(f'{name:10} {len(x) / SR:5.2f}s  peak {peak:+.0f} dBFS')
