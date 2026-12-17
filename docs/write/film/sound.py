"""Music and sound for the film and the page, made entirely in code: no recordings, nothing to license. Needs numpy.
   python3 sound.py out.wav [film|calm|room|home]    film = scored to film.js · calm = reduced motion · room = a loop under the form
   home = a few warm bars when a letter is delivered.
   It is one tune: a broken music box in A minor with a wrong note (B flat) in it. A beat comes in when the lights do.
   One beat is .634 s so that the lights (4.34) and the shutter (13.22) both land on one. Move a beat in film.js, move it here."""
import sys, wave, numpy as np
MODE = sys.argv[2] if len(sys.argv) > 2 else 'film'; SR, B = 48000, .634; LOOP = 16 * B
DUR = {'film': 18.8, 'calm': 14.2, 'room': LOOP * 3, 'home': 6.5}[MODE]; N = int(SR * DUR); R = np.random.default_rng(7); mix = np.zeros((N, 2)); wet = np.zeros((N, 2))
def tt(d): return np.arange(int(SR * d)) / SR
def band(x, lo, hi):
    f = np.fft.rfftfreq(len(x), 1 / SR); return np.fft.irfft(np.fft.rfft(x) / np.sqrt((1 + (lo / np.maximum(f, 1)) ** 6) * (1 + (f / hi) ** 6)), len(x))
