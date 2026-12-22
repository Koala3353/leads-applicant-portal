// How long does a night last, and is the whole floor worth going for? Plays whole games with the real night_ and holds_ (Code.gs), and people who miss a call now and then.
//   node night.js [players] [keys] [turns] [seconds a turn] [shape] [games] [share who go for the whole floor]      e.g. node night.js 96 80 450 8 KEY 200 .25
const { world } = require('./setup'), { CELLS } = require('./mock'); console.log = (l => (...x) => /^Ready: /.test(x[0]) || l(...x))(console.log);
const [N = 96, KEYS = 80, TURNS = 450, EVERY = 8, SHAPE = 'KEY', GAMES = 200, BOLD = .25] = process.argv.slice(2).map((x, i) => i === 4 ? x : Number(x)), MISS = .06, THREE = .375, SETTLE = 8;   // the real deal: 36 of 96 people have three cards, the rest two. SETTLE = with this many keys left, the bold ones take one
const WHOLE = [...Array(25).keys()].filter(i => i !== 12), w = world(3), f = w.app.ctx; w.app.begin(); const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const card = () => f.newCard_({}).split(',').map(Number), swap = (l, a, b) => { for (let i = 0; i < 5; i++) [l[a + i], l[b + i]] = [l[b + i], l[a + i]]; },
  hear = (k, x, sign) => {   // one turn on one card, the same as holds_ but without starting over every time (checked against it whenever somebody finishes)
    if (typeof x !== 'string') return [].concat(x).forEach(n => { const i = k.at.indexOf(n); if (i >= 0) k.on[i] = true; }); if (x[0] === 'O') { k.on[+x.slice(1)] = true; return; } if (sign) return;
    if (x[0] === 'C') for (let i = x[1] * 5; i < x[1] * 5 + 5; i++) k.on[i] = i === 12; else if (x[0] === 'U') { const i = k.at.indexOf(+x.slice(1)); if (i >= 0) k.on[i] = false; } else if (x[0] === 'S') { swap(k.at, x[1] * 5, x[2] * 5); swap(k.on, x[1] * 5, x[2] * 5); }
  }, kinds = {}, sum = { tried: 0, floor: 0, settled: 0, none: 0, wait: 0, winners: 0 }, won = [];
for (let g = 0; g < GAMES; g++) {
  const night = f.night_(TURNS, SHAPE), P = Array.from({ length: N }, (_, i) => ({ bold: Math.random() < BOLD, c: Array.from({ length: i < N * THREE ? 3 : 2 }, () => { const c = card(); return { c, at: c.slice(), on: c.map((_, i) => i === 12), deaf: night.map(x => typeof x === 'string' ? x : [].concat(x).filter(() => Math.random() > MISS)) }; }) })), at = [];
  night.forEach(x => { if (typeof x === 'string') kinds[x[0]] = (kinds[x[0]] || 0) + 1; });
  for (let t = 1; t <= night.length && at.length < KEYS; t++) {
    const spare = night.indexOf('M') >= 0 && night.indexOf('M') < t ? 1 : 0, take = (p, k) => { p.won = Math.min(k, KEYS - at.length); for (let i = 0; i < p.won; i++) at.push(t); }, miss = (k, cells, sign) => { if (cells.filter(i => !k.on[i]).length > spare) return true; const on = f.holds_(k.c, k.deaf.slice(0, t), sign); if (on.some((v, i) => v !== k.on[i])) throw new Error('holds_ says something else'); return false; };
    for (const p of shuffle(P.slice())) {
      if (p.won || at.length >= KEYS) continue; for (const k of p.sign ? [p.sign] : p.c) hear(k, k.deaf[t - 1], p.sign);
      if (p.sign) { if (!miss(p.sign, WHOLE, p.turn)) { take(p, 3); sum.floor++; sum.wait += t - p.turn; } else if (KEYS - at.length <= SETTLE) { take(p, 1); sum.settled++; } continue; }
      const k = p.c.find(k => !miss(k, CELLS[SHAPE], 0)); if (!k) continue; if (p.bold && KEYS - at.length > SETTLE) { p.sign = k; p.turn = t; sum.tried++; } else take(p, 1);
    }
  }
  sum.none += P.filter(p => p.sign && !p.won).length; sum.winners += P.filter(p => p.won).length; won.push(at);
}
const min = t => (t * EVERY / 60).toFixed(1), mid = (a, q) => a.sort((x, y) => x - y)[Math.floor(q * (a.length - 1))], ends = won.map(a => a.length >= KEYS ? a[KEYS - 1] : TURNS), avg = k => (sum[k] / GAMES).toFixed(1);
console.log(N + ' players, ' + KEYS + ' keys, ' + TURNS + ' turns of ' + EVERY + ' s, ' + SHAPE + ', ' + GAMES + ' games, ' + Math.round(BOLD * 100) + '% go for the whole floor');
console.log('  ends after ' + min(ends.reduce((a, b) => a + b) / GAMES) + ' min on average (8 in 10 games: ' + min(mid(ends, .1)) + ' to ' + min(mid(ends, .9)) + '), never past ' + min(TURNS));
console.log('  key 1 at ' + min(mid(won.map(a => a[0] || TURNS), .5)) + ', ' + [.25, .5, .75].map(q => 'key ' + Math.ceil(KEYS * q) + ' at ' + min(mid(won.map(a => a[Math.ceil(KEYS * q) - 1] || TURNS), .5))).join(', ') + ' min; all keys gone in ' + Math.round(won.filter(a => a.length >= KEYS).length / GAMES * 100) + '% of games');
if (BOLD) console.log('  the whole floor: ' + avg('tried') + ' people try, ' + avg('floor') + ' make it (after another ' + min(sum.wait / Math.max(1, sum.floor)) + ' min), ' + avg('settled') + ' settle for one key and ' + avg('none') + ' end up with nothing; ' + avg('winners') + ' people win something');
console.log('  a night has about ' + Object.entries({ C: 'wiped rows', O: 'open doors', T: 'crossed lines', N: 'noise complaints', U: 'wrong rooms', S: 'swapped rows', B: 'power cuts', M: 'skeleton key' }).map(([k, v]) => ((kinds[k] || 0) / GAMES).toFixed(0) + ' ' + v).join(', '));
