"""Music and sound for the film and the page, made entirely in code: no recordings, nothing to license. Needs numpy.
   python3 sound.py out.wav [film|calm|room|home]    film = scored to film.js · calm = reduced motion · room = 80 s under the form, loops
   home = the ending (end.js): 7 s of it happening, then the music it leaves behind.
   Every scene has its own players and its own part, so nothing loops (Keene, Dec 17 2026: the first score was too repetitive).
   One beat is .634 s so that the lights (4.34) and the shutter (13.22) both land on one. Move a beat in film.js, move it here."""
import sys, wave, numpy as np
MODE = sys.argv[2] if len(sys.argv) > 2 else 'film'; SR, B = 48000, .634; LOOP = 128 * B; PAD = .5
DUR = {'film': 18.8, 'calm': 14.2, 'room': LOOP, 'home': 13}[MODE]; N = int(SR * DUR); R = np.random.default_rng(7); mix = np.zeros((N, 2)); wet = np.zeros((N, 2))
def tt(d): return np.arange(int(SR * d)) / SR
def band(x, lo, hi):
    f = np.fft.rfftfreq(len(x), 1 / SR); return np.fft.irfft(np.fft.rfft(x) / np.sqrt((1 + (lo / np.maximum(f, 1)) ** 6) * (1 + (f / hi) ** 6)), len(x))
def noise(d, lo, hi): x = band(R.standard_normal(int(SR * d)), lo, hi); return x / (np.abs(x).max() + 1e-9)
def add(x, t, v, pan=0., rev=.3):
    i = int(t * SR)
    if MODE == 'room' and i % N + len(x) > N: i %= N; c = N - i; add(x[:c], i / SR, v, pan, rev); add(x[c:], 0, v, pan, rev); return   # round the corner
    if i >= N: return
    x = x[:N - i]; st = np.stack([x * np.cos((pan + 1) * np.pi / 4), x * np.sin((pan + 1) * np.pi / 4)], 1) * v; mix[i:i + len(x)] += st; wet[i:i + len(x)] += st * rev
def fade(x, a, b): n = len(x); a, b = int(a * SR), int(b * SR); e = np.ones(n); e[:a] *= np.sin(np.linspace(0, np.pi / 2, a)) ** 2; e[n - b:] *= np.cos(np.linspace(0, np.pi / 2, b)) ** 2; return x * e
def hz(m): return 440 * 2 ** ((m - 69) / 12)
# ---- the band
def box(m, d=2.6):   # an old music box: slightly flat, slightly seasick
    t = tt(d); f = hz(m) * (1 + .0035 * np.sin(2 * np.pi * .7 * t + m)); p = 2 * np.pi * np.cumsum(f) / SR
    return (np.sin(p) * np.exp(-t * 2.1) + .42 * np.sin(2.005 * p) * np.exp(-t * 3.4) + .2 * np.sin(5.42 * p) * np.exp(-t * 11) + .1 * noise(d, 2500, 7000) * np.exp(-t * 160))
def strings(ms, d, a=.8, r=.8, bright=1100):   # low strings, many players, none quite in tune
    t = tt(d); o = np.zeros(len(t))
    for m in ms:
        for k in range(5): f = hz(m) * 2 ** ((k - 2) * .07 / 12) * (1 + .003 * np.sin(2 * np.pi * (4.6 + .3 * k) * t + k * 2)); o += 2 * ((np.cumsum(f) / SR + k * .37) % 1) - 1
    return fade(band(o, 60, bright), a, r) / (2.2 * len(ms))