def noise(d, lo, hi): x = band(R.standard_normal(int(SR * d)), lo, hi); return x / (np.abs(x).max() + 1e-9)
def add(x, t, v, pan=0., rev=.3):
    i = int(t * SR)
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
TUNE = [(0, 76), (1, 72), (2, 69), (3, 70), (4, 76), (5, 72), (6, 75), (7, 69)]   # E C A Bb | E C Eb A
LOW = [33, 33, 29, 28]   # A A F E
def beat(t0, n, first=0, full=99):
    for i in range(n):
        t = t0 + i * B; add(kick(), t, .62, 0, .08); add(kick(), t + B * .27, .36, 0, .08)   # a heartbeat, as a kick drum
        if i % 2: add(knock(), t, .2, .25, .55)
        add(tick(), t + B * .5, .07, -.3, .25)
        if i >= full: add(tick(), t + B * .25, .05, .4, .25); add(tick(), t + B * .75, .06, .4, .25)
        m = LOW[((i + first) // 4) % 4]; add(bass(m), t, .34, 0, .1); add(bass(m + (12 if i % 4 == 3 else 0), .3), t + B * .5, .2, 0, .1)
if MODE == 'film':
    add(strings([33, 45, 52], 4.1, 1.2, .15, 500), 0, .3, 0, .4)
    for i, (k, m) in enumerate(TUNE[:5]): add(box(m), .28 + i * B, .17, -.25 + .12 * i, .8)
    for t in (.4, 1.05): add(step(), t, .26, .1, .8)                                   # yours
    add(clunk(), 1.95, .4, 0, 1.); add(clunk(), 2.2, .2, .2, 1.)
    for t, v in ((2.4, .12), (2.7, .17), (2.98, .22), (3.24, .28)): add(step(), t, v, -.8, .9)   # not yours
    add(clunk(), 3.5, .6, 0, 1.2); add(box(70, 2), 3.72, .12, .5, 1.2); add(swell(.75), 3.58, .34, 0, .3)   # the dark: one wrong note
    add(boom(), 4.34, .85, 0, .4); add(clunk(), 4.34, .5, 0, .8); add(strings([57, 58, 63, 69, 70], 1.5, .01, 1.2, 2600), 4.34, .62, 0, .8)   # lights
    beat(4.34, 12, 0, 8)
    for i in range(12):                                                                # the tune over the beat, then higher
        k, m = TUNE[i % 8]; add(box(m + (12 if i >= 8 else 0)), 4.34 + (i + (0 if i else 1.0)) * B, .15 if i else 0, (-1) ** i * .35, .7)
    add(strings([45, 52, 60], 3.3, 1, 1, 800), 6.2, .22, .2, .5); add(strings([41, 48, 57], 2.7, .8, .8, 1000), 9.1, .28, -.2, .5)
    add(strings([64, 65, 70, 71], 1.65, 1.5, .03, 2400), 11.5, .6, 0, .7)               # somebody is behind you
    add(clunk(), 12.12, .2, 0, .8); add(breath(.8), 12.35, .2, -.9, .15); add(swell(.62, 500, 5000), 12.6, .34, 0, .2)
    add(boom(), 13.22, .62, 0, .5); add(noise(.16, 500, 5000) * np.exp(-tt(.16) * 34), 13.22, .5, 0, .6); add(noise(.1, 900, 6000) * np.exp(-tt(.1) * 50), 13.33, .25, .2, .5)
    add(noise(1., 200, 1300) * np.sin(np.pi * tt(1.)) ** 2, 13.6, .1, 0, .4)
    for i, m in enumerate((69, 73, 76, 81, 76, 73, 76)): add(box(m, 3), 14.49 + i * B, .16, (-1) ** i * .3, .8)   # the same box, and now it is in a major key
    add(strings([45, 52, 57, 61], 4.4, 1.2, 1.4, 900), 14.4, .34, 0, .5)
    for i in range(22): add(key(), 14.9 + i * B / 8, R.uniform(.07, .12) * (1.35 if i % 4 == 0 else 1), .2, .2)   # typing, in time
    add(boom(), 16.45, .3, 0, .4); add(knock(), 16.45, .5, .2, .6)                      # the stamp
    add(fade(noise(1.2, 500, 2600), .3, .5), 17.2, .05, 0, .2)
elif MODE == 'calm':
    add(strings([33, 45, 52], 10.5, 2, 2, 500), 0, .26, 0, .4); add(strings([45, 52, 57, 61], 5, 1.5, 2, 800), 9.2, .28, 0, .5)
    for i in range(9): add(box(TUNE[i % 8][1], 3), .6 + i * B * 1.5, .12, (-1) ** i * .3, .8)
    for i, m in enumerate((69, 73, 76, 81)): add(box(m, 3), 9.9 + i * B * 1.2, .13, (-1) ** i * .3, .8)
elif MODE == 'room':   # three identical turns; the page loops the middle one, so the seam can't be heard
    for r in range(4):
        z = (r - .0) * LOOP
        add(strings([33, 45, 52], LOOP + 2, 2, 2, 420), z, .24, 0, .4); add(strings([41, 48], 6 * B, 2, 2, 420), z + 8 * B, .12, .2, .4)
        for k, m in ((1, 69), (4, 72), (5, 76), (9, 69), (12, 70), (13, 69)): add(box(m, 3.4), z + k * B, .07, (-1) ** k * .4, .9)
        for k in range(0, 16, 4): add(kick(), z + k * B, .2, 0, .1); add(kick(), z + (k + .3) * B, .11, 0, .1)
else:
    add(strings([45, 52, 57, 61, 64], 6, .5, 3, 1000), 0, .36, 0, .5)
    for i, m in enumerate((69, 73, 76, 81, 85)): add(box(m, 3), .1 + i * B * .5, .17, (-1) ** i * .3, .8)
L = int(SR * 2.6); ir = np.stack([band(R.standard_normal(L), 140, 3600) for _ in '12'], 1) * np.exp(-np.arange(L) / SR * 2.4)[:, None]; ir /= np.sqrt((ir ** 2).sum(0)); n = N + L   # a long concrete corridor
mix += np.stack([np.fft.irfft(np.fft.rfft(wet[:, c], n) * np.fft.rfft(ir[:, c], n), n)[:N] for c in (0, 1)], 1) * .9
mix = np.tanh(mix * 1.25); mix *= .89 / np.abs(mix).max()
if MODE != 'room': mix[-int(.6 * SR):] *= np.linspace(1, 0, int(.6 * SR))[:, None]
w = wave.open(sys.argv[1], 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype('<i2').tobytes()); w.close()
print(MODE, round(N / SR, 2), 's, dB each second', [round(20 * np.log10(np.sqrt((mix[i:i + SR] ** 2).mean()) + 1e-6)) for i in range(0, N - SR // 2, SR)])
