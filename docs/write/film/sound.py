"""Sound for the film, made entirely in code: no recordings, nothing to license.    python3 sound.py out.wav [calm]     needs numpy
   Times are film times (film.js). Change a beat there, change it here."""
import sys, wave, numpy as np
SR, DUR = 48000, 18.8; N = int(SR * DUR); R = np.random.default_rng(7); mix = np.zeros((N, 2)); wet = np.zeros((N, 2)); T = np.arange(N) / SR
def band(x, lo, hi):
    f = np.fft.rfftfreq(len(x), 1 / SR); g = 1 / (1 + (lo / np.maximum(f, 1)) ** 6) / (1 + (f / hi) ** 6); return np.fft.irfft(np.fft.rfft(x) * np.sqrt(g), len(x))
def noise(d, lo, hi): x = band(R.standard_normal(int(SR * d)), lo, hi); return x / (np.abs(x).max() + 1e-9)
def tt(d): return np.arange(int(SR * d)) / SR
def add(x, t, v, pan=0., rev=.3):
    i = int(t * SR); x = x[:max(0, N - i)]; st = np.stack([x * np.cos((pan + 1) * np.pi / 4), x * np.sin((pan + 1) * np.pi / 4)], 1) * v; mix[i:i + len(x)] += st; wet[i:i + len(x)] += st * rev
def curve(*k): return np.interp(T, [a for a, _ in k], [b for _, b in k])
def fade(x, a, b): n = len(x); e = np.ones(n); a, b = int(a * SR), int(b * SR); e[:a] = np.linspace(0, 1, a); e[n - b:] *= np.linspace(1, 0, b); return x * e
# the room: a low drone that never quite agrees with itself, mains hum while there is power, air
on = curve((0, 1), (1.95, 1), (1.99, .1), (2.16, .1), (2.2, 1), (3.5, 1), (3.53, 0), (4.33, 0), (4.36, 1), (8.75, 1), (8.79, .4), (8.91, .4), (8.95, 1), (13.2, 1), (13.5, .25), (17.4, .1), (18.6, 0))
hum = sum(np.sin(2 * np.pi * 60 * h * T + h) / h ** 1.1 for h in (1, 2, 3, 5, 8)) * on
drone = sum(np.sin(2 * np.pi * f * T + 3 * np.sin(2 * np.pi * .11 * T + f)) for f in (41.2, 43.7, 61.7, 82.9)) / 4
lvl = curve((0, 0), (.6, .6), (3.4, .9), (3.55, .25), (4.35, 1), (6, .55), (9, .8), (12.3, 1.1), (13.2, 1.2), (13.3, .1), (14.5, .3), (17, .25), (18.6, 0))
add(hum, 0, .022, 0, .1); add(drone * lvl, 0, .2, 0, .1); add(noise(DUR, 120, 900) * lvl, 0, .03, -.3, .5); add(noise(DUR, 2500, 6000) * on, 0, .004, .4, .2)
# strings that are not strings: a cluster that rises while you are being looked at
def cluster(d, f0, f1, v): t = tt(d); g = np.linspace(0, 1, len(t)); return sum(np.sin(2 * np.pi * np.cumsum(f0 * r * (f1 / f0) ** g) / SR + 2 * np.sin(2 * np.pi * (4.7 + r) * t)) for r in (1, 1.059, 1.122, 1.498, 1.587)) / 5 * g ** 2.2 * v
add(fade(cluster(3.2, 520, 610, 1), .5, .02), 10.1, .11, .2, .8); add(fade(cluster(.95, 900, 1500, 1), .1, .01), 12.28, .16, -.2, .8)
# clicks, clunks and hits
def hit(f, d, a=1., n=.4, lo=200, hi=3000): t = tt(d); return (np.sin(2 * np.pi * (f * t + f * .03 * (1 - np.exp(-t * 30)))) * np.exp(-t * 7 / d) + n * noise(d, lo, hi) * np.exp(-t * 26 / d)) * a
def breaker(t, v): add(hit(90, .6, 1, 1.3, 300, 5000), t, v, 0, 1.); add(hit(437, .7, .5, 0), t, v * .5, .2, 1.); add(hit(1180, .4, .4, 0), t + .01, v * .35, -.2, 1.)
def step(t, v, pan): add(hit(70, .22, 1, .7, 90, 700), t, v, pan, .9); add(noise(.05, 900, 3500) * np.exp(-tt(.05) * 70), t + .045, v * .25, pan, .9)
for t in (.35, .95, 1.55): step(t, .26, .05)                                  # yours
add(noise(.03, 1500, 6000) * np.exp(-tt(.03) * 120), .12, .2, .1, .2)            # the torch switch
breaker(1.95, .5); breaker(2.2, .3)
for t, v in ((2.34, .12), (2.62, .16), (2.88, .2), (3.12, .25)): step(t, v, -.8)  # not yours
breaker(3.5, .75)                                                              # the dark
def heart(t, v): add(hit(52, .22, 1, .15, 40, 200), t, v, 0, .1); add(hit(46, .22, .7, .1, 40, 200), t + .2, v, 0, .1)
for t in (3.6, 4.05): heart(t, .5)
def breath(d, up): x = noise(d, 350, 2600) * np.sin(np.pi * np.linspace(0, 1, int(SR * d)) ** (1.6 if up else .6)) ** 2; return x
add(breath(.6, True), 3.68, .13, .75, .25)
# the lights come back and he is looking at you
t = tt(1.6); add(np.sin(2 * np.pi * np.cumsum(34 + 60 * np.exp(-t * 9)) / SR) * np.exp(-t * 2.6), 4.34, .75, 0, .2); breaker(4.33, .9)
t = tt(1.1); add(sum(np.sign(np.sin(2 * np.pi * f * t)) for f in (233, 247, 349, 370, 523, 554)) / 6 * np.exp(-t * 4.2), 4.34, .22, 0, .9); add(noise(.5, 900, 7000) * np.exp(-tt(.5) * 9), 4.34, .22, 0, .8)
add(noise(.45, 1500, 5000) * np.sin(np.linspace(0, np.pi, int(SR * .45))) ** 2, 6.75, .12, .1, .2)   # the pen goes round
for i in range(6): add(noise(.05, 2000, 6000) * np.sin(np.linspace(0, np.pi, int(SR * .05))), 7.2 + i * .065, .07, .1, .2)
add(noise(.09, 250, 1400) * np.exp(-tt(.09) * 40), 9.27, .3, 0, .3); add(noise(.06, 250, 1400) * np.exp(-tt(.06) * 60), 9.42, .2, 0, .3)   # the blink is wet
for t, v in ((8.4, .16), (9.2, .2), (10, .26), (10.75, .32), (11.45, .4), (12.05, .48), (12.6, .6), (13., .7)): heart(t, v)
for i in range(16): add(hit(900 + 40 * i, .05, .6, .8, 1500, 7000), 11.0 + i * .058, .05 + .002 * i, 0, .2)   # the lens winds itself
# somebody is behind you
breaker(12.12, .25); add(breath(.75, True), 12.36, .3, -.9, .15); add(breath(.6, False), 12.98, .22, -.95, .1)
x = noise(.55, 1800, 5200) * (.5 + .5 * np.sign(np.sin(2 * np.pi * 9 * tt(.55)))) * np.hanning(int(SR * .55)); add(x, 12.6, .12, -.9, .2)
add(hit(160, .35, 1, 1.6, 700, 9000), 13.22, .9, 0, .6); add(hit(1500, .12, .5, .6, 2500, 9000), 13.3, .4, .2, .4)   # the shutter
t = tt(1.1); add(noise(1.1, 200, 1800) * np.sin(np.pi * t / 1.1) ** 2, 13.55, .2, 0, .4)                      # through it
add(hit(60, .5, 1, .4), 14.85, .25, 0, .5)
for a, n in ((14.9, 27), (15.7, 27)):                                             # the typewriter, matching the two lines on the order
    for i in range(n): add(hit(1500 + R.uniform(-300, 300), .06, .5, 1, 1200, 7000), a + i * .8 / n + R.uniform(-.006, .006), R.uniform(.1, .17), .15, .25)