def bass(m, d=.55): t = tt(d); f = hz(m); return (np.sin(2 * np.pi * f * t) + .5 * np.sin(4 * np.pi * f * t) + .22 * np.sin(6 * np.pi * f * t)) * np.exp(-t * 4.2) * np.minimum(1, t * 220)
def kick(): t = tt(.5); return np.sin(2 * np.pi * np.cumsum(44 + 95 * np.exp(-t * 34)) / SR) * np.exp(-t * 8)
def tick(): return noise(.07, 5000, 11000) * np.exp(-tt(.07) * 75)
def knock(): t = tt(.25); return (np.sin(2 * np.pi * 182 * t) + .6 * np.sin(2 * np.pi * 291 * t)) * np.exp(-t * 30) + .5 * noise(.25, 300, 1800) * np.exp(-t * 60)
def boom(): t = tt(2.4); return np.sin(2 * np.pi * np.cumsum(33 + 50 * np.exp(-t * 8)) / SR) * np.exp(-t * 1.9) + .35 * noise(2.4, 60, 500) * np.exp(-t * 7)
def swell(d, lo=300, hi=3000): x = noise(d, lo, hi); return x * np.linspace(0, 1, len(x)) ** 3   # a cymbal played backwards
# ---- the rooms things happen in
def clunk(): t = tt(.7); return .9 * np.sin(2 * np.pi * 88 * t) * np.exp(-t * 14) + .7 * noise(.7, 250, 2600) * np.exp(-t * 34) + .25 * noise(.7, 900, 1500) * np.exp(-t * 9)
def step(): t = tt(.2); return np.sin(2 * np.pi * 72 * t) * np.exp(-t * 34) + .7 * noise(.2, 120, 900) * np.exp(-t * 42)
def breath(d): return noise(d, 400, 2200) * np.sin(np.pi * np.linspace(0, 1, int(SR * d)) ** 1.5) ** 2
def key(): return noise(.06, 700, 4200) * np.exp(-tt(.06) * 85) + .5 * np.sin(2 * np.pi * 210 * tt(.06)) * np.exp(-tt(.06) * 90)
# ---- more players, so no two scenes are carried by the same one
def pluck(m, d=1.1):   # a plucked low string, damped by hand
    t = tt(d); f = hz(m); return sum(np.sin(2 * np.pi * f * k * t * (1 + .0004 * k * k)) * np.exp(-t * (4 + 2.2 * k)) / k for k in range(1, 8)) * np.minimum(1, t * 500)
def piano(m, d=3.):   # an upright at the far end of a hall, two strings a note, not quite agreeing
    t = tt(d); f = hz(m); return sum((np.sin(2 * np.pi * f * k * t) + np.sin(2 * np.pi * f * 1.0025 * k * t)) * np.exp(-t * (1.1 + .75 * k)) / k ** 1.4 for k in range(1, 7)) * np.minimum(1, t * 300) * .5
def cello(m, d, to=None):   # one player, sliding into `to` at the end
    t = tt(d); u = np.clip((t / d - .6) / .3, 0, 1); f = hz(m + ((to or m) - m) * u * u * (3 - 2 * u)) * (1 + .006 * np.sin(2 * np.pi * 5.1 * t) * np.minimum(1, t))
    return fade(band(2 * ((np.cumsum(f) / SR) % 1) - 1, 70, 1300), min(.35, d / 3), min(.5, d / 3)) * .8
def choir(ms, d, a=1.2, r=1.2):   # people humming behind a wall
    t = tt(d); o = np.zeros(len(t))
    for j, m in enumerate(ms):
        for k in range(4): p = 2 * np.pi * np.cumsum(hz(m) * (1 + .005 * np.sin(2 * np.pi * (4.3 + .4 * k) * t + j + 2 * k) + (k - 1.5) * .003)) / SR; o += np.sin(p) + .5 * np.sin(2 * p) + .16 * np.sin(3 * p)
    return fade(o, a, r) / (4 * len(ms))
def tom(f=92): t = tt(.7); return np.sin(2 * np.pi * np.cumsum(f * (1 + .5 * np.exp(-t * 20))) / SR) * np.exp(-t * 6.5) + .15 * noise(.7, 200, 1500) * np.exp(-t * 40)
def clock(hi): t = tt(.12); return (np.sin(2 * np.pi * (1900 if hi else 1430) * t) * .5 + noise(.12, 1500, 6000)) * np.exp(-t * 70)
def line(f, t0, notes, v, rev=.7, pan=.3):   # notes: (beat, pitch) or (beat, pitch, loudness)
    for i, x in enumerate(notes): add(f(x[1]), t0 + x[0] * B, v * (x[2] if len(x) > 2 else 1), (-1) ** i * pan, rev)
def hits(x, t0, beats, v, pan=0., rev=.1):
    for b in beats: add(x() if callable(x) else x, t0 + b * B, v, pan, rev)
