"""The music for Room Call, made entirely in code: no recordings, nothing to license. Needs numpy (and ffmpeg for the .m4a, see the last line).
   python3 make.py lobby|game|win|over out.wav
   lobby = waiting on the line, 64 s, loops    game = under the calling, 80 s in four parts, loops    win = the door opens    over = the lights go out
   The players are the ones in docs/write/film/sound.py (same handler, same band); the tunes are new. Loops have .5 s spare at each end."""
import sys, wave, numpy as np
MODE, OUT = sys.argv[1], sys.argv[2]; SR = 48000; B = {'lobby': .8, 'game': .625, 'win': .6, 'over': .75}[MODE]; PAD = .5
DUR = {'lobby': 80 * .8, 'game': 128 * .625, 'win': 9., 'over': 12.}[MODE]; LOOP = MODE in ('lobby', 'game'); N = int(SR * DUR); R = np.random.default_rng(5); mix = np.zeros((N, 2)); wet = np.zeros((N, 2))
def tt(d): return np.arange(int(SR * d)) / SR
def band(x, lo, hi):
    f = np.fft.rfftfreq(len(x), 1 / SR); return np.fft.irfft(np.fft.rfft(x) / np.sqrt((1 + (lo / np.maximum(f, 1)) ** 6) * (1 + (f / hi) ** 6)), len(x))
def noise(d, lo, hi): x = band(R.standard_normal(int(SR * d)), lo, hi); return x / (np.abs(x).max() + 1e-9)
def add(x, t, v, pan=0., rev=.3):
    i = int(t * SR)
    if LOOP and i % N + len(x) > N: i %= N; c = N - i; add(x[:c], i / SR + 1e-7, v, pan, rev); add(x[c:], 0, v, pan, rev); return   # round the corner
    if i >= N: return
    x = x[:N - i]; st = np.stack([x * np.cos((pan + 1) * np.pi / 4), x * np.sin((pan + 1) * np.pi / 4)], 1) * v; mix[i:i + len(x)] += st; wet[i:i + len(x)] += st * rev
def fade(x, a, b): n = len(x); a, b = int(a * SR), int(b * SR); e = np.ones(n); e[:a] *= np.sin(np.linspace(0, np.pi / 2, a)) ** 2; e[n - b:] *= np.cos(np.linspace(0, np.pi / 2, b)) ** 2; return x * e
def hz(m): return 440 * 2 ** ((m - 69) / 12)
# ---- the band
def box(m, d=2.6): t = tt(d); f = hz(m) * (1 + .0035 * np.sin(2 * np.pi * .7 * t + m)); p = 2 * np.pi * np.cumsum(f) / SR; return np.sin(p) * np.exp(-t * 2.1) + .42 * np.sin(2.005 * p) * np.exp(-t * 3.4) + .2 * np.sin(5.42 * p) * np.exp(-t * 11) + .1 * noise(d, 2500, 7000) * np.exp(-t * 160)
def strings(ms, d, a=.8, r=.8, bright=1100):
    t = tt(d); o = np.zeros(len(t))
    for m in ms:
        for k in range(5): f = hz(m) * 2 ** ((k - 2) * .07 / 12) * (1 + .003 * np.sin(2 * np.pi * (4.6 + .3 * k) * t + k * 2)); o += 2 * ((np.cumsum(f) / SR + k * .37) % 1) - 1
    return fade(band(o, 60, bright), a, r) / (2.2 * len(ms))
