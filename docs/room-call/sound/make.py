"""The music for Room Call, made entirely in code: no recordings, nothing to license. Needs numpy (and ffmpeg for the .m4a, see the last line).
   python3 make.py lobby|game|win|over out.wav
   A slow old ballad that nobody is singing the words to, on a worn record, at the far end of a hotel corridor. Strings, a soft piano, glass, and one
   voice going "ooh" with a second one answering it a little late. It's in D major, so it's warm, and it keeps borrowing chords from D minor, so it isn't.
   lobby = on the line, 16 bars, loops    game = under the calling, 24 bars, emptier, with a slow heartbeat, loops    win = the door opens    over = the lights go out
   The tune and the chords are our own. Loops have .5 s spare at each end. If a length changes, change LOOPS in sound.js too."""
import sys, wave, numpy as np
MODE, OUT = sys.argv[1], sys.argv[2]; SR = 48000; Q = .42; BAR = 12 * Q; PAD = .5   # twelve slow eighths to a bar
DUR = {'lobby': 16 * BAR, 'game': 24 * BAR, 'win': 10., 'over': 13.}[MODE]; LOOP = MODE in ('lobby', 'game'); N = int(round(SR * DUR)); R = np.random.default_rng(11); mix = np.zeros((N, 2)); wet = np.zeros((N, 2))
def tt(d): return np.arange(int(SR * d)) / SR
def band(x, lo, hi):
    f = np.fft.rfftfreq(len(x), 1 / SR); return np.fft.irfft(np.fft.rfft(x) / np.sqrt((1 + (lo / np.maximum(f, 1)) ** 6) * (1 + (f / hi) ** 6)), len(x))
def noise(d, lo, hi): x = band(R.standard_normal(int(SR * d)), lo, hi); return x / (np.abs(x).max() + 1e-9)
def add(x, t, v, pan=0., rev=.5):
    i = int(t * SR)
    if LOOP: i %= N
    elif i >= N: return
    st = np.stack([x * np.cos((pan + 1) * np.pi / 4), x * np.sin((pan + 1) * np.pi / 4)], 1) * v
    while len(st):   # a loop goes round the corner, everything else stops at the end
        k = min(len(st), N - i); mix[i:i + k] += st[:k]; wet[i:i + k] += st[:k] * rev; st = st[k:] if LOOP else st[:0]; i = 0
def fade(x, a, b): n = len(x); a, b = int(a * SR), int(b * SR); e = np.ones(n); e[:a] *= np.sin(np.linspace(0, np.pi / 2, a)) ** 2; e[n - b:] *= np.cos(np.linspace(0, np.pi / 2, b)) ** 2; return x * e
def hz(m): return 440 * 2 ** ((np.asarray(m, float) - 69) / 12)
# ---- the players
def strings(ms, d, a=2., r=2.4, bright=900):   # a small section, bows moving very slowly
    t = tt(d); o = np.zeros(len(t))
    for m in ms:
        for k in range(6): f = hz(m) * 2 ** ((k - 2.5) * .055 / 12) * (1 + .0022 * np.sin(2 * np.pi * (4.2 + .27 * k) * t + k * 2 + m)); o += 2 * ((np.cumsum(f) / SR + k * .37 + m * .13) % 1) - 1
    return fade(band(o, 70, bright), a, r) * (1 + .12 * np.sin(2 * np.pi * .19 * t + ms[0])) / (2.4 * len(ms))
def felt(m, d=4.6):   # a piano with a cloth between the hammers and the strings
    t = tt(d); f = float(hz(m)); return sum((np.sin(2 * np.pi * f * k * (1 + .00022 * k * k) * t) + .8 * np.sin(2 * np.pi * f * 1.0018 * k * t)) * np.exp(-t * (.75 + .62 * k + m / 160)) / k ** 2.1 for k in range(1, 7)) * np.minimum(1, t * 90) * .5 + .03 * noise(d, 150, 900) * np.exp(-t * 30)