if MODE == 'film':
    # 1. the hall: the music box on its own, and it can't keep time
    add(strings([33, 40, 45], 4.1, 1.2, .15, 420), 0, .3, 0, .4)
    for t, m, v in ((.25, 76, 1), (.72, 72, .7), (1.5, 69, .9), (1.72, 70, .6), (2.55, 64, 1), (3.02, 63, .8)): add(box(m), t, .17 * v, R.uniform(-.4, .4), .9)
    for t in (.4, 1.05): add(step(), t, .26, .1, .8)                                   # yours
    add(clunk(), 1.95, .4, 0, 1.); add(clunk(), 2.2, .2, .2, 1.)
    for t, v in ((2.4, .12), (2.7, .17), (2.98, .22), (3.24, .28)): add(step(), t, v, -.8, .9)   # not yours
    add(clunk(), 3.5, .6, 0, 1.2); add(piano(22, 2), 3.6, .3, 0, 1.); add(swell(.75), 3.58, .34, 0, .3)
    # 2. the lights: drums and a bass line that climbs, no tune yet
    T = 4.34; add(boom(), T, .85, 0, .4); add(clunk(), T, .5, 0, .8); add(strings([57, 58, 63, 69, 70], 1.5, .01, 1.2, 2600), T, .62, 0, .8)
    hits(kick, T, (0, .27, 1, 2, 2.27, 2.75, 3.5), .6); hits(knock, T, (1, 3), .22, .25, .6); hits(tick, T, (1.5, 2.5, 3.25, 3.75), .07, -.3, .25)
    line(lambda m: bass(m, .5), T, ((0, 33), (.75, 33), (1.5, 36), (2, 38), (2.75, 39), (3.5, 40)), .36, .1, 0)
    add(cello(57, 1.9, 56), T + .9, .2, .3, .6)
    # 3. the red circle: plucked strings trade places with a clock, over F and D minor
    T += 4 * B; hits(kick, T, (0, 1.5, 2.75), .5); hits(tom, T, (3, 3.33, 3.66), .34, -.3, .4)
    for i in range(8): add(clock(i % 2), T + i * B / 2, .09, .5 - i % 2, .3)
    line(pluck, T, ((0, 41), (.5, 53), (.75, 56), (1.25, 60), (1.75, 59), (2, 38), (2.5, 50), (2.75, 57), (3.25, 53), (3.5, 52)), .3, .4, .5)
    line(piano, T, ((.5, 77, .8), (1.5, 75), (2.5, 74, .8), (3.25, 69)), .17, .9)
    # 4. into the eye: the drums stop and everything starts to turn, faster and faster
    T += 4 * B; add(choir([57, 60, 64], 2.6, .9, .5), T - .3, .3, 0, .8); add(cello(45, 2.3, 51), T, .26, -.2, .5); add(kick(), T, .55, 0, .3)
    t = T + .3; k = 0; run = (69, 72, 76, 81, 80, 76, 75, 72, 70, 74, 77, 82, 81, 77, 76, 73, 75, 78, 82, 84, 87)
    while t < 11.55 and k < len(run): add(box(run[k], 1.6), t, .07 + .004 * k, np.sin(k * .8) * .7, .6); t += max(.07, .24 - .01 * k); k += 1
    # 5. somebody is behind you: one long chord, then only a heart
    add(strings([64, 65, 70, 71], 1.0, .9, .03, 2400), 11.35, .55, 0, .7); add(clunk(), 12.12, .2, 0, .8); add(piano(21, 2.5), 12.12, .4, 0, .8)
    add(breath(.8), 12.35, .2, -.9, .15); add(kick(), 12.4, .5, 0, .1); add(kick(), 12.57, .3, 0, .1); add(kick(), 12.9, .6, 0, .1); add(kick(), 13.05, .36, 0, .1); add(swell(.5, 500, 5000), 12.72, .36, 0, .2)
    add(boom(), 13.22, .62, 0, .5); add(noise(.16, 500, 5000) * np.exp(-tt(.16) * 34), 13.22, .5, 0, .6); add(noise(.1, 900, 6000) * np.exp(-tt(.1) * 50), 13.33, .25, .2, .5)
    add(noise(1., 200, 1300) * np.sin(np.pi * tt(1.)) ** 2, 13.6, .1, 0, .4); add(box(64, 3), 13.85, .1, -.3, 1.2)
    # 6. the order: piano and a cello, in a major key, and a tune that hasn't been heard before
    T = 14.49; add(strings([45, 52, 61], 1.6, .6, .5, 900), T - .2, .26, 0, .5); add(strings([42, 54, 57, 61], 1.5, .4, .4, 900), T + 2 * B, .28, 0, .5); add(strings([38, 50, 57, 66], 2.4, .4, 1.4, 1100), T + 4 * B, .34, 0, .5)
    line(piano, T, ((0, 57, .8), (0, 73), (.75, 76), (1.5, 74), (2, 54, .8), (2, 73), (2.5, 69), (3.5, 71), (4, 50, .9), (4, 78, 1.1), (4.75, 76), (5.5, 81, .8)), .24, .8)
    add(cello(61, 1.5, 62), T + 1.5 * B, .16, -.4, .6); add(cello(66, 1.8, 69), T + 4 * B, .17, -.4, .6); line(box, T, ((2.75, 85), (5, 90, .7)), .07, 1.)
    for i, b in enumerate((.65, .78, .9, 1.15, 1.27, 1.4, 1.52, 1.78, 2.02, 2.15, 2.27, 2.52, 2.65, 2.78)): add(key(), T + b * B, R.uniform(.07, .13), .2, .2)   # typing, in bursts
    add(boom(), 16.45, .3, 0, .4); add(knock(), 16.45, .5, .2, .6)                      # the stamp
    add(fade(noise(1.2, 500, 2600), .3, .5), 17.2, .05, 0, .2)