def bass(m, d=.55): t = tt(d); f = hz(m); return (np.sin(2 * np.pi * f * t) + .5 * np.sin(4 * np.pi * f * t) + .22 * np.sin(6 * np.pi * f * t)) * np.exp(-t * 4.2) * np.minimum(1, t * 220)
def kick(): t = tt(.5); return np.sin(2 * np.pi * np.cumsum(44 + 95 * np.exp(-t * 34)) / SR) * np.exp(-t * 8)
def boom(): t = tt(2.4); return np.sin(2 * np.pi * np.cumsum(33 + 50 * np.exp(-t * 8)) / SR) * np.exp(-t * 1.9) + .35 * noise(2.4, 60, 500) * np.exp(-t * 7)
def clunk(): t = tt(.7); return .9 * np.sin(2 * np.pi * 88 * t) * np.exp(-t * 14) + .7 * noise(.7, 250, 2600) * np.exp(-t * 34) + .25 * noise(.7, 900, 1500) * np.exp(-t * 9)
def step(): t = tt(.2); return np.sin(2 * np.pi * 72 * t) * np.exp(-t * 34) + .7 * noise(.2, 120, 900) * np.exp(-t * 42)
def pluck(m, d=1.1): t = tt(d); f = hz(m); return sum(np.sin(2 * np.pi * f * k * t * (1 + .0004 * k * k)) * np.exp(-t * (4 + 2.2 * k)) / k for k in range(1, 8)) * np.minimum(1, t * 500)
def piano(m, d=3.): t = tt(d); f = hz(m); return sum((np.sin(2 * np.pi * f * k * t) + np.sin(2 * np.pi * f * 1.0025 * k * t)) * np.exp(-t * (1.1 + .75 * k)) / k ** 1.4 for k in range(1, 7)) * np.minimum(1, t * 300) * .5
def cello(m, d, to=None):
    t = tt(d); u = np.clip((t / d - .6) / .3, 0, 1); f = hz(m + ((to or m) - m) * u * u * (3 - 2 * u)) * (1 + .006 * np.sin(2 * np.pi * 5.1 * t) * np.minimum(1, t)); return fade(band(2 * ((np.cumsum(f) / SR) % 1) - 1, 70, 1300), min(.35, d / 3), min(.5, d / 3)) * .8
def choir(ms, d, a=1.2, r=1.2):
    t = tt(d); o = np.zeros(len(t))
    for j, m in enumerate(ms):
        for k in range(4): p = 2 * np.pi * np.cumsum(hz(m) * (1 + .005 * np.sin(2 * np.pi * (4.3 + .4 * k) * t + j + 2 * k) + (k - 1.5) * .003)) / SR; o += np.sin(p) + .5 * np.sin(2 * p) + .16 * np.sin(3 * p)
    return fade(o, a, r) / (4 * len(ms))
def clock(hi): t = tt(.12); return (np.sin(2 * np.pi * (1900 if hi else 1430) * t) * .5 + noise(.12, 1500, 6000)) * np.exp(-t * 70)
def vibes(m, d=3.4): t = tt(d); f = hz(m); return (np.sin(2 * np.pi * f * t) + .3 * np.sin(2 * np.pi * 4 * f * t) * np.exp(-t * 5)) * np.exp(-t * 1.2) * (1 + .35 * np.sin(2 * np.pi * 4.2 * t)) * np.minimum(1, t * 400) * .7   # the hotel bar, after closing
def line(f, t0, notes, v, rev=.7, pan=.3):
    for i, x in enumerate(notes): add(f(x[1]), t0 + x[0] * B, v * (x[2] if len(x) > 2 else 1), (-1) ** i * pan, rev)
if MODE == 'lobby':   # a waltz-time lounge tune through a wall. Nobody is dancing to it. 20 bars of 4, A minor with a wrong note in it
    T = lambda n: n * 4 * B
    ch = [(45, 57, 60, 64), (41, 57, 60, 65), (38, 53, 57, 64), (40, 56, 59, 62), (45, 55, 60, 64), (43, 53, 59, 62), (41, 52, 57, 60), (40, 50, 56, 59),
          (38, 53, 57, 60), (43, 53, 59, 64), (36, 52, 55, 59), (41, 52, 57, 60), (35, 53, 57, 62), (40, 50, 56, 60), (45, 55, 60, 63), (45, 52, 57, 60),
          (46, 53, 57, 62), (40, 53, 56, 62), (45, 52, 60, 64), (40, 52, 56, 59)]
    for n, c in enumerate(ch):
        add(strings([c[0], c[1], c[2]], 4 * B + 1.8, 1.6, 1.7, 420 + 30 * (n % 4)), T(n), .13, 0, .5)
        if n % 5 != 3:
            for k, b in enumerate((0, 1.5, 2.75)): add(bass(c[0] - 12 * (c[0] > 43), .9), T(n) + b * B, .16 * (1, .6, .75)[k], 0, .1)
    line(vibes, T(0), ((1, 76), (2, 72), (3.5, 71), (5, 72), (6, 69), (9, 65), (10.5, 69), (11, 72), (13, 71), (14, 68), (17, 67), (18.5, 71), (19, 72), (21, 74), (22, 71), (23.5, 67), (25, 69), (26.5, 72), (29, 68), (30, 64)), .13, 1.)
    line(box, T(8), ((0, 81), (1.5, 77), (4, 83), (5, 79), (6.5, 76), (8, 79), (11, 74), (13, 76), (14, 72), (16, 77), (18, 74), (19.5, 71), (22, 80), (24, 75, .8), (25.5, 72), (28, 69)), .07, 1.2)
    line(piano, T(12), ((2, 65), (5.5, 64), (9, 63), (13, 60)), .11, 1.1)
    line(vibes, T(16), ((0, 77), (1.5, 74), (3, 70), (4.5, 68), (6, 71), (8, 72), (9.5, 76), (12, 71), (13.5, 68)), .12, 1.)
    for n, m, to in ((3, 52, 51), (9, 55, 53), (15, 57, 58), (18, 60, 59)): add(cello(m, 4.2, to), T(n) + B, .09, -.4, .9)
    for t in (6.2, 6.8, 7.4, 8.05, 8.7): add(step(), t, .045, .85 - (t - 6) * .5, 1.4)     # somebody walking past the door
    for t in (38.1, 38.75, 39.35, 40): add(step(), t, .035, -.9 + (t - 38) * .4, 1.6)
    add(clunk(), 41, .05, .3, 2.); add(fade(noise(DUR - .1, 300, 2400), 2, 2), 0, .012, 0, .1)     # the line itself