add(hit(62, .5, 1.2, 1, 80, 1500), 16.5, .8, .25, .5)                              # the stamp
x = noise(1.3, 700, 4500) * (.55 + .45 * np.sin(2 * np.pi * 17 * tt(1.3))); add(fade(x, .25, .5), 17.15, .1, 0, .2)   # paper feeding
# numbers station, far away, through all of it: W R I T E in Morse
u, at = .085, 4.95; seq = {'W': '.--', 'R': '.-.', 'I': '..', 'T': '-', 'E': '.'}
for ch in 'WRITE':
    for s in seq[ch]: d = u * (3 if s == '-' else 1); add(fade(np.sin(2 * np.pi * 740 * tt(d)), .006, .006), at, .03, -.5, .6); at += d + u
    at += u * 2
if 'calm' in sys.argv:   # reduced motion: only the room, nothing that jumps
    mix[:] = wet[:] = 0; add(fade(drone, 2, 3), 0, .2, 0, .3); add(fade(noise(DUR, 120, 900), 2, 3), 0, .03, -.3, .5)
# a long concrete corridor
L = int(SR * 2.4); ir = np.stack([band(R.standard_normal(L), 90, 4200) for _ in '12'], 1) * np.exp(-np.arange(L) / SR * 2.6)[:, None]; ir /= np.sqrt((ir ** 2).sum(0)); n = N + L
mix += np.stack([np.fft.irfft(np.fft.rfft(wet[:, c], n) * np.fft.rfft(ir[:, c], n), n)[:N] for c in (0, 1)], 1) * .9
mix = np.tanh(mix * 1.5) ; mix *= .89 / np.abs(mix).max(); mix[-int(.4 * SR):] *= np.linspace(1, 0, int(.4 * SR))[:, None]
w = wave.open(sys.argv[1], 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype('<i2').tobytes()); w.close()
print('seconds', N / SR, ' level each second (dB)', [round(20 * np.log10(np.sqrt((mix[i:i + SR] ** 2).mean()) + 1e-6)) for i in range(0, N - SR // 2, SR)])
