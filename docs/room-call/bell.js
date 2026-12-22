/* The hotel phone's bell, worked out sample by sample: a clapper swinging between two small brass gongs inside a wooden box, in a room with a long
   hall outside. One whole ring (both bursts of RING in corridor.js) and the time it takes to die away. No recording, nothing to load. */
const GONGS = [905, 1130], PARTS = [[1, 1, 1.5], [2.32, .42, .8], [3.93, .16, .4], [6.1, .05, .2]], BEAT = 1 / 34;   // [times the lowest note, loudness, seconds to die away], and the time between two hits
export function bell(rate, bursts, tail = 1.9) {
  const n = Math.ceil(rate * (bursts[bursts.length - 1][1] + tail)), out = new Float32Array(n), hits = [new Float32Array(n), new Float32Array(n)];
  let odd = 0; for (const [a, b] of bursts) for (let t = a, i = 0; t < b; t += BEAT * (1 + .05 * Math.sin(i * 2.4)), i++) hits[odd ^= 1][Math.floor(t * rate)] = Math.min(1, .3 + i * .09) * (1 + .12 * Math.sin(i * 1.7));   // the clapper needs a few swings to get going
  GONGS.forEach((f, g) => PARTS.forEach(([k, v, d]) => {
    for (const off of [-.0011, .0011]) {   // no gong is perfectly round, so every note is two notes that slowly beat
      const w = 2 * Math.PI * f * k * (1 + off) / rate, r = Math.exp(-6.9 / (d * rate)), c = 2 * r * Math.cos(w), s = Math.sin(w) * v, x = hits[g]; let y1 = 0, y2 = 0;
      for (let i = 0; i < n; i++) { const y = c * y1 - r * r * y2 + x[i] * s; y2 = y1; y1 = y; out[i] += y; }
    }
  }));
  const dry = out.slice(), room = new Float32Array(n);   // the room and the hall: four echoes that feed themselves, each a little duller every time round
  for (const [ms, back] of [[43.7, .8], [53.1, .77], [61.3, .74], [71.9, .71]]) { const d = Math.round(ms * rate / 1000), e = new Float32Array(n); let low = 0; for (let i = d; i < n; i++) { low += .38 * (e[i - d] - low); e[i] = dry[i - d] + back * low; room[i] += e[i]; } }
  let low = 0, top = 0; const soft = 1 - Math.exp(-2 * Math.PI * 3000 / rate), end = Math.round(rate * .25);
  for (let i = 0; i < n; i++) { low += soft * (dry[i] + .3 * room[i] - low); out[i] = low * Math.min(1, (n - i) / end); top = Math.max(top, Math.abs(out[i])); }
  for (let i = 0; i < n; i++) out[i] /= top; return out;
}
