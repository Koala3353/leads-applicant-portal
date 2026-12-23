/* The practice round: a made-up night on this device, answering the way the real service does (room-call-api/Code.gs). Nothing here is sent anywhere,
   and its keys open nothing. It's shorter and kinder than the real one: one of everything happens, and the rooms you need come up more often. */
import { SHAPES, WHOLE, FREE, COLUMN, FLOOR_KEYS, holds } from './rules.js';
const any = n => Math.floor(Math.random() * n), shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = any(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const card = () => { const cols = [0, 1, 2, 3, 4].map(c => shuffle(Array.from({ length: COLUMN }, (_, i) => c * COLUMN + i + 1)).slice(0, 5)); return Array.from({ length: 25 }, (_, i) => i === FREE ? 0 : cols[i % 5][Math.floor(i / 5)]); };
const MAX = 96, KEYS = 16, LAST = 58, GOES = [12, 17, 21, 26, 31, 37, 43, 50, 57, 64, 72];   // the turns when somebody else finishes. There are always a few left for you
const PLAN = { 5: 'O', 9: 'C', 14: 'N', 19: 'S', 23: 'T', 29: 'B', 36: 'M', 41: 'U', 47: 'C', 52: 'O', [LAST]: 'L' };
export function practice() {
  const every = 5, shape = 'KEY', cells = SHAPES[shape].cells, cards = [card(), card()], out = [], recent = [], start = Date.now() + 1500, id = 'P' + start; let codes = null, sign = null, pairs = 0;
  const heard = n => { recent.push(n); if (recent.length > 14) recent.shift(); return n; };
  const room = () => {   // more than half of them are ones you need
    const i = sign ? sign.card - 1 : 0, h = holds(cards[i], out, sign ? sign.turn : 0), want = (sign ? WHOLE : cells).filter(k => !h.on[k]).map(k => h.card[k]).filter(n => !recent.includes(n)); let n = Math.random() < .58 && want.length ? want[any(want.length)] : 0;
    while (!n || recent.includes(n)) n = 1 + any(COLUMN * 5); return heard(n);
  };
  function turn() {   // made up as it goes, so it can follow what you choose
    const t = out.length, what = PLAN[t]; if (t > LAST) return out.push([room(), room()]); if (pairs) { pairs--; return out.push([room(), room()]); }
    if (what === 'C') return out.push('W', 'C' + any(5)); if (what === 'O') return out.push('O' + cells[any(cells.length)]); if (what === 'S') return out.push('S' + shuffle([0, 1, 3, 4]).slice(0, 2).sort().join(''));
    if (what === 'N') { let n = 0; while (!n || [n - 1, n, n + 1].some(x => recent.includes(x))) n = 2 + any(COLUMN * 5 - 2); return out.push('N', [n - 1, n, n + 1].map(heard)); }
    if (what === 'U') return out.push('U' + recent[recent.length - 3]); if (what === 'T') pairs = 3; out.push(what || room());
  }
  const state = () => {
    const n = Date.now() < start ? 0 : Math.min(MAX, Math.floor((Date.now() - start) / (every * 1000)) + 1); while (out.length < n) turn();
    return { ok: true, now: Date.now(), game: id, phase: n ? codes || Date.now() > start + MAX * every * 1000 ? 'over' : 'live' : 'soon', start, every, max: MAX, shape, calls: out.slice(0, n), left: KEYS - GOES.filter(t => t <= n).length - (codes ? codes.length : 0), of: KEYS, close: Math.max(0, GOES.filter(t => t > n && t <= n + 9).length - (n < 4 ? 1 : 0)), going: (n > 24 && n < 57 ? 1 : 0) + (sign && !codes ? 1 : 0), openAll: 0, ...(sign && { sign }), ...(codes && { code: codes[0], codes }) };
  };
  return async o => {
    await new Promise(r => setTimeout(r, 120 + Math.random() * 200)); const s = state();
    if (o.do === 'open') return { ...s, file: 'Practice', cards };
    if (o.do !== 'claim' && o.do !== 'stay') return s;
    const goal = o.all ? WHOLE : cells, from = sign && sign.card === o.card ? sign.turn : 0; let at = 0;
    for (let n = s.calls.length; n >= Math.max(1, s.calls.length - 2) && !at; n--) { const T = s.calls.slice(0, n), { on } = holds(cards[o.card - 1], T, from); if (goal.filter(i => !on[i]).length <= (T.includes('M') ? 1 : 0)) at = n; }
    if (!at) return { ok: false, code: 'false', wait: 3000 };
    if (o.do === 'stay') { sign = sign || { card: o.card, turn: at }; return state(); }
    codes = Array.from({ length: o.all ? FLOOR_KEYS : 1 }, () => 'PRACTICE'); return { ...state(), won: true };
  };
}