def glass(m, d=7.):   # a wet finger on the rim
    t = tt(d); f = hz(m) * (1 + .0016 * np.sin(2 * np.pi * 3.1 * t + m)); p = 2 * np.pi * np.cumsum(f) / SR; return fade(np.sin(p) + .12 * np.sin(2 * p) + .05 * np.sin(3.01 * p), 2.6, 3.2) * (1 + .25 * np.sin(2 * np.pi * .8 * t))
def box(m, d=3.4): t = tt(d); p = 2 * np.pi * float(hz(m)) * t; return (np.sin(p) * np.exp(-t * 1.6) + .3 * np.sin(2.006 * p) * np.exp(-t * 3) + .1 * np.sin(5.4 * p) * np.exp(-t * 12)) * np.minimum(1, t * 260)
def low(m, d=4.8): t = tt(d); f = float(hz(m)); return fade((np.sin(2 * np.pi * f * t) + .55 * np.sin(4 * np.pi * f * t) + .2 * np.sin(6 * np.pi * f * t)) * np.exp(-t * .42), .09, 1.6)
def heart(): t = tt(.7); return np.sin(2 * np.pi * np.cumsum(46 + 40 * np.exp(-t * 26)) / SR) * np.exp(-t * 8.5) * np.minimum(1, t * 120)
def clunk(): t = tt(.7); return .9 * np.sin(2 * np.pi * 88 * t) * np.exp(-t * 14) + .5 * noise(.7, 250, 1800) * np.exp(-t * 34)
OOH, AAH = ((400, 150, 1.), (930, 230, .62), (2400, 260, .07)), ((640, 160, 1.), (1100, 200, .62), (2500, 260, .08))
def voice(notes, mouth=OOH, seed=0):
    """One breath, sung: [(start, pitch, length), …] in eighths. The notes slide into each other, and the wobble only comes in on the held ones."""
    t0 = notes[0][0]; d = (notes[-1][0] + notes[-1][2] - t0) * Q + 1.1; t = tt(d); p = np.full(len(t), float(notes[0][1])); g = np.zeros(len(t)); w = np.zeros(len(t))
    for s, m, l in notes:
        a, b = (s - t0) * Q, (s - t0 + l) * Q; p[t >= a] = m; on = (t >= a) & (t < b); u = (t[on] - a) / (b - a); g[on] = .62 + .38 * np.sin(np.pi * np.minimum(1, u * 1.05)) ** .8; w[on] = np.clip((t[on] - a - .45) / .9, 0, 1)
    def soft(x, s): k = np.hanning(int(SR * s) | 1); k /= k.sum(); n = len(k) // 2; y = np.concatenate([np.full(n, x[0]), x, np.full(n, x[-1])]); L = len(y) + len(k); return np.fft.irfft(np.fft.rfft(y, L) * np.fft.rfft(k, L), L)[2 * n:2 * n + len(x)]
    p = soft(p, .2); g = soft(g, .34); g[:int(.3 * SR)] *= np.linspace(0, 1, int(.3 * SR)) ** 1.5; w = soft(w, .3)
    drift = band(np.random.default_rng(seed).standard_normal(len(t)), .3, 3.); drift /= np.abs(drift).max() + 1e-9
    f = hz(p + w * .28 * np.sin(2 * np.pi * (4.9 + .2 * np.sin(2 * np.pi * .3 * t)) * t + seed) + .07 * drift); ph = 2 * np.pi * np.cumsum(f) / SR; o = np.zeros(len(t))
    for k in range(1, 9): o += np.sin(k * ph + k) * sum(a * np.exp(-.5 * ((k * f - c) / (b * 1.6)) ** 2) + a * .1 / (1 + ((k * f - c) / (3 * b)) ** 2) for c, b, a in mouth) / k ** .55
    air = band(np.random.default_rng(seed + 1).standard_normal(len(t)), 700, 3200); air /= np.abs(air).max(); o = o / (np.abs(o).max() + 1e-9) + .035 * air
    return fade(o * g, .12, .7)
def sing(phrases, v, late=0., mouth=OOH, down=0, pan=0., rev=1., seed=0):
    for i, n in enumerate(phrases): add(voice([(s, m - down, l) for s, m, l in n], mouth, seed + 7 * i), n[0][0] * Q + late, v, pan, rev)
