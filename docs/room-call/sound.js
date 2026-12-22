/* All the sound. The music is made in code ahead of time (sound/make.py), everything small is made here as it happens.
   Nothing plays before a tap, and the choice is remembered. */
import { RING } from './corridor.js';
import { bell } from './bell.js';
const KEY = 'leads-room-sound', LOOPS = { lobby: [80.64, .22], game: [120.96, .15] }, PAD = .5;   // [seconds, loudness]; each loop has .5 s to spare at both ends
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
  start() { try { this.ac = this.ac || new (window.AudioContext || window.webkitAudioContext)(); const p = this.ac.resume(); if (p && p.catch) p.catch(() => {}); if (!this.out) { this.out = this.ac.createDynamicsCompressor(); this.out.connect(this.ac.destination); } } catch (e) { this.ac = null; } },
  /** Will the browser let us make a sound yet? Most say no until somebody has tapped the page. Call it straight from the tap: some browsers stop counting it as one after an await */
  async allowed() { this.start(); for (let i = 0; this.ac && this.ac.state !== 'running' && i < 24; i++) await new Promise(r => setTimeout(r, 25)); return !!this.ac && this.ac.state === 'running'; },
  get live() { return this.on && this.ac; },
  async load(n) { return this.buf[n] = this.buf[n] || fetch('sound/' + n + '.m4a').then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => this.ac.decodeAudioData(b)).catch(() => { delete this.buf[n]; return null; }); },
  /** lobby or game under everything, swapped gently; '' for silence */
  async music(n) {
    this.want = n; if (!this.live || (this.bed && this.bed.n === n)) return; this.hush(.5); if (!n) return;
    const b = await this.load(n); if (!b || !this.live || this.want !== n || this.bed) return;
    const s = this.ac.createBufferSource(), g = this.ac.createGain(); s.buffer = b; s.loop = true; s.loopStart = PAD; s.loopEnd = PAD + LOOPS[n][0]; g.gain.value = 0; g.gain.setTargetAtTime(LOOPS[n][1], this.ac.currentTime, 1.4); s.connect(g).connect(this.out); s.start(0, PAD); this.bed = { n, s, g };
    for (const k in LOOPS) if (k !== n) delete this.buf[k];   // two minutes of music is about 45 MB once unpacked, so phones only hold one at a time
  },
  hush(k = .3) { const b = this.bed; this.bed = null; if (b) { b.g.gain.cancelScheduledValues(this.ac.currentTime); b.g.gain.setTargetAtTime(0, this.ac.currentTime, k); b.s.stop(this.ac.currentTime + k * 6); } },
  async once(n, v = .6) { this.want = ''; this.hush(.35); if (!this.live) return; const b = await this.load(n); if (!b || !this.live) return; const s = this.ac.createBufferSource(), g = this.ac.createGain(); s.buffer = b; g.gain.value = v; s.connect(g).connect(this.out); s.start(); },
  tone(f, at, len, v, type = 'sine', to = f) {
    if (!this.live) return; const t = this.ac.currentTime + at, o = this.ac.createOscillator(), g = this.ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(this.out); o.start(t); o.stop(t + len + .02);
  },
  hiss(freq, q, at, len, v, pow = 3) {
    if (!this.live) return; const n = Math.ceil(this.ac.sampleRate * len), b = this.ac.createBuffer(1, n, this.ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** pow;
    const s = this.ac.createBufferSource(), f = this.ac.createBiquadFilter(), g = this.ac.createGain(); s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.value = v; s.connect(f).connect(g).connect(this.out); s.start(this.ac.currentTime + at);
  },
  strike(v, to = this.out) { if (!this.brass) { const b = bell(this.ac.sampleRate, RING.bursts); this.brass = this.ac.createBuffer(1, b.length, this.ac.sampleRate); this.brass.getChannelData(0).set(b); } const s = this.ac.createBufferSource(), g = this.ac.createGain(); s.buffer = this.brass; g.gain.value = v; s.connect(g).connect(to); s.start(); return s; },
  ring() { if (this.live) this.strike(.1); },   // once, when the game is about to start
  /** The phone by the bed, until hang(). clock() is where the picture is in its ring, in seconds, so the bell and the shaking stay together; each() runs with every ring */
  phone(clock, each) {
    if (!this.live || this.call) return; const g = this.ac.createGain(), c = this.call = { g, at: performance.now() }; g.connect(this.out); g.gain.value = .35; g.gain.setTargetAtTime(1, this.ac.currentTime + .3, 1.6);   // it starts a little way off, so nobody jumps
    const next = () => { if (this.call !== c) return; const k = clock() % RING.every; if (k < .25 && !document.hidden) { c.s = this.strike(.22, g); each(); } c.t = setTimeout(next, (RING.every - k) * 1000 + 15); }; next();
  },
  hang() { const c = this.call; this.call = null; if (!c) return; clearTimeout(c.t); c.g.gain.cancelScheduledValues(this.ac.currentTime); c.g.gain.setTargetAtTime(0, this.ac.currentTime, .03); if (c.s) c.s.stop(this.ac.currentTime + .3); },
  lift() { this.hiss(1500, .8, 0, .06, .5); this.hiss(320, 1, .05, .16, .9); this.hiss(2400, .5, .3, 1.6, .05, 1); this.tone(425, .35, .5, .02); },
  dial() { [[697, 1336], [770, 1209], [852, 1477], [941, 1336]].forEach((p, i) => p.forEach(f => this.tone(f, i * .11, .09, .05))); },
  room(col) { this.hiss(180, .8, 0, .34, .5); this.hiss(700, 1, .02, .09, .1); (TUNE[col] || TUNE.L).forEach((m, i) => { const f = hz(m + 12); this.tone(f, .18 + i * .3, 2.8, .1); this.tone(f * 2.005, .18 + i * .3, 1.3, .03); this.tone(f * 5.4, .18 + i * .3, .1, .008); }); },
  pencil() { for (let i = 0; i < 5; i++) this.hiss(2600 + Math.random() * 1400, .9, i * .055, .07, .11, 1); },
  line() { [69, 74, 78].forEach((m, i) => this.tone(hz(m + 12), i * .09, .9, .07)); },
  still() { this.hiss(1900, .4, 0, .5, .16, 1); this.tone(150, 0, .32, .16, 'sawtooth', 92); }
};
document.addEventListener('visibilitychange', () => { if (sound.ac) document.hidden ? sound.ac.suspend() : sound.on && sound.ac.resume(); });
