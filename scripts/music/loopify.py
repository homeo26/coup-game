# Make a produced cue loop seamlessly: the last bar is crossfaded (equal power) into the first,
# and the loop starts one bar in, so the wrap from end to start is continuous.
#   python loopify.py in.wav out.wav bpm
import sys
import numpy as np, soundfile as sf

src, dst, bpm = sys.argv[1], sys.argv[2], float(sys.argv[3])
y, sr = sf.read(src, dtype='float32', always_2d=True)
x = int(round(sr * 4 * 60 / bpm))          # one bar
head, body = y[:x], y[x:].copy()
t = np.linspace(0, np.pi / 2, x)[:, None]
body[-x:] = body[-x:] * np.cos(t) + head * np.sin(t)
peak = np.max(np.abs(body))
if peak > 0.98:
    body *= 0.98 / peak
sf.write(dst, body, sr, subtype='PCM_16')
print(dst, f'{len(body) / sr:.2f}s loop, bar {x / sr:.2f}s')