def played(ch, pattern, v, f=felt, rev=.8, bars=None):   # broken chords: (eighth, which note of the chord, how hard)
    for n, c in enumerate(ch):
        if bars is None or n in bars:
            for e, k, h in pattern[n % len(pattern)]: m = c[1 + k % (len(c) - 1)] + 12 * (k // (len(c) - 1)); add(f(m), (n * 12 + e) * Q + .012 * R.standard_normal() + .02, v * h * (.94 + .12 * R.random()), .5 * np.sin(m * 1.7), rev)
def under(ch, v, bright=lambda n: 820):
    for n, c in enumerate(ch): add(strings([c[0] + 12] + list(c[1:]), BAR + 3.2, 2.1, 2.9, bright(n)), n * BAR - .9, v, .18 * (-1) ** n, .85)
if MODE == 'lobby':
    ch = [(38, 57, 62, 64, 66), (38, 58, 62, 64, 67), (38, 57, 61, 64, 66), (38, 58, 62, 65, 69), (35, 57, 61, 62, 66), (31, 59, 62, 66, 69), (31, 58, 62, 66, 70), (33, 57, 62, 64, 67),
          (30, 57, 62, 64, 69), (29, 57, 60, 64, 65), (34, 57, 60, 62, 65), (31, 58, 62, 64, 67), (33, 57, 62, 66, 69), (36, 59, 64, 66, 67), (34, 55, 62, 64, 67), (33, 57, 62, 64, 67)]
    under(ch, .3, lambda n: 760 + 180 * (n in (5, 8, 9, 13)))
    for n, c in enumerate(ch): add(low(c[0] + 12 * (c[0] < 33)), n * BAR, .2, 0, .3)
    played(ch, [((0, 0, 1), (2, 1, .6), (4, 2, .7), (6, 3, .8), (8, 2, .55), (10, 1, .5)), ((0, 0, .9), (2, 2, .6), (4, 3, .7), (6, 5, .62), (9, 3, .5))], .115)
    tune = [[(3, 69, 3), (6, 78, 6), (12, 76, 6), (18, 74, 6)], [(27, 73, 3), (30, 74, 3), (33, 69, 3), (36, 77, 7), (43, 74, 5)],
            [(51, 73, 3), (54, 74, 3), (57, 76, 3), (60, 78, 9), (69, 76, 3), (72, 74, 6), (78, 70, 6), (84, 69, 9)],
            [(99, 69, 3), (102, 74, 3), (105, 78, 3), (108, 76, 10)], [(120, 74, 6), (126, 72, 6), (132, 70, 9)], [(147, 66, 3), (150, 69, 3), (153, 74, 3), (156, 78, 10)], [(168, 76, 6), (174, 74, 6), (180, 69, 10)]]
    sing(tune, .098, 0, OOH, 0, -.1, 1.25); sing(tune, .026, Q * 3.02, AAH, 0, .7, 2.4, 50); sing(tune[2:3] + tune[5:], .05, .03, OOH, 12, -.45, 1.2, 90)
    for n, m in ((1, 88), (3, 81), (6, 82), (9, 84), (11, 79), (13, 86), (15, 81)): add(glass(m), n * BAR, .022, .8 * (-1) ** n, 1.6)
    for e, m in ((21, 86), (23, 81), (46, 89), (94, 88), (96, 86), (118, 84), (143, 82), (166, 90), (190, 86)): add(box(m), e * Q, .028, .55 * (-1) ** e, 1.8)
elif MODE == 'game':
    ch = [(35, 57, 61, 62, 66), (31, 59, 61, 62, 66), (28, 55, 59, 62, 66), (30, 59, 61, 64, 66), (35, 54, 59, 62, 66), (33, 57, 62, 64, 66), (31, 58, 62, 64, 67), (38, 57, 62, 64, 66),
          (34, 57, 62, 65, 69), (33, 57, 62, 64, 66), (31, 58, 62, 66, 70), (30, 57, 61, 64, 66), (28, 58, 62, 64, 67), (33, 58, 61, 64, 67), (38, 57, 61, 62, 66), (36, 59, 64, 66, 67),
          (35, 57, 61, 62, 66), (31, 59, 61, 62, 66), (30, 57, 62, 64, 69), (29, 57, 60, 64, 65), (34, 57, 60, 62, 65), (31, 58, 62, 64, 67), (28, 58, 62, 64, 67), (30, 58, 61, 64, 66)]
    under(ch, .27, lambda n: 640 + 200 * (8 <= n < 16))
    for n, c in enumerate(ch):
        add(low(c[0] + 12 * (c[0] < 33)), n * BAR, .2, 0, .3)
        for k in (0, 6): add(heart(), (n * 12 + k) * Q, .17, 0, .25); add(heart(), (n * 12 + k) * Q + .3, .1, 0, .25)
    played(ch, [((0, 4, .9), (3, 3, .6), (5, 5, .55), (8, 2, .6)), ((2, 3, .7), (6, 4, .75), (9, 1, .5))], .11, felt, 1.)
    played(ch, [((0, 0, .7), (4, 1, .5), (8, 2, .5))], .07, felt, .9, range(6, 23))
    tune = [[(75, 69, 3), (78, 74, 3), (81, 76, 3), (84, 78, 10)], [(99, 74, 3), (102, 77, 6), (108, 76, 6), (114, 74, 5)], [(123, 70, 3), (126, 74, 6), (132, 73, 10)],
            [(147, 67, 3), (150, 70, 3), (153, 74, 3), (156, 73, 9)], [(168, 74, 10)], [(183, 71, 3), (186, 74, 3), (189, 76, 3), (192, 78, 11)], [(219, 69, 3), (222, 74, 3), (225, 78, 3), (228, 76, 10)], [(240, 74, 6), (246, 72, 6), (252, 70, 10)], [(267, 67, 3), (270, 70, 4), (274, 69, 10)]]
    sing(tune, .074, 0, OOH, 0, -.15, 1.6); sing(tune, .024, Q * 3.02, AAH, 0, .7, 2.6, 50)
    for n, m in ((0, 85), (2, 78), (4, 86), (6, 82), (8, 81), (10, 78), (12, 82), (13, 85), (15, 90), (17, 85), (19, 84), (21, 79), (23, 82)): add(glass(m), n * BAR, .024, .8 * (-1) ** n, 1.7)
    for e, m in ((10, 90), (34, 86), (58, 85), (70, 90), (118, 88), (142, 85), (178, 86), (214, 90), (238, 88), (262, 82), (286, 82)): add(box(m), e * Q, .026, .55 * (-1) ** (e // 2), 1.9)
elif MODE == 'win':   # a lock, a door, and the voice finally gets where it was going
    add(clunk(), 0, .4, .1, .8); add(clunk(), .32, .24, .2, .8); add(strings([45, 55, 58, 64], 2.6, .7, 1.2, 700), .3, .3, 0, .7)
    for i, c in enumerate(((50, 57, 62, 66), (43, 58, 62, 67), (50, 57, 62, 66, 69))): add(strings(list(c), (3.2, 3.2, 6.2)[i], 1., (1.4, 1.4, 2.6)[i], 1300), 1.2 + i * 2.2, .34, 0, .8); add(low(c[0], 4.), 1.4 + i * 2.2, .16, 0, .3)
    Q = .37
    for i, (e, m) in enumerate(((3, 62), (4, 66), (5, 69), (6, 74), (7, 78), (8, 81), (9.5, 62), (10.5, 67), (11.5, 70), (12.5, 74), (13.5, 79), (15.5, 62), (16.5, 66), (17.5, 69), (18.5, 74), (19.5, 78), (20.5, 81), (21.5, 86))): add(felt(m), e * Q + .25, .14, .4 * (-1) ** i, .9)
    sing([[(3.6, 69, 3), (6.6, 74, 3), (9.6, 76, 3), (12.6, 79, 3), (15.6, 78, 8)]], .15, 0, OOH, 0, -.1, 1.3); sing([[(9.6, 70, 6), (15.6, 74, 8)]], .1, 0, AAH, 0, .5, 1.5, 30)
    for t, m in ((1.6, 86), (6., 90)): add(glass(m, 4.), t, .03, .4, 1.6)
else:   # the switches, one after the other, and then the end of the tune, slower and a little kinder
    for i, t in enumerate((.3, .75, 1.2, 1.65)): add(clunk(), t, .26 - .04 * i, -.7 + .45 * i, 1.)
    for t, d, c in ((1.5, 5.2, (43, 55, 58, 62, 64)), (5., 4.8, (46, 57, 62, 65)), (8., 5., (50, 57, 62, 64, 66))): add(strings(list(c), d, 1.5, 2.2, 760), t, .34, 0, .85); add(low(c[0], 4.4), t + .4, .15, 0, .3)
    for i, (t, m) in enumerate(((2.3, 62), (3.1, 64), (3.9, 67), (4.7, 70), (5.5, 62), (6.3, 65), (7.1, 69), (8.4, 62), (9.2, 66), (10.1, 69), (11., 74))): add(felt(m), t, .12, .4 * (-1) ** i, 1.)
    sing([[(6, 69, 2.6), (8.6, 74, 3), (11.6, 72, 3.4), (15, 70, 3.4), (18.4, 69, 7)]], .12, 0, OOH, 0, -.1, 1.3); add(glass(81, 6.), 6.4, .024, .5, 1.7)
# ---- the corridor: a long dark room with stone at the end of it
L = int(SR * 6.); t = np.arange(L) / SR; n = N if LOOP else N + L
ir = np.stack([band(R.standard_normal(L), 160, 900) * np.exp(-t * .95) + .75 * band(R.standard_normal(L), 700, 3000) * np.exp(-t * 1.7) for _ in '12'], 1) * np.minimum(1, t / .045)[:, None]; ir /= np.sqrt((ir ** 2).sum(0))
mix += np.stack([np.fft.irfft(np.fft.rfft(wet[:, c], n) * np.fft.rfft(ir[:, c], n), n)[:N] for c in (0, 1)], 1) * .95
if LOOP:   # the record it's on: the hole isn't quite in the middle, and it has been played a lot. All of it fits the loop exactly
    i = np.arange(N); turn = lambda s, dev: dev * SR / (2 * np.pi * (round(DUR * s) / DUR)) * np.sin(2 * np.pi * round(DUR * s) * i / N)
    at = (i + turn(.55, .0016) + turn(.13, .0011) + turn(5.1, .0002)) % N; a = at.astype(int); u = (at - a)[:, None]; mix = mix[a % N] * (1 - u) + mix[(a + 1) % N] * u
    hush = np.stack([band(R.standard_normal(N), 250, 1900) for _ in '12'], 1); mix += .0035 * hush / hush.std()
    tick = np.zeros(N); tick[R.integers(0, N, int(DUR * 2.2))] = R.standard_normal(int(DUR * 2.2)); tick = band(tick, 900, 3800); mix += (.012 * tick / np.abs(tick).max())[:, None]
mix = np.stack([band(mix[:, c], 34, 5200) for c in (0, 1)], 1); mix /= np.abs(mix).max(); mix = np.tanh(mix * 1.05); mix *= .86 / np.abs(mix).max()
if LOOP: p = int(PAD * SR); mix = np.concatenate([mix[-p:], mix, mix[:p]])   # a little extra at both ends: the page loops PAD to PAD + DUR
else: mix[-int(1.6 * SR):] *= np.linspace(1, 0, int(1.6 * SR))[:, None]
w = wave.open(OUT, 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype('<i2').tobytes()); w.close()
print(MODE, round(DUR, 2), 's, dB every 5 s', [round(20 * np.log10(np.sqrt((mix[i:i + SR] ** 2).mean()) + 1e-6)) for i in range(0, len(mix) - SR // 2, SR * 5)])
# for m in lobby game win over; do python3 make.py $m $m.wav && ffmpeg -y -loglevel error -i $m.wav -c:a aac -b:a 72k -movflags +faststart $m.m4a && rm $m.wav; done
