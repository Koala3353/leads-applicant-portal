/* All the sound. The music is made in code ahead of time (sound/make.py), everything small is made here as it happens.
   Nothing plays before a tap, and the choice is remembered. */
import { RING } from './corridor.js';
import { bell } from './bell.js';
const KEY = 'leads-room-sound', LOOPS = { lobby: [80.64, .42], game: [120.96, .38] }, PAD = .5;   // [seconds, loudness]; each loop has .5 s to spare at both ends
const hz = m => 440 * 2 ** ((m - 69) / 12);
const TUNE = { L: [57, 62], E: [62, 67], A: [64, 69], D: [67, 74], S: [69, 76] };   // every column has its own two notes, so you can hear where to look. They're one five-note scale, so none of them fights the music
export const sound = {
  on: false, ac: null, buf: {}, bed: null, want: '', call: null,
  get muted() { try { return localStorage.getItem(KEY) === 'off'; } catch (e) { return false; } },
  set(v, keep) {
    this.on = v; if (keep) try { localStorage.setItem(KEY, v ? 'on' : 'off'); } catch (e) { /* only for this visit, then */ }
    if (v) this.start();
    if (!v) { this.hush(.05); this.hang(); } else if (this.want) this.music(this.want);
  },
  start() { try { this.ac = this.ac || new (window.AudioContext || window.webkitAudioContext)(); const p = this.ac.resume(); if (p && p.catch) p.catch(() => {}); if (!this.out) { this.mix = this.ac.createDynamicsCompressor(); this.mix.connect(this.ac.destination); this.out = this.ac.createGain(); this.out.gain.value = 1.5; this.out.connect(this.mix); } } catch (e) { this.ac = null; } },
  /** Will the browser let us make a sound yet? Most say no until somebody has tapped the page. Call it straight from the tap: some browsers stop counting it as one after an await */
  async allowed() { this.start(); for (let i = 0; this.ac && this.ac.state !== 'running' && i < 24; i++) await new Promise(r => setTimeout(r, 25)); return !!this.ac && this.ac.state === 'running'; },
  get live() { return this.on && this.ac; },
  async load(n) { return this.buf[n] = this.buf[n] || fetch('sound/' + n + '.m4a').then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => this.ac.decodeAudioData(b)).catch(() => { delete this.buf[n]; return null; }); },
  /** lobby or game under everything, swapped gently; '' for silence */
  async music(n) {
    this.want = n; if (!this.live || (this.bed && this.bed.n === n)) return; this.hush(.5); if (!n) return;
    const b = await this.load(n); if (!b || !this.live || this.want !== n || this.bed) return;
    const s = this.ac.createBufferSource(), g = this.ac.createGain(); s.buffer = b; s.loop = true; s.loopStart = PAD; s.loopEnd = PAD + LOOPS[n][0]; g.gain.value = 0; g.gain.setTargetAtTime(LOOPS[n][1], this.ac.currentTime, 1.4); s.connect(g).connect(this.mix); s.start(0, PAD); this.bed = { n, s, g };
    for (const k in LOOPS) if (k !== n) delete this.buf[k];   // two minutes of music is about 45 MB once unpacked, so phones only hold one at a time
  },
  hush(k = .3) { const b = this.bed; this.bed = null; if (b) { b.g.gain.cancelScheduledValues(this.ac.currentTime); b.g.gain.setTargetAtTime(0, this.ac.currentTime, k); b.s.stop(this.ac.currentTime + k * 6); } },
  async once(n, v = .8) { this.want = ''; this.hush(.35); if (!this.live) return; const b = await this.load(n); if (!b || !this.live) return; const s = this.ac.createBufferSource(), g = this.ac.createGain(); s.buffer = b; g.gain.value = v; s.connect(g).connect(this.mix); s.start(); },
  /** a place to the left or right, moving from a to b (-1 to 1) in len seconds */
  side(a, b, len) { if (!this.live) return null; const p = this.ac.createStereoPanner && this.ac.createStereoPanner(); if (!p) return this.out; const t = this.ac.currentTime; p.pan.setValueAtTime(a, t); p.pan.linearRampToValueAtTime(b, t + len); p.connect(this.out); return p; },
  tone(f, at, len, v, type = 'sine', to = f, dest = this.out) {
    if (!this.live) return; const t = this.ac.currentTime + at, o = this.ac.createOscillator(), g = this.ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(dest); o.start(t); o.stop(t + len + .02);
  },
  hiss(freq, q, at, len, v, pow = 3, dest = this.out) {
    if (!this.live) return; const n = Math.ceil(this.ac.sampleRate * len), b = this.ac.createBuffer(1, n, this.ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** pow;
    const s = this.ac.createBufferSource(), f = this.ac.createBiquadFilter(), g = this.ac.createGain(); s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.value = v; s.connect(f).connect(g).connect(dest); s.start(this.ac.currentTime + at);
  },
  strike(v, to = this.out) { if (!this.brass) { const b = bell(this.ac.sampleRate, RING.bursts); this.brass = this.ac.createBuffer(1, b.length, this.ac.sampleRate); this.brass.getChannelData(0).set(b); } const s = this.ac.createBufferSource(), g = this.ac.createGain(); s.buffer = this.brass; g.gain.value = v; s.connect(g).connect(to); s.start(); return s; },
  ring() { if (this.live) this.strike(.1); },   // once, when the game is about to start
  /** The phone by the bed, until hang(). clock() is where the picture is in its ring, in seconds, so the bell and the shaking stay together; each() runs with every ring */
  phone(clock, each, inside) {   // inside = false: they're still out in the hall, so it comes through a door until closer()
    if (!this.live || this.call) return; const g = this.ac.createGain(), f = this.ac.createBiquadFilter(), c = this.call = { g, f, at: performance.now() }; f.type = 'lowpass'; f.Q.value = .3; f.frequency.value = inside ? 16000 : 620; g.connect(f).connect(this.out); g.gain.value = inside ? .7 : .55; if (inside) g.gain.setTargetAtTime(1, this.ac.currentTime + .2, .8);
    const next = () => { if (this.call !== c) return; const k = clock() % RING.every; if (k < .25 && !document.hidden) { c.s = this.strike(.36, g); each(); } c.t = setTimeout(next, (RING.every - k) * 1000 + 15); }; next();
  },
  /** the door between them and the phone comes open */
  closer() { const c = this.call; if (!c) return; const t = this.ac.currentTime; c.f.frequency.setTargetAtTime(16000, t + .1, .35); c.g.gain.setTargetAtTime(1, t + .1, .5); },
  latch() { this.hiss(1300, 2, 0, .05, .5); this.hiss(480, 1.4, .06, .09, .6); for (let i = 0; i < 15; i++) this.hiss(430 + i * 16 + Math.sin(i * 1.9) * 80, 14, .2 + i * (.05 - i * .0008), .06, 1.1, 2); },
  hang() { const c = this.call; this.call = null; if (!c) return; clearTimeout(c.t); c.g.gain.cancelScheduledValues(this.ac.currentTime); c.g.gain.setTargetAtTime(0, this.ac.currentTime, .03); if (c.s) c.s.stop(this.ac.currentTime + .3); },
  lift() { this.hiss(1500, .8, 0, .06, .5); this.hiss(320, 1, .05, .16, .9); this.hiss(2400, .5, .3, 1.6, .05, 1); this.tone(425, .35, .5, .02); },
  dial() { [[697, 1336], [770, 1209], [852, 1477], [941, 1336]].forEach((p, i) => p.forEach(f => this.tone(f, i * .11, .09, .05))); },
  room(col, at = 0) { this.hiss(180, .8, at, .34, .5); this.hiss(700, 1, at + .02, .09, .1); (TUNE[col] || TUNE.L).forEach((m, i) => { const f = hz(m + 12); this.tone(f, at + .18 + i * .3, 2.8, .1); this.tone(f * 2.005, at + .18 + i * .3, 1.3, .03); this.tone(f * 5.4, at + .18 + i * .3, .1, .008); }); },
  /** Somebody got a key: feet running past with a ring of keys, and the floor of the music dropping out for a second. big = it was one of the last ones */
  taken(k, big) {
    if (!this.live) return; for (let r = 0; r < k; r++) { const d = r % 2 ? -1 : 1, p = this.side(-.9 * d, .9 * d, 1.3); for (let i = 0; i < 7; i++) { const t = r * .55 + i * .17, v = 1.5 * Math.sin((i + 1) / 8 * Math.PI); this.hiss(150, 1.1, t, .11, v, 3, p); this.hiss(900, .8, t, .04, v * .16, 3, p); for (let j = 0; j < 2; j++) this.tone(2900 + Math.random() * 2600, t + .03 + j * .05, .22, .02 + v * .035, 'triangle', undefined, p); } }
    this.tone(98, 0, 1.5, .2, 'triangle', 41); [62, 65, 69].forEach((m, i) => this.tone(hz(m), .05 + i * .02, 2.4, .035, 'triangle')); if (big) this.toll(.5);
  },
  /** two steps in the hall, right outside: somebody else is getting close */
  steps() { if (!this.live) return; const p = this.side(.5, .2, 1); [0, .42].forEach((t, i) => { this.hiss(150, 1.1, t, .12, .8 - i * .15, 3, p); this.hiss(900, .8, t, .04, .11, 3, p); }); this.hiss(520, 9, .8, .3, .22, 2, p); },
  toll(at = 0) { [[1, .16, 5], [2.01, .09, 3.6], [2.76, .06, 2.6], [5.4, .025, 1.2]].forEach(([m, v, d]) => this.tone(147 * m, at, d, v)); },
  /** the sign going on the handle: a card on a brass knob, swinging */
  sign() { this.hiss(1100, 1.2, 0, .07, .6); this.tone(520, .02, .5, .05, 'triangle'); [.34, .62, .86, 1.06].forEach((t, i) => this.hiss(1500 - i * 120, 1.6, t, .06, .3 - i * .06)); [62, 69, 74].forEach((m, i) => this.tone(hz(m), .25 + i * .16, 3, .05)); },
  /** Oversight's cart coming up the hall, a row being redacted, a door left open, two feeds, a report, a correction, two rows trading places, the signal going (and 'back'), a clearance pass, curfew */
  happen(what) {
    if (!this.live) return;
    if (what === 'W') { const p = this.side(.9, .15, 7); for (let i = 0; i < 8; i++) { const v = .03 + i * .011, t = i * .82; this.tone(980, t, .3, v, 'triangle', 1420, p); this.tone(1420, t + .36, .26, v * .8, 'triangle', 1040, p); this.hiss(2300, .7, t + .1, .18, .06 + i * .02, 2, p); this.hiss(170, 1, t + .41, .13, .2 + i * .07, 3, p); } this.tone(87, 0, 7, .06, 'triangle', 92); }
    if (what === 'C') { const p = this.side(.4, -.9, 3); for (let i = 0; i < 9; i++) { this.hiss(2700 + Math.sin(i * 2.3) * 300, 6, .04 + i * .055, .08, .9, 2, p); this.tone(2050 + Math.sin(i * 1.7) * 130, .04 + i * .055, .09, .016, 'triangle', undefined, p); } this.hiss(210, 1.1, .78, .14, 1.5, 3, p); this.tone(82, .78, .3, .24, 'triangle', 44, p); for (let i = 0; i < 4; i++) this.tone(1420, 1.4 + i * .7, .28, .06 - i * .011, 'triangle', 1000, p); this.tone(123, .1, 1.7, .14, 'triangle', 62); }
    if (what === 'O') { this.hiss(1300, 2, 0, .05, .5); this.hiss(500, 1.4, .06, .08, .5); for (let i = 0; i < 26; i++) this.hiss(520 + i * 17 + Math.sin(i * 1.9) * 90, 14, .25 + i * (.055 - i * .0007), .06, 1.5, 2); [62, 69, 74, 78].forEach((m, i) => this.tone(hz(m), 1.1 + i * .13, 3, .05)); }
    if (what === 'T') { this.hiss(2600, .4, 0, 1.1, .16, 1); [[697, 1336], [770, 1477], [1209, 941]].forEach((d, i) => d.forEach(f => this.tone(f, .12 + i * .24, .2, .035, 'square', f * .98))); this.tone(425, .9, .7, .03); this.tone(431, .9, .7, .03); }
    if (what === 'N') { const p = this.side(-.5, -.3, 4); [0, .2, .4, 1.15, 1.35, 1.6, 1.8].forEach((t, i) => { this.hiss(120, 1.3, t, .16, 1.7 + (i % 3) * .3, 3, p); this.tone(74, t, .22, .2, 'triangle', 46, p); }); for (let i = 0; i < 9; i++) this.tone(150 + Math.random() * 90, 2.2 + i * .17, .16, .045, 'triangle', 130 + Math.random() * 60, p); }   // a fist on the wall, then somebody talking through it
    if (what === 'U') { this.hiss(3000, .8, 0, .2, .34, 1); this.hiss(2300, .8, .24, .22, .34, 1); this.tone(311, .5, .34, .09, 'triangle', 294); this.tone(220, .86, .8, .1, 'triangle', 196); }
    if (what === 'S') { [[-.8, .3, 0], [.8, -.3, .5]].forEach(([a, b, at]) => { const p = this.side(a, b, 2); for (let i = 0; i < 12; i++) this.hiss(1500 + Math.sin(i * 1.7) * 380 + at * 500, 7, at + i * .07, .08, 1.1, 2, p); this.tone(880 - at * 300, at + .95, .4, .06, 'triangle', undefined, p); this.hiss(400, 1.2, at + .95, .1, .8, 3, p); }); }
    if (what === 'B') { this.hiss(300, 1, 0, .14, 1.3); this.tone(118, 0, 1.9, .2, 'sawtooth', 26); this.tone(236, .02, 1.5, .06, 'triangle', 40); this.tone(41, 1.4, 5, .12, 'triangle', 39); }
    if (what === 'back') { this.hiss(420, 1, 0, .1, 1); this.hiss(900, 1, .12, .06, .6); this.tone(34, .1, 1.1, .12, 'sawtooth', 118); }
    if (what === 'M') { const p = this.side(-.3, 0, 2); this.hiss(1900, .7, 0, .5, .5, .8, p); for (let i = 0; i < 7; i++) this.tone(2300 + (i * 733) % 2100, .42 + i * .07, .5, .05 - i * .005, 'triangle', undefined, p); [62, 69, 74, 81].forEach((m, i) => this.tone(hz(m), .9 + i * .16, 3.4, .055)); }
    if (what === 'L') { this.toll(); this.toll(1.7); this.toll(3.4); this.tone(73, 0, 6, .12, 'triangle', 55); }
  },
  /** A heartbeat under the music. v = 0 (none) to 1 (as fast as it gets) */
  pulse(v) {
    this.beat = v; if (v < .05 || this.beating) return; this.beating = true;
    const go = () => { const h = this.beat; if (!(h >= .05)) { this.beating = false; return; } if (this.live && !document.hidden) { const a = .1 + .2 * h; this.tone(105, 0, .19, a, 'triangle', 48); this.hiss(110, 1.2, 0, .1, a * 1.3); this.tone(88, .23, .16, a * .66, 'triangle', 44); } setTimeout(go, 60000 / (54 + 62 * h)); }; go();
  },
  plug() { this.hiss(900, .7, 0, .03, .16, 1); this.hiss(3400, 1.2, .05, .02, .12, 1); this.hiss(1500, .8, .09, .035, .12, 1); },   // a jack going in
  pencil() { for (let i = 0; i < 5; i++) this.hiss(2600 + Math.random() * 1400, .9, i * .055, .07, .11, 1); },
  line() { [69, 74, 78].forEach((m, i) => this.tone(hz(m + 12), i * .09, .9, .07)); },
  still() { this.hiss(1900, .4, 0, .5, .16, 1); this.tone(150, 0, .32, .16, 'sawtooth', 92); }
};
document.addEventListener('visibilitychange', () => { if (sound.ac) document.hidden ? sound.ac.suspend() : sound.on && sound.ac.resume(); });