elif MODE == 'calm':
    add(strings([33, 45, 52], 5.5, 2, 2, 500), 0, .26, 0, .4); add(choir([53, 57, 60], 4.5, 1.5, 1.5), 4, .22, 0, .6); add(strings([45, 52, 57, 61], 5.5, 1.5, 2, 800), 8.6, .28, 0, .5)
    line(box, .6, ((0, 76), (1, 72), (2.5, 69), (3.25, 70), (5, 64)), .12, .8); line(piano, 4.3, ((0, 65), (1.5, 72), (2.25, 69), (4, 64), (5.5, 68)), .18, .8); line(piano, 9.3, ((0, 57), (0, 73), (1, 76), (2, 74), (3, 69), (4.5, 81)), .2, .8)
elif MODE == 'room':   # under the form: 32 bars in four parts, about 80 seconds, then round again. Everything wraps, so there is no seam
    bar = 4 * B; t0 = lambda n: n * bar
    chords = [(33, 45, 52), (33, 45, 53), (29, 45, 48), (28, 44, 47), (33, 48, 52), (38, 50, 53), (35, 50, 53), (28, 44, 52),      # the music box, alone in a room
              (41, 48, 56), (36, 48, 55), (38, 50, 57), (40, 47, 56), (41, 53, 57), (34, 46, 53), (40, 50, 56), (33, 45, 52),      # plucked strings, and a cello answers
              (26, 50, 57), (34, 50, 53), (31, 46, 55), (33, 49, 52), (26, 53, 57), (36, 52, 55), (29, 48, 57), (28, 47, 56),      # humming, and no pulse at all
              (33, 45, 52), (31, 47, 50), (29, 45, 53), (36, 43, 52), (38, 45, 53), (33, 48, 52), (28, 47, 50), (28, 44, 47)]      # the piano, with a heartbeat
    for n, c in enumerate(chords):
        if 16 <= n < 24: add(choir([x + 12 for x in c[1:]] + [c[0] + 24], bar + 1.6, 1.3, 1.5), t0(n), .15, (-1) ** n * .2, .8)
        else: add(strings(list(c), bar + 1.4, 1.2, 1.3, 380 + 25 * (n % 5)), t0(n), .17, 0, .4)
    line(box, t0(0), ((1, 76), (2.5, 72), (6, 77), (7, 69), (7.5, 70), (10, 72), (13, 71), (14.5, 68), (17, 64), (18, 69), (18.5, 72), (22, 74), (23.25, 77), (25, 74), (26, 71), (29, 76), (30.5, 80)), .085, .9, .4)
    line(pluck, t0(8), ((0, 41), (1.5, 56), (3, 60), (4, 36), (5, 55), (6.5, 60), (7, 63), (8, 38), (9.5, 57), (10, 62), (12, 40), (13.5, 56), (14, 59), (15, 62), (16, 41), (16.75, 53), (18, 57), (20, 34), (21, 53), (22.5, 58), (24, 40), (25.5, 56), (26, 62), (28, 33), (29, 52), (30, 57)), .15, .5, .45)
    for b, m, d, to in ((2, 60, 3.4, 58), (9, 65, 3.2, 64), (17, 69, 2.6, 68), (20.5, 65, 3.6, 62), (28, 60, 3.4, 57)): add(cello(m, d, to), t0(8) + b * B, .1, -.4, .7)
    for b in (3, 11, 14.5, 22, 30): add(clock(b % 2 > 0), t0(16) + b * B, .05, .5, .9)
    line(box, t0(16), ((5, 86, .6), (13, 81, .7), (19.5, 88, .5), (27, 80, .7)), .07, 1.3)
    line(piano, t0(24), ((0, 69), (1.5, 71), (2, 72), (4, 74), (6.5, 67), (8, 65), (9, 69), (11, 72), (12, 76), (13.5, 74), (14, 72), (16, 77), (17.5, 76), (19, 74), (20, 72), (22.5, 64), (24, 71), (25, 68), (27, 74), (28, 76), (30, 68)), .12, .8)
    for b in (0, 4, 7.5, 8, 12, 16, 19, 20, 24, 27.5): add(kick(), t0(24) + b * B, .18, 0, .1); add(kick(), t0(24) + (b + .3) * B, .1, 0, .1)