elif MODE == 'game':   # 32 bars in four parts: a pulse and plucked strings, the cello joins, everything drops away, then it all comes back a step higher
    T = lambda n: n * 4 * B
    ch = [(33, 45, 52), (33, 45, 53), (31, 46, 50), (28, 44, 50), (33, 48, 52), (29, 45, 53), (34, 46, 53), (28, 44, 47),
          (38, 50, 53), (38, 50, 58), (36, 48, 55), (35, 47, 56), (41, 53, 56), (40, 50, 56), (33, 45, 51), (33, 45, 52),
          (29, 53, 57), (28, 52, 56), (34, 53, 58), (33, 52, 57), (26, 50, 57), (28, 50, 59), (32, 53, 59), (33, 52, 60),
          (35, 47, 54), (35, 47, 55), (33, 48, 52), (30, 46, 52), (31, 47, 50), (36, 48, 55), (29, 48, 53), (28, 44, 50)]
    for n, c in enumerate(ch):
        if 16 <= n < 24: add(choir([x + 12 for x in c[1:]] + [c[0] + 24], 4 * B + 1.6, 1.3, 1.5), T(n), .13, (-1) ** n * .2, .9)
        else: add(strings(list(c), 4 * B + 1., .8, 1., 460 + 40 * (n % 4) + (140 if n >= 24 else 0)), T(n), .12, 0, .4)
        if n < 16 or n >= 24:
            for k, b in enumerate(((0, 1.5, 2.5), (0, .75, 2, 3.5), (0, 1.5, 3), (0, 1, 2.75, 3.25))[n % 4]): add(bass(c[0], .6), T(n) + b * B, .2 if k == 0 else .13, 0, .1)
            for b in (0, 2.5) if n % 2 else (0, 1.5): add(kick(), T(n) + b * B, .2, 0, .1)
        if n % 4 != 2:
            for b in range(8): add(clock(b % 2), T(n) + b * B / 2, .028 if n < 16 else .02, .6 - 1.2 * (b % 2), .4)
    line(pluck, T(0), ((0, 57), (.75, 60), (1.5, 64), (3, 63), (4, 57), (5.5, 65), (6, 64), (8, 58), (8.75, 62), (10, 67), (11, 65), (12, 56), (13.5, 62), (14.5, 59), (16, 60), (17, 64), (18.5, 69), (20, 65), (21.5, 60), (22, 57), (24, 58), (25.5, 65), (26.25, 62), (28, 56), (29, 59), (30.5, 52)), .15, .5, .5)
    line(pluck, T(8), ((0, 53), (1.5, 57), (2, 62), (5, 58), (6.5, 62), (8, 55), (9.5, 60), (12, 56), (13, 59), (14.5, 65), (16, 60), (17.5, 65), (20, 56), (22, 62), (24, 57), (26, 63), (28.5, 64)), .11, .5, .5)
    for b, m, d, to in ((0, 65, 4.4, 62), (8, 67, 4.2, 65), (13, 71, 3, 68), (16, 72, 4.6, 71), (24, 69, 3.4, 67), (29, 64, 3, 63)): add(cello(m, d, to), T(8) + b * B, .11, -.35, .8)
    line(box, T(16), ((1, 84), (2.5, 81), (5, 83), (7, 80), (9, 82, .8), (10.5, 77), (13, 76), (17, 86), (18, 81), (21, 83), (22.5, 80), (25, 77), (26.5, 80), (28, 81), (30, 76)), .07, 1.2)
    line(piano, T(24), ((0, 71), (1, 74), (2.5, 78), (4, 79), (6, 74), (8, 76), (9.5, 72), (11, 69), (12, 73, .8), (14, 70), (16, 71), (17.5, 74), (19, 79), (20, 76), (22, 72), (24, 69), (25, 72), (26.5, 77), (28, 74), (29.5, 68), (31, 64)), .13, .8)
