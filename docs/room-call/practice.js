/* The practice round: a made-up night on this device, answering the way the real service does (room-call-api/Code.gs). Nothing here is sent anywhere,
   and its key opens nothing. It's shorter and kinder than the real one: one of everything happens, and the rooms you need come up more often. */
import { SHAPES, FREE, holds } from './rules.js';
const any = n => Math.floor(Math.random() * n), shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = any(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const card = () => { const cols = [0, 1, 2, 3, 4].map(c => shuffle(Array.from({ length: 15 }, (_, i) => c * 15 + i + 1)).slice(0, 5)); return Array.from({ length: 25 }, (_, i) => i === FREE ? 0 : cols[i % 5][Math.floor(i / 5)]); };
const MAX = 75, KEYS = 12, GOES = [9, 13, 16, 19, 22, 25, 28, 31, 35, 40, 46];   // the turns when somebody else finishes. There's always one left for you
function night(cards, cells) {
  const out = [], recent = []; const room = () => {
    const { on } = holds(cards[0], out), want = cells.filter(i => !on[i]).map(i => cards[0][i]).filter(n => !recent.includes(n)); let n = Math.random() < .55 && want.length ? want[any(want.length)] : 0;
    while (!n || recent.includes(n)) n = 1 + any(75); recent.push(n); if (recent.length > 12) recent.shift(); return n;
  };
  while (out.length < MAX) {
    const t = out.length; if (t === 6) out.push('O' + cells[any(cells.length)]); else if (t === 11) out.push('W', 'C' + any(5)); else if (t === 17) out.push('T', [room(), room()], [room(), room()], [room(), room()]); else if (t === 26) out.push('L'); else out.push(t > 26 ? [room(), room()] : room());
  }
  return out;
}
export function practice() {
  const every = 5, shape = 'KEY', cells = SHAPES[shape].cells, cards = [card(), card()], order = night(cards, cells), start = Date.now() + 1500, id = 'P' + start; let code = '';
  const state = () => {
    const n = Date.now() < start ? 0 : Math.min(MAX, Math.floor((Date.now() - start) / (every * 1000)) + 1), left = KEYS - GOES.filter(t => t <= n).length - (code ? 1 : 0);
    return { ok: true, now: Date.now(), game: id, phase: n ? code || Date.now() > start + MAX * every * 1000 ? 'over' : 'live' : 'soon', start, every, max: MAX, shape, calls: order.slice(0, n), left, of: KEYS, openAll: 0, ...(code && { code }) };
  };
  return async o => {
    await new Promise(r => setTimeout(r, 120 + Math.random() * 200)); const s = state();
    if (o.do === 'open') return { ...s, file: 'Practice', cards };
    if (o.do !== 'claim') return s;
    const c = cards[o.card - 1], late = Math.max(1, s.calls.length - 2); let has = false; for (let n = s.calls.length; n >= late && !has; n--) { const { on } = holds(c, s.calls.slice(0, n)); has = cells.every(i => on[i]); }
    if (!has) return { ok: false, code: 'false', wait: 3000 };
    code = 'PRACTICE'; return { ...state(), won: true };
  };
}
