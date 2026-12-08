"""Original royalty-free beds. Usage: music.py <outdir>"""
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

SR = 44100
rng = np.random.default_rng(7)


def midi(n):
    return 440.0 * 2 ** ((n - 69) / 12)


def env(n, a, d, s, r, sustain_len):
    a, d, r = int(a * SR), int(d * SR), int(r * SR)
    hold = max(sustain_len - a - d, 0)
    e = np.concatenate([np.linspace(0, 1, a, False), np.linspace(1, s, d, False), np.full(hold, s), np.linspace(s, 0, r)])
    return e[:n] if len(e) >= n else np.pad(e, (0, n - len(e)))


def lp(x, cut):
    a = np.exp(-2 * np.pi * cut / SR)
    y = np.empty_like(x)
    acc = 0.0
    for i, v in enumerate(x):
        acc = (1 - a) * v + a * acc
        y[i] = acc
    return y


def saw(f, n, detune=(0.0,)):
    t = np.arange(n) / SR
    return sum(2 * ((t * f * (1 + d)) % 1) - 1 for d in detune) / len(detune)


def kick(n=int(0.35 * SR)):
    t = np.arange(n) / SR
    f = 45 + 110 * np.exp(-t * 30)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9)


def snare(n=int(0.22 * SR)):
    t = np.arange(n) / SR
    return (rng.standard_normal(n) * 0.6 * np.exp(-t * 18) + np.sin(2 * np.pi * 190 * t) * 0.4 * np.exp(-t * 25))


def hat(n=int(0.05 * SR)):
    x = rng.standard_normal(n)
    x = x - lp(x, 6000)
    return x * np.exp(-np.arange(n) / SR * 70)


def track(bpm, bars, prog, style):
    beat = 60 / bpm
    total = int(bars * 4 * beat * SR)
    drums, bass, pad, pluck, duck = (np.zeros(total) for _ in range(5))
    duck += 1
    K, S, H = kick(), snare(), hat()

    def put(buf, x, t, g=1.0):
        i = int(t * SR)
        j = min(i + len(x), total)
        if i < total:
            buf[i:j] += x[: j - i] * g

    for b in range(bars):
        root, chord = prog[b % len(prog)]
        t0 = b * 4 * beat
        cl = int(4 * beat * SR)
        tone = sum(saw(midi(n), cl, (-0.004, 0.0, 0.005)) for n in chord) / len(chord)
        put(pad, tone * env(cl, 0.25, 0.4, 0.7, 0.3, cl - int(0.3 * SR)), t0, 0.5)
        for s in range(8):
            ts = t0 + s * beat / 2
            if style == "drive":
                put(drums, K, ts, 1.0) if s % 2 == 0 else None
                put(drums, S, ts, 0.55) if s in (2, 6) else None
                put(drums, H, ts + beat / 4, 0.35)
                put(drums, H, ts, 0.25)
            else:
                put(drums, K, ts, 0.9) if s in (0, 5) else None
                put(drums, S, ts, 0.45) if s in (2, 6) else None
                put(drums, H, ts, 0.22 if s % 2 else 0.3)
            if style == "drive" or s % 2 == 0:
                bl = int(beat / 2 * SR * 0.9)
                f = midi(root - 24)
                bt = np.arange(bl) / SR
                put(bass, (np.sin(2 * np.pi * f * bt) + 0.3 * np.sin(4 * np.pi * f * bt)) * env(bl, 0.005, 0.1, 0.6, 0.05, bl), ts, 0.55)
            if s % 2 == 0 or style == "drive":
                n = chord[(s * (2 if style == "drive" else 1)) % len(chord)] + 12
                pl = int(0.3 * SR)
                pt = np.arange(pl) / SR
                tri = 2 * np.abs(2 * ((pt * midi(n)) % 1) - 1) - 1
                put(pluck, tri * np.exp(-pt * 12), ts, 0.22 if style == "drive" else 0.16)
            if (style == "drive" and s % 2 == 0) or (style != "drive" and s in (0, 5)):
                i = int(ts * SR)
                dl = int(0.25 * SR)
                curve = 1 - 0.55 * np.exp(-np.arange(dl) / SR * 12)
                j = min(i + dl, total)
                duck[i:j] = np.minimum(duck[i:j], curve[: j - i])
    pad = lp(pad, 1800 if style == "drive" else 1100)
    if style == "chill":
        drums = lp(drums, 5000)
    mix = drums * 0.8 + bass + pad * duck * 0.9 + pluck * duck
    mix = np.tanh(mix * 1.4) / np.tanh(1.4)
    fade = int(0.02 * SR)
    mix[:fade] *= np.linspace(0, 1, fade)
    return np.stack([mix * 0.98, np.roll(mix, 220) * 0.98], 1) * 0.7


# A minor / C major palette, original progressions
PROGS = {
    "drive": (112, [(57, [57, 60, 64, 67]), (53, [53, 57, 60, 64]), (60, [60, 64, 67, 71]), (55, [55, 59, 62, 67])]),
    "chill": (84, [(62, [62, 65, 69, 72]), (55, [55, 59, 62, 65]), (60, [60, 64, 67, 71]), (57, [57, 60, 64, 67])]),
    "tense": (100, [(57, [57, 60, 64]), (57, [57, 60, 65]), (53, [53, 57, 60]), (52, [52, 56, 59, 64])]),
}

if __name__ == "__main__":
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    for name, (bpm, prog) in PROGS.items():
        style = "drive" if name in ("drive", "tense") else "chill"
        bars = int(np.ceil(40 / (4 * 60 / bpm)))
        sf.write(out / f"{name}.wav", track(bpm, bars, prog, style), SR)
        print(name, bpm, bars)