elif MODE == 'win':   # a lock, a door, and the first major chord in the building
    add(clunk(), 0, .5, .1, .8); add(clunk(), .32, .3, .2, .8); add(strings([45, 52, 57], 2.2, .5, .8, 700), .4, .26, 0, .5); add(boom(), 1.0, .3, 0, .6)
    for i, c in enumerate(((50, 57, 62, 66), (47, 54, 62, 66), (43, 55, 59, 66), (45, 57, 61, 64), (50, 57, 62, 66))): add(strings(list(c), 2 * B + 1.1 + (2 if i == 4 else 0), .4, .8, 1500), 1.2 + i * 2 * B, .24, 0, .6)
    line(piano, 1.2, ((0, 78), (.75, 81), (1.5, 74), (2, 73), (2.75, 76), (3.5, 78), (4, 79), (5, 74), (5.5, 71), (6, 73), (6.75, 76), (7.5, 81), (8, 86, 1.1)), .2, .9); line(box, 1.2, ((4.5, 90), (8, 93), (9, 98, .7), (10, 90, .6)), .07, 1.2); add(cello(62, 2.6, 66), 1.2 + 6 * B, .14, -.3, .7)
else:   # the switches, one after the other, and then the lounge tune once more, slower and a little kinder
    for i, t in enumerate((.3, .75, 1.2, 1.65)): add(clunk(), t, .34 - .05 * i, -.7 + .45 * i, 1.)
    add(strings([33, 45, 52, 57], 4.6, .6, 2., 500), 1.6, .24, 0, .5); add(strings([38, 50, 53, 57], 4, 1.4, 1.6, 700), 5, .2, 0, .5); add(strings([41, 53, 60, 64], 4, 1.4, 1.6, 800), 7.6, .22, 0, .5)
    line(vibes, 2.4, ((0, 76), (1, 72), (2.5, 71), (4, 72), (5, 69), (7, 72), (8, 76), (9.5, 79)), .17, 1.1); line(box, 2.4, ((8.75, 84), (10.5, 88, .6)), .06, 1.3)
L = int(SR * 2.6); ir = np.stack([band(R.standard_normal(L), 140, 3600) for _ in '12'], 1) * np.exp(-np.arange(L) / SR * 2.4)[:, None]; ir /= np.sqrt((ir ** 2).sum(0)); n = N if LOOP else N + L   # the corridor
mix += np.stack([np.fft.irfft(np.fft.rfft(wet[:, c], n) * np.fft.rfft(ir[:, c], n), n)[:N] for c in (0, 1)], 1) * .9
mix = np.tanh(mix * 1.25); mix *= .89 / np.abs(mix).max()
if LOOP: p = int(PAD * SR); mix = np.concatenate([mix[-p:], mix, mix[:p]])   # a little extra at both ends: the page loops PAD to PAD + DUR
else: mix[-int(1.2 * SR):] *= np.linspace(1, 0, int(1.2 * SR))[:, None]
w = wave.open(OUT, 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype('<i2').tobytes()); w.close()
print(MODE, round(DUR, 2), 's, dB every 4 s', [round(20 * np.log10(np.sqrt((mix[i:i + SR] ** 2).mean()) + 1e-6)) for i in range(0, len(mix) - SR // 2, SR * 4)])
# for m in lobby game win over; do python3 make.py $m $m.wav && ffmpeg -y -loglevel error -i $m.wav -c:a aac -b:a 80k -movflags +faststart $m.m4a && rm $m.wav; done
