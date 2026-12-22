// How long does a night last? Plays whole games with the real night_ and holds_ (Code.gs), and people who miss a call now and then.
//   node night.js [players] [keys] [turns] [seconds a turn] [shape] [games]      e.g. node night.js 96 80 340 8 KEY 200
const { world } = require('./setup'); console.log = (l => (...x) => /^Ready: /.test(x[0]) || l(...x))(console.log);
const [N = 96, KEYS = 80, TURNS = 340, EVERY = 8, SHAPE = 'KEY', GAMES = 200] = process.argv.slice(2).map((x, i) => i === 4 ? x : Number(x)), MISS = .04, THREE = .375;   // the real deal: 36 of 96 people have three cards, the rest two
const w = world(3), f = w.app.ctx; w.app.begin(); const cells = { KEY: [1, 2, 3, 6, 8, 11, 13, 17, 22, 23], CROSS: [0, 4, 6, 8, 16, 18, 20, 24], FRAME: [0, 1, 2, 3, 4, 5, 9, 10, 14, 15, 19, 20, 21, 22, 23, 24] }[SHAPE];
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const card = () => { const c = [0, 1, 2, 3, 4].map(k => shuffle(Array.from({ length: 15 }, (_, i) => k * 15 + i + 1)).slice(0, 5)); return Array.from({ length: 25 }, (_, i) => i === 12 ? 0 : c[i % 5][Math.floor(i / 5)]); };
const won = [], kinds = {};
for (let g = 0; g < GAMES; g++) {
  const night = f.night_(TURNS, SHAPE), P = Array.from({ length: N }, (_, i) => Array.from({ length: i < N * THREE ? 3 : 2 }, () => ({ c: card(), on: new Set() }))), out = P.map(() => 0), at = [];
  night.forEach(x => { if (typeof x === 'string') kinds[x[0]] = (kinds[x[0]] || 0) + 1; });
  for (let t = 0; t < night.length && at.length < KEYS; t++) for (const p of shuffle(P.map((_, i) => i))) {
    if (out[p] || at.length >= KEYS) continue; const x = night[t];
    for (const k of P[p]) { if (typeof x !== 'string') [].concat(x).forEach(n => { const i = k.c.indexOf(n); if (i >= 0 && Math.random() > MISS) k.on.add(i); }); else if (x[0] === 'O') k.on.add(+x.slice(1)); else if (x[0] === 'C') [0, 1, 2, 3, 4].forEach(c => k.on.delete(+x[1] * 5 + c)); }
    if (P[p].some(k => cells.every(i => k.on.has(i)))) { out[p] = 1; at.push(t + 1); }
  }
  won.push(at);
}
const min = t => (t * EVERY / 60).toFixed(1), mid = (a, q) => a.sort((x, y) => x - y)[Math.floor(q * (a.length - 1))], ends = won.map(a => a.length >= KEYS ? a[KEYS - 1] : TURNS);
console.log(N + ' players, ' + KEYS + ' keys, ' + TURNS + ' turns of ' + EVERY + ' s, ' + SHAPE + ', ' + GAMES + ' games');
console.log('  ends after ' + min(ends.reduce((a, b) => a + b) / GAMES) + ' min on average (8 in 10 games: ' + min(mid(ends, .1)) + ' to ' + min(mid(ends, .9)) + '), never past ' + min(TURNS));
console.log('  key 1 at ' + min(mid(won.map(a => a[0] || TURNS), .5)) + ', ' + [.25, .5, .75].map(q => 'key ' + Math.ceil(KEYS * q) + ' at ' + min(mid(won.map(a => a[Math.ceil(KEYS * q) - 1] || TURNS), .5))).join(', ') + ' min; all keys gone in ' + Math.round(won.filter(a => a.length >= KEYS).length / GAMES * 100) + '% of games');
console.log('  a night has about ' + ['C', 'O', 'T'].map(k => Math.round((kinds[k] || 0) / GAMES) + ' ' + { C: 'wiped rows', O: 'open doors', T: 'crossed lines' }[k]).join(', '));