else:   # the ending, same times as end.js: paper, the stamp, his steps going away, the door, and then something kind
    rustle = lambda d: noise(d, 1200, 8000) * np.sin(np.pi * np.linspace(0, 1, int(SR * d)) ** .7) ** 2 * (.5 + .5 * np.abs(band(R.standard_normal(int(SR * d)), 5, 30)) * 12).clip(0, 1.4)
    add(strings([33, 45, 52], 3.4, 1, .8, 500), 0, .22, 0, .4); line(piano, .2, ((0, 69), (1.25, 72), (2.5, 70)), .15, .9)
    for t, d, v in ((.75, .6, .1), (1.42, .42, .24), (1.78, .38, .24), (2.1, .5, .16), (2.7, .24, .2)): add(rustle(d), t, v, 0, .3)
    add(boom(), 3., .6, 0, .4); add(knock(), 3., .7, .1, .6)
    add(strings([33, 40, 47], 3.4, .8, .5, 600), 3.3, .26, 0, .5); add(cello(52, 2.6, 51), 3.7, .16, -.3, .7)
    for i in range(5): add(step(), 3.7 + i * .5, .42 * .74 ** i, .1 * (-1) ** i, .5 + .25 * i)
    for i, m in enumerate((76, 75, 72, 70)): add(box(m), 3.95 + i * .55, .08, (-1) ** i * .4, 1.)
    add(clunk(), 6.5, .42, 0, 1.4); add(boom(), 6.5, .18, 0, .8)
    add(strings([45, 52, 57, 61], 3, 1., 1., 900), 7.1, .26, 0, .5); add(strings([38, 50, 57, 66], 3.4, .9, 2., 1000), 9.5, .28, 0, .5)
    line(piano, 7.3, ((0, 69), (.75, 73), (1.5, 76), (2.75, 74), (3.5, 78), (4.25, 81, .8)), .2, .9); line(box, 7.3, ((3, 85), (5.25, 90, .7)), .07, 1.2)
L = int(SR * 2.6); ir = np.stack([band(R.standard_normal(L), 140, 3600) for _ in '12'], 1) * np.exp(-np.arange(L) / SR * 2.4)[:, None]; ir /= np.sqrt((ir ** 2).sum(0)); n = N if MODE == 'room' else N + L   # a long concrete corridor
mix += np.stack([np.fft.irfft(np.fft.rfft(wet[:, c], n) * np.fft.rfft(ir[:, c], n), n)[:N] for c in (0, 1)], 1) * .9
mix = np.tanh(mix * 1.25); mix *= .89 / np.abs(mix).max()
if MODE == 'room': p = int(PAD * SR); mix = np.concatenate([mix[-p:], mix, mix[:p]])   # a little extra at both ends: the page loops PAD to PAD + LOOP
else: mix[-int(.6 * SR):] *= np.linspace(1, 0, int(.6 * SR))[:, None]
w = wave.open(sys.argv[1], 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype('<i2').tobytes()); w.close()
print(MODE, round(N / SR, 2), 's, dB each second', [round(20 * np.log10(np.sqrt((mix[i:i + SR] ** 2).mean()) + 1e-6)) for i in range(0, N - SR // 2, SR)])
